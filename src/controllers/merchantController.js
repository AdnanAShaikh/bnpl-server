import bcrypt from "bcrypt";

import prisma from "../config/prisma.js";


// ─── Get All Merchants ────────────────────────────────────────────────────────
export const fetchAllMerchantController = async (req, res) => {
  try {
    const merchants = await prisma.merchant.findMany({
      include: {
        user: {
          select: {
            id:         true,
            name:       true,
            email:      true,
            role:       true,
            isDisabled: true,
            createdAt:  true,
          },
        },
        companyDetails:  true,
        powerOfAttorney: true,
        documents:       true,
        gnplConfig:      true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json({
      message:   "Merchants fetched successfully",
      count:     merchants.length,
      merchants,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const getMerchantByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    const merchant = await prisma.merchant.findUnique({
      where: { id: Number(id) },
      include: {
        user: { select: { name: true, email: true } },
        companyDetails: true,
        powerOfAttorney: true,
        gnplConfig: true,
        documents: true,
        products: {
          orderBy: { createdAt: "desc" },
        },
        orders: {
          orderBy: { createdAt: "desc" },
          include: {
            product: { select: { id: true, name: true, category: true, currency: true } },
            buyer: { select: { companyDetails: { select: { companyName: true } } } },
          },
        },
      },
    });

    if (!merchant) {
      return res.status(404).json({ message: "Merchant not found" });
    }

    res.status(200).json({ message: "Merchant fetched successfully", merchant });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const registerMerchantController = async (req, res) => {
  try {
    console.log("Merchant register body:", req.body);

    const { profileData, companyData, attorneyData, gnplData } = req.body;

    // Check existing user
    const existingUser = await prisma.user.findUnique({
      where: { email: profileData.email },
    });

    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(profileData.password, 10);

    const user = await prisma.user.create({
      data: {
        email:    profileData.email,
        password: hashedPassword,
        name:     profileData.name,
        role:     "MERCHANT",
        merchant: {
          create: {
            status: "PENDING_APPROVAL",
            companyDetails: {
              create: {
                companyType:            companyData.companyType,
                companyName:            companyData.companyName,
                companyPresence:        companyData.companyPresence,
                ecommerceUrl:           companyData.ecommerceUrl           || null,
                corporateTelephone:     companyData.corporateTelephone,
                companyRegistrationNo:  companyData.companyRegistrationNo,
                annualTurnover:         companyData.annualTurnover
                  ? parseFloat(companyData.annualTurnover)
                  : null,
                numberOfEmployees:      companyData.numberOfEmployees
                  ? parseInt(companyData.numberOfEmployees)
                  : null,
                operationLicenseNo:     companyData.operationLicenseNo     || null,
                operationLicenseExpiry: companyData.operationLicenseExpiry
                  ? new Date(companyData.operationLicenseExpiry)
                  : null,
                sagiaNumber:            companyData.sagiaNumber            || null,
              },
            },
            powerOfAttorney: {
              create: {
                title:           attorneyData.title,
                firstName:       attorneyData.firstName,
                lastName:        attorneyData.lastName,
                nationality:     attorneyData.nationality,
                mobileNumber:    attorneyData.mobileNumber,
                dateOfBirth:     attorneyData.dateOfBirth
                  ? new Date(attorneyData.dateOfBirth)
                  : null,
                placeOfBirth:    attorneyData.placeOfBirth,
                homeAddress:     attorneyData.homeAddress,
                city:            attorneyData.city,
                district:        attorneyData.district,
                postalCode:      attorneyData.postalCode,
                nationalIdNumber:attorneyData.nationalIdNumber,
              },
            },
            gnplConfig: {
              create: {
                invoicingEmail:  gnplData.invoicingEmail,
                invoicingMobile: gnplData.invoicingMobile,
                payoutPlan:      gnplData.payoutPlan,
              },
            },
          },
        },
      },
      include: {
        merchant: {
          include: {
            companyDetails:  true,
            powerOfAttorney: true,
            gnplConfig:      true,   // ← merchant has this, buyer doesn't
          },
        },
      },
    });

    res.status(201).json({
      message: "Merchant registered successfully",
      user: {
        id:         user.id,
        email:      user.email,
        role:       user.role,
        isDisabled: user.isDisabled,
        merchant:   user.merchant,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const createMerchantController = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        role: "MERCHANT",
        merchant: {
          create: {
            status: "DRAFT",
            companyDetails: {
              create: {
                // required String fields — empty strings as placeholders
                companyName:           "",
                companyType:           "",
                companyRegistrationNo: "",
                corporateTelephone:    "",
                // merchant-only required fields
                companyPresence:       "",
                // merchant-only optional numerics — null until filled
                annualTurnover:        null,
                numberOfEmployees:     null,
              },
            },
            powerOfAttorney: {
              create: {
                // required String fields — empty strings as placeholders
                title:           "",
                firstName:       "",
                lastName:        "",
                mobileNumber:    "",
                homeAddress:     "",
                city:            "",
                district:        "",
                postalCode:      "",
                nationalIdNumber:"",
                // merchant-only required fields — null until filled
                nationality:     null,
                dateOfBirth:     null,
                placeOfBirth:    null,
              },
            },
            gnplConfig: {
              create: {
                // required String fields — empty strings as placeholders
                invoicingEmail:  "",
                invoicingMobile: "",
                payoutPlan:      "",
              },
            },
          },
        },
      },
      include: {
        merchant: {
          include: {
            companyDetails:  true,
            powerOfAttorney: true,
            gnplConfig:      true,
            documents:       true,
          },
        },
      },
    });

    res.status(201).json({
      message: "Merchant created successfully",
      user: {
        id:         user.id,
        email:      user.email,
        name:       user.name,
        role:       user.role,
        isDisabled: user.isDisabled,
        createdAt:  user.createdAt,
        merchant:   user.merchant,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// controllers/merchantController.js
export const updateMerchantController = async (req, res) => {
  try {
    console.log("Update merchant body:", req.body);

    const { id } = req.params;
    const { status, name, isDisabled, companyData, attorneyData, gnplData } = req.body;

    // Check merchant exists
    const existingMerchant = await prisma.merchant.findUnique({
      where: { id: Number(id) },
      include: { companyDetails: true, powerOfAttorney: true, gnplConfig: true },
    });

    if (!existingMerchant) {
      return res.status(404).json({ message: "Merchant not found" });
    }

    // Update merchant + all nested relations in one transaction
    const merchant = await prisma.merchant.update({
      where: { id: Number(id) },
      data: {
        // ── Merchant status ──
        ...(status && { status }),

        // ── User fields (name, isDisabled) ──
        user: {
          update: {
            ...(name !== undefined      && { name }),
            ...(isDisabled !== undefined && { isDisabled }),
          },
        },

        // ── Company Details ──
        ...(companyData && {
          companyDetails: {
            update: {
              companyType:            companyData.companyType,
              companyName:            companyData.companyName,
              companyPresence:        companyData.companyPresence,
              ecommerceUrl:           companyData.ecommerceUrl            || null,
              corporateTelephone:     companyData.corporateTelephone,
              companyRegistrationNo:  companyData.companyRegistrationNo,
              annualTurnover:         companyData.annualTurnover
                ? parseFloat(companyData.annualTurnover)
                : null,
              numberOfEmployees:      companyData.numberOfEmployees
                ? parseInt(companyData.numberOfEmployees)
                : null,
              operationLicenseNo:     companyData.operationLicenseNo      || null,
              operationLicenseExpiry: companyData.operationLicenseExpiry
                ? new Date(companyData.operationLicenseExpiry)
                : null,
              sagiaNumber:            companyData.sagiaNumber             || null,
            },
          },
        }),

        // ── Power of Attorney ──
        ...(attorneyData && {
          powerOfAttorney: {
            update: {
              title:           attorneyData.title,
              firstName:       attorneyData.firstName,
              lastName:        attorneyData.lastName,
              nationality:     attorneyData.nationality,
              mobileNumber:    attorneyData.mobileNumber,
              dateOfBirth:     attorneyData.dateOfBirth
                ? new Date(attorneyData.dateOfBirth)
                : null,
              placeOfBirth:    attorneyData.placeOfBirth,
              homeAddress:     attorneyData.homeAddress,
              city:            attorneyData.city,
              district:        attorneyData.district,
              postalCode:      attorneyData.postalCode,
              nationalIdNumber:attorneyData.nationalIdNumber,
            },
          },
        }),

        // ── GNPL Config ──
        ...(gnplData && {
          gnplConfig: {
            update: {
              invoicingEmail:  gnplData.invoicingEmail,
              invoicingMobile: gnplData.invoicingMobile,
              payoutPlan:      gnplData.payoutPlan,
            },
          },
        }),
      },
      include: {
        user: {
          select: {
            id:         true,
            email:      true,
            role:       true,
            name:       true,
            isDisabled: true,
            createdAt:  true,
          },
        },
        companyDetails:  true,
        powerOfAttorney: true,
        gnplConfig:      true,
        documents:       true,
      },
    });

    res.status(200).json({
      message: "Merchant updated successfully",
      merchant,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get Marketplace Merchants (buyer discovery) ──────────────────────────────
export const getMarketplaceMerchantsController = async (req, res) => {
  try {
    const merchants = await prisma.merchant.findMany({
      where: {
        status: "APPROVED",                       // only transactable merchants
        products: { some: { status: "Active" } }, // and only those with a live catalogue
      },
      select: {
        user: {
          select: { name: true },   // ← merchant's personal name lives here
        },
        id:     true,
        status: true,
        companyDetails: {
          select: {
            companyName:     true,
            companyPresence: true,   // storefront-facing, merchant-only field
            ecommerceUrl:    true,   // storefront-facing
          },
        },
        _count: {
          select: {
            products: { where: { status: "Active" } },  // "24 products" on the card
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      message:   "Marketplace merchants fetched successfully",
      count:     merchants.length,
      merchants,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get Merchant's Products (buyer viewing one merchant's catalogue) ─────────
export const getMarketplaceMerchantProductsController = async (req, res) => {
  try {
    const { id } = req.params;

    // confirm the merchant is actually approved & discoverable
    const merchant = await prisma.merchant.findFirst({
      where: { id: Number(id), status: "APPROVED" },
      select: {
        id: true,
        user: { select: { email: true } },   // ← add
        companyDetails: {
          select: {
            companyName:     true,
            companyPresence: true,
            ecommerceUrl:    true,
            companyType:     true,   // ← add (basic detail)
            corporateTelephone: true, // ← add (basic detail)
          },
        },
      },
    });

    if (!merchant) {
      return res.status(404).json({ message: "Merchant not found or not available" });
    }

    // only that merchant's live products
    const products = await prisma.product.findMany({
      where: { merchantId: Number(id), status: "Active" },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      message:  "Merchant products fetched successfully",
      merchant,
      count:    products.length,
      products,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};