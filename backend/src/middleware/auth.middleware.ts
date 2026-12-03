import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../security/tokens.js";

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

export const authenticate = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Access token is required",
    });
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Invalid access token",
    });
  }

  try {
    const decoded = verifyAccessToken(token);

    if (
      typeof decoded === "string" ||
      decoded.type !== "access" ||
      typeof decoded.sub !== "string"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid access token",
      });
    }

    req.userId = decoded.sub;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Access token is invalid or expired",
    });
  }
};
