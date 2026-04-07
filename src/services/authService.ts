import jwt from "jsonwebtoken";
import { config } from "../config";
import { AppError } from "../utils/errors";
import { AuthenticatedUser, UserRole } from "../types/domain";

interface TokenPayload {
  sub: string;
  role: UserRole;
  name: string;
}

const demoUsers: AuthenticatedUser[] = [
  { userId: "user-reader", role: "reader", name: "Rita Reader" },
  { userId: "user-editor", role: "editor", name: "Eddie Editor" },
  { userId: "user-admin", role: "admin", name: "Ava Admin" }
];

export class AuthService {
  generateToken(user: AuthenticatedUser): string {
    return jwt.sign({ role: user.role, name: user.name }, config.jwtSecret, {
      subject: user.userId,
      expiresIn: "12h"
    });
  }

  verifyToken(token: string): AuthenticatedUser {
    try {
      const decoded = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload & TokenPayload;
      return {
        userId: decoded.sub ?? "",
        role: decoded.role,
        name: decoded.name
      };
    } catch {
      throw new AppError(401, "INVALID_TOKEN", "The access token is missing or invalid.");
    }
  }

  getDemoTokens(): Record<UserRole, string> {
    return {
      reader: this.generateToken(demoUsers[0]),
      editor: this.generateToken(demoUsers[1]),
      admin: this.generateToken(demoUsers[2])
    };
  }
}

export const authService = new AuthService();
