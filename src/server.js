import dotenv from "dotenv";
dotenv.config();

import app from "./app.js";
import prisma from "./config/prisma.js";
import chalk from "chalk";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await prisma.$connect();
    console.log(chalk.bold.bgYellow.white("DB connected"));
    app.listen(PORT, () => {
      console.log(chalk.bold.bgWhiteBright.blue(`Server running on port ${PORT}`));
    });
  } catch (err) {
    console.error("DB connection failed", err);
    process.exit(1);
  }
};

startServer();