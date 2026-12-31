import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import {
  generateAdminAccessToken,
  generateAdminRefreshToken,
  generateBnplAccessToken,
  generateBnplRefreshToken,
} from "../utils/generateRefreshAndAccessToken.js";

import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);


// ─── Cookie / token lifetimes ─────────────────────────────────────────────────
const ACCESS_TTL_MS  = 15 * 60 * 1000;            // 15 minutes
const REFRESH_TTL_MS  = 7 * 24 * 60 * 60 * 1000; // 7 days

const accessCookieOpts  = { httpOnly: true, secure: true, sameSite: "none", path: "/", maxAge: ACCESS_TTL_MS };
const refreshCookieOpts = { httpOnly: true, secure: true, sameSite: "none", path: "/", maxAge: REFRESH_TTL_MS };
const clearCookieOpts   = { httpOnly: true, secure: true, sameSite: "none", path: "/" };

// Create a fresh refresh-session row and return its id (used as the token jti).
const createRefreshSession = (userId, realm) =>
  prisma.refreshSession.create({
    data: { userId, realm, expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
  });

const issueSession = async (res, user) => {
  const realm = user.role === "ADMIN" ? "admin" : "bnpl";

  // Each login starts its own rotation chain, tracked by this session row.
  const session = await createRefreshSession(user.id, realm);

  if (user.role === "ADMIN") {
    res.cookie("admin_token", generateAdminAccessToken(user), accessCookieOpts);
    res.cookie("admin_refresh_token", generateAdminRefreshToken(user, session.id), refreshCookieOpts);
  } else {
    res.cookie("bnpl_token", generateBnplAccessToken(user), accessCookieOpts);
    res.cookie("bnpl_refresh_token", generateBnplRefreshToken(user, session.id), refreshCookieOpts);
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      accessRole: user.accessRole ?? null,
      staffId: user.staffId ?? null,
      department: user.department ?? null,
      isDisabled: user.isDisabled,
    },
  };
};

export const loginController = async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password || !role) {
      return res.status(400).json({ message: "Email, password, and role are required" });
    }

    // ── Find user by email ──
    const user = await prisma.user.findUnique({
      where: { email },
        include: {
          buyer:    true,
          merchant: true,
        },
    });

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // ── Password check FIRST ──
    // Verify credentials before any account-state check, so we never reveal
    // whether an account exists / is disabled / is unapproved to someone who
    // cannot authenticate (prevents account enumeration).
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // ── Role check ──
    if (user.role !== role) {
      return res.status(403).json({ message: "Access denied. Invalid role for this account." });
    }

    // ── Disabled check ──
    if (user.isDisabled) {
      return res.status(403).json({ message: "Your account has been disabled. Please contact support." });
    }

    // ── Approval check — only applies to buyers and merchants ──
    if (user.role === "BUYER" && user?.buyer?.status !== "APPROVED") {
      return res.status(403).json({ message: "Your account is not yet approved. Please contact support." });
    }

    if (user.role === "MERCHANT" && user?.merchant?.status !== "APPROVED") {
      return res.status(403).json({ message: "Your account is not yet approved. Please contact support." });
    }

    // ── Invalidate old OTPs ──
    await prisma.otpCode.updateMany({
      where: { email, used: false },
      data:  { used: true },
    });

    // ── Generate and store new OTP ──
    const otp       = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await prisma.otpCode.create({ data: { email, code: otp, expiresAt } });



    await resend.emails.send({
      from: `"RUFAAD" <${process.env.EMAIL_USER}>`,
      to:      email,
      subject: "Your login code",
        html:    `
        <p>Hi ${user.name ?? ""},</p>
        <p>Your login verification code is:</p>
        <h2 style="letter-spacing: 8px;">${otp}</h2>
        <p>This code expires in <strong>10 minutes</strong>.</p>
        <p>If you didn't request this, please ignore this email.</p>
      `,
    });

    // ── Send OTP email ──
    // await transporter.sendMail({
    //   from:    `"RUFAAD" <${process.env.EMAIL_USER}>`,
    //   to:      email,
    //   subject: "Your login code",
    //   html:    `
    //     <p>Hi ${user.name ?? ""},</p>
    //     <p>Your login verification code is:</p>
    //     <h2 style="letter-spacing: 8px;">${otp}</h2>
    //     <p>This code expires in <strong>10 minutes</strong>.</p>
    //     <p>If you didn't request this, please ignore this email.</p>
    //   `,
    // });

    return res.json({ message: "OTP sent", step: "otp" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const verifyOtpForLoginController = async (req, res) => {
  try {
    const { email, code, role } = req.body;

    if (!email || !code || !role) {
      return res.status(400).json({ message: "Email, OTP code, and role are required" });
    }

    // Master OTP is a dev-only convenience and must never work in production.
    const isMasterOtp =
      process.env.NODE_ENV !== "production" &&
      code === (process.env.MASTER_OTP ?? "000000");

    if (!isMasterOtp) {
      const record = await prisma.otpCode.findFirst({
        where: {
          email,
          code,
          used:      false,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!record) {
        return res.status(400).json({ message: "Invalid or expired OTP" });
      }

      await prisma.otpCode.update({
        where: { id: record.id },
        data:  { used: true },
      });
    }

    // ── Fetch user based on role ──
    let userPayload;

    if (role === "ADMIN") {
      const user = await prisma.user.findUnique({
        where: { email },
        include: {
          accessRole: { select: { id: true, roleName: true, permissions: true } },
        },
      });

      if (!user || user.role !== "ADMIN") {
        return res.status(404).json({ message: "Admin user not found" });
      }

      userPayload = await issueSession(res, user);

    } else if (role === "BUYER") {
      const user = await prisma.user.findUnique({
        where: { email },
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

      if (!user || user.role !== "BUYER") {
        return res.status(404).json({ message: "Buyer not found" });
      }

      userPayload = await issueSession(res, user);

    } else if (role === "MERCHANT") {
      const user = await prisma.user.findUnique({
        where: { email },
        include: {
          merchant: {
            include: {
              companyDetails:  true,
              powerOfAttorney: true,
              documents:       true,
              gnplConfig:      true,
            },
          },
        },
      });

      if (!user || user.role !== "MERCHANT") {
        return res.status(404).json({ message: "Merchant not found" });
      }

      userPayload = await issueSession(res, user);

    } else {
      return res.status(400).json({ message: "Invalid role" });
    }

    return res.status(200).json({ message: "Login successful", ...userPayload });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const logoutController = async (req, res) => {

  const isAdmin = req.user?.role === "ADMIN";
  const userId  = req.user?.id;

  // ── Global logout (all devices) ──
  // Bump tokenVersion so every outstanding access + refresh token for this user
  // is rejected immediately, and revoke all of their refresh sessions. This also
  // evicts anyone who stole a refresh token before this logout. Best-effort:
  // cookies are still cleared below even if the DB writes fail.
  if (userId) {
    try {
      await prisma.user.update({
        where: { id: userId },
        data:  { tokenVersion: { increment: 1 } },
      });
      await prisma.refreshSession.updateMany({
        where: { userId, revoked: false },
        data:  { revoked: true },
      });
    } catch (error) {
      console.error(error);
    }
  }

  if (isAdmin) {
    res.clearCookie("admin_token", clearCookieOpts);
    res.clearCookie("admin_refresh_token", clearCookieOpts);
  } else {
    res.clearCookie("bnpl_token", clearCookieOpts);
    res.clearCookie("bnpl_refresh_token", clearCookieOpts);
  }

  return res.status(200).json({
    message: "Logged out successfully",
  });
};

export const verifyController = (req, res) => {
  res.status(200).json({ valid: true, user: req.user });
};


export const emailOtpSendAndVerifyController = async (req, res) => {
  try {
    const { email, code, purpose, role } = req.body;

    if (!email) {
      return res.status(400).json({
        message: "Email is required",
      });
    }

    // ─────────────────────────────────────────────
    // VERIFY OTP FLOW
    // ─────────────────────────────────────────────
    if (code) {
      // Master OTP is a dev-only convenience and must never work in production.
      const isMasterOtp =
        process.env.NODE_ENV !== "production" &&
        code === (process.env.MASTER_OTP ?? "000000");


      if (!isMasterOtp) {
        const record = await prisma.otpCode.findFirst({
          where: {
            email,
            code,
            used: false,
            expiresAt: {
              gt: new Date(),
            },
          },
          orderBy: {
            createdAt: "desc",
          },
        });

        if (!record) {
          return res.status(400).json({
            message: "Invalid or expired OTP",
          });
        }

        await prisma.otpCode.update({
          where: {
            id: record.id,
          },
          data: {
            used: true,
          },
        });
      }

     if (purpose === "RESET_PASSWORD") {

      if(role === 'ADMIN'){
          const resetPasswordToken = jwt.sign(
              {
                email,
                purpose: "RESET_PASSWORD",
                role
              },
              process.env.JWT_RESET_PASSWORD_ADMIN,
              {
                expiresIn: "7m",
              }
            );

              res.cookie(
                "resetPasswordTokenADMIN",
                resetPasswordToken,
                {
                  httpOnly: true,
                  secure: true,
                  sameSite: "none",
                  maxAge: 7 * 60 * 1000, // 7 mins
                }
              );
        } else{
          const resetPasswordToken = jwt.sign(
              {
                email,
                purpose: "RESET_PASSWORD",
                role
              },
              process.env.JWT_RESET_PASSWORD_BNPL,
              {
                expiresIn: "7m",
              }
            );

              res.cookie(
                "resetPasswordTokenBNPL",
                resetPasswordToken,
                {
                  httpOnly: true,
                  secure: true,
                  sameSite: "none",
                  maxAge: 7 * 60 * 1000, // 7 mins
                }
              );
        }
     }

    return res.status(200).json({
      message: "OTP verified successfully",
      verified: true,
    });    
  }

    // ─────────────────────────────────────────────
    // SEND OTP FLOW
    // ─────────────────────────────────────────────

    // invalidate old OTPs
    await prisma.otpCode.updateMany({
      where: {
        email,
        used: false,
      },
      data: {
        used: true,
      },
    });

    // generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    const expiresAt = new Date(
      Date.now() + 10 * 60 * 1000
    );

    await prisma.otpCode.create({
      data: {
        email,
        code: otp,
        expiresAt,
      },
    });

    // send email
    await resend.emails.send({
      from: `"RUFAAD" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Your verification code",
      html: `
        <p>Your verification code is:</p>

        <h2 style="letter-spacing: 8px;">
          ${otp}
        </h2>

        <p>
          This code expires in
          <strong>10 minutes</strong>.
        </p>
      `,
    });

    return res.status(200).json({
      message: "OTP sent successfully",
      sent: true,
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Server error",
    });
  }
};

// ─── Refresh with rotation + reuse detection ──────────────────────────────────
// Per-realm config so admin and bnpl share one implementation.
const REFRESH_REALMS = {
  admin: {
    cookie:      "admin_refresh_token",
    accessCookie: "admin_token",
    secret:      process.env.ADMIN_REFRESH_SECRET,
    userInclude: { accessRole: true },
    makeAccess:  generateAdminAccessToken,
    makeRefresh: generateAdminRefreshToken,
  },
  bnpl: {
    cookie:      "bnpl_refresh_token",
    accessCookie: "bnpl_token",
    secret:      process.env.BNPL_REFRESH_SECRET,
    userInclude: undefined,
    makeAccess:  generateBnplAccessToken,
    makeRefresh: generateBnplRefreshToken,
  },
};

const handleRefresh = async (realm, req, res) => {
  const cfg = REFRESH_REALMS[realm];

  try {
    const token = req.cookies?.[cfg.cookie];
    if (!token) {
      return res.status(401).json({ message: "No refresh token found" });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, cfg.secret);
    } catch {
      return res.status(401).json({ message: "Invalid refresh token" });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      include: cfg.userInclude,
    });

    if (!user || (realm === "admin" && user.role !== "ADMIN")) {
      return res.status(401).json({ message: "Invalid user" });
    }

    // Global kill-switch (password change / disable / a prior reuse event).
    if (user.tokenVersion !== decoded.tokenVersion) {
      return res.status(401).json({ message: "Token version mismatch" });
    }

    // The token must map to a known session row for this user + realm.
    const session = decoded.jti
      ? await prisma.refreshSession.findUnique({ where: { id: decoded.jti } })
      : null;

    if (!session || session.userId !== user.id || session.realm !== realm) {
      return res.status(401).json({ message: "Invalid session" });
    }

    // ── Reuse detection ──
    // An already-retired token coming back means a copy is in circulation.
    // Treat as theft: revoke the whole family and bump tokenVersion so every
    // outstanding access + refresh token for this user dies immediately.
    if (session.revoked) {
      await prisma.user.update({
        where: { id: user.id },
        data:  { tokenVersion: { increment: 1 } },
      });
      await prisma.refreshSession.updateMany({
        where: { userId: user.id, realm, revoked: false },
        data:  { revoked: true },
      });
      res.clearCookie(cfg.accessCookie, clearCookieOpts);
      res.clearCookie(cfg.cookie, clearCookieOpts);
      return res.status(401).json({
        message: "Refresh token reuse detected. Please login again.",
      });
    }

    if (session.expiresAt.getTime() < Date.now()) {
      return res.status(401).json({ message: "Refresh session expired" });
    }

    // ── Rotate: retire this session, issue a brand-new one ──
    await prisma.refreshSession.update({
      where: { id: session.id },
      data:  { revoked: true },
    });
    const newSession = await createRefreshSession(user.id, realm);

    res.cookie(cfg.accessCookie, cfg.makeAccess(user), accessCookieOpts);
    res.cookie(cfg.cookie, cfg.makeRefresh(user, newSession.id), refreshCookieOpts);

    return res.json({ success: true });

  } catch (error) {
    console.error(error);
    return res.status(401).json({ message: "Invalid refresh token" });
  }
};

export const refreshControllerAdmin = (req, res) => handleRefresh("admin", req, res);
export const refreshControllerBnpl  = (req, res) => handleRefresh("bnpl", req, res);

export const forgotPasswordController = async (req, res) => {
  try {
    const { password } = req.body;

    const email =
      req.resetPasswordUser.email;

      // ── Validation ──
    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }
    
    // ── Find user ──
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid user",
      });
    }

    // ── Protected accounts cannot be modified (same guard as admin user edits) ──
    if (user.isProtected) {
      return res.status(403).json({
        message: "This user is protected and cannot be modified.",
      });
    }

    // ── Hash new password ──
    const hashedPassword = await bcrypt.hash(password, 10);

    // ── Update password ──
    await prisma.user.update({
      where: { email },
      data: {
        password: hashedPassword,

        // optional but recommended
        tokenVersion: {
          increment: 1,
        },
      },
    });
    res.clearCookie("resetPasswordTokenADMIN", clearCookieOpts);
    res.clearCookie("resetPasswordTokenBNPL", clearCookieOpts);

    return res.status(200).json({
      message: "Password changed successfully",
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Server error",
    });
  }
};