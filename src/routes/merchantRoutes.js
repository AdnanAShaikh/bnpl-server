import express from "express";

import {
  createMerchantController,
  fetchAllMerchantController,
  registerMerchantController,
  updateMerchantController,
  getMarketplaceMerchantsController,
  getMarketplaceMerchantProductsController,
  getMerchantByIdController
} from "../controllers/merchantController.js";
import { adminOnly, protect, requireRole } from "../middlewares/authMiddleware.js";

const router = express.Router();
// '/api/merchant .... /register

router.post("/register", registerMerchantController);
router.post("/create", protect('admin'), adminOnly, createMerchantController);

router.get("/merchants/all", protect('admin'), adminOnly, fetchAllMerchantController);
router.get("/:id", protect("admin"), adminOnly, getMerchantByIdController);

router.patch("/update/:id", protect('admin'), adminOnly, updateMerchantController);

// ── Buyer marketplace discovery ──
router.get("/marketplace",     protect("bnpl"),requireRole('BUYER'), getMarketplaceMerchantsController);
router.get("/marketplace/:id", protect("bnpl"),requireRole('BUYER'), getMarketplaceMerchantProductsController);

export default router;