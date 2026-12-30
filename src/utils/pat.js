// utils/pat.js
//
// Helpers for Personal Access Tokens (headless / MCP auth).
//
// A PAT is a long-lived bearer credential tied to one User. The raw value is
// shown to the user exactly once (at creation); the DB only ever stores its
// SHA-256 hash, so a database leak does not expose usable tokens.
//
// Format: "bnpl_pat_" + 43 chars of base64url (32 random bytes).

import crypto from "crypto";

export const PAT_PREFIX = "bnpl_pat_";

// Hash a raw token for storage / lookup. SHA-256 is fine here (not a password):
// the token has 256 bits of entropy, so it is not brute-forceable.
export const hashPat = (raw) =>
  crypto.createHash("sha256").update(raw).digest("hex");

// Mint a new token. Returns the raw token (give to user once) plus the fields
// to persist.
export const generatePatToken = () => {
  const raw = PAT_PREFIX + crypto.randomBytes(32).toString("base64url");
  return {
    raw,
    tokenHash: hashPat(raw),
    lastFour: raw.slice(-4),
  };
};

// Cheap shape check before we bother hashing + hitting the DB.
export const looksLikePat = (value) =>
  typeof value === "string" && value.startsWith(PAT_PREFIX);
