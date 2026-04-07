import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { isAppError } from "../utils/errors";
import { logger } from "../utils/logger";

export const notFoundHandler = (request: Request, response: Response): void => {
  response.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: `No route matched ${request.method} ${request.path}.`,
      details: []
    },
    requestId: request.requestId
  });
};

export const errorHandler = (
  error: unknown,
  request: Request,
  response: Response,
  _next: NextFunction
): void => {
  logger.error("Request failed", {
    requestId: request.requestId,
    route: request.path,
    error: error instanceof Error ? error.message : "Unknown error"
  });

  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "The request payload is invalid.",
        details: error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      },
      requestId: request.requestId
    });
    return;
  }

  if (isAppError(error)) {
    response.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details ?? []
      },
      requestId: request.requestId
    });
    return;
  }

  response.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
      details: []
    },
    requestId: request.requestId
  });
};
