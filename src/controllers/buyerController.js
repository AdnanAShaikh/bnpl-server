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
    const { status, companyData, attorneyData } = req.body;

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
