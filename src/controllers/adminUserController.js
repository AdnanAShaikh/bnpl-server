import bcrypt from "bcrypt";

import prisma from "../config/prisma.js";

// ─── Fetch All Admin Users ────────────────────────────────────────────────────
export const getAllAdminUsersController = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        staffId: true,
        dateOfBirth:true,
        department: true,
        isDisabled: true,
        createdAt: true,
        updatedAt: true,
        accessRole: {
          select: { id: true, roleName: true, status: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      message: "Admin users fetched successfully",
      count: users.length,
      users,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Create Admin User ────────────────────────────────────────────────────────
export const createAdminUserController = async (req, res) => {
  try {
    console.log("Create admin user body:", req.body);

    const {
      email,
      password,
      name,
      staffId,
      dateOfBirth,
      department,
      accessRoleId,
    } = req.body;

    // Check if email already exists
    const existingEmail = await prisma.user.findUnique({
      where: { email },
    });
    if (existingEmail) {
      return res.status(400).json({ message: "Email already in use" });
    }

    // Check if staffId already exists (only if provided)
    if (staffId) {
      const existingStaffId = await prisma.user.findUnique({
        where: { staffId },
      });
      if (existingStaffId) {
        return res.status(400).json({ message: "Staff ID already in use" });
      }
    }

    // Validate accessRoleId exists (only if provided)
    if (accessRoleId) {
      const accessRole = await prisma.accessRole.findUnique({
        where: { id: Number(accessRoleId) },
      });
      if (!accessRole) {
        return res.status(404).json({ message: "Access role not found" });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        role: "ADMIN",
        name:        name        || null,
        staffId:     staffId     || null,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        department:  department  || null,
        accessRoleId: accessRoleId ? Number(accessRoleId) : null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        staffId: true,
        department: true,
        dateOfBirth: true,
        isDisabled: true,
        createdAt: true,
        accessRole: {
          select: { id: true, roleName: true },
        },
      },
    });

    res.status(201).json({
      message: "Admin user created successfully",
      user,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Update Admin User ────────────────────────────────────────────────────────
export const updateAdminUserController = async (req, res) => {
  try {
    console.log("Update admin user body:", req.body);

    const { id } = req.params;
    const {
      email,
      password,
      name,
      staffId,
      dateOfBirth,
      department,
      isDisabled,
      accessRoleId,
    } = req.body;

    // Check user exists and is an ADMIN
    const existingUser = await prisma.user.findUnique({
      where: { id: Number(id) },
    });
    if (!existingUser) {
      return res.status(404).json({ message: "User not found" });
    }
    if (existingUser.role !== "ADMIN") {
      return res.status(403).json({ message: "User is not an admin" });
    }

    if (existingUser.isProtected) {
      return res.status(403).json({ message: "This user is protected and cannot be modified." });
    }

    // If changing email, ensure it's not taken by another user
    if (email && email !== existingUser.email) {
      const emailConflict = await prisma.user.findUnique({
        where: { email },
      });
      if (emailConflict) {
        return res.status(400).json({ message: "Email already in use" });
      }
    }

    // If changing staffId, ensure it's not taken by another user
    if (staffId && staffId !== existingUser.staffId) {
      const staffIdConflict = await prisma.user.findUnique({
        where: { staffId },
      });
      if (staffIdConflict) {
        return res.status(400).json({ message: "Staff ID already in use" });
      }
    }

    // Validate accessRoleId exists (only if provided)
    if (accessRoleId) {
      const accessRole = await prisma.accessRole.findUnique({
        where: { id: Number(accessRoleId) },
      });
      if (!accessRole) {
        return res.status(404).json({ message: "Access role not found" });
      }
    }

    // Hash new password only if provided
    let hashedPassword;
    if (password) {
      hashedPassword = await bcrypt.hash(password, 10);
    }

    // Kill the user's existing sessions when their password is changed or
    // when they are being disabled, by bumping tokenVersion (invalidates all
    // outstanding access + refresh tokens for this user).
    const shouldBumpTokenVersion = Boolean(hashedPassword) || isDisabled === true;

    const user = await prisma.user.update({
      where: { id: Number(id) },
      data: {
        ...(email        !== undefined && { email }),
        ...(hashedPassword             && { password: hashedPassword }),
        ...(name         !== undefined && { name }),
        ...(staffId      !== undefined && { staffId }),
        ...(dateOfBirth  !== undefined && { dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null }),
        ...(department   !== undefined && { department }),
        ...(isDisabled   !== undefined && { isDisabled }),
        ...(accessRoleId !== undefined && { accessRoleId: accessRoleId ? Number(accessRoleId) : null }),
        ...(shouldBumpTokenVersion     && { tokenVersion: { increment: 1 } }),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        staffId: true,
        department: true,
        dateOfBirth: true,
        isDisabled: true,
        updatedAt: true,
        accessRole: {
          select: { id: true, roleName: true },
        },
      },
    });

    res.status(200).json({
      message: "Admin user updated successfully",
      user,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};