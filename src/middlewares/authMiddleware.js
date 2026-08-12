import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";

export const protect = (requiredType = "bnpl") => {
  return async (req, res, next) => {

    try {

      let token;
      let secret;

      // ─────────────────────────────────────────────
      // TOKEN + SECRET SELECTION
      // ─────────────────────────────────────────────

      if (requiredType === "admin") {

        token  = req.cookies?.admin_token;
        secret = process.env.ADMIN_ACCESS_SECRET;
      } else if (requiredType === "bnpl") {

        token  = req.cookies?.bnpl_token;
        secret = process.env.BNPL_ACCESS_SECRET;

      } else if (requiredType === "any") {

        if (req.cookies?.admin_token) {

          token  = req.cookies.admin_token;
          secret = process.env.ADMIN_ACCESS_SECRET;

        } else if (req.cookies?.bnpl_token) {

          token  = req.cookies.bnpl_token;
          secret = process.env.BNPL_ACCESS_SECRET;
        }
      }

      // ─────────────────────────────────────────────
      // NO TOKEN
      // ─────────────────────────────────────────────

      if (!token) {
        return res.status(401).json({
          message: "Not Authenticated ",
        });
      }

      // ─────────────────────────────────────────────
      // VERIFY JWT
      // ─────────────────────────────────────────────
      const decoded = jwt.verify(token, secret);
      // expected payload:
      // {
      //   id,
      //   role,
      //   tokenVersion
      // }

      // ─────────────────────────────────────────────
      // FETCH USER
      // ─────────────────────────────────────────────
      const user = await prisma.user.findUnique({
        where: {
          id: decoded.id,
        },

      select: {
        id: true,
        email: true,
        role: true,
        staffId: true,
        department: true,
        isDisabled: true,
        tokenVersion: true,
        accessRole: true,
        buyer:    { select: { id: true } },   // ← add
        merchant: { select: { id: true } },   // ← add
      },
    });

      if (!user) {
        return res.status(401).json({
          message: "User no longer exists",
        });
      }

      // ─────────────────────────────────────────────
      // DISABLED ACCOUNT CHECK
      // ─────────────────────────────────────────────

      if (user.isDisabled) {
        return res.status(403).json({
          message: "Account disabled",
        });
      }

      // ─────────────────────────────────────────────
      // TOKEN VERSION CHECK
      // ─────────────────────────────────────────────

      if (
        decoded.tokenVersion !== user.tokenVersion
      ) {
        return res.status(401).json({
          message:
            "Session expired. Please login again. Token version mismatch.",
        });
      }

      // ─────────────────────────────────────────────
      // ATTACH USER
      // ─────────────────────────────────────────────

      req.user = user;

      next();

    } catch (error) {
      console.log(error);
      return res.status(401).json({
        message:
          "Session expired. Please login again.",
      });
    }
  };
};

export const adminOnly = (req, res, next) => {
  if (req.user?.role !== "ADMIN") {
    return res.status(403).json({ message: "Access denied." });
  }
  next();
};