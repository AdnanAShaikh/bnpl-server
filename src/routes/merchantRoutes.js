import express from "express";

import {
  createMerchantController,
  fetchAllMerchantController,
  registerMerchantController,
  updateMerchantController,
  getMerchantByIdController
} from "../controllers/merchantController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// '/api/merchant .... /register

router.post("/register", registerMerchantController);
router.post("/create", protect('admin'), adminOnly, createMerchantController);

router.get("/merchants/all", protect('admin'), adminOnly, fetchAllMerchantController);

router.patch("/update/:id", protect('admin'), adminOnly, updateMerchantController);

// ── KEEP LAST: "/:id" is a single-segment catch-all for GET ──
router.get("/:id", protect("admin"), adminOnly, getMerchantByIdController);

export default router;