import { beforeAll, beforeEach, inject, afterAll } from "vitest";

export const ctx = { app: null, prisma: null };

const TEST_ENV = {
  ADMIN_ACCESS_SECRET: "test-admin-access",
  ADMIN_REFRESH_SECRET: "test-admin-refresh",
  BNPL_ACCESS_SECRET: "test-bnpl-access",
  BNPL_REFRESH_SECRET: "test-bnpl-refresh",
  RESEND_API_KEY: "test-resend",
  EMAIL_USER: "noreply@test.local",
};

export function setupTestDb({ truncate = [] } = {}) {
  beforeAll(async () => {
    Object.assign(process.env, TEST_ENV, {
      DATABASE_URL: inject("DATABASE_URL"),
    });

    ({ default: ctx.app } = await import("../src/app.js"));
    ({ default: ctx.prisma } = await import("../src/config/prisma.js"));
  });

  beforeEach(async () => {
    for (const table of truncate) {
      await ctx.prisma.$executeRawUnsafe(
        `TRUNCATE TABLE "${table}" RESTART IDENTITY CASCADE`
      );
    }
  });
}

afterAll(async () => {
  await ctx.prisma.$disconnect();
});