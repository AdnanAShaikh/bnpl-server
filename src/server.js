import dotenv from "dotenv";
dotenv.config();

import app from "./app.js";
import prisma from "./config/prisma.js";
import chalk from "chalk";

const PORT = process.env.PORT || 5000;
const dbUrl = process.env.DATABASE_URL;

const startServer = async () => {
  try {
    await prisma.$connect();
    console.log(chalk.bold.bgYellow.white("DB connected"));
      if (dbUrl.includes("localhost") || dbUrl.includes("127.0.0.1")) {
        console.log(chalk.green("Connected to LOCAL PostgreSQL"));
      } else {
        console.log(chalk.blue("Connected to CLOUD PostgreSQL"));
      }

  app.listen(PORT, () => {
      console.log(chalk.bold.bgWhiteBright.blue(`Server running on port ${PORT}`));
    });
  } catch (err) {
    console.error("DB connection failed", err);
    process.exit(1);
  }
};

startServer();