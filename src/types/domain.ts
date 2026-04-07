export type UserRole = "reader" | "editor" | "admin";

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
  name: string;
}

export type ReportStatus = "draft" | "in_review" | "approved" | "archived";
export type EntryPriority = "low" | "medium" | "high";
export type EntryStatus = "open" | "resolved";
export type DeliveryTrend = "up" | "down" | "stable";

export interface ReportEntry {
  id: string;
  title: string;
  description: string;
  priority: EntryPriority;
  status: EntryStatus;
  score: number;
  owner: string;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
}

export interface ReportMetadata {
  sourceSystem: string;
  region: string;
  department: string;
  costCenter: string;
  reviewerNotes: string;
  trend: DeliveryTrend;
}

export interface AttachmentRecord {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
  storageKey: string;
}

export interface AuditEntry {
  id: string;
  action: "created" | "updated" | "attachment_uploaded" | "status_changed";
  actorId: string;
  actorRole: UserRole;
  timestamp: string;
  summary: string;
  before?: unknown;
  after?: unknown;
}

export interface ReportDocument {
  id: string;
  businessKey: string;
  title: string;
  description: string;
  status: ReportStatus;
  category: string;
  severity: "low" | "medium" | "high" | "critical";
  ownerTeam: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  dueDate: string;
  publishedAt?: string;
  tags: string[];
  metadata: ReportMetadata;
  entries: ReportEntry[];
  attachments: AttachmentRecord[];
  auditLog: AuditEntry[];
  version: number;
  sideEffect: {
    state: "pending" | "processed" | "failed" | "dead_letter";
    attempts: number;
    lastError?: string;
  };
}

export interface JobRecord {
  id: string;
  type: "report_created_notification";
  reportId: string;
  attempts: number;
  maxAttempts: number;
  state: "queued" | "retry_wait" | "completed" | "dead_letter";
  nextRunAt: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IdempotencyRecord<T> {
  key: string;
  scope: string;
  requestHash: string;
  response: T;
  createdAt: string;
}
