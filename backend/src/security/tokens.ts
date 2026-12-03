import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";

const ACCESS_TOKEN_EXPIRY: SignOptions["expiresIn"] = "15m";
const REFRESH_TOKEN_EXPIRY: SignOptions["expiresIn"] = "7d";

export const generateAccessToken = (userId: string): string => {
  return jwt.sign({ type: "access" }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: ACCESS_TOKEN_EXPIRY,
    algorithm: "HS256",
  });
};

export const generateRefreshToken = (userId: string): string => {
  return jwt.sign({ type: "refresh" }, env.JWT_REFRESH_SECRET, {
    subject: userId,
    expiresIn: REFRESH_TOKEN_EXPIRY,
    algorithm: "HS256",
  });
};

export const verifyAccessToken = (token: string) => {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
  });
};

export const verifyRefreshToken = (token: string) => {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, {
    algorithms: ["HS256"],
  });
};
