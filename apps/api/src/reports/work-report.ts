import writeExcelFile, { type Row } from "write-excel-file/node";

import type { WorkReportFilter } from "@pacd/contracts";

import type { WorkReportRow } from "../modules/dashboard-service.ts";

const headerStyle = { backgroundColor: "#123A63", color: "#FFFFFF", fontWeight: "bold" as const, wrap: true };
const evenRowStyle = { backgroundColor: "#F3F7FB", wrap: true };
const oddRowStyle = { wrap: true };

export interface WorkReportSheet {
  columns: Array<{ width: number }>;
  data: Row[];
  sheet: string;
  stickyRowsCount: number;
}

function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

function sheetName(role: string, name: string, used: Set<string>): string {
  const base = `${role} - ${name}`.replace(/[\\/?*:[\]]/g, "-").slice(0, 31) || role;
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) {
    const tail = ` ${suffix++}`;
    candidate = `${base.slice(0, 31 - tail.length)}${tail}`;
  }
  used.add(candidate);
  return candidate;
}

function dataRow(values: ReadonlyArray<string | number>, index: number): Row {
  const style = index % 2 === 0 ? evenRowStyle : oddRowStyle;
  return values.map((value) => ({ ...style, value }));
}

function header(values: ReadonlyArray<string>): Row {
  return values.map((value) => ({ ...headerStyle, value }));
}

export function createWorkReportSheets(rows: ReadonlyArray<WorkReportRow>, filter: WorkReportFilter): WorkReportSheet[] {
  const summaryRows: Row[] = [header(["Employee", "Employee code", "Role", "Period", "Work items", "Completed", "Active time"])];
  const groups = new Map<string, WorkReportRow[]>();
  for (const item of rows) {
    const key = `${item.role}\u0000${item.employeeCode}\u0000${item.assigneeName}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  const sheets: WorkReportSheet[] = [];
  const used = new Set<string>(["Summary"]);
  for (const employeeRows of groups.values()) {
    const first = employeeRows[0]!;
    summaryRows.push(dataRow([
      first.assigneeName,
      first.employeeCode,
      first.role,
      `${filter.from} to ${filter.to}`,
      employeeRows.length,
      employeeRows.filter((item) => item.completedAt !== null).length,
      duration(employeeRows.reduce((sum, item) => sum + item.activeSecondsInPeriod, 0)),
    ], summaryRows.length));

    const data: Row[] = [header(["Parent work", "Work", "Notes", "Creator", "Created", "First started", "Completed", "Approx. due", "Current status", "Active in period"])];
    for (const item of employeeRows) {
      data.push(dataRow([
        item.parentTitle ?? "Top-level work",
        item.title,
        item.notes || "-",
        item.createdByName,
        item.createdAt,
        item.firstStartedAt ?? "-",
        item.completedAt ?? "-",
        item.dueDate,
        item.status,
        duration(item.activeSecondsInPeriod),
      ], data.length));
    }
    sheets.push({
      columns: [28, 32, 42, 24, 22, 22, 22, 16, 16, 18].map((width) => ({ width })),
      data,
      sheet: sheetName(first.role, first.assigneeName, used),
      stickyRowsCount: 1,
    });
  }

  if (!rows.length) summaryRows.push(dataRow(["No work matched the selected period", "", "", `${filter.from} to ${filter.to}`, 0, 0, "0h 0m"], 1));
  return [{
    columns: [26, 18, 12, 24, 14, 14, 16].map((width) => ({ width })),
    data: summaryRows,
    sheet: "Summary",
    stickyRowsCount: 1,
  }, ...sheets];
}

export async function buildWorkReport(rows: ReadonlyArray<WorkReportRow>, filter: WorkReportFilter): Promise<Uint8Array> {
  const buffer = await writeExcelFile(createWorkReportSheets(rows, filter)).toBuffer();
  return new Uint8Array(buffer);
}
