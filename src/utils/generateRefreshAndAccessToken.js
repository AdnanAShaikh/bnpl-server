// utils/tokens.js

import jwt from "jsonwebtoken";

export const generateAdminAccessToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      accessRole: user.accessRole,
      tokenVersion: user.tokenVersion,
    },
    process.env.ADMIN_ACCESS_SECRET,
    {
      expiresIn: "15m",
    }
  );
};

export const generateAdminRefreshToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    },
    process.env.ADMIN_REFRESH_SECRET,
    {
      expiresIn: "30d",
    }
  );
};

export const generateBnplAccessToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    },
    process.env.BNPL_ACCESS_SECRET,
    {
      expiresIn: "15m",
    }
  );
};

export const generateBnplRefreshToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    },
    process.env.BNPL_REFRESH_SECRET,
    {
      expiresIn: "30d",
    }
  );
};