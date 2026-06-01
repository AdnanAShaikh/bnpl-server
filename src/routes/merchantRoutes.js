import express from "express";

import {
  createMerchantController,
  fetchMerchantController,
  registerMerchantController,
  updateMerchantController,
} from "../controllers/merchantController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// '/api/merchant .... /register

router.post("/register", registerMerchantController);
router.post("/create", protect('admin'), adminOnly, createMerchantController);

router.get("/merchants/all", protect('admin'), adminOnly, fetchMerchantController);

router.patch("/update/:id", protect('admin'), adminOnly, updateMerchantController);


export default router;