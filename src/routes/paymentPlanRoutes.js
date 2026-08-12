import express from "express";

import {
  createPaymentPlanController,
  deletePaymentPlanController,
  getAllPaymentPlansController,
  getPaymentPlanByIdController,
  updatePaymentPlanController
} from "../controllers/paymentPlanController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get('/all',            protect('admin'), adminOnly, getAllPaymentPlansController);
router.post("/create",        protect('admin'), adminOnly, createPaymentPlanController);
router.delete("/delete/:id",  protect('admin'), adminOnly, deletePaymentPlanController);
router.patch("/update/:id",   protect('admin'), adminOnly, updatePaymentPlanController);
router.get("/:id",            protect('admin'), adminOnly, getPaymentPlanByIdController);

export default router;