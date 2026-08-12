import express from "express";

import {
  buyerRegisterController,
  createBuyerController,
  getAllBuyers,
  getMyBuyerProfileController,
  getMyBuyersController,
  updateBuyerController
} from "../controllers/buyerController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// 'api/buyer/register

router.post("/register", buyerRegisterController);
router.post("/create", protect('admin'), adminOnly, createBuyerController);

router.get("/buyers/all", protect('admin'), adminOnly, getAllBuyers);

router.get("/me", protect('bnpl'), getMyBuyerProfileController);

router.get("/merchant/buyers", protect('bnpl'), getMyBuyersController);

router.patch("/update/:id", protect('bnpl'), updateBuyerController);

export default router;