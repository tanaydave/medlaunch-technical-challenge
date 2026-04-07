import { reportRepository } from "./repositories/reportRepository";
import { ReportDocument } from "./types/domain";

const seededAt = new Date().toISOString();

const seededReport: ReportDocument = {
  id: "11111111-1111-4111-8111-111111111111",
  businessKey: "OPS_Q2_2026",
  title: "Q2 Operations Stability Report",
  description: "Tracks operational stability risks and remediation items for Q2.",
  status: "in_review",
  category: "Operations",
  severity: "high",
  ownerTeam: "Platform Reliability",
  createdBy: "user-admin",
  updatedBy: "user-admin",
  createdAt: seededAt,
  updatedAt: seededAt,
  dueDate: "2026-06-15T12:00:00.000Z",
  publishedAt: "2026-04-01T09:00:00.000Z",
  tags: ["ops", "q2", "stability"],
  metadata: {
    sourceSystem: "PagerDuty",
    region: "NA",
    department: "Engineering",
    costCenter: "ENG-42",
    reviewerNotes: "Focus on open incidents older than seven days.",
    trend: "up"
  },
  entries: [
    {
      id: "entry-1",
      title: "Reduce API timeout rate",
      description: "Investigate upstream latency spikes impacting report ingestion.",
      priority: "high",
      status: "open",
      score: 82,
      owner: "Alice",
      dueDate: "2026-04-20T10:00:00.000Z",
      createdAt: seededAt,
      updatedAt: seededAt,
      tags: ["latency", "api"]
    },
    {
      id: "entry-2",
      title: "Complete failover drill",
      description: "Run the quarterly database failover exercise and document findings.",
      priority: "medium",
      status: "resolved",
      score: 70,
      owner: "Bob",
      dueDate: "2026-04-18T15:00:00.000Z",
      createdAt: seededAt,
      updatedAt: seededAt,
      tags: ["dr", "database"]
    }
  ],
  attachments: [],
  auditLog: [],
  version: 1,
  sideEffect: {
    state: "processed",
    attempts: 1
  }
};

export const seedReports = (): void => {
  if (!reportRepository.getById(seededReport.id)) {
    reportRepository.save(seededReport);
  }
};
