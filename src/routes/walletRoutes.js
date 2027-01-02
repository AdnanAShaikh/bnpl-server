import express from "express";

import { getWalletController } from "../controllers/walletController.js";
import { protect, requireRole } from "../middlewares/authMiddleware.js";

const router = express.Router();

// api/wallet  (merchant payout ledger — read-only, derived from Order data)

router.get("/", protect("bnpl"), requireRole("MERCHANT"), getWalletController);

export default router;
