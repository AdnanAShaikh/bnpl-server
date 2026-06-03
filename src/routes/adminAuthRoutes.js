import express from "express";

import {
  loginUsingOTPController,
  logoutController,
  verifyController,
  verifyOtpForLoginController,
  emailOtpSendAndVerifyController,
  forgotPasswordController,
  refreshControllerAdmin,
  refreshControllerBnpl,
} from "../controllers/authController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { protectResetPasswordRoute } from "../middlewares/protectResetPasswordRoute.js";

const router = express.Router();
// '/api/auth/ .... /login

router.post('/login', loginUsingOTPController)
router.post('/login/verify-otp', verifyOtpForLoginController)

router.post("/logout/admin", protect("admin"), logoutController);
router.post("/logout/bnpl",  protect("bnpl"),  logoutController);

router.get('/verify/adminToken', protect('admin'), verifyController);
router.get('/verify/bnplToken', protect('bnpl'), verifyController); 

router.get('/refresh/adminToken', refreshControllerAdmin); 
router.get('/refresh/bnplToken', refreshControllerBnpl); 

router.post('/verify-otp', emailOtpSendAndVerifyController)

router.post("/forgot-password", protectResetPasswordRoute, forgotPasswordController);

router.get(
  "/check-reset-access",
  protectResetPasswordRoute,
  (req, res) => {
    res.status(200).json({
      allowed: true,
    });
  }
);
 
export default router;