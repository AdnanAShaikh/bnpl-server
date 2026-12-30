import express from "express";

import {
  buyerRegisterController,
  createBuyerController,
  getAllBuyers,
  getBuyerByIdController,
  getMyBuyerProfileController,
  getMyBuyersController,
  updateBuyerController
} from "../controllers/buyerController.js";
import {
  getMarketplaceMerchantsController,
  getMarketplaceMerchantProductsController,
} from "../controllers/merchantController.js";
import { adminOnly, protect, requireRole } from "../middlewares/authMiddleware.js";

const router = express.Router();
// 'api/buyer/register

router.post("/register", buyerRegisterController);
router.post("/create", protect('admin'), adminOnly, createBuyerController);

router.get("/buyers/all", protect('admin'), adminOnly, getAllBuyers);

router.get("/me", protect('bnpl'), getMyBuyerProfileController);

router.get("/merchant/buyers", protect('bnpl'),requireRole('MERCHANT'), getMyBuyersController);

// ── Buyer marketplace discovery (moved from merchantRoutes; before "/:id") ──
router.get("/marketplace",     protect("bnpl"), requireRole('BUYER'), getMarketplaceMerchantsController);
router.get("/marketplace/:id", protect("bnpl"), requireRole('BUYER'), getMarketplaceMerchantProductsController);

router.patch("/update/:id", protect('any'), updateBuyerController);

router.get("/:id", protect("admin"), adminOnly, getBuyerByIdController);

export default router;