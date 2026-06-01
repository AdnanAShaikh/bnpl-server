// controllers/productController.js
import prisma from "../config/prisma.js";

// ─── Get All Products ─────────────────────────────────────────────────────────
export const getAllProductsController = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: { id: "desc" },
    });

    res.status(200).json({
      message: "Products fetched successfully",
      count:   products.length,
      products,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get Single Product ───────────────────────────────────────────────────────
export const getProductByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    const product = await prisma.product.findUnique({
      where: { id: Number(id) },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.status(200).json({
      message: "Product fetched successfully",
      product,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Create Product ───────────────────────────────────────────────────────────
export const createProductController = async (req, res) => {
  try {
    console.log("Create product body:", req.body);

    const {
      productName,
      status,
      termType,
      termValue,
      minimumAmount,
      maximumAmount,
      termDescription,
      arabicDescription,
      additionalNotes,
      currency,
    } = req.body;

    // ── Required field guards ──
    if (!productName) {
      return res.status(400).json({ message: "Product name is required" });
    }
    if (termValue === undefined || termValue === null) {
      return res.status(400).json({ message: "Term value is required" });
    }
    if (minimumAmount === undefined || minimumAmount === null) {
      return res.status(400).json({ message: "Minimum amount is required" });
    }
    if (maximumAmount === undefined || maximumAmount === null) {
      return res.status(400).json({ message: "Maximum amount is required" });
    }

    // ── Business logic guards ──
    if (minimumAmount >= maximumAmount) {
      return res.status(400).json({ message: "Minimum amount must be less than maximum amount" });
    }

    // ── Check duplicate product name ──
    const existingProduct = await prisma.product.findFirst({
      where: { productName },
    });
    if (existingProduct) {
      return res.status(400).json({ message: "Product name already exists" });
    }

    const product = await prisma.product.create({
      data: {
        productName,
        status:            status            || "Active",
        termType:          termType          || "Monthly",
        termValue:         Number(termValue),
        minimumAmount:     Number(minimumAmount),
        maximumAmount:     Number(maximumAmount),
        termDescription:   termDescription   || null,
        arabicDescription: arabicDescription || null,
        additionalNotes:   additionalNotes   || null,
        currency:          currency          || "SAR",
      },
    });

    res.status(201).json({
      message: "Product created successfully",
      product,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Update Product ───────────────────────────────────────────────────────────
export const updateProductController = async (req, res) => {
  try {
    console.log("Update product body:", req.body);

    const { id } = req.params;
    const {
      productName,
      status,
      termType,
      termValue,
      minimumAmount,
      maximumAmount,
      termDescription,
      arabicDescription,
      additionalNotes,
      currency,
    } = req.body;

    // ── Check product exists ──
    const existingProduct = await prisma.product.findUnique({
      where: { id: Number(id) },
    });
    if (!existingProduct) {
      return res.status(404).json({ message: "Product not found" });
    }

    // ── If renaming, check new name isn't taken by another product ──
    if (productName && productName !== existingProduct.productName) {
      const nameConflict = await prisma.product.findFirst({
        where: { productName },
      });
      if (nameConflict) {
        return res.status(400).json({ message: "Product name already exists" });
      }
    }

    // ── Business logic guard (use incoming or fall back to existing values) ──
    const resolvedMin = minimumAmount !== undefined ? Number(minimumAmount) : existingProduct.minimumAmount;
    const resolvedMax = maximumAmount !== undefined ? Number(maximumAmount) : existingProduct.maximumAmount;
    if (resolvedMin >= resolvedMax) {
      return res.status(400).json({ message: "Minimum amount must be less than maximum amount" });
    }

    const product = await prisma.product.update({
      where: { id: Number(id) },
      data: {
        ...(productName        !== undefined && { productName                        }),
        ...(status             !== undefined && { status                             }),
        ...(termType           !== undefined && { termType                           }),
        ...(termValue          !== undefined && { termValue:      Number(termValue)  }),
        ...(minimumAmount      !== undefined && { minimumAmount:  Number(minimumAmount) }),
        ...(maximumAmount      !== undefined && { maximumAmount:  Number(maximumAmount) }),
        ...(termDescription    !== undefined && { termDescription:   termDescription   || null }),
        ...(arabicDescription  !== undefined && { arabicDescription: arabicDescription || null }),
        ...(additionalNotes    !== undefined && { additionalNotes:   additionalNotes   || null }),
        ...(currency           !== undefined && { currency                            }),
      },
    });

    res.status(200).json({
      message: "Product updated successfully",
      product,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Delete Product ───────────────────────────────────────────────────────────
export const deleteProductController = async (req, res) => {
  try {
    const { id } = req.params;

    const existingProduct = await prisma.product.findUnique({
      where: { id: Number(id) },
    });
    if (!existingProduct) {
      return res.status(404).json({ message: "Product not found" });
    }

    await prisma.product.delete({ where: { id: Number(id) } });

    return res.status(200).json({ message: "Product deleted successfully" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};