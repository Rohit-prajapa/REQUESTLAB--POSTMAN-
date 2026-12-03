import { Router } from "express";

const router = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "APIForge backend is running",
    service: "apiforge-api",
    timestamp: new Date().toISOString(),
  });
});

export default router;
