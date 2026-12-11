# ADR-0010: Work history and Excel reports

**Status:** Accepted by product owner | **Date:** 2026-12-10

## Decision

Store transactional work status intervals in PostgreSQL so authorized history queries can determine whether work was created, pending, active, or completed on a Dhaka calendar date. Users may read history only for work assigned to them; Admins may read organization history and generate a bounded report for a required date range.

History pages paginate top-level parent groups with at most 50 direct children per displayed parent. Report periods are limited to 366 days and report queries fail above 10,000 work rows. `write-excel-file` is approved as the sole server-side dependency for producing one `.xlsx` workbook with a summary sheet and one sheet per employee. The browser receives the completed file over the existing authenticated same-origin API.

## Consequences

Status changes close the current interval and open the next interval in the same transaction as the work update. Existing test-phase work is backfilled from its available creation/current-start/completion timestamps; unavailable earlier transitions cannot be reconstructed. Report generation is Admin-only, read-only, and does not change work or create audit noise.
