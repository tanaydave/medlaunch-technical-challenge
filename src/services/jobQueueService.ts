import { randomUUID } from "crypto";
import { store } from "../data/store";
import { JobRecord } from "../types/domain";
import { logger } from "../utils/logger";
import { reportRepository } from "../repositories/reportRepository";

export class JobQueueService {
  private intervalHandle?: NodeJS.Timeout;

  start(): void {
    if (this.intervalHandle) {
      return;
    }

    this.intervalHandle = setInterval(() => {
      void this.processReadyJobs();
    }, 1500);
  }

  enqueueReportCreatedJob(reportId: string): void {
    const now = new Date().toISOString();
    const job: JobRecord = {
      id: randomUUID(),
      type: "report_created_notification",
      reportId,
      attempts: 0,
      maxAttempts: 3,
      state: "queued",
      nextRunAt: Date.now(),
      createdAt: now,
      updatedAt: now
    };
    store.jobs.set(job.id, job);
  }

  private async processReadyJobs(): Promise<void> {
    const now = Date.now();
    const jobs = [...store.jobs.values()].filter(
      (job) => (job.state === "queued" || job.state === "retry_wait") && job.nextRunAt <= now
    );

    for (const job of jobs) {
      const report = reportRepository.getById(job.reportId);
      if (!report) {
        job.state = "dead_letter";
        job.lastError = "Report not found for queued job.";
        job.updatedAt = new Date().toISOString();
        continue;
      }

      try {
        job.attempts += 1;
        job.updatedAt = new Date().toISOString();

        if (report.businessKey.includes("deadletter")) {
          throw new Error("Simulated downstream notification failure.");
        }

        report.sideEffect = {
          state: "processed",
          attempts: job.attempts
        };
        reportRepository.update(report);
        job.state = "completed";
        logger.info("Processed background job", { reportId: report.id, jobId: job.id });
      } catch (error) {
        job.lastError = error instanceof Error ? error.message : "Unknown job failure";
        if (job.attempts >= job.maxAttempts) {
          job.state = "dead_letter";
          report.sideEffect = {
            state: "dead_letter",
            attempts: job.attempts,
            lastError: job.lastError
          };
        } else {
          job.state = "retry_wait";
          job.nextRunAt = Date.now() + job.attempts * 2000;
          report.sideEffect = {
            state: "failed",
            attempts: job.attempts,
            lastError: job.lastError
          };
        }
        reportRepository.update(report);
        logger.error("Background job failed", {
          reportId: report.id,
          jobId: job.id,
          attempts: job.attempts,
          error: job.lastError
        });
      }
    }
  }
}

export const jobQueueService = new JobQueueService();
