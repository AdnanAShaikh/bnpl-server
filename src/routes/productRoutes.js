// routes/productRoutes.js
import express from "express";

import {
  getAllProductsController,
  getProductByIdController,
  createProductController,
  updateProductController,
  deleteProductController,
  getMyProductsController,
  getProductCategoriesController
} from "../controllers/productController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// /api/product/all

router.get("/all",           protect("any"), getAllProductsController);
router.get("/my",            protect("bnpl"), getMyProductsController);
router.get("/my",            protect("bnpl"), getMyProductsController);
router.post("/create",       protect("bnpl"), createProductController);
router.patch("/update/:id",  protect("bnpl"), updateProductController);
router.delete("/delete/:id", protect("bnpl"), deleteProductController);
router.get("/categories",    protect("bnpl"), getProductCategoriesController );

router.get("/:id",           protect("any"), getProductByIdController);


export default router;

