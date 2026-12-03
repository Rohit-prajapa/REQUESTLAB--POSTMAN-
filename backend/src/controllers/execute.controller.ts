import type { Response } from "express";
import { z } from "zod";

import type { AuthenticatedRequest } from "../middleware/auth.middleware.js";
import { executeSafeRequest } from "../security/http-client.js";

const MAX_REQUEST_BODY_SIZE = 1024 * 1024;

const executeSchema = z.object({
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
  url: z.string().trim().url().max(2048),
  headers: z.record(z.string(), z.string()).default({}),
  body: z.unknown().optional(),
});

const blockedHeaders = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "proxy-authorization",
  "proxy-authenticate",
  "proxy-connection",
  "keep-alive",
  "upgrade",
  "te",
  "trailer",
]);

export const executeRequest = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const parsed = executeSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid API request",
        errors: parsed.error.flatten(),
      });
    }

    const { method, url, headers, body } = parsed.data;

    const entries = Object.entries(headers);

    if (entries.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Maximum 50 headers are allowed",
      });
    }

    if ((method === "GET" || method === "HEAD") && body !== undefined) {
      return res.status(400).json({
        success: false,
        message: `${method} requests cannot contain a body`,
      });
    }

    if (body !== undefined) {
      let serializedBody: string;

      try {
        serializedBody = JSON.stringify(body);
      } catch {
        return res.status(400).json({
          success: false,
          message: "Request body must be JSON serializable",
        });
      }

      if (Buffer.byteLength(serializedBody, "utf8") > MAX_REQUEST_BODY_SIZE) {
        return res.status(413).json({
          success: false,
          message: "Request body exceeds the 1 MB limit",
        });
      }
    }

    const safeHeaders: Record<string, string> = {};
    const seenHeaders = new Set<string>();

    for (const [key, value] of entries) {
      const trimmedKey = key.trim();
      const normalizedKey = trimmedKey.toLowerCase();

      if (
        !/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(trimmedKey) ||
        blockedHeaders.has(normalizedKey) ||
        seenHeaders.has(normalizedKey) ||
        /[\r\n]/.test(value) ||
        value.length > 8192
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid or restricted request header",
        });
      }

      seenHeaders.add(normalizedKey);
      safeHeaders[trimmedKey] = value;
    }

    const startTime = performance.now();

    const result = await executeSafeRequest({
      method,
      url,
      headers: safeHeaders,
      body,
    });

    const responseTime = Math.round(performance.now() - startTime);

    return res.status(200).json({
      success: true,
      response: {
        status: result.status,
        statusText: result.statusText,
        headers: {
          "content-type": result.headers["content-type"],
          "content-length": result.headers["content-length"],
          "cache-control": result.headers["cache-control"],
        },
        data: result.data,
        responseTime,
      },
    });
  } catch {
    return res.status(502).json({
      success: false,
      message: "The target API request could not be completed",
    });
  }
};
