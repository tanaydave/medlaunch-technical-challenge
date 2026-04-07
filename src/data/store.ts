import { IdempotencyRecord, JobRecord, ReportDocument } from "../types/domain";

class InMemoryStore {
  reports = new Map<string, ReportDocument>();
  idempotencyRecords = new Map<string, IdempotencyRecord<unknown>>();
  jobs = new Map<string, JobRecord>();
}

export const store = new InMemoryStore();
