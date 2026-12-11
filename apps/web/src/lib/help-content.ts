import type { Principal } from "@pacd/contracts";

export interface HelpSection {
  body: string;
  title: string;
}

const adminHelp: readonly HelpSection[] = [
  { title: "Overview", body: "Review current unfinished work and team progress. Select a person row for the parent and child work details, or use Filter for one person and creation date." },
  { title: "Work & Reports", body: "Assign top-level or child work, and edit work you created. Only the assignee changes status. Previous Work supports person/date filters; Reports downloads an Excel workbook for a required period." },
  { title: "Claims & Requests", body: "Review another person’s pending item, view its proof, and approve or reject it. Mark an approved claim paid when appropriate. You cannot decide or pay your own submission." },
  { title: "Team & Audit", body: "Create or maintain accounts from Team. Use Audit to find key work, submission, account, and document changes by activity or person." },
  { title: "Notifications", body: "The bell shows new activity. Select an item to open the related work, claim, or request; use its delete action when the notification is no longer needed." },
  { title: "Profile", body: "Update your display name and, when hosted sign-in is enabled, change your password." },
];

const userHelp: readonly HelpSection[] = [
  { title: "My Work", body: "Create top-level or child work for yourself, and update the status of work assigned to you. You may edit details only for work you created. Finish every child before marking its parent done." },
  { title: "Previous Work", body: "Open Previous Work to page through your assigned history. Filter by date, then select a parent row to view its child tree, dates, active time, and notes." },
  { title: "Claims & Requests", body: "Use the plus button to submit a claim or request and attach proof when needed. Track it in the table; after a rejection, correct the item and resubmit it." },
  { title: "Notifications", body: "The bell shows assignments and submission updates. Select an item to open the exact work, claim, or request; delete it when no longer needed." },
  { title: "Profile", body: "Update your display name and, when hosted sign-in is enabled, change your password." },
];

export function getHelpContent(role: Principal["role"]): { sections: readonly HelpSection[]; title: string } {
  return role === "ADMIN"
    ? { sections: adminHelp, title: "Admin help" }
    : { sections: userHelp, title: "User help" };
}
