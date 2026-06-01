import express from "express";

import {
  createAdminUserController,
  getAllAdminUsersController,
  updateAdminUserController,
} from "../controllers/adminUserController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// '/api/admin .... /register

router.get('/all', protect('admin'), adminOnly, getAllAdminUsersController)

router.post("/create", protect('admin'), adminOnly, createAdminUserController );

router.patch("/update/:id", protect('admin'), adminOnly, updateAdminUserController );



export default router;