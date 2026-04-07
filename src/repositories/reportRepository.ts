import { store } from "../data/store";
import { ReportDocument } from "../types/domain";

export class ReportRepository {
  getById(id: string): ReportDocument | undefined {
    return store.reports.get(id);
  }

  getByBusinessKey(businessKey: string): ReportDocument | undefined {
    return [...store.reports.values()].find((report) => report.businessKey === businessKey);
  }

  save(report: ReportDocument): ReportDocument {
    store.reports.set(report.id, report);
    return report;
  }

  update(report: ReportDocument): ReportDocument {
    store.reports.set(report.id, report);
    return report;
  }
}

export const reportRepository = new ReportRepository();
