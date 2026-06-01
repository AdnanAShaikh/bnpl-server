import express from "express";

import {
  createProductController,
  deleteProductController,
  getAllProductsController,
  getProductByIdController,
  updateProductController
} from "../controllers/productController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// '/api/role .... /register

router.get('/all', protect('admin'), adminOnly, getAllProductsController)

router.post("/create", protect('admin'), adminOnly, createProductController );

router.delete("/delete/:id", protect('admin'), adminOnly, deleteProductController );

router.patch("/update/:id", protect('admin'), adminOnly, updateProductController );

router.get("/role/:id", protect('admin'), adminOnly,     getProductByIdController);


export default router;