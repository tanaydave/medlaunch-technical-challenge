import { NextFunction, Request, Response } from "express";
import { authService } from "../services/authService";
import { AppError } from "../utils/errors";
import { AuthenticatedUser, UserRole } from "../types/domain";

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const authenticate = (request: Request, _response: Response, next: NextFunction): void => {
  const header = request.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    next(new AppError(401, "MISSING_AUTH", "A Bearer token is required."));
    return;
  }

  request.user = authService.verifyToken(header.replace("Bearer ", ""));
  next();
};

export const authorize =
  (...roles: UserRole[]) =>
  (request: Request, _response: Response, next: NextFunction): void => {
    if (!request.user) {
      next(new AppError(401, "MISSING_AUTH", "Authentication is required."));
      return;
    }

    if (!roles.includes(request.user.role)) {
      next(new AppError(403, "FORBIDDEN", "You do not have permission to perform this action."));
      return;
    }

    next();
  };
