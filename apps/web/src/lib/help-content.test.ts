import assert from "node:assert/strict";
import test from "node:test";

import { getHelpContent } from "./help-content.ts";

test("help content is concise and role-specific", () => {
  const admin = getHelpContent("ADMIN");
  const user = getHelpContent("USER");

  assert.equal(admin.title, "Admin help");
  assert.equal(user.title, "User help");
  assert.notDeepEqual(admin.sections, user.sections);
  assert.match(admin.sections.map((section) => section.body).join(" "), /Excel workbook/);
  assert.doesNotMatch(user.sections.map((section) => section.body).join(" "), /manage accounts|Excel workbook/i);
});
