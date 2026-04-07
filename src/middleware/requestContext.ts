import { NextFunction, Request, Response } from "express";
import { randomUUID } from "crypto";
import { config } from "../config";
import { logger } from "../utils/logger";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

export const requestContext = (request: Request, response: Response, next: NextFunction): void => {
  request.requestId = request.header(config.requestIdHeader) ?? randomUUID();
  response.setHeader(config.requestIdHeader, request.requestId);

  logger.info("Incoming request", {
    requestId: request.requestId,
    route: request.path,
    method: request.method
  });

  next();
};
