import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import buyerRoutes from "./routes/buyerRoutes.js";
import merchantRoutes from "./routes/merchantRoutes.js";
import rolesRoutes from "./routes/roleRoutes.js";
import adminUserRoutes from "./routes/adminUserRoutes.js";
import paymentPlanRoutes from "./routes/paymentPlanRoutes.js";
import adminAuthRoutes from "./routes/adminAuthRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import patRoutes from "./routes/patRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import walletRoutes from "./routes/walletRoutes.js";
import cookieParser from "cookie-parser";
import { protect, adminOnly } from "./middlewares/authMiddleware.js";

const ALLOWED_ORIGINS = [
  "https://bnpl-admin.onrender.com",
  "https://bnpl-merchant-buyer.onrender.com",
  // "http://localhost:5173",
  // "http://localhost:5175",
];

const app = express();

app.use(cors({
  origin: (origin, callback) => {
    // allow requests with no origin (Postman, mobile apps, server-to-server)
    if (!origin) return callback(null, true);

    if (ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS blocked: ${origin}`));
    }
  },
  credentials: true,
}));

app.use(helmet());
app.use(express.json());
app.use(morgan("dev"));
app.use(cookieParser());

app.get("/", (req, res) => {
  res.send("BNPL API running...");
});


app.get("/", (req, res) => res.send("BNPL API running..."));


app.use("/api/auth", adminAuthRoutes);

app.use("/api/buyer",    buyerRoutes);
app.use("/api/merchant", merchantRoutes);

app.use("/api/role",     rolesRoutes);
app.use("/api/adminUser",    adminUserRoutes);

app.use("/api/payment-plan",  paymentPlanRoutes);

app.use("/api/document",  documentRoutes);

app.use("/api/product",  productRoutes);
app.use("/api/order",  orderRoutes);

app.use("/api/payment",  paymentRoutes);

app.use("/api/wallet",  walletRoutes);

app.use("/api/pat",  patRoutes);

export default app;