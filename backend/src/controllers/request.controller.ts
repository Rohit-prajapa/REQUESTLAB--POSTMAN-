import type { Response } from "express";
import { z } from "zod";
import { HttpMethod, Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/database.js";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.js";

const headerSchema = z.object({
  key: z.string().trim().min(1).max(256),
  value: z.string().max(8192),
  enabled: z.boolean().default(true),
});

const createRequestSchema = z.object({
  name: z.string().trim().min(1).max(100),
  method: z.nativeEnum(HttpMethod).default(HttpMethod.GET),
  url: z.string().trim().url().max(2048),
  queryParams: z.record(z.string(), z.unknown()).optional(),
  body: z
    .unknown()
    .refine((value) => value !== null)
    .optional(),
  headers: z.array(headerSchema).max(100).default([]),
});

const updateRequestSchema = createRequestSchema.partial();

export const getRequests = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const collectionId = String(req.params.collectionId);

    const collection = await prisma.collection.findFirst({
      where: {
        id: collectionId,
        userId: req.userId,
      },
    });

    if (!collection) {
      return res.status(404).json({
        success: false,
        message: "Collection not found.",
      });
    }

    const requests = await prisma.apiRequest.findMany({
      where: { collectionId },
      include: { headers: true },
      orderBy: { updatedAt: "desc" },
    });

    return res.json({
      success: true,
      requests,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch requests.",
    });
  }
};

export const createRequest = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const collectionId = String(req.params.collectionId);
    const parsed = createRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid request data.",
        errors: parsed.error.flatten(),
      });
    }

    const collection = await prisma.collection.findFirst({
      where: {
        id: collectionId,
        userId: req.userId,
      },
    });

    if (!collection) {
      return res.status(404).json({
        success: false,
        message: "Collection not found.",
      });
    }

    const { headers, queryParams, body, ...data } = parsed.data;

    const request = await prisma.apiRequest.create({
      data: {
        ...data,
        collectionId,
        ...(queryParams !== undefined
          ? {
              queryParams: queryParams as Prisma.InputJsonValue,
            }
          : {}),
        ...(body !== undefined
          ? {
              body: body as Prisma.InputJsonValue,
            }
          : {}),
        headers: {
          create: headers,
        },
      },
      include: { headers: true },
    });

    return res.status(201).json({
      success: true,
      message: "Request created successfully.",
      request,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to create request.",
    });
  }
};

export const updateRequest = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const requestId = String(req.params.id);
    const parsed = updateRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid request data.",
        errors: parsed.error.flatten(),
      });
    }

    const existing = await prisma.apiRequest.findFirst({
      where: {
        id: requestId,
        collection: {
          userId: req.userId,
        },
      },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Request not found.",
      });
    }

    const { headers, queryParams, body, ...data } = parsed.data;

    const request = await prisma.$transaction(async (tx) => {
      if (headers !== undefined) {
        await tx.requestHeader.deleteMany({
          where: { requestId },
        });
      }

      return tx.apiRequest.update({
        where: { id: requestId },
        data: {
          ...data,

          ...(queryParams !== undefined
            ? {
                queryParams: queryParams as Prisma.InputJsonValue,
              }
            : {}),

          ...(body !== undefined
            ? {
                body: body as Prisma.InputJsonValue,
              }
            : {}),

          ...(headers !== undefined
            ? {
                headers: {
                  create: headers,
                },
              }
            : {}),
        },
        include: { headers: true },
      });
    });

    return res.json({
      success: true,
      message: "Request updated successfully.",
      request,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to update request.",
    });
  }
};

export const deleteRequest = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const requestId = String(req.params.id);

    const existing = await prisma.apiRequest.findFirst({
      where: {
        id: requestId,
        collection: {
          userId: req.userId,
        },
      },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Request not found.",
      });
    }

    await prisma.apiRequest.delete({
      where: { id: requestId },
    });

    return res.json({
      success: true,
      message: "Request deleted successfully.",
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to delete request.",
    });
  }
};
