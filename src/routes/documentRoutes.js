import express from "express";
import multer from "multer";

import {
  documentUploadController,
  documentDeleteController
} from "../controllers/documentController.js";

const router = express.Router();
// 'api/document/upload

// Keep file in memory as a Buffer — never touches disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (_req, file, cb) => {
    const allowed = ["application/pdf", "image/jpeg", "image/png"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, JPG, and PNG files are allowed"));
    }
  },
});

router.post("/upload",  upload.single("file"), documentUploadController);

router.delete("/delete/:id", documentDeleteController);

export default router;