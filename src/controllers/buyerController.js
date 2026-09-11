import bcrypt from "bcrypt";
import prisma from "../config/prisma.js";

export const getAllBuyers = async (req, res) => {
  try {
    const buyers = await prisma.buyer.findMany({
      include: {
        user: {
          select: {
            id:         true,
            email:      true,
            role:       true,
            isDisabled: true,
            createdAt:  true,
            name: true
          },
        },
        companyDetails:  true,
        powerOfAttorney: true,
        documents:       true,
        eligiblePlans:   { select: 
                            { id: true, 
                              planName: true, 
                              termValue: true, 
                              termType: true, 
                              profitRate: true 
                            }, 
                          }, 

      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json({
      message: "Buyers fetched successfully",
      count:   buyers.length,
      buyers,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const getBuyerByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    const buyer = await prisma.buyer.findUnique({
      where: { id: Number(id) },
      include: {
        user: { select: { name: true, email: true } },
        companyDetails: true,
        powerOfAttorney: true,
        documents: true,
        eligiblePlans: true,
        orders: {
          orderBy: { createdAt: "desc" },
          include: {
            product: { select: { id: true, name: true, category: true, currency: true } },
            merchant: { select: { companyDetails: { select: { companyName: true } } } },
          },
        },
      },
    });

    if (!buyer) {
      return res.status(404).json({ message: "Buyer not found" });
    }

    res.status(200).json({ message: "Buyer fetched successfully", buyer });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const getMyBuyerProfileController = async (req, res) => {
  try {
    const buyerId = req.user.buyer?.id;

    if (!buyerId) {
      return res.status(403).json({ message: "Not a buyer account" });
    }

    const buyer = await prisma.buyer.findUnique({
      where: { id: buyerId },
      include: {
        user: {
          select: { id: true, email: true, name: true, role: true },
        },
        companyDetails:  true,
        powerOfAttorney: true,
        eligiblePlans: {
          select: {
            id: true,
            planName: true,
            termType: true,
            termValue: true,
            profitRate: true,
            currency: true,
            minimumAmount: true,
            maximumAmount: true,
          },
        },
      },
    });

    if (!buyer) {
      return res.status(404).json({ message: "Buyer not found" });
    }

    res.status(200).json({
      message: "Buyer profile fetched successfully",
      buyer,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};


export const buyerRegisterController = async (req, res) => {
  try {
    console.log("Buyer register body:", req.body);

    const { profileData, companyData, attorneyData } = req.body; // match frontend keys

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
        name: profileData.name,
        role:     "BUYER",
        buyer: {
          create: {
            status: "PENDING_APPROVAL",
            companyDetails: {
              create: {
                companyName:            companyData.companyName,
                companyType:            companyData.companyType,
                companyRegistrationNo:  companyData.companyRegistrationNo,
                corporateTelephone:     companyData.corporateTelephone,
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
                mobileNumber:    attorneyData.mobileNumber,
                homeAddress:     attorneyData.homeAddress,
                city:            attorneyData.city,
                district:        attorneyData.district,
                postalCode:      attorneyData.postalCode,
                nationalIdNumber:attorneyData.nationalIdNumber,
              },
            },
          },
        },
      },
      include: {
        buyer: {
          include: {
            companyDetails:  true,
            powerOfAttorney: true,
          },
        },
      },
    });

    res.status(201).json({
      message: "Buyer registered successfully",
      user: {
        id:         user.id,
        email:      user.email,
        role:       user.role,
        isDisabled: user.isDisabled,
        buyer:      user.buyer,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const createBuyerController = async (req, res) => {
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
        role: "BUYER",
        buyer: {
          create: {
            status: "DRAFT",
            companyDetails: {
              create: {
                // minimum required fields — filled later via update
                companyName:           "",
                companyType:           "",
                companyRegistrationNo: "",
                corporateTelephone:    "",
              },
            },
            powerOfAttorney: {
              create: {
                // minimum required fields — filled later via update
                title:           "",
                firstName:       "",
                lastName:        "",
                mobileNumber:    "",
                homeAddress:     "",
                city:            "",
                district:        "",
                postalCode:      "",
                nationalIdNumber:"",
              },
            },
          },
        },
      },
      include: {
        buyer: {
          include: {
            companyDetails:  true,
            powerOfAttorney: true,
            documents:       true,
          },
        },
      },
    });

    res.status(201).json({
      message: "Buyer created successfully",
      user: {
        id:         user.id,
        email:      user.email,
        name:       user.name,
        role:       user.role,
        isDisabled: user.isDisabled,
        createdAt:  user.createdAt,
        buyer:      user.buyer,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// controllers/buyerController.js
export const updateBuyerController = async (req, res) => {
  try {
    console.log("Update buyer body:", req.body);

    const { id } = req.params;
    const { status, companyData, attorneyData, eligiblePlanIds } = req.body;

    // Check buyer exists
    const existingBuyer = await prisma.buyer.findUnique({
      where: { id: Number(id) },
      include: { companyDetails: true, powerOfAttorney: true },
    });

    if (!existingBuyer) {
      return res.status(404).json({ message: "Buyer not found" });
    }

    // Update buyer + nested relations in one transaction
    const buyer = await prisma.buyer.update({
      where: { id: Number(id) },
      data: {
        ...(status && { status }),
        ...(companyData && {
          companyDetails: {
            update: {
              companyName:            companyData.companyName,
              companyType:            companyData.companyType,
              companyRegistrationNo:  companyData.companyRegistrationNo,
              corporateTelephone:     companyData.corporateTelephone,
              operationLicenseNo:     companyData.operationLicenseNo     || null,
              operationLicenseExpiry: companyData.operationLicenseExpiry
                ? new Date(companyData.operationLicenseExpiry)
                : null,
              sagiaNumber:            companyData.sagiaNumber            || null,
            },
          },
        }),
        ...(attorneyData && {
          powerOfAttorney: {
            update: {
              title:           attorneyData.title,
              firstName:       attorneyData.firstName,
              lastName:        attorneyData.lastName,
              mobileNumber:    attorneyData.mobileNumber,
              homeAddress:     attorneyData.homeAddress,
              city:            attorneyData.city,
              district:        attorneyData.district,
              postalCode:      attorneyData.postalCode,
              nationalIdNumber:attorneyData.nationalIdNumber,
            },
          },
        }),

        ...(eligiblePlanIds !== undefined && {
          eligiblePlans: {
            set: eligiblePlanIds.map((planId) => ({ id: Number(planId) })),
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
        documents:       true,
        eligiblePlans:   true,  

      },
    });

    res.status(200).json({
      message: "Buyer updated successfully",
      buyer,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// merchant portal — buyers this merchant has dealt with
export const getMyBuyersController = async (req, res) => {
  try {
    const merchantId = req.user.merchant?.id;
    if (!merchantId) {
      return res.status(403).json({ message: "Merchant account not found" });
    }

    // distinct buyers who appear on this merchant's orders
    const orders = await prisma.order.findMany({
      where:   { merchantId },
      distinct: ["buyerId"],
      select: {
        buyer: {
          select: {
            id: true,
            status: true,
            companyDetails: { select: { companyName: true } },
          },
        },
      },
    });

    const buyers = orders.map((o) => o.buyer).filter(Boolean);

    res.status(200).json({
      message: "Buyers fetched successfully",
      count:   buyers.length,
      buyers,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};