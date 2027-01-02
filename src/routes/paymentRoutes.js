import express from "express";

import {
  getOrderScheduleController,
  getStatementController,
  createCheckoutController,
} from "../controllers/paymentController.js";
import { protect, requireRole } from "../middlewares/authMiddleware.js";

const router = express.Router();

// api/payment  (mock gateway — payments are settled server-side on checkout)

router.get(
  "/order/:orderId/schedule",
  protect("bnpl"),
  requireRole("BUYER"),
  getOrderScheduleController,
);

router.get(
  "/statement",
  protect("bnpl"),
  requireRole("BUYER"),
  getStatementController,
);

router.post(
  "/installment/:installmentId/checkout",
  protect("bnpl"),
  requireRole("BUYER"),
  createCheckoutController,
);

export default router;
