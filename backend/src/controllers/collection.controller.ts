import type { Response } from "express";
import { z } from "zod";

import { prisma } from "../config/database.js";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.js";

const createCollectionSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
});

const updateCollectionSchema = createCollectionSchema.partial();

export const getCollections = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const collections = await prisma.collection.findMany({
      where: { userId: req.userId! },
      include: {
        _count: {
          select: { requests: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      collections,
    });
  } catch (error) {
    console.error("Get collections error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve collections",
    });
  }
};

export const createCollection = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const parsed = createCollectionSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection data",
        errors: parsed.error.flatten(),
      });
    }

    const collection = await prisma.collection.create({
      data: {
        ...parsed.data,
        userId: req.userId!,
      },
    });

    return res.status(201).json({
      success: true,
      collection,
    });
  } catch (error) {
    console.error("Create collection error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create collection",
    });
  }
};

export const updateCollection = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const parsed = updateCollectionSchema.safeParse(req.body);

    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide valid collection details",
      });
    }

    const collectionId = String(req.params.id);

    const collection = await prisma.collection.findFirst({
      where: {
        id: collectionId,
        userId: req.userId!,
      },
    });

    if (!collection) {
      return res.status(404).json({
        success: false,
        message: "Collection not found",
      });
    }

    const updatedCollection = await prisma.collection.update({
      where: { id: collection.id },
      data: parsed.data,
    });

    return res.status(200).json({
      success: true,
      collection: updatedCollection,
    });
  } catch (error) {
    console.error("Update collection error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update collection",
    });
  }
};

export const deleteCollection = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const collectionId = String(req.params.id);

    const collection = await prisma.collection.findFirst({
      where: {
        id: collectionId,
        userId: req.userId!,
      },
      select: { id: true },
    });

    if (!collection) {
      return res.status(404).json({
        success: false,
        message: "Collection not found",
      });
    }

    await prisma.collection.delete({
      where: { id: collection.id },
    });

    return res.status(200).json({
      success: true,
      message: "Collection deleted successfully",
    });
  } catch (error) {
    console.error("Delete collection error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete collection",
    });
  }
};
