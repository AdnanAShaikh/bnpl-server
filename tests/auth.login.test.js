import { describe, it, expect } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { setupTestDb, ctx } from "./setup.js";

setupTestDb({ truncate: ["User", "OtpCode"] });

describe("POST /api/auth/login", () => {
  it("rejects a missing field with 400", async () => {
    const res = await request(ctx.app)
      .post("/api/auth/login")
      .send({ email: "someone@test.com", password: "pw" });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/required/i);
  });

  it("rejects an unknown email with 401", async () => {
    const res = await request(ctx.app)
      .post("/api/auth/login")
      .send({
        email: "ghost@test.com",
        password: "whatever",
        role: "ADMIN",
      });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Invalid email or password");
  });

  it("rejects correct password but wrong role with 403", async () => {
    await ctx.prisma.user.create({
      data: {
        email: "admin@test.com",
        password: await bcrypt.hash("correct-password", 10),
        role: "ADMIN",
      },
    });

    const res = await request(ctx.app)
      .post("/api/auth/login")
      .send({
        email: "admin@test.com",
        password: "correct-password",
        role: "BUYER",
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/invalid role/i);
  });

  it("issues an OTP in the DB on successful admin credentials", async () => {
    await ctx.prisma.user.create({
      data: {
        email: "admin@test.com",
        password: await bcrypt.hash("correct-password", 10),
        role: "ADMIN",
      },
    });

    const res = await request(ctx.app)
      .post("/api/auth/login")
      .send({
        email: "admin@test.com",
        password: "correct-password",
        role: "ADMIN",
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "OTP sent", step: "otp" });

    const otps = await ctx.prisma.otpCode.findMany({
      where: { email: "admin@test.com", used: false },
    });
    expect(otps).toHaveLength(1);
    expect(otps[0].code).toMatch(/^\d{6}$/);
  });
});
