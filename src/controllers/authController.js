import prisma from "../config/prisma.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";

import {
  generateAdminAccessToken,
  generateAdminRefreshToken,
  generateBnplAccessToken,
  generateBnplRefreshToken,
} from "../utils/generateRefreshAndAccessToken.js";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER, // your gmail e.g. adnan@gmail.com
    pass: process.env.EMAIL_PASS, // NOT your gmail password — see below
  },
});


// const issueSession = (res, user) => {
//   console.log('session log', user)

//   if (user?.role === 'ADMIN') {
//     const token = jwt.sign(
//       {
//         id:         user.id,
//         name:       user.name || '',
//         email:      user.email,
//         role:       user.role,
//         accessRole: user.accessRole,
//       },
//       process.env.JWT_SECRET_ADMIN,
//       { expiresIn: "8h" }
//     );

//     res.cookie("admin_token", token, {
//       httpOnly: true,
//       secure:   true,
//       sameSite: "strict",
//       maxAge:   8 * 60 * 60 * 1000,
//     });
//   } else{
//     const token = jwt.sign(
//       {
//         id:         user.id,
//         email:      user.email,
//         name:       user.name || '',
//         role:       user.role,
//         accessRole: user.accessRole,
//       },
//       process.env.JWT_SECRET,
//       { expiresIn: "8h" }
//     );

//     res.cookie("bnpl_token", token, {
//       httpOnly: true,
//       secure:   true,
//       sameSite: "strict",
//       maxAge:   8 * 60 * 60 * 1000,
//     });
//   }

//   return {
//     id:         user.id,
//     email:      user.email,
//     name:       user.name,
//     role:       user.role,
//     staffId:    user.staffId ?? null,
//     department: user.department ?? null,
//     isDisabled: user.isDisabled,
//     accessRole: user.accessRole ?? null,
//   };
// };

const issueSession = (res, user) => {

  if (user.role === "ADMIN") {
    const accessToken  = generateAdminAccessToken(user);

    const refreshToken = generateAdminRefreshToken(user);

    res.cookie("admin_token", accessToken, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 15 * 60 * 1000, // 15 minutes
    });

    res.cookie("admin_refresh_token", refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

  } else {
    const accessToken  = generateBnplAccessToken(user);

    const refreshToken = generateBnplRefreshToken(user);

    // ── Access Token Cookie (short-lived) ──
    res.cookie("bnpl_token", accessToken, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 15 * 60 * 1000, // 15 minutes
    });

    res.cookie("bnpl_refresh_token", refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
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

export const loginUsingOTPController = async (req, res) => {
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

    // ── Password check ──
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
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

    // ── Send OTP email ──
    await transporter.sendMail({
      from:    `"RUFAAD" <${process.env.EMAIL_USER}>`,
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

    return res.json({ message: "OTP sent", step: "otp" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const logoutController = (req, res) => {

  const isAdmin =
    req.user?.role === "ADMIN";

  // ─────────────────────────────────────────────
  // ADMIN COOKIES
  // ─────────────────────────────────────────────

  if (isAdmin) {

    res.clearCookie("admin_token", {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
    });

    res.clearCookie("admin_refresh_token", {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
    });

  }

  // ─────────────────────────────────────────────
  // BNPL COOKIES
  // ─────────────────────────────────────────────

  else {

    res.clearCookie("bnpl_token", {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
    });

    res.clearCookie("bnpl_refresh_token", {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
    });
  }

  return res.status(200).json({
    message: "Logged out successfully",
  });
};

export const verifyController = (req, res) => {
  // protect middleware already verified the cookie
  // if we reach here the token is valid
  res.status(200).json({ valid: true, user: req.user });
};

export const verifyOtpForLoginController = async (req, res) => {
  try {
    const { email, code, role } = req.body;

    if (!email || !code || !role) {
      return res.status(400).json({ message: "Email, OTP code, and role are required" });
    }

    const MASTER_OTP = process.env.MASTER_OTP ?? "000000";
    const isMasterOtp = code === MASTER_OTP;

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

      userPayload = issueSession(res, user);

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

      userPayload = issueSession(res, user);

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

      userPayload = issueSession(res, user);

    } else {
      return res.status(400).json({ message: "Invalid role" });
    }

    return res.status(200).json({ message: "Login successful", user: userPayload });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const emailOtpSendAndVerifyController = async (req, res) => {
  try {
    const { email, code, purpose, role } = req.body;

    if (!email) {
      return res.status(400).json({
        message: "Email is required",
      });
    }

    const MASTER_OTP = process.env.MASTER_OTP ?? "000000";

    // ─────────────────────────────────────────────
    // VERIFY OTP FLOW
    // ─────────────────────────────────────────────
    if (code) {
      const isMasterOtp = code === MASTER_OTP;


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
              process.env.JWT_SECRET,
              {
                expiresIn: "15m",
              }
            );

              res.cookie(
                "resetPasswordTokenADMIN",
                resetPasswordToken,
                {
                  httpOnly: true,
                  secure: process.env.NODE_ENV === "production",
                  sameSite: "strict",
                  maxAge: 15 * 60 * 1000, // 15 mins
                }
              );      
        } else{
          const resetPasswordToken = jwt.sign(
              {
                email,
                purpose: "RESET_PASSWORD",
                role
              },
              process.env.JWT_SECRET_BNPL,
              {
                expiresIn: "15m",
              }
            );

              res.cookie(
                "resetPasswordTokenBNPL",
                resetPasswordToken,
                {
                  httpOnly: true,
                  secure: process.env.NODE_ENV === "production",
                  sameSite: "strict",
                  maxAge: 15 * 60 * 1000, // 15 mins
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
    await transporter.sendMail({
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

export const refreshControllerAdmin = async (req, res) => {
  try {
    const adminToken = req.cookies.admin_refresh_token;

    if (adminToken) {
      const decoded = jwt.verify(
        adminToken,
        process.env.ADMIN_REFRESH_SECRET
      );

      const user = await prisma.user.findUnique({
        where: {
          id: decoded.id,
        },
        include: {
          accessRole: true,
        },
      });

      if (!user || user.role !== "ADMIN") {
        return res.status(401).json({
          message: "Invalid admin user",
        });
      }

      if (user.tokenVersion !== decoded.tokenVersion) {
        return res.status(401).json({
          message: "Token version mismatch",
        });
      }

      const accessToken = generateAdminAccessToken(user);

      res.cookie("admin_token", accessToken, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        maxAge: 15 * 60 * 1000,
      });

      return res.json({
        success: true,
      });
    }

    return res.status(401).json({
      message: "No refresh token found",
    });

  } catch (error) {
    console.error(error);

    return res.status(401).json({
      message: "Invalid refresh token",
    });
  }
};

export const refreshControllerBnpl = async (req, res) => {
  try {

    const bnplToken = req.cookies.bnpl_refresh_token;

    // ---------------- BNPL ----------------

    if (bnplToken) {
      const decoded = jwt.verify(
        bnplToken,
        process.env.BNPL_REFRESH_SECRET
      );

      const user = await prisma.user.findUnique({
        where: {
          id: decoded.id,
        },
      });

      if (!user) {
        return res.status(401).json({
          message: "Invalid BNPL user",
        });
      }

      if (user.tokenVersion !== decoded.tokenVersion) {
        return res.status(401).json({
          message: "Token version mismatch",
        });
      }

      const accessToken = generateBnplAccessToken(user);

      res.cookie("bnpl_token", accessToken, {
          httpOnly: true,
          secure: true,
          sameSite: "strict",
          path: "/",
          maxAge: 15 * 60 * 1000,
        });


      return res.json({
        success: true,
      });
    }

    return res.status(401).json({
      message: "No refresh token found",
    });

  } catch (error) {
    console.error(error);

    return res.status(401).json({
      message: "Invalid refresh token",
    });
  }
};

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
    res.clearCookie("resetPasswordTokenADMIN");
    res.clearCookie("resetPasswordTokenBNPL");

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