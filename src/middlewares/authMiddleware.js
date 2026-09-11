import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";

export const protect = (requiredType = "bnpl") => {
  return async (req, res, next) => {

    try {

      let token;
      let secret;

      if (requiredType === "admin") {
        token  = req.cookies?.admin_token;
        secret = process.env.ADMIN_ACCESS_SECRET;
      } 
      
      else if (requiredType === "bnpl") {

        token  = req.cookies?.bnpl_token;
        secret = process.env.BNPL_ACCESS_SECRET;

      } 
      
      else if (requiredType === "any") {
          if (req.cookies?.admin_token) {

            token  = req.cookies.admin_token;
            secret = process.env.ADMIN_ACCESS_SECRET;

          } else if (req.cookies?.bnpl_token) {

            token  = req.cookies.bnpl_token;
            secret = process.env.BNPL_ACCESS_SECRET;
          }
      }

      if (!token) {
        return res.status(401).json({
          message: "Not Authenticated ",
        });
      }

      const decoded = jwt.verify(token, secret);

      console.log(decoded)

      const user = await prisma.user.findUnique({
        where: {
          id: decoded.id,
        },

        select: {
          id: true,
          email: true,
          name: true,          
          role: true,
          staffId: true,
          department: true,
          isDisabled: true,
          tokenVersion: true,
          accessRole: true,
          buyer:    { select: { id: true } }, 
          merchant: { select: { id: true } },   
        },
    });

      if (!user) {
        return res.status(401).json({
          message: "User no longer exists",
        });
      }

      if (user.isDisabled) {
        return res.status(403).json({
          message: "Account disabled",
        });
      }

      if (
        decoded.tokenVersion !== user.tokenVersion
      ) {
        return res.status(401).json({
          message:
            "Session expired. Please login again. Token version mismatch.",
        });
      }
      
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
    return res.status(403).json({ message: "Admin Only. Access denied." });
  }
  next();
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    return res.status(403).json({ message: "Access denied for this role." });
  }
  next();
};