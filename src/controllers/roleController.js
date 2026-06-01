// controllers/rolesController.js
import prisma from "../config/prisma.js";

// ─── Create Role ──────────────────────────────────────────────────────────────
export const createRoleController = async (req, res) => {
  try {
    console.log("Create role body:", req.body);

    const { roleName, status, permissions } = req.body;

    // Check if role name already exists
    const existingRole = await prisma.accessRole.findUnique({
      where: { roleName },
    });

    if (existingRole) {
      return res.status(400).json({ message: "Role name already exists" });
    }

    const role = await prisma.accessRole.create({
      data: {
        roleName,
        status:      status      || "Active",
        permissions: permissions || {},
      },
    });

    res.status(201).json({
      message: "Role created successfully",
      role,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Update Role ──────────────────────────────────────────────────────────────
export const updateRoleController = async (req, res) => {
  try {
    console.log("Update role body:", req.body);

    const { id } = req.params;
    const { roleName, status, permissions } = req.body;

    // Check role exists
    const existingRole = await prisma.accessRole.findUnique({
      where: { id: Number(id) },
    });

    if (!existingRole) {
      return res.status(404).json({ message: "Role not found" });
    }

     if (existingRole.isProtected) {
      return res.status(403).json({ message: "This role is protected and cannot be modified." });
     }

    // If renaming, check new name isn't taken by another role
    if (roleName && roleName !== existingRole.roleName) {
      const nameConflict = await prisma.accessRole.findUnique({
        where: { roleName },
      });
      if (nameConflict) {
        return res.status(400).json({ message: "Role name already exists" });
      }
    }

    const role = await prisma.accessRole.update({
      where: { id: Number(id) },
      data: {
        ...(roleName    !== undefined && { roleName    }),
        ...(status      !== undefined && { status      }),
        ...(permissions !== undefined && { permissions }),
      },
    });

    res.status(200).json({
      message: "Role updated successfully",
      role,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Delete Role ──────────────────────────────────────────────────────────────
export const deleteRoleController = async (req, res) => {
  try {
    const { id } = req.params;

    const existingRole = await prisma.accessRole.findUnique({
      where: { id: Number(id) },
      include: { users: { select: { id: true } } },
    });

    if (!existingRole) {
      return res.status(404).json({ message: "Role not found" });
    }

      // ── Protected guard ──
    if (existingRole.isProtected) {
      return res.status(403).json({ message: "This role is protected and cannot be deleted." });
    }

    if (existingRole.users.length > 0) {
      return res.status(400).json({
        message: `Cannot delete role. ${existingRole.users.length} user(s) are still assigned to this role.`,
      });
    }

    await prisma.accessRole.delete({ where: { id: Number(id) } });

    // ← always return JSON
    return res.status(200).json({ message: "Role deleted successfully" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get All Roles ────────────────────────────────────────────────────────────
export const getAllRolesController = async (req, res) => {
  try {
    const roles = await prisma.accessRole.findMany({
      include: {
        _count: { select: { users: true } }, // how many users have this role
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      message: "Roles fetched successfully",
      count:   roles.length,
      roles,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── Get Single Role ──────────────────────────────────────────────────────────
export const getRoleByIdController = async (req, res) => {
  try {
    const { id } = req.params;

    const role = await prisma.accessRole.findUnique({
      where: { id: Number(id) },
      include: {
        users: {
          select: { id: true, email: true, name: true, role: true },
        },
      },
    });

    if (!role) {
      return res.status(404).json({ message: "Role not found" });
    }

    res.status(200).json({
      message: "Role fetched successfully",
      role,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};