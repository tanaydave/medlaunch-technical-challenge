import { Router } from "express";
import multer from "multer";
import { reportController } from "../controllers/reportController";
import { authenticate, authorize } from "../middleware/auth";

const upload = multer({
  storage: multer.memoryStorage()
});

export const reportRoutes = Router();

reportRoutes.get("/reports/:id", authenticate, authorize("reader", "editor", "admin"), (request, response) =>
  reportController.getReport(request, response)
);

reportRoutes.post("/reports", authenticate, authorize("editor", "admin"), (request, response) =>
  reportController.createReport(request, response)
);

reportRoutes.put("/reports/:id", authenticate, authorize("editor", "admin"), (request, response) =>
  reportController.updateReport(request, response)
);

reportRoutes.post(
  "/reports/:id/attachment",
  authenticate,
  authorize("editor", "admin"),
  upload.single("attachment"),
  (request, response, next) => {
    void reportController.uploadAttachment(request, response).catch(next);
  }
);

reportRoutes.get("/attachments/:token", authenticate, authorize("reader", "editor", "admin"), (request, response, next) => {
  void reportController.downloadAttachment(request, response).catch(next);
});
