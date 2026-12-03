import { Router } from "express";

import {
  getRequests,
  createRequest,
  updateRequest,
  deleteRequest,
} from "../controllers/request.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

router.use(authenticate);

router.get("/collection/:collectionId", getRequests);
router.post("/collection/:collectionId", createRequest);
router.patch("/:id", updateRequest);
router.delete("/:id", deleteRequest);

export default router;
