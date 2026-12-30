// controllers/patController.js
//
// Manage Personal Access Tokens (headless / MCP auth). These endpoints are
// mounted at /api/pat and are reached with a NORMAL cookie session from the
// web apps — minting/revoking a token is a write, so a PAT (read-only) can
// never be used to mint another PAT.

import prisma from "../config/prisma.js";
import { generatePatToken } from "../utils/pat.js";

// GET /api/pat/whoami
// Cheap identity probe for the MCP server so Claude knows the caller's role
// (there is no generic self endpoint for merchants otherwise).
export const whoamiController = async (req, res) => {
  const { id, email, name, role, buyer, merchant } = req.user;
  res.status(200).json({
    id,
    email,
    name,
    role,
    buyerId: buyer?.id ?? null,
    merchantId: merchant?.id ?? null,
  });
};

// GET /api/pat
// List the caller's own tokens (never the raw value or hash).
export const listMyPatsController = async (req, res) => {
  try {
    const tokens = await prisma.personalAccessToken.findMany({
      where: { userId: req.user.id },
      orderBy: { id: "desc" },
      select: {
        id: true,
        name: true,
        lastFour: true,
        scope: true,
        lastUsedAt: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
    res.status(200).json({ message: "Tokens fetched successfully", tokens });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/pat   body: { name?, expiresInDays? }
// Mint a token. The raw value is returned ONCE and never again.
export const createPatController = async (req, res) => {
  try {
    const { name, expiresInDays } = req.body ?? {};

    let expiresAt = null;
    if (expiresInDays != null) {
      const days = Number(expiresInDays);
      if (!Number.isFinite(days) || days <= 0) {
        return res.status(400).json({ message: "expiresInDays must be a positive number" });
      }
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }

    const { raw, tokenHash, lastFour } = generatePatToken();

    const pat = await prisma.personalAccessToken.create({
      data: {
        userId: req.user.id,
        name: (typeof name === "string" && name.trim()) || "Claude MCP",
        tokenHash,
        lastFour,
        expiresAt,
      },
      select: { id: true, name: true, lastFour: true, scope: true, expiresAt: true, createdAt: true },
    });

    res.status(201).json({
      message: "Token created. Copy it now — it will not be shown again.",
      token: raw,
      pat,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// DELETE /api/pat/:id
// Revoke one of the caller's own tokens (idempotent).
export const revokePatController = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ message: "Invalid token id" });
    }

    // Scope to the caller so one user cannot revoke another's token.
    const result = await prisma.personalAccessToken.updateMany({
      where: { id, userId: req.user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (result.count === 0) {
      return res.status(404).json({ message: "Token not found" });
    }
    res.status(200).json({ message: "Token revoked" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
