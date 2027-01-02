// controllers/orderController.js
import prisma from "../config/prisma.js";
import { Prisma } from "@prisma/client";
import { createScheduleIfMissing } from "../utils/installments.js";

// ─── Decimal helper ───────────────────────────────────────────────────────────
// Wraps any value into a Prisma.Decimal for exact money math.
const D = (v) => new Prisma.Decimal(v ?? 0);

// ─── Helper: compute Murabaha figures (Decimal-exact) ─────────────────────────
// All money math uses Decimal — never native * / + on money.
const computeOrderFinancials = ({
  unitPrice,
  quantity,
  profitRate,
  downPayment,
  numberOfInstallments,
}) => {
  const price        = D(unitPrice);
  const qty          = D(quantity || 1);
  const rate         = D(profitRate);
  const down         = D(downPayment || 0);
  const installments = D(numberOfInstallments || 1);

  const costAmount   = price.mul(qty);                    // unitPrice × quantity
  const profitAmount = costAmount.mul(rate);             // cost × profitRate (one-time Murabaha markup)
  const totalAmount  = costAmount.add(profitAmount);     // cost + profit (buyer's fixed total)
  const financedRaw  = totalAmount.sub(down);
  const financed     = financedRaw.isNegative() ? D(0) : financedRaw;
  const installmentAmount = installments.gt(0)
    ? financed.div(installments)
    : financed;

  // Returned as Decimal objects — Prisma writes them straight into Decimal columns.
  return { costAmount, profitAmount, totalAmount, installmentAmount };
};

// ─── Standard include for order responses ─────────────────────────────────────
const orderInclude = {
  product:  { select: { id: true, name: true, category: true, currency: true } },
  buyer:    { include: { companyDetails: { select: { companyName: true } } } },
  merchant: { include: { companyDetails: { select: { companyName: true } } } },
  requestedPlan: { select: { id: true, planName: true, profitRate: true, termType: true, termValue: true } },
  assignedAdmin: { select: { id: true, name: true, email: true } },
};

const orderDetailInclude = {
  product: true,
  buyer: {
    include: {
      companyDetails:  true,
      powerOfAttorney: { select: { firstName: true, lastName: true, mobileNumber: true } },
      user:            { select: { email: true, name: true } },
    },
  },
  merchant: {
    include: {
      companyDetails:  true,
      powerOfAttorney: { select: { firstName: true, lastName: true, mobileNumber: true } },
      user:            { select: { email: true } },
    },
  },
  requestedPlan: true,
  assignedAdmin: { select: { id: true, name: true, email: true } },
};

// ═══════════════════════════════════════════════════════════════════════════════
// BUYER-INITIATED CREATE
// Client sends ONLY: productId, requestedPlanId, quantity.
// Server derives everything else (identity, price, merchant, rate, terms).
// ═══════════════════════════════════════════════════════════════════════════════
export const createOrderController = async (req, res) => {
  try {
    const {
      productId,
      requestedPlanId,
      quantity,

      // ── new: order contact/delivery overrides ──
      contactName,
      contactEmail,
      contactPhone,
      deliveryAddress,
    } = req.body;

    if (contactEmail && !/^\S+@\S+\.\S+$/.test(contactEmail)) {
      return res.status(400).json({ message: "Invalid contact email" });
    }

    // ── Identity from the authenticated cookie, NEVER the body ──
    const buyerId = req.user?.buyer?.id;
    if (!buyerId) {
      return res.status(403).json({ message: "No buyer profile found for this account" });
    }

    // ── Required client selections ──
    if (!productId) {
      return res.status(400).json({ message: "Product ID is required" });
    }
    if (!requestedPlanId) {
      return res.status(400).json({ message: "A payment plan is required" });
    }

    // ── Product = source of truth for price + merchant ──
    const product = await prisma.product.findUnique({
      where: { id: Number(productId) },
    });
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    if (product.status !== "Active" || !product.inStock) {
      return res.status(400).json({ message: "This product is not available for financing" });
    }

    // ── Plan = source of truth for profit rate + installment terms ──
    const plan = await prisma.paymentPlan.findUnique({
      where: { id: Number(requestedPlanId) },
    });
    if (!plan) {
      return res.status(404).json({ message: "Payment plan not found" });
    }
    if (plan.status !== "Active") {
      return res.status(400).json({ message: "This payment plan is not available" });
    }

    // ── Verify the buyer is actually eligible for this plan ──
    // (prevents a buyer requesting a plan they were never granted)
    const eligible = await prisma.buyer.findFirst({
      where: {
        id: buyerId,
        eligiblePlans: { some: { id: Number(requestedPlanId) } },
      },
      select: { id: true },
    });
    if (!eligible) {
      return res.status(403).json({ message: "You are not eligible for the selected plan" });
    }

    const buyerProfile = await prisma.buyer.findUnique({
      where: { id: buyerId },
      include: {
        user:            { select: { name: true, email: true } },
        companyDetails:  { select: { corporateTelephone: true } },
        powerOfAttorney: { select: { mobileNumber: true, homeAddress: true } },
      },
    });


    // ── Derive all financial inputs server-side ──
    const resolvedMerchantId   = product.merchantId;
    const unitPrice            = product.price;     // Decimal from DB
    const profitRate           = plan.profitRate;   // Decimal from DB
    const numberOfInstallments = plan.termValue;    // count of installments
    const installmentFrequency = plan.termType;     // Daily/Weekly/Biweekly/Monthly
    const qty                  = quantity ? Number(quantity) : 1;

    // Buyer-initiated: no down payment at request time (admin sets final terms on approval)
    const downPayment = 0;

    const { costAmount, profitAmount, totalAmount, installmentAmount } =
      computeOrderFinancials({
        unitPrice,
        quantity: qty,
        profitRate,
        downPayment,
        numberOfInstallments,
      });

    const order = await prisma.order.create({
      data: {
        productId:            Number(productId),
        buyerId,                                   // from cookie
        merchantId:           resolvedMerchantId,  // from product
        requestedPlanId:      Number(requestedPlanId),

        quantity:             qty,
        unitPrice,                                 // Decimal
        costAmount,                                // Decimal
        profitRate,                                // Decimal
        profitAmount,                              // Decimal
        totalAmount,                               // Decimal
        downPayment:          D(downPayment),      // Decimal

        numberOfInstallments,
        installmentAmount,                         // Decimal
        installmentFrequency,

        currency:             product.currency || "SAR",
        status:               "PENDING_REVIEW",

        contactName:     contactName     || buyerProfile?.user?.name              || null,
        contactEmail:    contactEmail    || buyerProfile?.user?.email             || null,
        contactPhone:    contactPhone    || buyerProfile?.powerOfAttorney?.mobileNumber || null,
        deliveryAddress: deliveryAddress || buyerProfile?.powerOfAttorney?.homeAddress  || null,
    
      },
      include: orderInclude,
    });

    res.status(201).json({
      message: "Order created successfully",
      order,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get All Orders (ADMIN) ───────────────────────────────────────────────────
export const getAllOrdersController = async (req, res) => {
  try {
    const { status, assignedAdminId, buyerId, merchantId } = req.query;

    const where = {};
    if (status)          where.status          = status;
    if (assignedAdminId) where.assignedAdminId = Number(assignedAdminId);
    if (buyerId)         where.buyerId         = Number(buyerId);
    if (merchantId)      where.merchantId      = Number(merchantId);

    const orders = await prisma.order.findMany({
      where,
      orderBy: { id: "desc" },
      include: orderInclude,
    });

    res.status(200).json({
      message: "Orders fetched successfully",
      count:   orders.length,
      orders,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get Single Order (SHARED) ────────────────────────────────────────────────
export const getOrderByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await prisma.order.findUnique({
      where:   { id: Number(id) },
      include: orderDetailInclude,
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    res.status(200).json({
      message: "Order fetched successfully",
      order,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const getBuyerOrderByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    // req.user.buyer.id comes from protect() including buyer relation
    const buyerId = req.user?.buyer?.id;
    if (!buyerId) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const order = await prisma.order.findFirst({
      where: { id: Number(id), buyerId },   // ← scoped: only THIS buyer's order
      include: {  
          product: {
            select: { id: true, name: true, category: true, sku: true, unit: true, images: true, currency: true },
          },
          merchant: {
            select: {
              id: true,
              companyDetails: { select: { companyName: true, corporateTelephone: true } },
              user: { select: { name: true, email: true } },
            },
          },
          requestedPlan: {
            select: { id: true, planName: true, termType: true, termValue: true, profitRate: true },
          },
        },
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    res.status(200).json({ message: "Order fetched successfully", order });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};


export const getMerchantOrderByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    const merchantId = req.user?.merchant?.id;
    if (!merchantId) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const order = await prisma.order.findFirst({
      where: { id: Number(id), merchantId },   // ← scoped to this merchant
      include: {
          product: {
            select: { id: true, name: true, category: true, sku: true, unit: true, images: true, currency: true },
          },
          buyer: {
            select: {
              id: true,
              companyDetails: { select: { companyName: true, corporateTelephone: true } },
              user: { select: { name: true, email: true } },
            },
          },
          requestedPlan: {
            select: { id: true, planName: true, termType: true, termValue: true, profitRate: true },
          },
          
      },
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    res.status(200).json({ message: "Order fetched successfully", order });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Update Order (ADMIN — pricing/terms edits) ───────────────────────────────
export const updateOrderController = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      quantity,
      unitPrice,
      profitRate,
      downPayment,
      numberOfInstallments,
      installmentFrequency,
      currency,
      adminNotes,
      contactName, contactEmail, contactPhone, deliveryAddress,

    } = req.body;

    const existing = await prisma.order.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return res.status(404).json({ message: "Order not found" });
    }

    // Resolve effective values (fall back to existing) for clean recompute
    const effective = {
      unitPrice:            unitPrice            !== undefined ? unitPrice            : existing.unitPrice,
      quantity:             quantity             !== undefined ? quantity             : existing.quantity,
      profitRate:           profitRate           !== undefined ? profitRate           : existing.profitRate,
      downPayment:          downPayment          !== undefined ? downPayment          : existing.downPayment,
      numberOfInstallments: numberOfInstallments !== undefined ? numberOfInstallments : existing.numberOfInstallments,
    };

    const financialsChanged =
      unitPrice !== undefined ||
      quantity !== undefined ||
      profitRate !== undefined ||
      downPayment !== undefined ||
      numberOfInstallments !== undefined;

    const computed = financialsChanged ? computeOrderFinancials(effective) : null;

    const order = await prisma.order.update({
      where: { id: Number(id) },
      data: {
        ...(quantity             !== undefined && { quantity:             Number(quantity)             }),
        ...(unitPrice            !== undefined && { unitPrice:            D(unitPrice)                 }),
        ...(profitRate           !== undefined && { profitRate:           D(profitRate)                }),
        ...(downPayment          !== undefined && { downPayment:          D(downPayment)               }),
        ...(numberOfInstallments !== undefined && { numberOfInstallments: Number(numberOfInstallments) }),
        ...(installmentFrequency !== undefined && { installmentFrequency                               }),
        ...(currency             !== undefined && { currency                                           }),
        ...(adminNotes           !== undefined && { adminNotes: adminNotes || null                     }),
        ...(computed && {
          costAmount:        computed.costAmount,
          profitAmount:      computed.profitAmount,
          totalAmount:       computed.totalAmount,
          installmentAmount: computed.installmentAmount,
        }),
        ...(contactName     !== undefined && { contactName:     contactName     || null }),
        ...(contactEmail    !== undefined && { contactEmail:    contactEmail    || null }),
        ...(contactPhone    !== undefined && { contactPhone:    contactPhone    || null }),
        ...(deliveryAddress !== undefined && { deliveryAddress: deliveryAddress || null }),
 

      },
      include: orderInclude,
    });

    res.status(200).json({
      message: "Order updated successfully",
      order,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Assign Order to Admin (ADMIN) ────────────────────────────────────────────
export const assignOrderController = async (req, res) => {
  try {
    const { id } = req.params;
    const { assignedAdminId } = req.body;

    const existing = await prisma.order.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return res.status(404).json({ message: "Order not found" });
    }

    // ── Unassign path: assignedAdminId explicitly null ──
    if (assignedAdminId === null) {
      const order = await prisma.order.update({
        where: { id: Number(id) },
        data: {
          assignedAdminId: null,
          // revert to PENDING_REVIEW only if it was still in review (not yet approved/active)
          ...(existing.status === "UNDER_REVIEW" && {
            status:     "PENDING_REVIEW",
            reviewedAt: null,
          }),
        },
        include: orderInclude,
      });
      return res.status(200).json({ message: "Order unassigned successfully", order });
    }

    // ── Assign path ──
    if (!assignedAdminId) {
      return res.status(400).json({ message: "assignedAdminId is required" });
    }

    const admin = await prisma.user.findUnique({ where: { id: Number(assignedAdminId) } });
    if (!admin || admin.role !== "ADMIN") {
      return res.status(404).json({ message: "Admin user not found" });
    }

    const order = await prisma.order.update({
      where: { id: Number(id) },
      data: {
        assignedAdminId: Number(assignedAdminId),
        ...(existing.status === "PENDING_REVIEW" && {
          status:     "UNDER_REVIEW",
          reviewedAt: new Date(),
        }),
      },
      include: orderInclude,
    });

    res.status(200).json({ message: "Order assigned successfully", order });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Update Order Status (ADMIN — workflow transitions) ───────────────────────
const VALID_STATUSES = [
  "PENDING_REVIEW",
  "UNDER_REVIEW",
  "APPROVED",
  "ACTIVE",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
  "DEFAULTED",
];

// ─── Order status state machine ───────────────────────────────────────────────
// Allowed forward/side transitions per current status. Terminal states
// (COMPLETED / REJECTED / CANCELLED / DEFAULTED) have no exits.
const ALLOWED_TRANSITIONS = {
  PENDING_REVIEW: ["UNDER_REVIEW", "REJECTED", "CANCELLED"],
  UNDER_REVIEW:   ["APPROVED", "REJECTED", "PENDING_REVIEW"],
  APPROVED:       ["ACTIVE", "REJECTED"],
  ACTIVE:         ["COMPLETED", "DEFAULTED"],
  COMPLETED:      [],
  REJECTED:       [],
  CANCELLED:      [],
  DEFAULTED:      [],
};

// Single source of truth for whether an order may move `from` → `to`.
// `order` is the current row, needed for transition-specific guards.
// Returns { ok: true } or { ok: false, reason }.
export const canTransition = (from, to, order) => {
  const allowed = ALLOWED_TRANSITIONS[from] ?? [];

  if (!allowed.includes(to)) {
    return {
      ok: false,
      reason: `Invalid status change: an order that is ${from} cannot become ${to}`,
    };
  }

  // Disbursement (ACTIVE) must never bypass the merchant's fulfillment response:
  // the merchant has to confirm first, otherwise an admin could lock them out.
  if (from === "APPROVED" && to === "ACTIVE" && !order.merchantConfirmed) {
    return {
      ok: false,
      reason:
        "Cannot activate this order until the merchant has confirmed fulfillment",
    };
  }

  return { ok: true };
};

export const updateOrderStatusController = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, rejectionReason } = req.body;

    if (!status) {
      return res.status(400).json({ message: "Status is required" });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }
    if (status === "REJECTED" && !rejectionReason) {
      return res.status(400).json({ message: "Rejection reason is required when rejecting" });
    }

    const existing = await prisma.order.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return res.status(404).json({ message: "Order not found" });
    }

    // ── Enforce the status state machine ──
    if (status === existing.status) {
      return res.status(409).json({ message: `Order is already ${status}` });
    }
    const transition = canTransition(existing.status, status, existing);
    if (!transition.ok) {
      return res.status(409).json({ message: transition.reason });
    }

    const dateStamps = {};
    if (status === "UNDER_REVIEW" && !existing.reviewedAt)  dateStamps.reviewedAt  = new Date();
    if (status === "APPROVED"     && !existing.approvedAt)  dateStamps.approvedAt  = new Date();
    if (status === "ACTIVE"       && !existing.disbursedAt) dateStamps.disbursedAt = new Date();
    if (status === "COMPLETED"    && !existing.completedAt) dateStamps.completedAt = new Date();

    const order = await prisma.order.update({
      where: { id: Number(id) },
      data: {
        status,
        ...dateStamps,
        ...(status === "REJECTED" && { rejectionReason }),
      },
      include: orderInclude,
    });

    // On activation (disbursement), generate the fixed installment schedule.
    // Idempotent, so re-activating or retries won't duplicate rows.
    if (status === "ACTIVE") {
      await createScheduleIfMissing(order);
    }

    res.status(200).json({
      message: "Order status updated successfully",
      order,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Delete Order (ADMIN) ─────────────────────────────────────────────────────
export const deleteOrderController = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.order.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return res.status(404).json({ message: "Order not found" });
    }

    await prisma.order.delete({ where: { id: Number(id) } });

    return res.status(200).json({ message: "Order deleted successfully" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// BUYER / MERCHANT PORTAL
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Helper: resolve buyer/merchant identity from the cookie ──────────────────
const resolveParty = (req) => {
  const user = req.user || {};
  return {
    role:       user.role,
    buyerId:    user.buyer?.id    ?? null,
    merchantId: user.merchant?.id ?? null,
  };
};

// ─── Get My Orders (BUYER or MERCHANT) ────────────────────────────────────────
export const getMyOrdersController = async (req, res) => {
  try {
    const { role, buyerId, merchantId } = resolveParty(req);

    const where = {};
    if (role === "BUYER") {
      if (!buyerId) return res.status(403).json({ message: "No buyer profile found" });
      where.buyerId = buyerId;
    } else if (role === "MERCHANT") {
      if (!merchantId) return res.status(403).json({ message: "No merchant profile found" });
      where.merchantId = merchantId;
    } else {
      return res.status(403).json({ message: "Not authorized to view orders" });
    }

    if (req.query.status) where.status = req.query.status;

    const orders = await prisma.order.findMany({
      where,
      orderBy: { id: "desc" },
      include: orderInclude,
    });

    res.status(200).json({
      message: "Orders fetched successfully",
      count:   orders.length,
      orders,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Cancel Order (BUYER — early stage only) ──────────────────────────────────
const CANCELLABLE_STATUSES = ["PENDING_REVIEW", "UNDER_REVIEW"];

export const cancelOrderController = async (req, res) => {
  try {
    const { id } = req.params;
    const { buyerId } = resolveParty(req);

    if (!buyerId) {
      return res.status(403).json({ message: "Only buyers can cancel orders" });
    }

    const existing = await prisma.order.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return res.status(404).json({ message: "Order not found" });
    }
    if (existing.buyerId !== buyerId) {
      return res.status(403).json({ message: "You do not have access to this order" });
    }
    if (!CANCELLABLE_STATUSES.includes(existing.status)) {
      return res.status(400).json({ message: `Order cannot be cancelled once it is ${existing.status}` });
    }

    const order = await prisma.order.update({
      where:   { id: Number(id) },
      data:    { status: "CANCELLED" },
      include: orderInclude,
    });

    res.status(200).json({
      message: "Order cancelled successfully",
      order,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Confirm Fulfillment (MERCHANT) ───────────────────────────────────────────
export const confirmOrderController = async (req, res) => {
  try {
    const { id } = req.params;
    const { merchantId } = resolveParty(req);

    if (!merchantId) {
      return res.status(403).json({ message: "Only merchants can confirm orders" });
    }

    const existing = await prisma.order.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return res.status(404).json({ message: "Order not found" });
    }
    if (existing.merchantId !== merchantId) {
      return res.status(403).json({ message: "You do not have access to this order" });
    }
    if (existing.merchantConfirmed || existing.merchantDeclined) {
      return res.status(400).json({ message: "You have already responded to this order" });
    }

    if (existing.status !== "APPROVED") {
      return res.status(400).json({ message: "This order is not ready for a fulfillment response yet" });
    }

    const order = await prisma.order.update({
      where: { id: Number(id) },
      data: {
        merchantConfirmed:   true,
        merchantDeclined:    false,
        merchantRespondedAt: new Date(),
        declineReason:       null,

      },
      include: orderInclude,
    });

    res.status(200).json({
      message: "Order fulfillment confirmed",
      order,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Decline Fulfillment (MERCHANT) ───────────────────────────────────────────
export const declineOrderController = async (req, res) => {
  try {
    const { id } = req.params;
    const { declineReason } = req.body;
    const { merchantId } = resolveParty(req);

    if (!merchantId) {
      return res.status(403).json({ message: "Only merchants can decline orders" });
    }
    if (!declineReason) {
      return res.status(400).json({ message: "Decline reason is required" });
    }

    const existing = await prisma.order.findUnique({ where: { id: Number(id) } });
    if (!existing) {
      return res.status(404).json({ message: "Order not found" });
    }
    if (existing.merchantId !== merchantId) {
      return res.status(403).json({ message: "You do not have access to this order" });
    }
    if (existing.merchantConfirmed || existing.merchantDeclined) {
      return res.status(400).json({ message: "You have already responded to this order" });
    }

    const order = await prisma.order.update({
      where: { id: Number(id) },
      data: {
        merchantDeclined:    true,
        merchantConfirmed:   false,
        merchantRespondedAt: new Date(),
        declineReason,
        status: "REJECTED"
      },
      include: orderInclude,
    });

    res.status(200).json({
      message: "Order fulfillment declined",
      order,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};