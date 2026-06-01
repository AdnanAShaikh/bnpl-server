import express from "express";

import {
  createRoleController,
  deleteRoleController,
  getAllRolesController,
  getRoleByIdController,
  updateRoleController
} from "../controllers/roleController.js";
import { adminOnly, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();
// '/api/role .... /register

router.get('/all', protect('admin'), adminOnly, getAllRolesController)

router.post("/create", protect('admin'), adminOnly, createRoleController );

router.delete("/delete/:id", protect('admin'), adminOnly, deleteRoleController );

router.patch("/update/:id", protect('admin'), adminOnly, updateRoleController );

router.get("/role/:id", protect('admin'), adminOnly,  getRoleByIdController);


export default router;