import rateLimit from "express-rate-limit";

export const executeRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many API execution requests. Please try again later.",
  },
});
