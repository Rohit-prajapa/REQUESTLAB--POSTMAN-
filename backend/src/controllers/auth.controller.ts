import type { Request, Response } from "express";
import { createHash } from "node:crypto";
import { Prisma } from "../generated/prisma/client.js";

import { prisma } from "../config/database.js";
import { env } from "../config/env.js";
import { hashPassword, verifyPassword } from "../security/password.js";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../security/tokens.js";
import { registerSchema, loginSchema } from "../security/auth.schemas.js";

const REFRESH_TOKEN_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/auth",
};

const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

const createSession = async (userId: string) => {
  const refreshToken = generateRefreshToken(userId);

  await prisma.authSession.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_DURATION_MS),
    },
  });

  return refreshToken;
};

export const register = async (req: Request, res: Response) => {
  try {
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration details",
        errors: result.error.flatten().fieldErrors,
      });
    }

    const { name, email, password } = result.data;
    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: { name, email, passwordHash },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });

    const refreshToken = await createSession(user.id);
    const accessToken = generateAccessToken(user.id);

    res.cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: REFRESH_TOKEN_DURATION_MS,
    });

    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      user,
      accessToken,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create account",
    });
  }
};

export const login = async (req: Request, res: Response) => {
  const started = Date.now();

  try {
    console.log("[LOGIN] 1. Login request received");

    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      console.log("[LOGIN] Validation failed");

      return res.status(400).json({
        success: false,
        message: "Invalid login details",
        errors: result.error.flatten().fieldErrors,
      });
    }

    const { email, password } = result.data;
    console.log("[LOGIN] 2. Validation successful");

    const dbStarted = Date.now();
    const user = await prisma.user.findUnique({ where: { email } });

    console.log(`[LOGIN] 3. Database lookup: ${Date.now() - dbStarted}ms`);

    if (!user) {
      console.log("[LOGIN] User not found");

      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const verifyStarted = Date.now();
    const passwordValid = await verifyPassword(password, user.passwordHash);

    console.log(
      `[LOGIN] 4. Password verification: ${Date.now() - verifyStarted}ms`,
    );

    if (!passwordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    console.log("[LOGIN] 5. Password verified");

    const sessionStarted = Date.now();
    const refreshToken = await createSession(user.id);

    console.log(
      `[LOGIN] 6. Session creation: ${Date.now() - sessionStarted}ms`,
    );

    const accessToken = generateAccessToken(user.id);

    res.cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: REFRESH_TOKEN_DURATION_MS,
    });

    console.log(`[LOGIN] SUCCESS: ${Date.now() - started}ms`);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },
      accessToken,
    });
  } catch (error) {
    console.error("[LOGIN] ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log in",
    });
  }
};

export const refresh = async (req: Request, res: Response) => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (typeof refreshToken !== "string") {
      return res.status(401).json({
        success: false,
        message: "Refresh token is required",
      });
    }

    let decoded;

    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      res.clearCookie("refreshToken", cookieOptions);

      return res.status(401).json({
        success: false,
        message: "Invalid or expired refresh token",
      });
    }

    if (
      typeof decoded === "string" ||
      decoded.type !== "refresh" ||
      typeof decoded.sub !== "string"
    ) {
      res.clearCookie("refreshToken", cookieOptions);

      return res.status(401).json({
        success: false,
        message: "Invalid refresh token",
      });
    }

    const session = await prisma.authSession.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
    });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      session.userId !== decoded.sub
    ) {
      res.clearCookie("refreshToken", cookieOptions);

      return res.status(401).json({
        success: false,
        message: "Refresh session is invalid or expired",
      });
    }

    const newRefreshToken = generateRefreshToken(session.userId);
    const newTokenHash = hashToken(newRefreshToken);

    const rotated = await prisma.$transaction(async (tx) => {
      const result = await tx.authSession.updateMany({
        where: {
          id: session.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { revokedAt: new Date() },
      });

      if (result.count !== 1) return false;

      await tx.authSession.create({
        data: {
          userId: session.userId,
          tokenHash: newTokenHash,
          expiresAt: new Date(Date.now() + REFRESH_TOKEN_DURATION_MS),
        },
      });

      return true;
    });

    if (!rotated) {
      res.clearCookie("refreshToken", cookieOptions);

      return res.status(401).json({
        success: false,
        message: "Refresh token has already been used",
      });
    }

    const accessToken = generateAccessToken(session.userId);

    res.cookie("refreshToken", newRefreshToken, {
      ...cookieOptions,
      maxAge: REFRESH_TOKEN_DURATION_MS,
    });

    return res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      accessToken,
    });
  } catch (error) {
    console.error("Token refresh error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to refresh token",
    });
  }
};

export const logout = async (req: Request, res: Response) => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (typeof refreshToken === "string") {
      await prisma.authSession.updateMany({
        where: {
          tokenHash: hashToken(refreshToken),
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    }

    res.clearCookie("refreshToken", cookieOptions);

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    console.error("Logout error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log out",
    });
  }
};
