// prisma/seed.js
import prisma from "../src/config/prisma.js";
import bcrypt from "bcrypt";

const seed = async () => {
  // ── Create Super Admin role with all permissions ──
  const superAdminRole = await prisma.accessRole.upsert({
    where:  { roleName: "Super Admin" },
    update: { isProtected: true },  // ← now it updates existing record too
    create: {
      isProtected:  true,       // ← add   
      roleName:    "Super Admin",
      status:      "Active",
      permissions: {
        "user.create":    true,
        "user.view":      true,
        "user.edit":      true,
        "user.delete":    true,

        "roles.create":    true,
        "roles.view":      true,
        "roles.edit":      true,
        "roles.delete":    true,

        "products.create": true,
        "products.view":   true,
        "products.edit":   true,
        "products.delete": true,

        "buyer.create":   true,
        "buyer.view":     true,
        "buyer.edit":     true,
        "buyer.approve":  true,
        "buyer.reject":   true,
        "buyer.suspend":  true,

        "merchant.create":true,
        "merchant.view":  true,
        "merchant.edit":  true,
        "merchant.approve":  true,
        "merchant.reject":   true,
        "merchant.suspend":  true,
      },
    },
  });

  // ── Create Super Admin user ──
  const hashedPassword = await bcrypt.hash(
    process.env.SUPER_ADMIN_PASSWORD,
    10
  );

  await prisma.user.upsert({
    where: { email: process.env.SUPER_ADMIN_EMAIL },
    update: { isProtected: true },  // ← now it updates existing record too
    create: {
      email: process.env.SUPER_ADMIN_EMAIL,
      password:    hashedPassword,
      role:        "ADMIN",
      name:        "Super Admin",
      isDisabled:  false,
      accessRoleId: superAdminRole.id,
      isProtected: true,       // ← add
  
    },
  });

  console.log("Super Admin seeded successfully");
};

seed()
  .catch(console.error)
  .finally(() => prisma.$disconnect());