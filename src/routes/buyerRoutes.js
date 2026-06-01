import express from "express";

import {
  buyerRegisterController,
  createBuyerController,
  getAllBuyers,
  updateBuyerController
} from "../controllers/buyerController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// 'api/buyer/register

router.post("/register", buyerRegisterController);
router.post("/create", protect('admin'), adminOnly, createBuyerController);

router.get("/buyers/all", protect('admin'), adminOnly, getAllBuyers);

router.patch("/update/:id", protect('admin'), adminOnly, updateBuyerController);

export default router;