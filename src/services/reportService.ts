import { randomUUID } from "crypto";
import { config } from "../config";
import { reportRepository } from "../repositories/reportRepository";
import {
  AttachmentRecord,
  AuditEntry,
  AuthenticatedUser,
  ReportDocument,
  ReportEntry
} from "../types/domain";
import { AppError } from "../utils/errors";
import { sanitizeValue } from "../utils/sanitize";
import { fileStorageService } from "./fileStorageService";
import { idempotencyService } from "./idempotencyService";
import { jobQueueService } from "./jobQueueService";

type CreateReportInput = Omit<
  ReportDocument,
  "id" | "createdAt" | "updatedAt" | "createdBy" | "updatedBy" | "attachments" | "auditLog" | "version" | "sideEffect"
>;

type ReportViewQuery = {
  view?: "default" | "summary";
  include?: string;
  page: number;
  size: number;
  entryStatus?: "open" | "resolved";
  priority?: "low" | "medium" | "high";
  sortBy: "createdAt" | "updatedAt" | "score" | "dueDate" | "priority";
  sortOrder: "asc" | "desc";
};

export class ReportService {
  createReport(input: CreateReportInput, user: AuthenticatedUser, idempotencyKey?: string) {
    const sanitizedInput = sanitizeValue(input) as CreateReportInput;
    const requestHash = idempotencyKey
      ? idempotencyService.createRequestHash({ sanitizedInput, userId: user.userId })
      : undefined;

    if (idempotencyKey && requestHash) {
      const existing = idempotencyService.getExisting<{ report: ReportDocument; location: string }>(
        "POST:/reports",
        idempotencyKey,
        requestHash
      );
      if (existing) {
        return existing;
      }
    }

    if (reportRepository.getByBusinessKey(sanitizedInput.businessKey)) {
      throw new AppError(409, "DUPLICATE_BUSINESS_KEY", "A report with that business key already exists.");
    }

    this.enforceBusinessRulesOnCreate(sanitizedInput, user);

    const now = new Date().toISOString();
    const report: ReportDocument = {
      id: randomUUID(),
      ...sanitizedInput,
      entries: sanitizedInput.entries.map((entry) => this.createEntry(entry)),
      createdAt: now,
      updatedAt: now,
      createdBy: user.userId,
      updatedBy: user.userId,
      attachments: [],
      version: 1,
      sideEffect: {
        state: "pending",
        attempts: 0
      },
      auditLog: [
        this.createAuditEntry(user, "created", "Report created", undefined, {
          businessKey: sanitizedInput.businessKey,
          status: sanitizedInput.status
        })
      ]
    };

    reportRepository.save(report);
    jobQueueService.enqueueReportCreatedJob(report.id);

    const response = {
      report,
      location: `/reports/${report.id}`
    };

    if (idempotencyKey && requestHash) {
      idempotencyService.store("POST:/reports", idempotencyKey, requestHash, response);
    }

    return response;
  }

  getReportById(id: string, query: ReportViewQuery) {
    const report = this.requireReport(id);
    const includes = new Set((query.include ?? "entries,attachments,metrics,metadata").split(",").filter(Boolean));
    const filteredEntries = this.applyEntryFiltering(report.entries, query);
    const paginatedEntries = filteredEntries.slice((query.page - 1) * query.size, query.page * query.size);
    const metrics = this.computeMetrics(report);

    if (query.view === "summary") {
      return {
        id: report.id,
        businessKey: report.businessKey,
        title: report.title,
        status: report.status,
        severity: report.severity,
        ownerTeam: report.ownerTeam,
        version: report.version,
        derivedStatus: metrics.derivedStatus,
        openEntryCount: metrics.openEntryCount,
        averageScore: metrics.averageScore,
        attachmentCount: report.attachments.length,
        nextDueDate: metrics.nextDueDate,
        sideEffectState: report.sideEffect.state
      };
    }

    const response: Record<string, unknown> = {
      id: report.id,
      businessKey: report.businessKey,
      title: report.title,
      description: report.description,
      status: report.status,
      category: report.category,
      severity: report.severity,
      ownerTeam: report.ownerTeam,
      createdBy: report.createdBy,
      updatedBy: report.updatedBy,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
      dueDate: report.dueDate,
      publishedAt: report.publishedAt,
      tags: report.tags,
      version: report.version,
      sideEffect: report.sideEffect
    };

    if (includes.has("metadata")) {
      response.metadata = report.metadata;
    }
    if (includes.has("entries")) {
      response.entries = paginatedEntries;
      response.entryPagination = {
        page: query.page,
        size: query.size,
        total: filteredEntries.length
      };
    }
    if (includes.has("attachments")) {
      response.attachments = report.attachments.map((attachment) => ({
        id: attachment.id,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        size: attachment.size,
        uploadedAt: attachment.uploadedAt,
        uploadedBy: attachment.uploadedBy
      }));
    }
    if (includes.has("metrics")) {
      response.metrics = metrics;
    }
    if (includes.has("audit")) {
      response.auditLog = report.auditLog;
    }

    return response;
  }

  updateReport(
    id: string,
    payload: Record<string, unknown>,
    user: AuthenticatedUser,
    mode: "merge" | "replace",
    idempotencyKey?: string,
    ifMatch?: string
  ) {
    const existing = this.requireReport(id);
    const requestHash = idempotencyKey
      ? idempotencyService.createRequestHash({ payload, userId: user.userId, mode, ifMatch })
      : undefined;

    if (idempotencyKey && requestHash) {
      const cached = idempotencyService.getExisting<ReportDocument>(
        `PUT:/reports/${id}`,
        idempotencyKey,
        requestHash
      );
      if (cached) {
        return cached;
      }
    }

    const payloadVersion = Number(payload.version);
    if (!Number.isFinite(payloadVersion) || payloadVersion !== existing.version) {
      throw new AppError(
        409,
        "VERSION_CONFLICT",
        "The report version does not match the current persisted version.",
        [{ field: "version", message: "Refresh the report and retry with the latest version." }]
      );
    }

    if (ifMatch && ifMatch !== `"${existing.version}"`) {
      throw new AppError(
        412,
        "ETAG_MISMATCH",
        "The If-Match header does not match the current resource version."
      );
    }

    this.enforceBusinessRulesOnUpdate(existing, payload, user);

    const merged = mode === "replace" ? this.buildReplacement(existing, payload) : this.buildMerge(existing, payload);
    merged.updatedAt = new Date().toISOString();
    merged.updatedBy = user.userId;
    merged.version = existing.version + 1;
    merged.auditLog = [
      ...existing.auditLog,
      this.createAuditEntry(user, "updated", "Report updated", this.auditSnapshot(existing), this.auditSnapshot(merged))
    ];

    reportRepository.update(merged);

    if (idempotencyKey && requestHash) {
      idempotencyService.store(`PUT:/reports/${id}`, idempotencyKey, requestHash, merged);
    }

    return merged;
  }

  async attachFile(
    reportId: string,
    user: AuthenticatedUser,
    file: Express.Multer.File
  ): Promise<{ attachment: AttachmentRecord; downloadUrl: string }> {
    const report = this.requireReport(reportId);
    if (report.status === "archived" && user.role !== "admin") {
      throw new AppError(403, "ARCHIVED_REPORT", "Attachments cannot be added to archived reports.");
    }

    if (!["application/pdf", "image/png", "image/jpeg", "text/plain"].includes(file.mimetype)) {
      throw new AppError(400, "INVALID_FILE_TYPE", "Only PDF, PNG, JPEG, and text files are allowed.");
    }

    if (file.size > config.maxUploadBytes) {
      throw new AppError(400, "FILE_TOO_LARGE", "The uploaded file exceeds the size limit.");
    }

    const attachmentId = randomUUID();
    const storageKey = await fileStorageService.saveFile(report.id, attachmentId, file.originalname, file.buffer);
    const attachment: AttachmentRecord = {
      id: attachmentId,
      fileName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      uploadedAt: new Date().toISOString(),
      uploadedBy: user.userId,
      storageKey
    };

    report.attachments.push(attachment);
    report.version += 1;
    report.updatedAt = new Date().toISOString();
    report.updatedBy = user.userId;
    report.auditLog.push(
      this.createAuditEntry(user, "attachment_uploaded", "Attachment uploaded", undefined, {
        attachmentId,
        fileName: file.originalname
      })
    );
    reportRepository.update(report);

    const token = fileStorageService.generateDownloadToken({
      reportId: report.id,
      attachmentId: attachment.id,
      storageKey: attachment.storageKey
    });

    return {
      attachment,
      downloadUrl: `/attachments/${token}`
    };
  }

  async readAttachmentContent(token: string): Promise<{ attachment: AttachmentRecord; fileContent: Buffer }> {
    const payload = fileStorageService.verifyDownloadToken(token);
    const report = this.requireReport(payload.reportId);
    const attachment = report.attachments.find((item) => item.id === payload.attachmentId);

    if (!attachment || attachment.storageKey !== payload.storageKey) {
      throw new AppError(404, "ATTACHMENT_NOT_FOUND", "The requested attachment does not exist.");
    }

    const fileContent = await fileStorageService.readFile(attachment.storageKey);
    return { attachment, fileContent };
  }

  private createEntry(entry: Omit<ReportEntry, "id" | "createdAt" | "updatedAt">): ReportEntry {
    const now = new Date().toISOString();
    return {
      id: randomUUID(),
      ...entry,
      createdAt: now,
      updatedAt: now
    };
  }

  private applyEntryFiltering(entries: ReportEntry[], query: ReportViewQuery): ReportEntry[] {
    const priorityWeight = { low: 1, medium: 2, high: 3 };
    return [...entries]
      .filter((entry) => (query.entryStatus ? entry.status === query.entryStatus : true))
      .filter((entry) => (query.priority ? entry.priority === query.priority : true))
      .sort((left, right) => {
        const direction = query.sortOrder === "asc" ? 1 : -1;

        if (query.sortBy === "priority") {
          return (priorityWeight[left.priority] - priorityWeight[right.priority]) * direction;
        }

        if (query.sortBy === "score") {
          return (left.score - right.score) * direction;
        }

        return left[query.sortBy].localeCompare(right[query.sortBy]) * direction;
      });
  }

  private computeMetrics(report: ReportDocument) {
    const openEntries = report.entries.filter((entry) => entry.status === "open");
    const totalScore = report.entries.reduce((sum, entry) => sum + entry.score, 0);
    const averageScore = report.entries.length === 0 ? 0 : Number((totalScore / report.entries.length).toFixed(2));

    return {
      totalEntries: report.entries.length,
      openEntryCount: openEntries.length,
      resolvedEntryCount: report.entries.length - openEntries.length,
      averageScore,
      highPriorityCount: report.entries.filter((entry) => entry.priority === "high").length,
      attachmentCount: report.attachments.length,
      derivedStatus: report.status === "approved" && openEntries.length > 0 ? "approved_with_open_items" : report.status,
      nextDueDate: [...report.entries].sort((left, right) => left.dueDate.localeCompare(right.dueDate))[0]?.dueDate ?? null,
      staleEntryCount: report.entries.filter((entry) => {
        const ageInDays = (Date.now() - new Date(entry.updatedAt).getTime()) / (1000 * 60 * 60 * 24);
        return entry.status === "open" && ageInDays > 7;
      }).length
    };
  }

  private buildMerge(existing: ReportDocument, payload: Record<string, unknown>): ReportDocument {
    const updated: ReportDocument = {
      ...existing,
      ...payload,
      metadata: {
        ...existing.metadata,
        ...(payload.metadata as Record<string, unknown> | undefined)
      },
      entries: payload.entries
        ? (payload.entries as Omit<ReportEntry, "id" | "createdAt" | "updatedAt">[]).map((entry) => this.createEntry(entry))
        : existing.entries
    };

    if (payload.reopenRequested === true && existing.status === "approved") {
      updated.status = "in_review";
    }

    return updated;
  }

  private buildReplacement(existing: ReportDocument, payload: Record<string, unknown>): ReportDocument {
    return {
      ...existing,
      businessKey: String(payload.businessKey),
      title: String(payload.title),
      description: String(payload.description),
      status: payload.status as ReportDocument["status"],
      category: String(payload.category),
      severity: payload.severity as ReportDocument["severity"],
      ownerTeam: String(payload.ownerTeam),
      dueDate: String(payload.dueDate),
      publishedAt: payload.publishedAt ? String(payload.publishedAt) : undefined,
      tags: payload.tags as string[],
      metadata: payload.metadata as ReportDocument["metadata"],
      entries: (payload.entries as Omit<ReportEntry, "id" | "createdAt" | "updatedAt">[]).map((entry) =>
        this.createEntry(entry)
      ),
      attachments: existing.attachments,
      auditLog: existing.auditLog,
      sideEffect: existing.sideEffect
    };
  }

  private createAuditEntry(
    user: AuthenticatedUser,
    action: AuditEntry["action"],
    summary: string,
    before?: unknown,
    after?: unknown
  ): AuditEntry {
    return {
      id: randomUUID(),
      action,
      actorId: user.userId,
      actorRole: user.role,
      timestamp: new Date().toISOString(),
      summary,
      before,
      after
    };
  }

  private auditSnapshot(report: ReportDocument) {
    return {
      title: report.title,
      status: report.status,
      ownerTeam: report.ownerTeam,
      severity: report.severity,
      version: report.version
    };
  }

  private requireReport(id: string): ReportDocument {
    const report = reportRepository.getById(id);
    if (!report) {
      throw new AppError(404, "REPORT_NOT_FOUND", "The requested report does not exist.");
    }
    return report;
  }

  private enforceBusinessRulesOnCreate(report: CreateReportInput, user: AuthenticatedUser): void {
    if (report.status === "approved" && user.role !== "admin") {
      throw new AppError(
        403,
        "APPROVAL_RESTRICTED",
        "Only admins can create a report directly in approved status."
      );
    }
  }

  private enforceBusinessRulesOnUpdate(
    existing: ReportDocument,
    payload: Record<string, unknown>,
    user: AuthenticatedUser
  ): void {
    if (existing.status === "approved" && user.role === "editor" && payload.reopenRequested !== true) {
      throw new AppError(
        403,
        "REOPEN_REQUIRED",
        "Approved reports require reopenRequested=true before an editor can modify them."
      );
    }

    if (payload.status === "approved" && user.role === "editor") {
      throw new AppError(
        403,
        "APPROVAL_RESTRICTED",
        "Editors cannot move a report directly into approved status."
      );
    }
  }
}

export const reportService = new ReportService();
