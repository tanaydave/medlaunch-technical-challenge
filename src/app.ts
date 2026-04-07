import express from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { requestContext } from "./middleware/requestContext";
import { reportRoutes } from "./routes/reportRoutes";

export const createApp = () => {
  const app = express();

  app.use(express.json({ limit: "1mb" }));
  app.use(requestContext);
  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });
  app.use(reportRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
