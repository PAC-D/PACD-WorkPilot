import assert from "node:assert/strict";
import test from "node:test";

import { buildWorkReport, createWorkReportSheets } from "./work-report.ts";

const reportRows = [
  { activeSecondsInPeriod: 3600, assigneeName: "Amina User", completedAt: "2026-12-10T08:00:00.000Z", createdAt: "2026-12-10T04:00:00.000Z",
    createdByName: "Admin", dueDate: "2026-12-12", employeeCode: "EMP-1", id: "one", notes: "Prepare files",
    firstStartedAt: "2026-12-10T05:00:00.000Z", parentTitle: null, role: "USER" as const, status: "TODO" as const, title: "Prepare report" },
  { activeSecondsInPeriod: 0, assigneeName: "Admin", completedAt: null, createdAt: "2026-12-10T05:00:00.000Z",
    createdByName: "Admin", dueDate: "2026-12-13", employeeCode: "ADM-1", id: "two", notes: "",
    firstStartedAt: null, parentTitle: null, role: "ADMIN" as const, status: "TODO" as const, title: "Review report" },
];
const filter = { from: "2026-12-10", to: "2026-12-10" };

test("work report creates a summary and separate employee sheets", async () => {
  const sheets = createWorkReportSheets(reportRows, filter);
  assert.deepEqual(sheets.map((sheet) => sheet.sheet), ["Summary", "USER - Amina User", "ADMIN - Admin"]);
  assert.equal(sheets[0]?.data.length, 3);
  assert.equal((sheets[0]?.data[1]?.[5] as { value?: number } | undefined)?.value, 1, "a completion in the period is counted even if work was reopened");

  const bytes = await buildWorkReport(reportRows, filter);
  assert.deepEqual([...bytes.slice(0, 2)], [0x50, 0x4b]);
  assert.ok(bytes.byteLength > 1_000);
});
