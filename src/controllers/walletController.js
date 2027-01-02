import prisma from "../config/prisma.js";
import { Prisma } from "@prisma/client";

const merchantIdOf = (req) => req.user?.merchant?.id ?? null;

// ═══════════════════════════════════════════════════════════════════════════════
// GET /api/wallet   (MERCHANT — own account)
// The merchant's payout ledger: a DISBURSEMENT entry (the platform paying the
// merchant the goods' cost) for every order that has gone live, plus the amount
// still pending on APPROVED-but-not-yet-active orders. Derived entirely from
// Order data — there is no separate wallet/ledger table. Read-only, so PAT/MCP-safe.
//
// Money model (see orderController): costAmount = unitPrice × quantity is what the
// merchant is owed for the goods; profitAmount is the platform's Murabaha markup
// (kept by the platform); totalAmount = cost + profit is what the buyer repays.
// So the merchant's payout for an order is its costAmount.
// ═══════════════════════════════════════════════════════════════════════════════
export const getWalletController = async (req, res) => {
  try {
    const merchantId = merchantIdOf(req);
    if (!merchantId) {
      return res.status(403).json({ message: "Only merchants have a wallet" });
    }

    // An order is "disbursed" to the merchant once it has reached ACTIVE
    // (disbursedAt is stamped on that transition). COMPLETED/DEFAULTED were
    // all ACTIVE first, so they count too. APPROVED = payout pending.
    const disbursedStatuses = ["ACTIVE", "COMPLETED", "DEFAULTED"];
    const pendingStatuses = ["APPROVED"];

    const orders = await prisma.order.findMany({
      where: {
        merchantId,
        status: { in: [...disbursedStatuses, ...pendingStatuses] },
      },
      orderBy: { createdAt: "asc" },
    });

    const events = [];
    let totalReceived = new Prisma.Decimal(0);
    let pendingAmount = new Prisma.Decimal(0);
    let disbursedCount = 0;

    for (const o of orders) {
      const amount = new Prisma.Decimal(o.costAmount);
      if (disbursedStatuses.includes(o.status)) {
        disbursedCount += 1;
        totalReceived = totalReceived.add(amount);
        events.push({
          key: `disb-${o.id}`,
          date: o.disbursedAt ?? o.approvedAt ?? o.createdAt,
          orderId: o.id,
          currency: o.currency || "SAR",
          type: "DISBURSEMENT",
          description: `Payout for order #${o.id}`,
          amount, // positive — money into the merchant's wallet
        });
      } else {
        pendingAmount = pendingAmount.add(amount);
      }
    }

    // Ascending by date → running balance, then newest-first for display.
    events.sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
    let running = new Prisma.Decimal(0);
    const ascending = events.map((e) => {
      running = running.add(e.amount);
      return {
        id: e.key,
        date: e.date,
        orderId: e.orderId,
        currency: e.currency,
        type: e.type,
        description: e.description,
        amount: e.amount,
        balanceAfter: running,
      };
    });
    const entries = ascending.reverse();
    const currency = orders[0]?.currency || "SAR";

    return res.status(200).json({
      message: "Wallet fetched successfully",
      summary: {
        currency,
        // No withdrawal flow yet, so everything received is the balance.
        availableBalance: totalReceived,
        totalReceived,
        pendingAmount,
        disbursedCount,
      },
      entries,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Server error" });
  }
};
