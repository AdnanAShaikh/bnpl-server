import jwt from "jsonwebtoken";

export const protectResetPasswordRoute = (
  req,
  res,
  next
) => {

  try {

    // ── Try ADMIN token first ──
    let token =
      req.cookies.resetPasswordTokenADMIN;

    let secret =
      process.env.JWT_RESET_PASSWORD_ADMIN;

    // ── Otherwise BNPL token ──
    if (!token) {

      token =
        req.cookies.resetPasswordTokenBNPL;

      secret =
        process.env.JWT_RESET_PASSWORD_BNPL;
    }

    if (!token) {

      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const decoded = jwt.verify(
      token,
      secret
    );

    // ── Purpose check ──
    if (
      decoded.purpose !==
      "RESET_PASSWORD"
    ) {

      return res.status(403).json({
        message:
          "Invalid token purpose",
      });
    }

    req.resetPasswordUser =
      decoded;

    next();

  } catch (error) {

    console.log(error);

      // Options must match those used when the cookie was set (secure + sameSite),
      // or the browser silently ignores the clear.
      const resetClearOpts = {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/",
      };

      res.clearCookie(
            "resetPasswordTokenADMIN",
            resetClearOpts
        );

        res.clearCookie(
            "resetPasswordTokenBNPL",
            resetClearOpts
        );

    return res.status(401).json({
      message:
        "Invalid or expired reset token",
    });
  }
};