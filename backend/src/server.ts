import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { pinoHttp } from "pino-http";
import cookieParser from "cookie-parser";

import { env } from "./config/env.js";
import { prisma } from "./config/database.js";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import collectionRoutes from "./routes/collection.routes.js";
import requestRoutes from "./routes/request.routes.js";
import executeRoutes from "./routes/execute.routes.js";

import { notFoundHandler, errorHandler } from "./middleware/error-handler.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true,
  }),
);

app.use(pinoHttp());
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use(
  express.urlencoded({
    extended: false,
    limit: "1mb",
  }),
);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

app.use("/api", limiter);

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/collections", collectionRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/execute", executeRoutes);

app.get("/", (_req, res) => {
  res.json({
    name: "APIForge",
    version: "1.0.0",
    status: "running",
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

const startServer = async () => {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected successfully");

    const httpServer = app.listen(env.PORT, () => {
      console.log(`APIForge backend running at http://localhost:${env.PORT}`);
    });

    const shutdown = () => {
      httpServer.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("Failed to start APIForge:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
};

void startServer();
