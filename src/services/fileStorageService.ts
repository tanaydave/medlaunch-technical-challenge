import { promises as fs } from "fs";
import path from "path";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { AppError } from "../utils/errors";

interface DownloadTokenPayload {
  reportId: string;
  attachmentId: string;
  storageKey: string;
}

export class FileStorageService {
  async saveFile(reportId: string, attachmentId: string, originalName: string, buffer: Buffer): Promise<string> {
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const directory = path.join(config.uploadDirectory, reportId);
    await fs.mkdir(directory, { recursive: true });
    const storageKey = path.join(directory, `${attachmentId}-${safeName}`);
    await fs.writeFile(storageKey, buffer);
    return storageKey;
  }

  generateDownloadToken(payload: DownloadTokenPayload): string {
    return jwt.sign(payload, config.downloadSecret, {
      expiresIn: config.downloadTokenTtlSeconds
    });
  }

  verifyDownloadToken(token: string): DownloadTokenPayload {
    try {
      return jwt.verify(token, config.downloadSecret) as DownloadTokenPayload;
    } catch {
      throw new AppError(401, "INVALID_DOWNLOAD_TOKEN", "The download token is invalid or expired.");
    }
  }

  async readFile(storageKey: string): Promise<Buffer> {
    return fs.readFile(storageKey);
  }
}

export const fileStorageService = new FileStorageService();
