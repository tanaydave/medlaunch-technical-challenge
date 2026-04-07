import { Request, Response } from "express";
import { createReportSchema, getReportQuerySchema, mergeReportSchema, replaceReportSchema, updateModeSchema } from "../validators/reportSchemas";
import { reportService } from "../services/reportService";
import { config } from "../config";

export class ReportController {
  getReport(request: Request, response: Response): void {
    const query = getReportQuerySchema.parse(request.query);
    const report = reportService.getReportById(String(request.params.id), query);

    response.setHeader("etag", `"${"version" in report ? report.version : 0}"`);
    response.json({
      data: report,
      requestId: request.requestId
    });
  }

  createReport(request: Request, response: Response): void {
    const parsed = createReportSchema.parse(request.body);
    const result = reportService.createReport(
      parsed as never,
      request.user!,
      request.header(config.idempotencyHeader) ?? undefined
    );

    response
      .status(201)
      .location(result.location)
      .json({
        data: result.report,
        requestId: request.requestId
      });
  }

  updateReport(request: Request, response: Response): void {
    const mode = updateModeSchema.parse(request.query.mode ?? "merge");
    const payload = mode === "replace" ? replaceReportSchema.parse(request.body) : mergeReportSchema.parse(request.body);
    const updated = reportService.updateReport(
      String(request.params.id),
      payload as unknown as Record<string, unknown>,
      request.user!,
      mode,
      request.header(config.idempotencyHeader) ?? undefined,
      request.header("if-match") ?? undefined
    );

    response.setHeader("etag", `"${updated.version}"`);
    response.json({
      data: updated,
      requestId: request.requestId
    });
  }

  async uploadAttachment(request: Request, response: Response): Promise<void> {
    if (!request.file) {
      response.status(400).json({
        error: {
          code: "MISSING_FILE",
          message: "A multipart file field named attachment is required.",
          details: []
        },
        requestId: request.requestId
      });
      return;
    }

    const result = await reportService.attachFile(String(request.params.id), request.user!, request.file);
    response.status(201).json({
      data: result,
      requestId: request.requestId
    });
  }

  async downloadAttachment(request: Request, response: Response): Promise<void> {
    const { attachment, fileContent } = await reportService.readAttachmentContent(String(request.params.token));
    response.setHeader("content-type", attachment.mimeType);
    response.setHeader("content-disposition", `attachment; filename="${attachment.fileName}"`);
    response.send(fileContent);
  }
}

export const reportController = new ReportController();
