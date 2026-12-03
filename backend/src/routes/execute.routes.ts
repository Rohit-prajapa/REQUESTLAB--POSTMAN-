
import { Router } from "express";

import { executeRequest } from "../controllers/execute.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { executeRateLimiter } from "../middleware/execute-rate-limit.js";

const router = Router();

router.post(
  "/",
  authenticate,
  executeRateLimiter,
  executeRequest,
);

export default router;
