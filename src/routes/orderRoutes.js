// routes/orderRoutes.js
import express from "express";

import {
  // -- Both --
  getOrderByIdController,

  // ── Admin ──
  getAllOrdersController,
  createOrderController,
  updateOrderController,
  assignOrderController,
  updateOrderStatusController,
  deleteOrderController,

  // ── Buyer / Merchant portal (controllers to be built) ──
  getMyOrdersController,
  cancelOrderController,
  confirmOrderController,
  declineOrderController,

} from "../controllers/orderController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

// api/order


// ─── Buyer / Merchant Portal ──────────────────────────────────────────────────
// protect("bnpl") uses the buyer/merchant cookie, scopes results by identity
router.get("/my",            protect("bnpl"), getMyOrdersController);
router.post("/create",       protect("bnpl"), createOrderController);
router.patch("/cancel/:id",  protect("bnpl"), cancelOrderController);   // buyer
router.patch("/confirm/:id", protect("bnpl"), confirmOrderController);  // merchant
router.patch("/decline/:id", protect("bnpl"), declineOrderController);  // merchant

// ─── Admin Console ────────────────────────────────────────────────────────────
router.get("/all",           protect("admin"), adminOnly, getAllOrdersController);
router.patch("/update/:id",  protect("admin"), adminOnly, updateOrderController);
router.patch("/assign/:id",  protect("admin"), adminOnly, assignOrderController);
router.patch("/status/:id",  protect("admin"), adminOnly, updateOrderStatusController);
router.delete("/delete/:id", protect("admin"), adminOnly, deleteOrderController);

// ─── Shared: single order (KEEP LAST — /:id is a catch-all) ───────────────────
router.get("/:id",           protect("any"), getOrderByIdController);

export default router;