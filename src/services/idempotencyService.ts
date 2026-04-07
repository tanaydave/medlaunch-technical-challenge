import { createHash } from "crypto";
import { store } from "../data/store";
import { IdempotencyRecord } from "../types/domain";
import { AppError } from "../utils/errors";

export class IdempotencyService {
  private buildStorageKey(scope: string, key: string): string {
    return `${scope}:${key}`;
  }

  createRequestHash(payload: unknown): string {
    return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  getExisting<T>(scope: string, key: string, requestHash: string): T | undefined {
    const record = store.idempotencyRecords.get(
      this.buildStorageKey(scope, key)
    ) as IdempotencyRecord<T> | undefined;

    if (!record) {
      return undefined;
    }

    if (record.requestHash !== requestHash) {
      throw new AppError(
        409,
        "IDEMPOTENCY_CONFLICT",
        "The same idempotency key was reused with a different request payload."
      );
    }

    return record.response;
  }

  store<T>(scope: string, key: string, requestHash: string, response: T): void {
    store.idempotencyRecords.set(this.buildStorageKey(scope, key), {
      key,
      scope,
      requestHash,
      response,
      createdAt: new Date().toISOString()
    });
  }
}

export const idempotencyService = new IdempotencyService();
