import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { hashPat, looksLikePat } from "../utils/pat.js";

// Shared shape for the authenticated user, so cookie-auth and PAT-auth populate
// `req.user` identically (downstream reads req.user.buyer.id / .merchant.id).
const USER_SELECT = {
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
};

// Which roles a given realm accepts. PAT auth must honour the same realm split
// as the cookies do, so a bnpl token can never reach an admin-realm route.
const REALM_ROLES = {
  admin: ["ADMIN"],
  bnpl:  ["MERCHANT", "BUYER"],
  any:   ["ADMIN", "MERCHANT", "BUYER"],
};

// Authenticate via a Personal Access Token in the Authorization header.
// Returns the user on success, or sends an error response and returns null.
const authenticateWithPat = async (req, res, rawToken, requiredType) => {
  // PATs are read-only: no write verb is reachable with a token, regardless of
  // which route it is pointed at. This is the backstop that makes the whole
  // MCP surface safe even if a write route forgets its own role gate.
  if (req.method !== "GET") {
    res.status(403).json({
      message: "This token is read-only. Personal access tokens may only perform GET requests.",
    });
    return null;
  }

  const pat = await prisma.personalAccessToken.findUnique({
    where: { tokenHash: hashPat(rawToken) },
    select: {
      id: true,
      revokedAt: true,
      expiresAt: true,
      user: { select: USER_SELECT },
    },
  });

  if (!pat) {
    res.status(401).json({ message: "Invalid access token" });
    return null;
  }
  if (pat.revokedAt) {
    res.status(401).json({ message: "This access token has been revoked" });
    return null;
  }
  if (pat.expiresAt && pat.expiresAt.getTime() < Date.now()) {
    res.status(401).json({ message: "This access token has expired" });
    return null;
  }

  const user = pat.user;
  if (!user) {
    res.status(401).json({ message: "User no longer exists" });
    return null;
  }
  if (user.isDisabled) {
    res.status(403).json({ message: "Account disabled" });
    return null;
  }
  if (!REALM_ROLES[requiredType]?.includes(user.role)) {
    res.status(403).json({ message: "This token is not valid for this resource" });
    return null;
  }

  // Best-effort last-used stamp; never block the request on it.
  prisma.personalAccessToken
    .update({ where: { id: pat.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});

  req.authVia = "pat";
  return user;
};

export const protect = (requiredType = "bnpl") => {
  return async (req, res, next) => {

    try {

      // ── Headless auth: Authorization: Bearer <pat> (MCP / server-to-server) ──
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith("Bearer ")) {
        const rawToken = authHeader.slice(7).trim();
        if (looksLikePat(rawToken)) {
          const user = await authenticateWithPat(req, res, rawToken, requiredType);
          if (!user) return; // response already sent
          req.user = user;
          return next();
        }
        // A Bearer header that isn't one of our PATs: fall through to cookies.
      }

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

      const user = await prisma.user.findUnique({
        where: {
          id: decoded.id,
        },

        select: USER_SELECT,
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