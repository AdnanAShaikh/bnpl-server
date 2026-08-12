// controllers/paymentPlanController.js
import prisma from "../config/prisma.js";
import { Prisma } from "@prisma/client";
const D = (v) => new Prisma.Decimal(v ?? 0);

// ─── Get All Payment Plans ────────────────────────────────────────────────────
export const getAllPaymentPlansController = async (req, res) => {
  try {
    const paymentPlans = await prisma.paymentPlan.findMany({
      orderBy: { id: "desc" },
    });

    res.status(200).json({
      message:      "Payment plans fetched successfully",
      count:        paymentPlans.length,
      paymentPlans,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get Single Payment Plan ──────────────────────────────────────────────────
export const getPaymentPlanByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    const paymentPlan = await prisma.paymentPlan.findUnique({
      where: { id: Number(id) },
    });

    if (!paymentPlan) {
      return res.status(404).json({ message: "Payment plan not found" });
    }

    res.status(200).json({
      message: "Payment plan fetched successfully",
      paymentPlan,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Create Payment Plan ──────────────────────────────────────────────────────
export const createPaymentPlanController = async (req, res) => {
  try {
    const {
      planName,
      status,
      termType,
      termValue,
      minimumAmount,
      maximumAmount,
      profitRate,
      termDescription,
      arabicDescription,
      additionalNotes,
      currency,
    } = req.body;

    if (!planName) {
      return res.status(400).json({ message: "Plan name is required" });
    }
    if (termValue === undefined || termValue === null) {
      return res.status(400).json({ message: "Term value is required" });
    }
    if (minimumAmount === undefined || minimumAmount === null) {
      return res.status(400).json({ message: "Minimum amount is required" });
    }
    if (maximumAmount === undefined || maximumAmount === null) {
      return res.status(400).json({ message: "Maximum amount is required" });
    }

    if (profitRate === undefined || profitRate === null) {
      return res.status(400).json({ message: "Profit rate is required" });
    }

    const existing = await prisma.paymentPlan.findFirst({ where: { planName } });
    if (existing) {
      return res.status(400).json({ message: "Plan name already exists" });
    }

    if (Number(minimumAmount) >= Number(maximumAmount)) {
      return res.status(400).json({ message: "Minimum amount must be less than maximum amount" });
    }

    const paymentPlan = await prisma.paymentPlan.create({
      data: {
        planName,
        status:            status            || "Active",
        termType:          termType          || "Monthly",
        termValue:         Number(termValue),
        minimumAmount:     D(minimumAmount),
        maximumAmount:     D(maximumAmount),
        profitRate:        D(profitRate).div(100), 
        termDescription:   termDescription   || null,
        arabicDescription: arabicDescription || null,
        additionalNotes:   additionalNotes   || null,
        currency:          currency          || "SAR",
      },
    });

    res.status(201).json({
      message: "Payment plan created successfully",
      paymentPlan,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Update Payment Plan ──────────────────────────────────────────────────────
export const updatePaymentPlanController = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      planName,
      status,
      termType,
      termValue,
      minimumAmount,
      maximumAmount,
      profitRate,
      termDescription,
      arabicDescription,
      additionalNotes,
      currency,
    } = req.body;

    const existing = await prisma.paymentPlan.findUnique({
      where: { id: Number(id) },
    });

    if (!existing) {
      return res.status(404).json({ message: "Payment plan not found" });
    }

    if (planName && planName !== existing.planName) {
      const nameConflict = await prisma.paymentPlan.findFirst({
        where: { planName },
      });
      if (nameConflict) {
        return res.status(400).json({ message: "Plan name already exists" });
      }
    }

    const resolvedMin = minimumAmount !== undefined ? Number(minimumAmount) : Number(existing.minimumAmount);
    const resolvedMax = maximumAmount !== undefined ? Number(maximumAmount) : Number(existing.maximumAmount);
    if (resolvedMin >= resolvedMax) {
      return res.status(400).json({ message: "Minimum amount must be less than maximum amount" });
    }

    const paymentPlan = await prisma.paymentPlan.update({
      where: { id: Number(id) },
      data: {
        ...(planName          !== undefined && { planName                              }),
        ...(status            !== undefined && { status                                }),
        ...(termType          !== undefined && { termType                              }),
        ...(termValue         !== undefined && { termValue:      Number(termValue)     }),
        ...(minimumAmount     !== undefined && { minimumAmount:  D(minimumAmount) }),
        ...(maximumAmount     !== undefined && { maximumAmount:  D(maximumAmount) }),
        ...(profitRate        !== undefined && { profitRate:     D(profitRate).div(100) }),
        ...(termDescription   !== undefined && { termDescription:   termDescription   || null }),
        ...(arabicDescription !== undefined && { arabicDescription: arabicDescription || null }),
        ...(additionalNotes   !== undefined && { additionalNotes:   additionalNotes   || null }),
        ...(currency          !== undefined && { currency                              }),
      },
    });

    res.status(200).json({
      message: "Payment plan updated successfully",
      paymentPlan,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Delete Payment Plan ──────────────────────────────────────────────────────
export const deletePaymentPlanController = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.paymentPlan.findUnique({
      where: { id: Number(id) },
    });
    if (!existing) {
      return res.status(404).json({ message: "Payment plan not found" });
    }

    await prisma.paymentPlan.delete({ where: { id: Number(id) } });

    return res.status(200).json({ message: "Payment plan deleted successfully" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};