import prisma from "../config/prisma.js";
import { Prisma } from "@prisma/client";

// Grace period (days) an installment may be overdue before an order is
// eligible to be marked DEFAULTED. Default (manual) action stays with admins.
export const DEFAULT_GRACE_DAYS = 14;

// Advance `base` by `n` whole periods of the given frequency.
const addInterval = (base, frequency, n) => {
  const d = new Date(base);
  switch (frequency) {
    case "Daily":
      d.setDate(d.getDate() + n);
      break;
    case "Weekly":
      d.setDate(d.getDate() + 7 * n);
      break;
    case "Biweekly":
      d.setDate(d.getDate() + 14 * n);
      break;
    case "Monthly":
    default:
      d.setMonth(d.getMonth() + n);
      break;
  }
  return d;
};

// Create the fixed installment schedule for an order if it has none yet.
// Idempotent — safe to call again (guarded by a count check + the
// @@unique([orderId, sequence]) constraint). Amounts are the fixed Murabaha
// installment snapshot; no interest is ever applied.
export const createScheduleIfMissing = async (order, startDate = new Date()) => {
  const existing = await prisma.installment.count({ where: { orderId: order.id } });
  if (existing > 0) return;

  const count = order.numberOfInstallments ?? 0;
  if (count < 1) return;

  const amount = new Prisma.Decimal(order.installmentAmount ?? 0);
  const frequency = order.installmentFrequency || "Monthly";

  const rows = Array.from({ length: count }, (_, i) => ({
    orderId: order.id,
    sequence: i + 1,
    dueDate: addInterval(startDate, frequency, i + 1),
    amount,
  }));

  await prisma.installment.createMany({ data: rows });
};
