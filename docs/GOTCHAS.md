# Gotchas

Traps that have already bitten this project. Add an entry whenever an incident teaches something non-obvious. Newest first.

## 1. Long `.in()` filters fail silently in the browser (2026-11-04)

**Symptom:** Uploaded payment cheques stopped showing in the Fund Request Approval inbox for Upper Management. The data was fine: every `payment_check` row and its Storage file were still there.

**Cause:** `components/fund-request/FundRequestInbox.tsx` loads cheques with `.in("fund_request_id", <every loaded request id>)`. supabase-js sends that as a GET query string. Once `fund_requests` reached ~630 rows, the URL was ~24.7 KB. With a logged-in user's JWT in the headers, the request went over the Supabase gateway limit and came back as a plain-text `400 Bad Request`. The effect then cleared the cheque map to `{}` on error, so every cheque disappeared with no message. First failure: 2026-11-03 22:16 UTC (06:16 Manila).

Reproduced: the same URL succeeds with the anon key, fails once ~1.2 KB of extra header is added, and 650 random UUIDs fail outright.

**Rule:**
- Don't build a client-side `.in()` from a list that grows with business data. Batch it (≤100 IDs per request) or move the filter to the server or an RPC.
- On a fetch error, keep the previous state and show an error. Don't reset to empty.
- Use `selectInBatches` (`lib/supabase-in-batches.ts`). The server is not exempt: the same URL limit applies to service-role calls.
- Checked 2026-11-08: the leave, OT and failure-to-log approval routes only ever load one week (24 requests at most so far), so they stay unbatched. The portal OT route loads every request an employee has filed (99 and about 200 punch IDs for the busiest one), so it batches.

**Also noted:** the same inbox effect loaded cheques only for `upper_management`, not `admin`, while upload is allowed for both.

**Fixed:** `loadFundRequestPaymentCheckDocumentsByRequestId` in `lib/fund-request-payment-check.ts` sends 100 IDs per request. The inbox keeps its current cheques and shows a toast if a load fails, and it now loads cheques for `admin` too. Test: `utils/__tests__/fund-request-payment-check-loader.test.ts`.

## 2. Payment cheque upload is two steps (fixed 2026-11-08)

`/documents/confirm` saves one cheque on the source request, then copies it to the other requests for the same payee and cutoff. It used to save the source before checking the peers, and kept the source when copying failed, so a payee group could end up with the cheque on only some requests. Now every peer is checked before anything is saved, and if copying fails the source row and file are removed and the uploader sees "Nothing was saved". Keep it all or nothing (`lib/__tests__/payment-check-confirm-route.test.ts`).

A group with a cheque on only some requests can still be on purpose: a request printed on its own cheque, or one approved after the cheque went up.

## 3. `admin` ≠ `upper_management`

`isUpperManagementRole` checks the literal `upper_management`. `admin` is a separate system-owner role. Features meant for both must check both (`normalizeUserRole`).

## 4. Docs from the GP-HRIS fork are stale

Much of `docs/` (and `docs/privacy/`, which names Green Pasture) predates Addbell. When a doc and the code disagree, the code wins.

## 5. Masterlist sheet row numbers and tab names change

People insert and delete rows in the P.O. masterlist sheet, and rename its tab ("ADD-BELL" became "ATSI" in late 2026, which stopped the sync). Matching jobs by `sheet_row` would have overwritten about 159 jobs with another job's P.O. while keeping their old project links.

- The tab is found by its Google ID in `lib/google-sheets-po-masterlist.ts`. `sheet_tab = 'ADD-BELL'` in the database is only an internal label.
- Match rows to jobs with `lib/po-masterlist-sheet-match.ts`, never by `sheet_row` alone. That goes for writing to the sheet too.
- Load jobs with `loadAddBellMasterlistJobs`. A plain select stops at 1,000 rows, and the missing jobs would be added again as duplicates.

## 6. `"use client"` on a shared helper file breaks the server code that imports it

`lib/requestApprovalRouting.ts` had `"use client"` at the top but only holds plain functions. Server code that imports such a file gets placeholders instead of functions, so `/api/dashboard/hr` crashed with "normalizeGroupName is not a function" (found 2026-12-24). The old dashboard could show zeros instead of an error.

**Rule:** put `"use client"` only on files with components, hooks or browser-only code. Vitest ignores the directive, so unit tests don't catch this; call the route on a running server.

## 7. A failed punch load must stop payroll, not pay zero

The loaders in `lib/timeEntries.ts` used to drop the database error and return no punches, which reads as "did not work". They now throw. "Build register" also deletes the run's old payslips only after every new one is computed, so a failure leaves the old payslips in place.
