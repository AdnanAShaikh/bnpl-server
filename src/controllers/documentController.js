import { bucket } from "../utils/firebase.js";
import prisma from "../config/prisma.js";

// POST /api/document/upload
export const documentUploadController = async (req, res) => {
  try {
    const file = req.file;

    if (!file) {
      return res.status(400).json({ message: "No file provided" });
    }

    const { documentType, entityType, entityId } = req.body;

    // Validate required fields
    if (!documentType || !entityType || !entityId) {
      return res.status(400).json({ message: "documentType, entityType, and entityId are required" });
    }

    if (!["buyer", "merchant"].includes(entityType)) {
      return res.status(400).json({ message: "entityType must be 'buyer' or 'merchant'" });
    }

    const id        = parseInt(entityId);
    const timestamp = Date.now();
    const ext       = file.originalname.split(".").pop();

    // e.g. documents/buyers/42/commercial_registration_1747123456789.pdf
    const filePath  = `documents/${entityType}s/${id}/${documentType}_${timestamp}.${ext}`;

    // Upload buffer to Firebase Storage
    const firebaseFile = bucket.file(filePath);

    await firebaseFile.save(file.buffer, {
      metadata: {
        contentType: file.mimetype,
      },
    });

    // Make the file publicly readable
    await firebaseFile.makePublic();

    // Construct the public URL
    const fileUrl = `https://storage.googleapis.com/${bucket.name}/${filePath}`;

    // Save Document record to DB
    const document = await prisma.document.create({
      data: {
        documentType,
        fileName: file.originalname,  // original name from user's device
        fileUrl,                       // public Firebase URL
        filePath,                      // Firebase path (for future deletes)
        ...(entityType === "buyer"
          ? { buyerId: id }
          : { merchantId: id }),
      },
    });

    return res.status(201).json({
      message: "Document uploaded successfully",
      document,
    });

  } catch (err) {
    console.error("Upload error:", err);
    return res.status(500).json({ message: err.message || "Upload failed" });
  }
}

// DELETE /api/document/:id
export const documentDeleteController = async (req, res) => {
  try {
    const id = parseInt(req.params.id);

    const document = await prisma.document.findUnique({ where: { id } });

    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    // Delete from Firebase Storage using the stored path
    if (document.filePath) {
      await bucket.file(document.filePath).delete();
    }

    // Delete from DB
    await prisma.document.delete({ where: { id } });

    return res.json({ message: "Document deleted successfully" });

  } catch (err) {
    console.error("Delete error:", err);
    return res.status(500).json({ message: err.message || "Delete failed" });
  }
}

