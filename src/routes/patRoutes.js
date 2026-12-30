// routes/patRoutes.js   mounted at /api/pat
import express from "express";

import {
  whoamiController,
  listMyPatsController,
  createPatController,
  revokePatController,
} from "../controllers/patController.js";
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

// Identity probe — GET, so the MCP server (PAT auth) can resolve the caller's role.
router.get("/whoami", protect("any"), whoamiController);

// Token management — minting/revoking are writes, so a (read-only) PAT cannot
// reach them; they require a real cookie session from the web apps.
router.get("/",     protect("any"), listMyPatsController);
router.post("/",    protect("any"), createPatController);
router.delete("/:id", protect("any"), revokePatController);

export default router;
