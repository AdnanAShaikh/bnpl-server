import express from "express";

import {
  createMerchantController,
  fetchAllMerchantController,
  registerMerchantController,
  updateMerchantController,
  getMarketplaceMerchantsController,
  getMarketplaceMerchantProductsController
} from "../controllers/merchantController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// '/api/merchant .... /register

router.post("/register", registerMerchantController);
router.post("/create", protect('admin'), adminOnly, createMerchantController);

router.get("/merchants/all", protect('admin'), adminOnly, fetchAllMerchantController);

router.patch("/update/:id", protect('admin'), adminOnly, updateMerchantController);

// ── Buyer marketplace discovery ──
router.get("/marketplace",     protect("bnpl"), getMarketplaceMerchantsController);
router.get("/marketplace/:id", protect("bnpl"), getMarketplaceMerchantProductsController);

export default router;