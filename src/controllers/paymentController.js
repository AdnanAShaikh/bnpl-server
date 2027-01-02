import prisma from "../config/prisma.js";
import { Prisma } from "@prisma/client";
import { canTransition } from "./orderController.js";
import { createScheduleIfMissing, DEFAULT_GRACE_DAYS } from "../utils/installments.js";

const PORTAL_URL = process.env.BNPL_PORTAL_URL || "http://localhost:5173";

const buyerIdOf = (req) => req.user?.buyer?.id ?? null;

// ─── Settlement seam ──────────────────────────────────────────────────────────
// Marks a PENDING payment (and its installment) PAID and completes the order
// once every installment is settled. This is the single place a real payment
// gateway's confirmation (webhook / redirect verify) would call in future;
// today the mock checkout calls it directly. Idempotent.
const settlePayment = async (paymentId, { providerRef = null } = {}) => {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.status === "PAID") return;

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: payment.id },
      data: { status: "PAID", paidAt: new Date(), providerRef },
    }),
    prisma.installment.update({
      where: { id: payment.installmentId },
      data: { status: "PAID", paidAt: new Date() },
    }),
  ]);

  // All installments settled → complete the order (through the state machine).
  const remaining = await prisma.installment.count({
    where: { orderId: payment.orderId, status: "DUE" },
  });
  if (remaining === 0) {
    const order = await prisma.order.findUnique({ where: { id: payment.orderId } });
    if (order && canTransition(order.status, "COMPLETED", order).ok) {
      await prisma.order.update({
        where: { id: order.id },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
    }
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// GET /api/payment/order/:orderId/schedule   (BUYER — own orders only)
// ═══════════════════════════════════════════════════════════════════════════════
export const getOrderScheduleController = async (req, res) => {
  try {
    const orderId = Number(req.params.orderId);
    const buyerId = buyerIdOf(req);

    if (!buyerId) {
      return res.status(403).json({ message: "Only buyers can view a repayment schedule" });
    }

    let order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { installments: { orderBy: { sequence: "asc" } } },
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }
    if (order.buyerId !== buyerId) {
      return res.status(403).json({ message: "You do not have access to this order" });
    }

    // Self-heal: an order that went ACTIVE before the schedule feature (or
    // otherwise has no schedule) gets one generated on first read. Idempotent,
    // and skipped for read-only PAT callers so GETs via PAT never write.
    if (
      order.status === "ACTIVE" &&
      order.installments.length === 0 &&
      req.authVia !== "pat"
    ) {
      await createScheduleIfMissing(order);
      order = await prisma.order.findUnique({
        where: { id: orderId },
        include: { installments: { orderBy: { sequence: "asc" } } },
      });
    }

    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;

    const installments = order.installments.map((it) => {
      const isDue = it.status === "DUE";
      const overdueMs = isDue ? now - new Date(it.dueDate).getTime() : 0;
      const isOverdue = overdueMs > 0;
      const daysOverdue = isOverdue ? Math.floor(overdueMs / DAY) : 0;

      return {
        id: it.id,
        sequence: it.sequence,
        dueDate: it.dueDate,
        amount: it.amount,
        status: it.status,
        paidAt: it.paidAt,
        isOverdue,
        daysOverdue,
        // Informational only — defaulting stays a manual admin action.
        eligibleForDefault: daysOverdue > DEFAULT_GRACE_DAYS,
      };
    });

    const total = installments.reduce((s, it) => s.add(new Prisma.Decimal(it.amount)), new Prisma.Decimal(0));
    const paid = installments
      .filter((it) => it.status === "PAID")
      .reduce((s, it) => s.add(new Prisma.Decimal(it.amount)), new Prisma.Decimal(0));
    const remaining = total.sub(paid);

    // Next payable installment = earliest still DUE (paid in sequence).
    const nextDue = installments.find((it) => it.status === "DUE") ?? null;

    return res.status(200).json({
      message: "Schedule fetched successfully",
      order: {
        id: order.id,
        orderRef: order.orderRef,
        status: order.status,
        currency: order.currency,
      },
      summary: {
        currency: order.currency,
        totalAmount: total,
        paidAmount: paid,
        remainingAmount: remaining,
        paidCount: installments.filter((it) => it.status === "PAID").length,
        totalCount: installments.length,
        nextDueId: nextDue?.id ?? null,
      },
      installments,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Server error" });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// GET /api/payment/statement   (BUYER — own account)
// A chronological account ledger across all of the buyer's financed orders:
// a CHARGE entry when each financing goes live and a PAYMENT entry for every
// settled installment, with a running account balance. Read-only; PAT-safe.
// ═══════════════════════════════════════════════════════════════════════════════
export const getStatementController = async (req, res) => {
  try {
    const buyerId = buyerIdOf(req);
    if (!buyerId) {
      return res.status(403).json({ message: "Only buyers can view a statement" });
    }

    // Only orders that represent live financing carry a ledger.
    const financedStatuses = ["ACTIVE", "COMPLETED", "DEFAULTED"];

    let orders = await prisma.order.findMany({
      where: { buyerId, status: { in: financedStatuses } },
      include: { installments: { orderBy: { sequence: "asc" } } },
      orderBy: { createdAt: "asc" },
    });

    // Self-heal: an ACTIVE order with no schedule yet gets one generated so it
    // appears on the statement. Idempotent, and skipped for read-only PAT callers.
    if (req.authVia !== "pat") {
      const needingSchedule = orders.filter(
        (o) => o.status === "ACTIVE" && o.installments.length === 0,
      );
      if (needingSchedule.length > 0) {
        await Promise.all(needingSchedule.map((o) => createScheduleIfMissing(o)));
        orders = await prisma.order.findMany({
          where: { buyerId, status: { in: financedStatuses } },
          include: { installments: { orderBy: { sequence: "asc" } } },
          orderBy: { createdAt: "asc" },
        });
      }
    }

    // Build raw ledger events, then sort chronologically to compute a running balance.
    const events = [];
    for (const order of orders) {
      const n = order.installments.length || order.numberOfInstallments;
      const chargeDate = order.disbursedAt ?? order.approvedAt ?? order.createdAt;
      events.push({
        key: `charge-${order.id}`,
        date: chargeDate,
        orderId: order.id,
        orderRef: order.orderRef,
        currency: order.currency || "SAR",
        type: "CHARGE",
        description: `Financing activated — ${n} installment${n === 1 ? "" : "s"}`,
        // A charge increases what the buyer owes (positive).
        amount: new Prisma.Decimal(order.totalAmount),
      });

      for (const it of order.installments) {
        if (it.status !== "PAID") continue;
        events.push({
          key: `pay-${it.id}`,
          date: it.paidAt ?? order.updatedAt,
          orderId: order.id,
          orderRef: order.orderRef,
          currency: order.currency || "SAR",
          type: "PAYMENT",
          description: `Installment ${it.sequence} of ${n} paid`,
          // A payment reduces what the buyer owes (negative).
          amount: new Prisma.Decimal(it.amount).neg(),
        });
      }
    }

    // Ascending by date (ties: charge before its payments) → running balance.
    events.sort((a, b) => {
      const d = new Date(a.date).getTime() - new Date(b.date).getTime();
      if (d !== 0) return d;
      if (a.type !== b.type) return a.type === "CHARGE" ? -1 : 1;
      return 0;
    });

    let running = new Prisma.Decimal(0);
    let totalFinanced = new Prisma.Decimal(0);
    let totalPaid = new Prisma.Decimal(0);

    const ascending = events.map((e) => {
      running = running.add(e.amount);
      if (e.type === "CHARGE") totalFinanced = totalFinanced.add(e.amount);
      else totalPaid = totalPaid.add(e.amount.neg());
      return {
        id: e.key,
        date: e.date,
        orderId: e.orderId,
        orderRef: e.orderRef,
        currency: e.currency,
        type: e.type,
        description: e.description,
        amount: e.amount, // signed
        balanceAfter: running,
      };
    });

    // Newest first for display.
    const entries = ascending.reverse();
    const currency = orders[0]?.currency || "SAR";

    return res.status(200).json({
      message: "Statement fetched successfully",
      summary: {
        currency,
        totalFinanced,
        totalPaid,
        totalOutstanding: totalFinanced.sub(totalPaid),
        orderCount: orders.length,
      },
      entries,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Server error" });
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// POST /api/payment/installment/:installmentId/checkout   (BUYER)
// MOCK gateway: validates the installment, settles it immediately, and returns
// a URL to the portal's success page (mimics a redirect-based gateway flow).
// A real gateway would instead create a hosted session here and settle via its
// webhook — see settlePayment().
// ═══════════════════════════════════════════════════════════════════════════════
export const createCheckoutController = async (req, res) => {
  try {
    const installmentId = Number(req.params.installmentId);
    const buyerId = buyerIdOf(req);

    if (!buyerId) {
      return res.status(403).json({ message: "Only buyers can pay installments" });
    }

    const installment = await prisma.installment.findUnique({
      where: { id: installmentId },
      include: { order: true },
    });

    if (!installment) {
      return res.status(404).json({ message: "Installment not found" });
    }
    if (installment.order.buyerId !== buyerId) {
      return res.status(403).json({ message: "You do not have access to this installment" });
    }
    if (installment.order.status !== "ACTIVE") {
      return res.status(400).json({ message: "This order is not active for repayment" });
    }
    if (installment.status !== "DUE") {
      return res.status(400).json({ message: "This installment has already been paid" });
    }

    // Must be the next unpaid installment — paid in sequence, but any time
    // (early payment is allowed, so there is no due-date gate here).
    const earliestDue = await prisma.installment.findFirst({
      where: { orderId: installment.orderId, status: "DUE" },
      orderBy: { sequence: "asc" },
    });
    if (earliestDue && earliestDue.id !== installment.id) {
      return res.status(400).json({ message: "Please pay your earlier installments first" });
    }

    const currency = installment.order.currency || "SAR";

    // Record the attempt, then settle it immediately (mock gateway).
    const payment = await prisma.payment.create({
      data: {
        orderId: installment.orderId,
        installmentId: installment.id,
        amount: installment.amount,
        currency,
        status: "PENDING",
      },
    });

    await settlePayment(payment.id, { providerRef: `mock_${payment.id}_${Date.now()}` });

    return res.status(200).json({
      message: "Payment recorded (mock gateway)",
      url: `${PORTAL_URL}/buyer/payment/success?order=${installment.orderId}&mock=1`,
      paymentId: payment.id,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Could not process payment" });
  }
};
