import { Router } from "express";

import {
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
} from "../controllers/collection.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

router.use(authenticate);

router.get("/", getCollections);
router.post("/", createCollection);
router.patch("/:id", updateCollection);
router.delete("/:id", deleteCollection);

export default router;
