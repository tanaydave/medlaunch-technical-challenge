import { z } from "zod";

const entrySchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(5).max(500),
  priority: z.enum(["low", "medium", "high"]),
  status: z.enum(["open", "resolved"]),
  score: z.number().min(0).max(100),
  owner: z.string().trim().min(2).max(80),
  dueDate: z.string().datetime(),
  tags: z.array(z.string().trim().min(1).max(30)).max(5)
});

const metadataSchema = z.object({
  sourceSystem: z.string().trim().min(2).max(50),
  region: z.string().trim().min(2).max(50),
  department: z.string().trim().min(2).max(50),
  costCenter: z.string().trim().min(2).max(30),
  reviewerNotes: z.string().trim().max(200).default(""),
  trend: z.enum(["up", "down", "stable"])
});

export const createReportSchema = z.object({
  businessKey: z.string().trim().min(3).max(40).regex(/^[A-Z0-9_-]+$/),
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().min(10).max(1000),
  status: z.enum(["draft", "in_review", "approved", "archived"]).default("draft"),
  category: z.string().trim().min(3).max(60),
  severity: z.enum(["low", "medium", "high", "critical"]),
  ownerTeam: z.string().trim().min(2).max(80),
  dueDate: z.string().datetime(),
  publishedAt: z.string().datetime().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).min(1).max(6),
  metadata: metadataSchema,
  entries: z.array(entrySchema).min(1).max(50)
});

export const updateModeSchema = z.enum(["merge", "replace"]).default("merge");

export const replaceReportSchema = createReportSchema.extend({
  version: z.number().int().positive(),
  reopenRequested: z.boolean().optional()
});

export const mergeReportSchema = createReportSchema
  .partial()
  .extend({
    version: z.number().int().positive(),
    reopenRequested: z.boolean().optional(),
    metadata: metadataSchema.partial().optional(),
    entries: z.array(entrySchema).min(1).max(50).optional()
  });

export const getReportQuerySchema = z.object({
  view: z.enum(["default", "summary"]).optional(),
  include: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),
  entryStatus: z.enum(["open", "resolved"]).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  sortBy: z.enum(["createdAt", "updatedAt", "score", "dueDate", "priority"]).default("updatedAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc")
});
