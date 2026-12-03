import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.path,
  });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error("Request error:", err.message);

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};
