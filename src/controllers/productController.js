// controllers/productController.js
import prisma from "../config/prisma.js";
import { Prisma } from "@prisma/client";
const D = (v) => new Prisma.Decimal(v ?? 0);

// ─── Get All Products ─────────────────────────────────────────────────────────
export const getAllProductsController = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: { id: "desc" },
      include: {
        merchant: {
          include: {
            companyDetails: { select: { companyName: true } },
          },
        },
      },
    });

    res.status(200).json({
      message:  "Products fetched successfully",
      count:    products.length,
      products,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get My Products (merchant portal) ────────────────────────────────────────
export const getMyProductsController = async (req, res) => {
  try {
    const merchantId = req.user.merchant?.id;
    if (!merchantId) {
      return res.status(403).json({ message: "Merchant account not found" });
    }

    const products = await prisma.product.findMany({
      where: { merchantId: merchantId },
      orderBy: { id: "desc" },
      include: {
        merchant: {
          include: {
            companyDetails: { select: { companyName: true } },
          },
        },
      },
    });

    res.status(200).json({
      message:  "Products fetched successfully",
      count:    products.length,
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
      include: {
        merchant: {
          include: {
            user: { select: { email: true, name: true } },
            companyDetails:  true,
            powerOfAttorney: true,

          },
        },
      },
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
    const {
      name,
      description,
      category,
      price,
      currency,
      images,
      minOrder,
      unit,
      inStock,
      sku,
      status,
      merchantId,
    } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Product name is required" });
    }
    if (!category) {
      return res.status(400).json({ message: "Category is required" });
    }
    if (price === undefined || price === null) {
      return res.status(400).json({ message: "Price is required" });
    }
    if (!merchantId) {
      return res.status(400).json({ message: "Merchant ID is required" });
    }

    // Verify merchant exists
    const merchant = await prisma.merchant.findUnique({
      where: { id: Number(merchantId) },
    });
    if (!merchant) {
      return res.status(404).json({ message: "Merchant not found" });
    }

    // Check unique SKU if provided
    if (sku) {
      const skuConflict = await prisma.product.findUnique({ where: { sku } });
      if (skuConflict) {
        return res.status(400).json({ message: "SKU already exists" });
      }
    }

    const product = await prisma.product.create({
      data: {
        name,
        description:  description || null,
        category,
        price:        D(price),
        currency:     currency   || "SAR",
        images:       images     || [],
        minOrder:     minOrder   ? Number(minOrder) : 1,
        unit:         unit       || "unit",
        inStock:      inStock    !== undefined ? inStock : true,
        sku:          sku        || null,
        status:       status     || "Active",
        merchantId:   Number(merchantId),
      },
      include: {
        merchant: {
          include: {
            companyDetails: { select: { companyName: true } },
          },
        },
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
    const { id } = req.params;
    const {
      name,
      description,
      category,
      price,
      currency,
      images,
      minOrder,
      unit,
      inStock,
      sku,
      status,
      merchantId,
    } = req.body;

    const existing = await prisma.product.findUnique({
      where: { id: Number(id) },
    });
    if (!existing) {
      return res.status(404).json({ message: "Product not found" });
    }

    // Check unique SKU if changed
    if (sku && sku !== existing.sku) {
      const skuConflict = await prisma.product.findUnique({ where: { sku } });
      if (skuConflict) {
        return res.status(400).json({ message: "SKU already exists" });
      }
    }

    // Verify merchant if changed
    if (merchantId !== undefined && Number(merchantId) !== existing.merchantId) {
        const merchant = await prisma.merchant.findUnique({
        where: { id: Number(merchantId) },
      });
      if (!merchant) {
        return res.status(404).json({ message: "Merchant not found" });
      }
    }

    const product = await prisma.product.update({
      where: { id: Number(id) },
      data: {
        ...(name        !== undefined && { name                            }),
        ...(description !== undefined && { description: description || null }),
        ...(category    !== undefined && { category                        }),
        ...(price       !== undefined && { price:      D(price)       }),
        ...(currency    !== undefined && { currency                        }),
        ...(images      !== undefined && { images                          }),
        ...(minOrder    !== undefined && { minOrder:   Number(minOrder)    }),
        ...(unit        !== undefined && { unit                            }),
        ...(inStock     !== undefined && { inStock                         }),
        ...(sku         !== undefined && { sku:        sku || null         }),
        ...(status      !== undefined && { status                          }),
        ...(merchantId  !== undefined && { merchantId: Number(merchantId) }),
      },
      include: {
        merchant: {
          include: {
            companyDetails: { select: { companyName: true } },
          },
        },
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

    const existing = await prisma.product.findUnique({
      where: { id: Number(id) },
    });
    if (!existing) {
      return res.status(404).json({ message: "Product not found" });
    }

    const orderCount = await prisma.order.count({ where: { productId: Number(id) } });
    
    if (orderCount > 0) {
      return res.status(400).json({
        message: "Cannot delete a product with existing orders. Set it to Inactive instead.",
      });
    }

    await prisma.product.delete({ where: { id: Number(id) } });

    return res.status(200).json({ message: "Product deleted successfully" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get Distinct Categories ──────────────────────────────────────────────────
export const getProductCategoriesController = async (req, res) => {
  try {
    const rows = await prisma.product.findMany({
      distinct: ["category"],
      select:   { category: true },
      orderBy:  { category: "asc" },
    });

    // flatten to a clean string[] and drop any empty/null values
    const categories = rows
      .map((r) => r.category)
      .filter((c) => c && c.trim().length > 0);

    res.status(200).json({
      message: "Categories fetched successfully",
      count:   categories.length,
      categories,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};