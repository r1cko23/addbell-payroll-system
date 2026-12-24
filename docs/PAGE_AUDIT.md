# Page audit

Every page scored on 2026-12-23 with the Impeccable critique (10 usability checks, 4 points each, 40 = nothing left to fix), the method used for GP-HRIS. Scored from screenshots with made-up data plus the source; dialogs and flows were read, not clicked. Re-score a page after its fixes and update its row: "Now" changes only after a re-score, so a page with ticked fixes can still show its first score.

Round 2 re-score: 2026-12-24, 34 pages, by reviewers who did not write the fixes. Bugs they found in round 2 itself, and the register tax and loan edit bugs, were fixed after scoring, so "Now" is slightly low for those pages.

Round 3 re-score: 2026-12-24, 28 pages, by reviewers who did not write the fixes: average 24.5 to 27.8. Bugs they found in round 3 itself were fixed after scoring. Still open from their notes: a portal form is lost at the 15-minute sign-out; form errors show only as toasts; the browser's Back button skips the unsaved-changes question; after a failed account link a fund request is still filed under the chosen employee.

| Page | Route | 2026-12-23 | Now |
|---|---|---|---|
| deductions | `/deductions` | 13 | 13 |
| payslip-edit | `/payslips?employee_id=…` | 15 | 26 |
| allowances | `/allowances` | 15 | 15 |
| audit | `/audit` | 16 | 18 |
| time-entries | `/time-entries` | 19 | 23 |
| bir | `/bir-reports` | 19 | 25 |
| settings | `/settings` | 19 | 25 |
| ftl | `/failure-to-log-approval` | 20 | 24 |
| loans | `/loans` | 20 | 24 |
| timesheet | `/timesheet` | 20 | 23 |
| overtime | `/overtime-approval` | 21 | 30 |
| employees | `/employees` | 21 | 29 |
| employee | `/employees/[id]` | 21 | 30 |
| activity | `/activity` | 21 | 21 |
| leave | `/leave-approval` | 22 | 31 |
| fund-new | `/fund-request/new` | 22 | 24 |
| payroll-run | `/payroll?run_id=…` | 22 | 27 |
| p-bundy | `/employee-portal/bundy` | 22 | 24 |
| fund-requests | `/fund-request` | 23 | 23 |
| purchase-order | `/purchase-order/[id]` | 23 | 32 |
| p-overtime | `/employee-portal/overtime` | 23 | 28 |
| p-timesheet | `/employee-portal/my-timesheet` | 23 | 28 |
| dashboard | `/dashboard?type=executive` | 23 | 23 |
| projects | `/projects` | 23 | 26 |
| project | `/projects/[id]` | 23 | 26 |
| clients | `/clients` | 23 | 29 |
| profitability | `/project-profitability` | 23 | 27 |
| fund-all | `/fund-request?tab=all-requests` | 24 | 30 |
| fund-request | `/fund-request/[id]` | 24 | 26 |
| p-ftl | `/employee-portal/failure-to-log` | 24 | 28 |
| p-fund-new | `/employee-portal/fund-request/new` | 24 | 24 |
| p-leave | `/employee-portal/leave-request` | 24 | 25 |
| fund-inbox | `/fund-request?tab=inbox` | 25 | 27 |
| p-payslips | `/employee-portal/payslips` | 25 | 27 |
| workforce | `/dashboard?type=workforce` | 25 | 29 |
| vendors | `/vendors` | 25 | 26 |
| subcontractors | `/subcontractors` | 25 | 26 |
| attlog-import | `/time-entries/attlog-import` | 25 | 26 |
| payroll | `/payroll` | 26 | 29 |
| payslips | `/payslips` | 26 | 28 |
| p-funds | `/employee-portal/fund-request` | 26 | 29 |
| storage | `/admin/storage-monitor` | 26 | 27 |
| reset | `/reset-password` | 26 | 32 |
| purchase-orders | `/purchase-order` | 27 | 29 |
| payout-runs | `/payroll/runs` | 27 | 31 |
| debit-memos | `/payroll/debit-memos` | 27 | 28 |
| p-project-time | `/employee-portal/project-time` | 27 | 33 |
| p-info | `/employee-portal/info` | 28 | 28 |
| p-home | `/employee-portal` | 29 | 29 |
| ot-groups | `/overtime-groups` | 33 | 33 |

## Fixes

Most serious first within each page. Line numbers are from commit 812245b. P0/P1 = wrong data, lost work or blocked task; P2/P3 = polish.

### deductions (13/40)

- [ ] **P0** `app/deductions/page.tsx:106` The page cannot be used in production: it asks employees for monthly_rate and per_day, which the live table does not have, so every load fails and the picker is empty. employee_deductions has 0 rows. **Fix:** Select salary_basis and base_rate and derive the monthly figure as app/payslips does; show a load error with Try again.
- [ ] **P0** `app/deductions/page.tsx:67` It works in half-month periods (1–15, 16–end) while payroll is weekly Wed–Tue, and payslips never read these rows (their query filters on a missing is_active column). Anything saved would have no effect on pay. **Fix:** Decide with the owner: remove this page and its menu link, since the payslip editor already covers these amounts, or switch it to weekly cutoffs and make the payslip read it.
- [ ] **P1** `app/deductions/page.tsx:229` If loading the next employee fails or is slow, the form keeps the previous person's figures and record id. Save then moves that person's record to the new employee. **Fix:** Clear deductions and the form when employee or period changes, ignore late results, and disable Save until loaded.
- [ ] **P1** `app/deductions/page.tsx:371` Changing the period or employee drops typed amounts without asking, and Reset zeroes everything at once, including saved values. **Fix:** Ask when there are unsaved changes; make Reset return to the saved values.
- [ ] **P1** `app/deductions/page.tsx:328` Withholding tax, SSS WISP and Other deduction are in neither total, so the totals understate what is taken. **Fix:** Include them and add one grand total.
- [ ] **P2** `app/deductions/page.tsx:452` Captions say 'Recurring weekly deduction' under a 'Bi-Monthly' heading, and 'Manual entry required (rates removed)' describes the code. **Fix:** Use one period word throughout and plain captions.
- [ ] **P2** `app/deductions/page.tsx:442` No label is linked to its input, and the previous and next buttons have no name for screen readers. **Fix:** Add id and htmlFor pairs, plus aria-label 'Previous period' and 'Next period' (368, 388).
- [ ] **P2** `app/deductions/page.tsx:403` The employee picker is a long list with no search, and only one person can be entered at a time. **Fix:** Use EmployeeSearchSelect.
- [ ] **P2** `app/deductions/page.tsx:470` Negative amounts are accepted in most fields and would add to pay. **Fix:** Set min=0 and check before saving.
- [ ] **P2** `app/deductions/page.tsx:680` The Save button only greys out while saving. **Fix:** Show 'Saving…'.
- [ ] **P3** `app/deductions/page.tsx:359` Nothing explains what the page is for or how it reaches a payslip. **Fix:** Add a one-line description.
- [ ] **P3** `lib/dashboard-nav.ts:127` A data entry page sits under Reports; payroll and loans are under People. **Fix:** Move it, with Allowances, beside Payroll if the pages are kept.

### payslip-edit (15/40)

- [ ] **P0** `app/payslips/page.tsx:1507` Loans are never deducted. This code reads cutoff_assignment, monthly_payment and deduct_bi_monthly, which do not exist in the live employee_loans table, so every loan is skipped. Live check: 12 active loans, and none of the 397 numbered payslips carries a loan deduction. **Fix:** Use weekly_deduction_amount for each active loan whose effectivity date has passed, capped at current_balance, in both the preview and the save. Confirm the rule with payroll before release.
- [x] **P0** `app/payslips/page.tsx:654` Reopening a saved payslip does not load its saved tax or typed SSS, PhilHealth and Pag-IBIG values. Tax shows blank, and pressing Update for any other change silently saves tax as 0 and resets the rest. **Fix:** When existingPayslipRow loads, set govContributionOverrides from deductions_breakdown (sss, sss_wisp, philhealth, pagibig, tax) and set the edit baseline from the same values.
- [ ] **P1** `app/payslips/page.tsx:2363` updateLoanBalancesAndTerms runs on every save with no record of what was already taken. It fails quietly today because of the missing columns, but once loans are fixed each Update would reduce the balance again. **Fix:** Reduce balances once, when the run is approved, inside approve_payroll_run; remove the call here and at line 2433. Do this together with the loan fix.
- [ ] **P1** `app/payslips/page.tsx:2000` The saved total and the displayed total use different rules: on the second cutoff the screen includes SSS, emergency and other loans (line 2785) but the save leaves them out. Hidden only while loans are not loaded. **Fix:** Compute deductions once in a shared function used by the preview, print and save.
- [ ] **P1** `app/payslips/page.tsx:884` Errors from the saved-payslip and allowance queries are ignored, and loan (1475) and deduction (1658) errors go only to the console. A failed load looks like an unsaved payslip with zero deductions, ready to save. **Fix:** Throw on each error and show one message with Try again in place of the form; block Save until everything loads. _Partly done 2026-12-24: the saved payslip, run, hours and loans now stop with Try again. Deductions and allowances still count as zero because their live tables cannot be read; see the is_active item._
- [ ] **P1** `app/payslips/page.tsx:1655` The deductions query filters on is_active, which employee_deductions does not have, so it always fails and amounts from the Deductions page never reach a payslip. **Fix:** Filter by employee and the cutoff's period_start instead, and surface any error.
- [x] **P1** `app/payslips/page.tsx:647` Changing employee or week, or following Back to Payroll Run, throws away typed amounts without asking. The unsaved notice appears only for already saved payslips and only near the bottom. **Fix:** Track edits for new payslips too, ask with askConfirm before changing employee, week or page, and add a beforeunload guard.
- [x] **P1** `app/payslips/page.tsx:845` Two quick employee or week changes can finish out of order, filling the form with the previous person's figures under the new name. **Fix:** Keep a request counter and ignore results that are not the latest; show a loading state and disable Save meanwhile.
- [x] **P1** `app/payslips/page.tsx:2890` Only 'finalized' counts as locked, so a submitted run stays editable until the save is refused. A failed status load (line 414) also counts as unlocked. **Fix:** Lock for submitted, finalized and cancelled, say why at the top, and treat an unknown status as locked with Try again.
- [ ] **P1** `app/payslips/page.tsx:2085` Payslip numbers repeat: the number uses only 1 to 3 within a month plus the year. Live check: 397 numbered payslips share 45 numbers. Without a run, the save looks up by this number and can find another month's payslip. **Fix:** Look up by employee and period_start, and build the number from the cutoff date. Ask before renumbering old payslips.
- [ ] **P2** `components/PayslipDetailedBreakdown.tsx:1262` Earnings rows are numbered 1 to 6, 8, 9, 11, 13, 14, 15, 10, 12, so a row looks missing. Twelve of them are usually zero. **Fix:** Remove the numbers and show zero rows only behind 'Show all'.
- [ ] **P2** `app/payslips/page.tsx:3104` On a phone the earnings table is cut at 500px inside its own scroll area, hiding the total with no hint. **Fix:** Remove max-h and overflow-y-auto below md.
- [ ] **P2** `app/payslips/page.tsx:1367` Every load shows a green 'Attendance data generated from time clock entries' toast that covers the header, and on a phone the page title. **Fix:** Remove the toast; show 'Loading hours…' in the earnings card.
- [ ] **P2** `app/payslips/page.tsx:3176` SSS, PhilHealth, Pag-IBIG, tax, deduction and allowance inputs have no linked label, so screen readers announce only a number box. **Fix:** Give each input an id with htmlFor, or an aria-label such as 'Vale amount' (also 3245, 3276, 3385, 3421).
- [ ] **P2** `app/payslips/page.tsx:3733` A saved draft opened without a run says 'finalized from the database; edits are locked', which is not true. **Fix:** Say what happened: 'Saved. Open it from its payroll run to edit.' with a link.
- [ ] **P2** `app/payslips/page.tsx:493` Prepared by is a fixed person's name on every printed payslip, whoever is signed in. **Fix:** Use the signed-in user's profile name.
- [ ] **P3** `app/payslips/page.tsx:3835` Buttons and notes speak in system terms and mixed case: 'Save Payslip to Database', 'Update payslip', and a disabled 'Payslip saved' button used as a status. **Fix:** Use 'Save payslip' and 'Save changes', and show saved status as a badge.
- [ ] **P3** `app/payslips/page.tsx:3308` The Deductions card also holds Allowances and Adjustments, which add to pay. **Fix:** Title it 'Deductions and additions' or split it.

### allowances (15/40)

- [ ] **P0** `app/allowances/page.tsx:117` The page cannot work in production: the cutoff_allowances table does not exist in the live database. Choosing an employee fails to load and saving always fails. **Fix:** Remove the page and its menu link, since the payslip editor has an allowance field, or create the table with access rules. Needs the owner's choice.
- [ ] **P0** `app/allowances/page.tsx:57` It uses half-month periods while payslips look up allowances by the weekly Wednesday start date, so even with the table most entries would never match a payslip. **Fix:** If kept, use the weekly cutoff picker from /payslips.
- [ ] **P1** `app/allowances/page.tsx:137` If the next employee fails to load, the form keeps the previous person's figures and record id, and Save moves that record to the new employee. **Fix:** Clear state when employee or period changes, ignore late results, and disable Save until loaded.
- [ ] **P1** `app/allowances/page.tsx:259` Clearing the date box makes an invalid date, and formatting it at line 257 throws, so the page crashes. **Fix:** Ignore an empty value, or replace the box with previous and next cutoff buttons.
- [ ] **P1** `app/allowances/page.tsx:229` Changing employee or period drops typed amounts without asking, and Reset zeroes saved values. **Fix:** Ask when there are unsaved changes; make Reset return to the saved values.
- [ ] **P1** `app/allowances/page.tsx:104` If employees fail to load, a toast passes and an ordinary empty picker stays. **Fix:** Show the error with Try again beside the picker.
- [ ] **P2** `app/allowances/page.tsx:319` Refund is counted inside 'Total Allowances' with no explanation of what it refunds. **Fix:** Explain it in the caption and label the total 'Allowances and refund'.
- [ ] **P2** `app/allowances/page.tsx:226` Labels are not linked to any input. **Fix:** Add id and htmlFor pairs.
- [ ] **P2** `app/allowances/page.tsx:227` The employee picker is a long list with no search, and it is only as wide as its placeholder. **Fix:** Use EmployeeSearchSelect at full column width.
- [ ] **P2** `app/allowances/page.tsx:272` Negative allowances are accepted. **Fix:** Set min=0 and check before saving.
- [ ] **P3** `app/allowances/page.tsx:283` Captions repeat the label ('Load allowance for this cutoff'). **Fix:** Remove them, and add one page description saying where the amounts go.

### audit (18/40)

- [x] **P1** `app/audit/page.tsx:290-294` A failed load is only logged to the console. The page says 'No audit logs found' and '0 log entries found' (error shot), which reads as nobody changed anything. **Fix:** Keep an error state and show 'Could not load the audit log' with Retry instead of the list.
- [ ] **P1** `app/audit/page.tsx:252-256,543-545` Only the newest 500 entries load and search covers only those, but the page says '500 log entries found'. Older changes look as if they never happened. **Fix:** Add date range and server-side search with paging; until then say 'Showing the newest 500'. _Partly done 2026-12-24: says it is the newest 500; no date range, server search or paging_
- [ ] **P1** `app/audit/page.tsx:501-511` The table filter lists four tables. Fund request entries, which the app writes, and payslips cannot be filtered. **Fix:** List every table that has entries, with plain names.
- [ ] **P2** `app/audit/page.tsx:570-587` Rows show INSERT, UPDATE, 'fund_requests' and a cut-off record ID, while the filter says Create, Update, Delete. **Fix:** Show 'Created', 'Updated', 'Deleted' and plain table names, plus the record's name or number.
- [ ] **P2** `app/audit/page.tsx:65-67; utils/audit-formatter.ts:70-73` Objects and lists are compared by reference, so unchanged ones always show as changed, as raw JSON. **Fix:** Compare JSON.stringify values and summarise objects in words.
- [ ] **P2** `app/audit/page.tsx:419-429,474-536` First Login Tracking hides the search box but still applies text typed on the other tab, so people go missing with no visible reason. **Fix:** Show the search on both tabs, or clear it when switching.
- [ ] **P2** `app/audit/page.tsx:240-249,431-443` Each filter change replaces the whole page with a spinner, and looks up the user once per entry (up to 500 requests). **Fix:** Keep filters on screen, load only the list, and fetch users in batches of unique ids.
- [ ] **P2** `app/audit/page.tsx:350-381` If first-login data fails to load, up to 200 clock-ins are shown as first logins with device 'desktop'. **Fix:** Show the error. If the fallback stays, label it 'First clock-in' and device 'Unknown'.
- [ ] **P2** `app/audit/page.tsx:452-471` No export for a review or dispute. **Fix:** Add Export CSV for the filtered range.
- [ ] **P3** `app/audit/page.tsx:452-454` Nothing says what is recorded. **Fix:** Add a one-line description of which changes are logged.
- [ ] **P3** `app/audit/page.tsx:456-471` Tabs are plain buttons with no selected state for screen readers. **Fix:** Use the shared Tabs component.
- [ ] **P3** `app/audit/page.tsx:584-635` Every row repeats an ID line and a details block; the made-up data has no details, so real rows are longer. **Fix:** Use one line per change with details on expand.

### time-entries (21/40)

- [ ] **P1** `app/time-entries/page.tsx:2215-2259` 'HR Notes (Optional)' accepts typing but nothing saves it. Close and Cancel both discard it silently. **Fix:** Remove the field, or save it with a Save notes button. Keep a single Close button. _Partly done 2026-12-24: notes field removed; Cancel and Close still do the same thing_
- [ ] **P1** `app/time-entries/page.tsx:206-233` The page ignores the loader's error. If another week fails to load, the old week's entries and totals stay under the new dates. On first load, failure looks like 'No time entries found' with 0 and 0.0h (error shot). **Fix:** Take error from useSessionLoader. When it is set or the period does not match, hide rows and totals and show an inline error with Retry. _Partly done 2026-12-24: error and Try again added; totals still say 0 and 0.0h, and old totals and Export stay live while a new week loads_
- [x] **P1** `app/time-entries/page.tsx:1066-1092` Add Time Entry inserts the time-in, then the time-out. If the second fails, the time-in stays but the message says creation failed, so retrying makes a duplicate time-in. **Fix:** Insert both punches in one insert([in, out]) call.
- [x] **P1** `app/time-entries/page.tsx:1133-1169` Bulk add has the same half-saved risk, and after failures it closes and clears every row, showing only a count. **Fix:** Insert each pair in one call, keep the dialog open with the failed rows and their reasons, and remove only saved rows.
- [x] **P1** `app/time-entries/page.tsx:637-638,685,846-847` Failed loads of approved failure-to-log, OT or leave are only console warnings, so BH, OT, late and undertime can be wrong with no notice. **Fix:** Throw, or show a warning naming the missing data.
- [ ] **P2** `app/time-entries/page.tsx:1008-1032` Edit saves the time-in and time-out separately. If the second fails, the first is already changed, but the screen is not reloaded. **Fix:** Reload and say which time was saved, or save both through one server call.
- [ ] **P2** `app/time-entries/page.tsx:1757-1787` Column headers do not line up with the day rows, which put all values in one merged cell on the right. BH, OT and Late sit under the wrong headings (desktop shot). **Fix:** Put day-row values in the matching cells instead of colSpan 11.
- [ ] **P2** `app/time-entries/page.tsx:1778-1781` 'Late 2' has no unit and an in/out pair is counted as '1 punch'. **Fix:** Show 'Late 2h' and count '1 entry'.
- [ ] **P2** `app/time-entries/page.tsx:1776-1779,1591-1595` BH, UT and OT are explained only by hover titles; phone cards have none. **Fix:** Add a short visible key under the filters.
- [ ] **P2** `app/time-entries/page.tsx:1218-1249` CSV values are not quoted, so a comma in a name or note shifts later columns. With no rows it still says 'Exported to CSV'. **Fix:** Quote every value as project-profitability does, and disable Export when there are no rows.
- [ ] **P2** `app/time-entries/page.tsx:1114-1121` Bulk add rejects night shifts because both times use the same date, and the row number counts only filled rows. **Fix:** Treat an earlier time-out as next day and say so in the row; keep the original row number.
- [ ] **P2** `app/time-entries/page.tsx:1335-1438` Five equal header buttons, including Add Time Entry and Manual Punch with no visible difference. Export uses a refresh icon and Import a download arrow. **Fix:** Keep one primary Add button with a menu for single, bulk and manual punch; use upload and download icons.
- [ ] **P2** `app/time-entries/page.tsx:1905-1916,1641-1651` The pencil has no name for screen readers and opens a details dialog; only admins can edit there. **Fix:** Label it 'View details', use an eye icon for people who cannot edit.
- [ ] **P3** `app/time-entries/page.tsx:1466-1502` No way to jump back to this week or to a distant week. **Fix:** Add 'This week' and the week picker used on Attendance.
- [ ] **P3** `app/time-entries/page.tsx:1510-1518,1753-1756` The status filter has no label and day rows open only by mouse. **Fix:** Add aria-label to the select; put the row toggle in a button with aria-expanded.
- [ ] **P2** `app/time-entries/page.tsx:565` The employee lookup ignores its error. If it fails, names show as 'Unknown Employee', and group approvers see 'No time entries found' because every row is filtered out. **Fix:** Read the error and throw it, like the other queries in this loader. _(found 2026-12-24)_

### bir (25/40)

- [ ] **P0** `app/bir-reports/page.tsx:101-133` The year's payslips load in one select with no paging, and selects here stop at 1,000 rows (docs/GOTCHAS.md #5). Payroll is weekly, so a year can pass that. Totals, 2316s and the alphalist would then be too low with no warning. Production row count not checked. **Fix:** Page with .range() until all rows load, and show the payslip count and dates covered. _Partly done 2026-12-24: all rows now load; payslip count and dates covered are not shown_
- [ ] **P1** `app/bir-reports/page.tsx:177; app/payslips/page.tsx:2128` 13th month comes from payslips.thirteenth_month_pay, which the payslip editor always saves as 0. It is paid through Payout runs, so the forms show 0.00. **Fix:** Read posted 13th month payout runs for the year. Confirm the tax treatment with the accountant. _Partly done 2026-12-24: a note says it is left out; forms and downloads still print 0.00 without that note_
- [ ] **P1** `app/bir-reports/page.tsx:130-131` A weekly cutoff that crosses New Year (e.g. Dec 30 to Jan 5) fails both date tests and is left out of both years. **Fix:** Choose the year by pay date, or by period_end only if the accountant agrees. Build the bounds as plain date text, not toISOString, which gives Dec 31 in Manila. _Partly done 2026-12-24: year bounds are plain dates now; a cutoff that crosses New Year is still left out of both years_
- [ ] **P1** `app/bir-reports/page.tsx:341,407,598,634` The compensation summary is labelled Form 1604E. BIR's annual return for tax withheld on compensation is 1604-C; 1604-E covers expanded withholding. **Fix:** Have the accountant confirm, then rename the title, button, sheet and file to 1604-C.
- [x] **P1** `app/bir-reports/page.tsx:222-229,654` After a failed load for a new year, the old year's figures stay under the new year's label and can be downloaded with that year in the file. On first load it says there are no finalized payroll runs. **Fix:** Clear data when the year changes, keep an error state with Retry, and hide downloads until the loaded year matches.
- [x] **P1** `app/bir-reports/page.tsx:88-92,544-556,578-586` Typing a year loads after every keystroke and replaces the page with a spinner, so the box disappears mid-typing. Load Data repeats what already happened, and a slow reply can land under another year. **Fix:** Replace the box with a year Select, load on change only, remove Load Data, and ignore older replies.
- [ ] **P2** `app/bir-reports/page.tsx:295-306,380-391` Excel formatting is off by one row: in the summary file the employee count shows as money, and Tax Withheld and Pag-IBIG are unformatted. **Fix:** Format by label instead of fixed row numbers.
- [x] **P2** `app/bir-reports/page.tsx:270-274` Form 2316 says 'Period Type: Bi-monthly' but payroll is weekly. **Fix:** Say Weekly, or drop the line.
- [ ] **P2** `app/bir-reports/page.tsx:660-707` Employees with no TIN are not flagged; the 2316 just says N/A. **Fix:** Show a 'Missing TIN' badge and a count at the top, linked to the employee record.
- [ ] **P2** `app/bir-reports/page.tsx:643-649` The alphalist says it is a CSV but downloads .xlsx. It stays clickable with no data and gives a file with only headings. **Fix:** Say Excel, and disable it with a reason when there are no employees. _Partly done 2026-12-24: says Excel and is disabled when empty; icon is still CSV_
- [ ] **P2** `app/bir-reports/page.tsx:653-709` No search and no way to download all 2316s; each employee is a separate click in a long card list. **Fix:** Add search and 'Download all 2316s', and use a table on desktop.
- [ ] **P3** `app/bir-reports/page.tsx:571-572,641` 'Report year' appears twice and 'BIR-compliant' promises more than a worksheet. **Fix:** Drop the repeat and say 'Figures to copy into the BIR forms. Counts finalized payroll only.'

### settings (21/40)

- [x] **P1** `app/settings/page.tsx:153,887-935` The holiday list is never loaded, so 'Philippine Holidays 2025' always shows two empty headings and claims holidays are detected automatically. Payroll uses the holidays table. **Fix:** Load this year's and next year's rows from holidays (fetchHolidaysRange), use the real year in the title, and show an empty message. Or remove the section.
- [x] **P1** `app/settings/page.tsx:729-786` Grant Salary Access takes effect on one menu click with no confirmation, next to Deactivate. A slip exposes everyone's pay. Clock access works the same way. **Fix:** Confirm with askConfirm, naming the person and what they will see, and disable the item while saving.
- [x] **P1** `app/settings/page.tsx:487,701-860,979-1008` The edit form exists but nothing opens it: Add User is the only button that opens the dialog. An admin cannot correct a name or change a role here. **Fix:** Add 'Edit' to the row menu and phone card: set editingUser and fill the form before opening. The email field must be read-only there, because the save ignores it.
- [ ] **P1** `app/settings/page.tsx:183-188,433-475` If settings fail to load, a toast shows, then 'Loading user information...' stays for good and an admin's user sections disappear. The error shot does not show this because the profile request still worked. **Fix:** Show an inline error with Retry instead of the page body. _Partly done 2026-12-24: A failed user list shows Try again. A failed own-profile read is still ignored (line 109), leaving 'Loading user information...' and no admin sections._
- [ ] **P2** `app/settings/page.tsx:532-559` Phones cannot grant salary or clock access, and show a large red Delete on every card. **Fix:** Use the same row menu on phones and keep Delete inside it.
- [ ] **P2** `app/settings/page.tsx:1290-1350` Delete asks for the word 'delete' no matter who is selected, and does not suggest the safer option. **Fix:** Ask for the person's email, and add 'Deactivate instead'.
- [ ] **P2** `app/settings/page.tsx:1213-1219,1328-1333` The confirm dialogs close on click, so 'Deleting...' is never seen, and after a failure the text must be typed again. **Fix:** Call preventDefault in the action and close only on success.
- [ ] **P2** `app/settings/page.tsx:585-587,642-684,1352-1416` The OT Groups column and its details dialog are left from a removed feature; assignments are always empty. **Fix:** Delete the column, dialog and related state.
- [ ] **P2** `app/settings/page.tsx:877; components/PermissionsManager.tsx:305,383,410,434` 'CRUD Matrix', 'ADMIN_ASSISTANT' and '9/76' are developer terms. **Fix:** Say 'Page access' with Add, View, Edit, Delete, and use formatRoleName.
- [ ] **P2** `app/settings/page.tsx:688-699; components/PermissionsManager.tsx:488-495` The row menu button and the permission checkboxes have no names for screen readers. **Fix:** Add aria-labels such as 'Actions for Test HR' and 'Employees: Edit'.
- [ ] **P2** `app/settings/page.tsx:492-563` No search or role filter for users. **Fix:** Add a search box over both user lists.
- [x] **P3** `app/settings/page.tsx:606` The empty state says 'Check browser console for details.' **Fix:** Replace with Retry.
- [ ] **P3** `app/settings/page.tsx:432-478; components/PermissionsManager.tsx:261-262` The account card takes about half a screen before the user list, and the access table fills only part of its card. **Fix:** Use a compact row for the account and w-full on the table.
- [ ] **P3** `app/settings/page.tsx:1117-1137` Choosing a role gives no hint of what it can do. **Fix:** Add a one-line description under the role select.
- [ ] **P3** `app/settings/page.tsx:200-1030` Debug logs print new users' names and emails to the console. **Fix:** Remove the console.log calls.

### ftl (24/40)

- [x] **P1** `app/failure-to-log-approval/page.tsx:821` Approval is saved before the punches are written. If the punch step fails, the request is approved but the hours are missing from payroll, the row still looks pending, and approving again is refused. **Fix:** Do the status change, punch cleanup and punch insert in one database function or server call that rolls back together. Until then, refresh the row and offer "Retry adding punches".
- [x] **P1** `app/failure-to-log-approval/page.tsx:1233` Approve on the card acts at once. Final approval writes punches and removes shorter ones, with no undo. **Fix:** Confirm with name, date, time in and time out before approving.
- [x] **P1** `app/failure-to-log-approval/page.tsx:1100` A failed load shows zero counts and "No failure-to-log requests found". The error and empty screenshots are byte-identical, so approvers think nothing is waiting. **Fix:** Read `error` from useSessionQuery; show a role=alert "Couldn't load requests" with Try again, and hide the counts.
- [x] **P1** `lib/hooks/useSessionQuery.ts:132` When the week or cutoff changes, the old rows stay under the new date label while loading, and stay for good if that load fails. **Fix:** Clear `data` when the key changes without a cached copy (or store the key with the data), so the page shows its loading or error state.
- [x] **P1** `app/failure-to-log-approval/page.tsx:1036` The queue only covers the selected week. Pending requests from other weeks are invisible and nothing says so. **Fix:** Show "N pending in other weeks" with a link, or add an "All pending" view that is the default for approvers.
- [x] **P1** `app/failure-to-log-approval/page.tsx:1171` The card shows only one time when a request has both in and out, so the approver cannot see the clock-out they are approving. **Fix:** Show "In 8:00 AM, Out 5:00 PM" and mark a missing one.
- [ ] **P2** `app/failure-to-log-approval/page.tsx:872` Reject has no busy state, so it can be sent twice, and the reason is optional here but required for leave. **Fix:** Disable while saving and require a reason.
- [ ] **P2** `app/failure-to-log-approval/page.tsx:375` If employee groups fail to load, the queue can appear empty with no message. **Fix:** Show the same load error with Try again. _Partly done 2026-12-24: a banner with Try again shows, but it only mentions other weeks and the list can still say there are no requests_
- [ ] **P2** `app/failure-to-log-approval/page.tsx:957` There is a "Manager approved" count but no matching filter, and those requests are badged Pending. **Fix:** Use the same stages in counts, filter and badges, e.g. "Waiting for HR".
- [ ] **P2** `app/failure-to-log-approval/page.tsx:957` Five count cards fill about 300px on a phone before the first request, and cannot be used as filters. **Fix:** Use one compact row of counts on phones and make each a status filter button.
- [ ] **P2** `components/EmployeeSearchSelect.tsx:203` The employee search has no accessible name, no combobox role and no arrow-key selection. **Fix:** Give it a label, combobox/listbox roles and arrow, Enter and Escape keys.
- [ ] **P3** `app/failure-to-log-approval/page.tsx:1069` "Entry type: IN" is system wording and the FTL badge repeats on every card. **Fix:** Say "Missed clock-in" and drop the badge.
- [ ] **P3** `app/failure-to-log-approval/page.tsx:1036` "Today" jumps to this week, not today, and a second magnifying glass sits beside the status filter. **Fix:** Rename to "This week" and remove the extra icon.

### loans (22/40)

- [ ] **P0** `app/loans/page.tsx:1428` The form promises 'Deducted every week (Wed–Tue cutoff)', but no loan is ever deducted: the payslip code reads columns the live table lacks (see payslip-edit). HR believes 12 active loans are being collected. **Fix:** Fix the deduction in app/payslips/page.tsx:1507. Until then, show a clear notice here that loans must be entered by hand on the payslip.
- [x] **P0** `app/loans/page.tsx:712` Activate and Deactivate always fail: the update sends updated_by, which the live employee_loans table does not have. The user sees only 'Failed to update loan status'. **Fix:** Remove updated_by from the update.
- [x] **P1** `app/loans/page.tsx:1041` A failed load shows 'No loans found', so the loan book looks empty. **Fix:** Show loansError with Try again before the empty check.
- [ ] **P1** `app/loans/page.tsx:752` History reads audit_logs, which does not exist in the live database, so it always fails and then says 'No audit history found'. The confirmation texts at 1194 and 1611 also promise logging that does not happen. **Fix:** Add the audit table and trigger, or remove History and the logging claims. Needs the owner's choice.
- [x] **P1** `app/loans/page.tsx:1105` The weekly deduction is labelled 'Monthly Payment' in the table, 'Monthly' on phones (1073) and 'Monthly Payment' in payment history (1797). Anyone reading it is off by about four times. **Fix:** Label it 'Weekly deduction' in all three places.
- [x] **P1** `app/loans/page.tsx:1322` Editing one amount quietly rewrites others: a change to the original balance, weekly deduction, total terms or remaining terms recalculates the current balance and overwrites the real balance owed. **Fix:** On edit, never change current_balance automatically; show the calculated figure as a suggestion with a Use button. Keep auto-fill for new loans only.
- [ ] **P2** `app/loans/page.tsx:1083` Phones have no Activate or Deactivate button, and payment history opens only by tapping the type badge. **Fix:** Add both as labelled buttons on the card.
- [ ] **P2** `app/loans/page.tsx:1170` Desktop actions are bare icons (pencil, clock, X, tick) with only a title. X reads as delete. Payment history hides behind a badge that keyboards can't reach. **Fix:** Use text labels or aria-labels, 'Deactivate' in words, and a real Payments button.
- [ ] **P2** `app/loans/page.tsx:1243` The employee picker is a long list with no search. **Fix:** Use EmployeeSearchSelect, linked to its label.
- [ ] **P2** `app/loans/page.tsx:420` Problems appear one at a time as toasts over the header, with no mark on the field. **Fix:** Validate together and show a message under each field with aria-invalid.
- [ ] **P2** `app/loans/page.tsx:615` Upper management can open the page and Add loan, but is refused only after filling the form; the message lists role and Active flags. **Fix:** Hide Add loan for people who can't create, or allow upper management; use one role check for both.
- [ ] **P2** `app/loans/page.tsx:1934` Total Paid is original minus current balance, but the rows come from payslips, so the total can disagree with the listed payments. **Fix:** Sum the listed payments and show any difference as 'Paid before this system'.
- [ ] **P3** `app/loans/page.tsx:1389` Three lines of formula under Current Balance explain the software rather than the task. **Fix:** Remove them once auto-rewriting is gone.
- [ ] **P3** `app/loans/page.tsx:1137` Money columns are left-aligned, so amounts are hard to compare. 'Pagibig' and 'Pag-IBIG' both appear. **Fix:** Right-align with tabular-nums and use 'Pag-IBIG' everywhere (734, 512, 1017).
- [ ] **P3** `app/loans/page.tsx:189` A failed load shows the inline message and also a toast on top of it, which covers the Add loan button. **Fix:** Drop the toast; the inline message says it with Try again. _(found 2026-12-24)_

### timesheet (23/40)

- [ ] **P1** `app/timesheet/page.tsx:396-428` Only data and refresh are taken from useSessionLoader. When the employee or week changes, the effect returns early and keeps the old attendanceDays, so the previous person's hours show under the new name while loading, and stay there if the load fails. They can be printed that way. **Fix:** Take loading and error too. When the loaded employee/period does not match the selection, hide the grid and totals: show a skeleton while loading, or an inline error with Retry. Disable Print until the grid matches. _Partly done 2026-12-24: grid is hidden until the right person and week load; Print is never disabled_
- [x] **P1** `app/timesheet/page.tsx:594-616,752-759` If approved failure-to-log, OT or leave requests fail to load, the page only logs a console warning and shows lower hours as if complete. **Fix:** Throw on these errors so the inline error shows, or show a warning above the grid naming what is missing.
- [x] **P1** `app/timesheet/page.tsx:483-517` If the employee list fails to load, the only sign is a 'Failed to load data' toast (error shot). The picker then says 'No employees found.' **Fix:** Keep an error state and show 'Could not load employees' with a Retry button in the Select employee card.
- [ ] **P2** `app/timesheet/page.tsx:1968-1986,2140-2154` BH, UT, ND, OB, RD, LWOP and INC are never spelled out, and the legend leaves out LOG, CTO, RH and SH (purple in the grid). **Fix:** Spell out the legend (e.g. 'INC: incomplete, missing time-out'), add the missing statuses, and put full names in the column headers or a visible key. Do not rely on hover, which phones lack.
- [ ] **P2** `app/timesheet/page.tsx:1988-2013` With no employee selected the page is blank under the picker (default and empty shots), and Print still prints a blank page. **Fix:** Show 'Select an employee to see their hours for this cutoff' in the grid area and disable Print with that reason.
- [ ] **P2** `app/timesheet/page.tsx:1711-1729` Remove deletes punches one by one. If a later delete fails, the toast says 'Failed to remove' although earlier punches are gone, and the grid is not reloaded. The confirm names the date but not the employee or times. **Fix:** Delete all ids in one .in('id', entryIds) call, reload on failure too, and name the employee and punch times in the confirm.
- [ ] **P2** `app/timesheet/page.tsx:1988-2010` Checking a cutoff means searching again for every employee. **Fix:** Add Previous/Next employee buttons beside the picker.
- [ ] **P3** `lib/dashboard-nav.ts (Time Attendance item); app/timesheet/page.tsx:1844` The menu says 'Time Attendance' and the page says 'Attendance'. **Fix:** Use one name in both places.
- [ ] **P3** `app/timesheet/page.tsx:1847-1922,1991,2007` On phones the week label is cut off, filters are right-aligned in uneven rows, and the picker placeholder is clipped. 'Select employee' uses a monospace uppercase style no other label uses. **Fix:** Stack filters full width on phones, make the picker full width, and use the shared Label linked to the input.
- [ ] **P3** `app/timesheet/page.tsx:2241-2255` The desktop remove button is an icon with only a title. **Fix:** Add aria-label with the date.

### overtime (24/40)

- [ ] **P1** `app/overtime-approval/page.tsx:1333` Reject acts at once from the card (and at line 1599 in the dialog): no confirmation, reason or undo. No reason is stored, so the employee is never told why. **Fix:** Open a reject dialog with a required reason. overtime_requests has no rejection_reason column in the sample schema, so this needs a migration; show the reason in the employee portal. _Partly done 2026-12-24: confirmation added; still no reason asked or stored_
- [x] **P1** `app/overtime-approval/page.tsx:1342` Approve also acts at once. **Fix:** Confirm with name, date, time and hours.
- [ ] **P1** `app/overtime-approval/page.tsx:1170` A failed load shows zero counts and "No overtime requests yet.". The error and empty screenshots are byte-identical, so approvers think nothing is waiting. **Fix:** Read `error` from useSessionQuery; show a role=alert "Couldn't load requests" with Try again, and hide the counts. _Partly done 2026-12-24: error message added, but the zero counts still show_
- [x] **P1** `lib/hooks/useSessionQuery.ts:132` When the week or cutoff changes, the old rows stay under the new date label while loading, and stay for good if that load fails. **Fix:** Clear `data` when the key changes without a cached copy (or store the key with the data), so the page shows its loading or error state.
- [x] **P1** `app/overtime-approval/page.tsx:1105` The queue only covers the selected week. Pending requests from other weeks are invisible and nothing says so. **Fix:** Show "N pending in other weeks" with a link, or add an "All pending" view that is the default for approvers.
- [ ] **P2** `app/overtime-approval/page.tsx:645` If employees or groups fail to load, the group map is emptied silently and requests can disappear from the queue. **Fix:** Show the load error with Try again. _Partly done 2026-12-24: a banner with Try again shows, but it only mentions other weeks and the list can still say there are no requests_
- [ ] **P2** `app/overtime-approval/page.tsx:1170` "No overtime requests yet." is wrong when a week or filter simply has none. **Fix:** Say "No overtime requests for this week" and offer Clear filters.
- [ ] **P2** `app/overtime-approval/page.tsx:1497` The dialog shows raw GPS coordinates that an approver cannot judge. **Fix:** Show the site name or a map link.
- [ ] **P2** `app/overtime-approval/page.tsx:1133` The "Manager approved" count has no matching filter. **Fix:** Use the same stages in counts, filter and badges.
- [ ] **P2** `app/overtime-approval/page.tsx:1105` Five count cards fill about 300px on a phone before the first request, and cannot be used as filters. **Fix:** Use one compact row of counts on phones and make each a status filter button.
- [ ] **P2** `components/EmployeeSearchSelect.tsx:203` The employee search has no accessible name, no combobox role and no arrow-key selection. **Fix:** Give it a label, combobox/listbox roles and arrow, Enter and Escape keys.
- [ ] **P3** `app/overtime-approval/page.tsx:1285` Documents are listed on the card but open only from the dialog. **Fix:** Make each file name open the preview.
- [ ] **P3** `app/overtime-approval/page.tsx:1105` "Today" jumps to this week, not today, and a second magnifying glass sits beside the status filter. **Fix:** Rename to "This week" and remove the extra icon.

### employees (23/40)

- [x] **P1** `app/employees/page.tsx:276-278 and :542-551` If clock sites fail to load, or Save is pressed while they are loading, the form holds an empty list and saving sends it. The API deletes the employee's assigned sites first (app/api/hr/employee-location-assignments/route.ts:163), so correcting a phone number can remove where the person may clock in. **Fix:** Track whether sites loaded; skip the sites request unless they did and were changed, and disable Save while modalClockLoading.
- [ ] **P1** `app/employees/page.tsx:568, :851 and :971` One tap on the power icon deactivates an employee with no question and no undo. Inactive people are skipped by the default payslip generation and biometric punches. The same tap turns a terminated employee active. **Fix:** Confirm with askConfirm naming the person and the effect, and offer Undo in the toast. Do not offer one-tap activation for terminated staff. (Deactivate now asks first; still to do: turning a terminated employee active.) _Partly done 2026-12-24: Deactivate asks first. Terminated people can still be made active in one tap, and there is no Undo._
- [x] **P1** `components/employees/EmployeeFormSection.tsx:51 and app/employees/page.tsx:1109` Required fields in a closed section are not on the page, so the browser never checks them. A new employee can be created with a blank first and last name by filling only Work details, the one section open at the start. **Fix:** Validate first name, last name, company ID and hire date in handleSubmit, open the section with the error and focus the field. Keep closed sections mounted but hidden.
- [ ] **P1** `app/employees/page.tsx:307 and :756` A failed load shows '0 employees' and 'No employees yet.' with the toast 'Unexpected end of JSON input'. **Fix:** Show 'Couldn't load employees' with Try again in place of the list, and never print parser errors (handle non-JSON replies in lib/session-cache.ts:101). _Partly done 2026-12-24: Inline message with Try again, but the badge still says '0 employees' and a toast adds 'Request failed (500)'._
- [ ] **P2** `app/employees/page.tsx:648` Export prints every employee, with SSS, PhilHealth, Pag-IBIG and TIN, whatever search or status filter is on. **Fix:** Export filteredEmployees and label it 'Export 12 employees (PDF)'; mention that government numbers are included.
- [ ] **P2** `app/employees/page.tsx:958 and :835` Edit and the power button show for everyone who can open the list, though New employee is permission-checked. People without rights meet them and fail only on saving. **Fix:** Wrap both in canUpdate('employees').
- [ ] **P2** `app/employees/page.tsx:1000 and :1449` A long form closes on an outside click, Esc or Cancel and loses everything typed. **Fix:** Use the shared 'Discard changes?' guard.
- [ ] **P2** `app/employees/page.tsx:736-741` The detail page can set 'On Leave', but this filter and this form do not offer it, so such people can only be found under All, and their status field looks blank here. **Fix:** Share one status list with labels between the filter, both forms and the badges.
- [ ] **P2** `app/employees/page.tsx:844-860` On phones the deactivate button is an unlabelled power icon beside View and Edit, about 36 px wide. **Fix:** Move it into a 'More' menu with the word 'Deactivate', 44 px tall.
- [ ] **P2** `app/employees/page.tsx:340-349` If existing biometric IDs cannot be read, the database client returns an error rather than throwing, so the form suggests '1' as the next ID. **Fix:** Check error and leave the field blank with 'Couldn't suggest a number'.
- [ ] **P2** `app/employees/page.tsx:869-880` No sorting and no department or type filter, though staff look people up by team. **Fix:** Add a department filter and sortable headers.
- [ ] **P3** `app/employees/page.tsx:758` Filtering by status alone with no result says 'No employees yet.' **Fix:** Use the filter message whenever searchTerm or statusFilter is set, with Clear filters.
- [ ] **P3** `app/employees/page.tsx:697 and :713` 'Add and update employee records', 'Directory' and 'Search and manage employees' say the same thing three times. **Fix:** Drop the page description or the card heading.
- [ ] **P3** `app/employees/page.tsx:729` One result reads '1 employees'. **Fix:** Use the singular for one.
- [ ] **P3** `app/employees/page.tsx:319` A failed load shows the inline message and also a toast on top of it, which covers the New employee button. **Fix:** Drop the toast; the inline message says it with Try again. _(found 2026-12-24)_

### employee (24/40)

- [x] **P1** `app/employees/[id]/page.tsx:1218-1233 and :348` 'Reset to Company ID No.' is the main button and changes the employee's password on one click, with no question and no way back. **Fix:** Confirm with 'Reset Juan's password to their company ID? Their current password stops working', and make it an outline button.
- [x] **P1** `app/employees/[id]/page.tsx:464 and :430` Cancel throws away edits across four tabs at once, and Back, the top menu or closing the tab lose them silently. **Fix:** Ask 'Discard changes?' when editForm differs from the employee, and warn on leaving while editing.
- [x] **P1** `app/employees/[id]/page.tsx:201-206` Fields marked * are not checked. First or last name can be emptied and saved as blank. **Fix:** Validate the names (and hire date) before saving, switch to the tab with the error and show the message under the field.
- [x] **P1** `app/employees/[id]/page.tsx:185-191 and :399` A failed load says 'Employee not found.' Failed attendance or project loads say 'No attendance records' and 'No project assignments'. No retry. **Fix:** Keep an error for each query and show 'Couldn't load…' with Try again; use 'not found' only for a missing row.
- [x] **P1** `app/employees/[id]/page.tsx:985 and :1033` Project links use the project code, but /projects/[id] looks the project up by its id, so every link here ends at 'Project not found'. **Fix:** Select the project's id at :175 and link to /projects/${id}.
- [ ] **P2** `app/employees/[id]/page.tsx:1160 and :1101` Clock access has its own Save button separate from the page's Edit/Save. Leaving the tab drops ticked sites with no 'unsaved' notice, and Reload discards them. **Fix:** Show 'Unsaved changes' beside Save access, disable it when nothing changed and guard Reload.
- [x] **P2** `app/employees/[id]/page.tsx:293 and :1081` If clock sites fail to load the tab says 'Clock locations are not set up yet.', sending HR to fix the wrong thing. **Fix:** Show 'Couldn't load clock sites' with Try again; keep the setup message for a real empty list.
- [ ] **P2** `app/employees/[id]/page.tsx:696-761` Department, position, salary and shift cannot be edited here though they are shown or used on this record; the list's Edit form has them. The same button name leads to two different forms. **Fix:** Use one employee form for both places.
- [ ] **P2** `app/employees/[id]/page.tsx:1110` The same setting is 'Link OT to Bundy pair' here and 'Require OT punch in/out' in the list's form (app/employees/page.tsx:1359). **Fix:** Use one label and one explanation.
- [ ] **P2** `app/employees/[id]/page.tsx:454 and :803` An employee on leave would show the raw value 'On_leave'. **Fix:** Use the shared status labels.
- [ ] **P2** `app/employees/[id]/page.tsx:506` On a phone eight tabs scroll sideways and only two and a half are visible, with no cue. **Fix:** Use a section dropdown on phones or an edge fade (shared TabsList).
- [ ] **P3** `app/employees/[id]/page.tsx:532-626 and :844-953` Edit fields have labels that are not tied to their inputs; Government IDs and Bank use plain text instead of labels. **Fix:** Use Label with htmlFor and matching ids.
- [ ] **P3** `app/employees/[id]/page.tsx:426` The page stops at 1024 px on the left while every other staff page fills the width, leaving Edit in the middle of the screen. **Fix:** Drop max-w-5xl from the wrapper.
- [ ] **P3** `app/employees/[id]/page.tsx:191-200` If the reload after Save fails, the old values stay on screen under 'Employee updated.' because loadFailed.employee is only shown when there is no employee. **Fix:** Show 'Couldn't reload' with Try again above the record when loadFailed.employee is set. _(found 2026-12-24)_

### activity (21/40)

- [ ] **P2** `app/activity/page.tsx:10-26` A 'coming soon' page with nothing to do and no way onward. No link in the app points to it. **Fix:** Delete the route, or redirect to /time-entries, which already shows time and location. Score it again only if the feed is built.
- [ ] **P3** `app/activity/page.tsx:18-21` 'Without affecting approval routes' is a developer note. **Fix:** Remove it with the page.

### leave (25/40)

- [x] **P1** `app/leave-approval/page.tsx:1250` Approve on the card acts at once with no confirmation and no busy state; a second click returns an "already decided" error. **Fix:** Confirm with name, leave type, dates and days; disable while saving.
- [ ] **P1** `app/leave-approval/page.tsx:1047` A failed load shows zero counts and "No requests found". The error and empty screenshots are byte-identical, so approvers think nothing is waiting. **Fix:** Read `error` from useSessionQuery; show a role=alert "Couldn't load requests" with Try again, and hide the counts. _Partly done 2026-12-24: error message added, but the zero counts still show_
- [x] **P1** `lib/hooks/useSessionQuery.ts:132` When the week or cutoff changes, the old rows stay under the new date label while loading, and stay for good if that load fails. **Fix:** Clear `data` when the key changes without a cached copy (or store the key with the data), so the page shows its loading or error state.
- [x] **P1** `app/leave-approval/page.tsx:1030` The queue only covers the selected week. Pending requests from other weeks are invisible and nothing says so. **Fix:** Show "N pending in other weeks" with a link, or add an "All pending" view that is the default for approvers.
- [x] **P1** `app/leave-approval/page.tsx:1391` The insufficient leave credit warning appears only in the dialog, so a card approval can overdraw credits unseen. **Fix:** Show the warning and remaining credits on the card and in the confirmation.
- [x] **P1** `app/leave-approval/page.tsx:1181` Dates are cut after three and the dialog shows only a range, so separate dates in a longer request can never be seen. **Fix:** List every selected date in the dialog.
- [ ] **P2** `app/leave-approval/page.tsx:201` "Approved by manager" is the same solid green as final approval, though HR must still act. **Fix:** Use a pending style and "Waiting for HR".
- [ ] **P2** `app/leave-approval/page.tsx:444` If employee groups fail to load, the queue can appear empty with no message. **Fix:** Show the load error with Try again. _Partly done 2026-12-24: a banner with Try again shows, but it only mentions other weeks and the list can still say there are no requests_
- [ ] **P2** `app/leave-approval/page.tsx:1447` Supporting documents show only for SIL and only inside the dialog. **Fix:** Show documents for every leave type and a count on the card.
- [ ] **P2** `app/leave-approval/page.tsx:1259` An admin sees "Approve (Operations Manager)" or "Approve (HR)", unlike the other two queues. **Fix:** Use "Approve" and state the stage in the confirmation.
- [ ] **P2** `app/leave-approval/page.tsx:1030` Five count cards fill about 300px on a phone before the first request, and cannot be used as filters. **Fix:** Use one compact row of counts on phones and make each a status filter button.
- [ ] **P2** `components/EmployeeSearchSelect.tsx:203` The employee search has no accessible name, no combobox role and no arrow-key selection. **Fix:** Give it a label, combobox/listbox roles and arrow, Enter and Escape keys.
- [ ] **P3** `app/leave-approval/page.tsx:1481` The document "View" button uses a refresh icon and actually downloads. **Fix:** Preview it, or label it Download with a download icon.
- [ ] **P3** `app/leave-approval/page.tsx:1140` A "—" badge shows when there is no sub-type. The made-up data exaggerates how often. **Fix:** Hide the badge when empty.
- [ ] **P3** `app/leave-approval/page.tsx:1030` "Today" jumps to this week, not today, and a second magnifying glass sits beside the status filter. **Fix:** Rename to "This week" and remove the extra icon.

### fund-new (22/40)

- [x] **P1** `app/fund-request/new/page.tsx:793` Submitting permanently links the signed-in account to the chosen employee. The hint does not say so, a wrong pick cannot be undone here, and a failed link is ignored. **Fix:** Confirm "Link your account to <name>?" as its own step and check the result, or leave linking to HR.
- [x] **P1** `app/fund-request/new/page.tsx:1008` Back or refresh discards the whole form without warning. **Fix:** Warn on unsaved changes, or keep a local draft; add Cancel.
- [ ] **P1** `app/fund-request/new/page.tsx:683` Missing fields are reported one toast at a time, not at the field. **Fix:** Show all errors beside their fields and focus the first.
- [ ] **P2** `app/fund-request/new/page.tsx:161` A blank amount passes and is saved as 0 (line 787), so a ₱0 request can be filed. **Fix:** Require an amount above 0 for each item. _Partly done 2026-12-24: A typed 0 is refused, but a blank amount still passes (line 160) and is saved as 0 (line 786)._
- [ ] **P2** `components/fund-request/FundRequestProjectDetailsFields.tsx:99` P.O. number, title, location and amount are retyped by hand, so typos reach approvers and no project is linked. **Fix:** Reuse PoMasterlistJobPicker to fill them, keeping typing as a fallback.
- [ ] **P2** `app/fund-request/new/page.tsx:575` Changing purpose or reference basis silently clears project and vendor details. **Fix:** Keep the values, or ask before clearing.
- [ ] **P2** `app/fund-request/new/page.tsx:482` When a request fails to load for editing, it says it was already approved. **Fix:** Show a load error with Try again.
- [ ] **P2** `app/fund-request/new/page.tsx:1275` Item description and amount fields have no labels, only placeholders. **Fix:** Add column labels and aria-labels.
- [ ] **P2** `app/fund-request/new/page.tsx:1378` Date needed accepts past dates. **Fix:** Set a minimum of today in Manila.
- [ ] **P3** `app/fund-request/new/page.tsx:1378` "In accordance with SOP" is unclear, button casing varies, and Completion % overflows its column. **Fix:** State the rule plainly, use sentence case and widen the column.

### payroll-run (25/40)

- [x] **P1** `app/payroll/page.tsx:929` Cancel cutoff cancels at once with no confirmation. The database makes cancelled final and the list hides cancelled runs, so one wrong click loses the run. **Fix:** In cancelRun (line 760) use askConfirm destructive: name the cutoff and payslip count and say it can't be undone. Disable while processing.
- [ ] **P1** `app/payroll/page.tsx:591` openRunDetail keeps the previous run's payslips while loading and after a failed load. The new run can show another week's employees and totals, and the Submit and Approve confirmations quote those numbers (lines 707 and 729). **Fix:** setPayslips([]) and setPayrollValidation(null) at the start, keep a payslipsError, show it with Try again, and disable Submit and Approve until payslips load. _Partly done 2026-12-24: Old run's payslips are cleared. A failed load still ends as a toast plus 'No payslips found for this run', and Approve stays enabled quoting 0 payslips and net 0._
- [x] **P1** `lib/payroll/addbell-cutoff-hub.ts:120` If the checks fail or are still loading, rows are empty and the checklist shows green ticks: 'Everyone in scope has a rate', 'Everyone punched this week', 'No pending requests'. **Fix:** Pass a checksLoaded flag from page.tsx:217; when false make these checks 'pending' with 'Checking…' or 'Checks did not load'.
- [x] **P1** `app/payroll/page.tsx:360` Opened with ?run_id= (the Back to Payroll Run link from a payslip), Back to cutoffs sets selectedRun to null and this effect opens the run again. The user cannot reach the list. **Fix:** Make Back call router.replace('/payroll') and have the effect follow the query only when it changes.
- [ ] **P1** `components/payroll/BdoCreditFilePanel.tsx:25` The BDO file tab builds a bank file from hand-typed amounts, in any run status, separate from the approved debit memo. It is not tied to this run, so it can pay wrong amounts, or pay twice alongside the debit memo file. **Fix:** Remove the tab from page.tsx:959 and 1334 and link to the debit memo. If hand-made files are still needed, ask the owner first and move it out of the run.
- [ ] **P2** `lib/payroll/addbell-cutoff-hub.ts:149` Register gets a green tick whenever any payslip exists. The sample shows 22 in scope but 18 payslips with a tick. The gap itself may be sample data, but the check never compares the two. **Fix:** Compare payslipCount with scopedEmployees and warn '18 of 22 built'; list the missing people in the Register tab.
- [ ] **P2** `app/payroll/page.tsx:1002` When the checks fail, the Hours tab shows an empty table with zero cards. The error appears only in the Register tab, and only for draft or processing runs. **Fix:** Show the validationError message with Reload checks in the Hours tab for every status, and hide the zero cards.
- [ ] **P2** `app/payroll/page.tsx:657` Rebuild empties the register before the request. If it fails, the screen shows no payslips although the old ones are saved. **Fix:** Do not clear first; reload the payslips in the catch.
- [ ] **P2** `app/payroll/page.tsx:1278` Payslip rows say Edit with a pencil on submitted and finalized runs, where the database refuses changes. **Fix:** Show 'View' when status is submitted, finalized or cancelled (also line 1208).
- [ ] **P2** `components/payroll/CutoffStepper.tsx:46` On a phone every step is cut to 'Audit …', 'Build r…', 'Appro…'. **Fix:** Use a two-column grid below sm and let titles wrap.
- [ ] **P2** `app/payroll/page.tsx:1003` The Hours table on a phone is a squeezed four-column table running to the card edge, while other lists on this page use cards. **Fix:** Use DbMobileBlock cards as the Register tab does.
- [ ] **P2** `app/payroll/page.tsx:1310` Export buttons can be clicked again while running and give no progress sign; disabled ones do not say why on the button. **Fix:** Track the running export, disable it and show 'Preparing…'; name the needed status beside a disabled button.
- [ ] **P2** `app/payroll/page.tsx:1241` The register has no search or sort, so checking one person means scanning every row. **Fix:** Add a name or ID search above the payslip list.
- [ ] **P3** `app/payroll/page.tsx:679` The success toast can end with an internal version tag such as '[…generator_version]'. **Fix:** Drop generator_version, and name the skipped employees instead of only counting them.
- [ ] **P2** `app/api/payroll-runs/generate-payslips/route.ts:606-616` Delete and insert are still two steps. If the insert fails, the run's payslips and everything HR typed in them are gone. The window is now much smaller than before. **Fix:** Upsert first, then delete only this run's rows whose employee is not in the new set; or do both in one database function. _(found 2026-12-24)_

### p-bundy (24/40)

- [x] **P1** `app/employee-portal/bundy/page.tsx:2174` On Sunday both clock buttons are hidden for everyone not client-based, even with an open session. Someone who timed in Saturday night cannot time out on Sunday, and the session auto-closes 23 hours after time in, giving wrong hours. **Fix:** When currentEntry exists, always show Time out, and block only event === "in" in handleClock (line 1722).
- [x] **P1** `app/employee-portal/bundy/page.tsx:2277` When punches fail to load the page says "No time in or time out recorded yet for today", and Weekly attendance stays on "Loading attendance data..." (line 2355). The errors from useSessionQuery at 386, 402 and 462 are never read. An employee who already timed in may think it was lost, and Time out is disabled. **Fix:** Read those errors and show "Could not load your punches" with Try again in both sections; do not treat a failed status check as not clocked in.
- [x] **P1** `components/LocationConfirmationModal.tsx:406` The confirm dialog refetches GPS every 10 seconds and each refetch disables "Confirm time in/out" for up to 10 seconds. With weak GPS on site the button is disabled most of the time. **Fix:** Keep the last allowed location and leave Confirm enabled during a background refresh; show the spinner only for the first fix.
- [ ] **P2** `app/employee-portal/bundy/page.tsx:2262` Before the first GPS fix arrives the page shows a red "Location required. Please enable location services", the same as when permission is denied, with no steps or retry. **Fix:** Track three states: "Getting your location...", "Location is blocked: allow it in browser settings" and "No GPS signal". Add a Try again button.
- [ ] **P2** `app/employee-portal/bundy/page.tsx:2258` "Validating location..." never ends when the location check returns no row (line 711 ignores it). The shots show this, but the stub in the sample server may be the cause there. **Fix:** Set a "Could not check your location" status when the result is empty, with Try again.
- [ ] **P2** `components/LocationConfirmationModal.tsx:180` After 30 seconds the dialog says "Operation timed out", although the punch may have been saved. **Fix:** On timeout refetch the clock status, then say either "You are timed in at 7:58 AM" or "Not saved, try again".
- [ ] **P2** `app/employee-portal/bundy/page.tsx:2370` Day cards show codes "SH", "RH", "RD", "BH", "OT" with no key. **Fix:** Spell them out on the phone cards: "Special holiday", "Regular holiday", "Rest day", "Hours", "Overtime".
- [ ] **P2** `app/employee-portal/bundy/page.tsx:217` The bundy calendar uses a holiday list typed into the page (including Dec 26, 2026) while leave and timesheet use the holidays table, so the three screens disagree: Dec 26 is a holiday only here. The table contents are sample data, the two sources are not. **Fix:** Load holidays from /api/employee-portal/holidays (return name and type) and delete the list in this file.
- [ ] **P2** `app/employee-portal/bundy/page.tsx:2765` Phone calendar text is 6-8px and cut: "8:00-5:...", "Christma...". **Fix:** On phones show a coloured dot per day and the full details of the tapped day below, at 12px or more.
- [ ] **P3** `app/employee-portal/bundy/page.tsx:2111` The week switcher and leave credits sit between the clock and the Time in/out buttons, although they affect other sections. **Fix:** Move the week switcher into Weekly attendance and drop the leave credits (they are on Leave).
- [ ] **P3** `app/employee-portal/bundy/page.tsx:2104` When leave credits fail to load the text stays "Loading..." forever. **Fix:** Use the hook's error value and show "Could not load".
- [ ] **P3** `app/employee-portal/bundy/page.tsx:2063` Desktop week arrows are icon-only with no accessible name (the phone ones have one). **Fix:** Add aria-label "Previous week" / "Next week".
- [ ] **P2** `app/employee-portal/bundy/page.tsx:2630` "Days worked" is total hours divided by 8 and rounded, including holiday credit. The shot shows 2 days worked when only Dec 23 was worked: 8h plus 4h credit for Dec 25, which has not happened yet, is 1.5, shown as 2. My timesheet shows 8h for the same week. **Fix:** Count days with a complete time in and out, show holiday credit separately, and do not credit future dates. _(found 2026-12-24)_

### fund-requests (23/40)

- [ ] **P1** `components/fund-request/FundRequestMyRequests.tsx:129` A failed load returns an empty list, shows "No fund requests filed", and is cached as if true. **Fix:** Throw the error, read `error` from useSessionLoader, and show Try again.
- [ ] **P1** `components/fund-request/FundRequestMyRequests.tsx:203` An unlinked account is told to link to an employee record, with no link, button or person to ask. **Fix:** Say who can link it and link to the right screen for people who can.
- [ ] **P2** `app/fund-request/page.tsx:60` Admin, operations and purchasing approvers land on My requests, not the requests waiting for them, and tabs show no counts. **Fix:** Default approvers to For approval and show its pending count.
- [ ] **P2** `app/fund-request/page.tsx:208` On a phone the last tab is cut off with no scroll cue. **Fix:** Wrap the tabs or scroll the active one into view with an edge fade.
- [ ] **P2** `components/fund-request/FundRequestMyRequests.tsx:290` The status filter has no accessible name. **Fix:** Add aria-label="Filter by status".
- [ ] **P2** `components/fund-request/FundRequestAllList.tsx:310` The delete confirmation does not name the request or amount. **Fix:** Include purpose, project and amount.
- [ ] **P3** `components/fund-request/FundRequestAllList.tsx:178` Amounts have no fixed decimals and "Returned (mislabeled)" (195) is internal wording. **Fix:** Use one peso formatter and say "Returned for correction".
- [ ] **P3** `components/fund-request/FundRequestMyRequests.tsx:147` There is no quick way back to the current cutoff. **Fix:** Add "Current cutoff" in one shared cutoff control.

### purchase-order (26/40)

- [ ] **P1** `components/PurchaseOrderPrint.tsx:182` Every copy says "P.O. Approved", even a draft, and drafts can be printed ([id]/page.tsx:152). A vendor could receive an unapproved PO that reads as approved. **Fix:** Pass the real status: "Draft, not approved" with a watermark until approved. _Partly done 2026-12-24: The printed status is now real, but in 8px grey text with no watermark, and drafts still print._
- [ ] **P1** `app/purchase-order/[id]/page.tsx:170` Cancel PO acts at once beside Approve. Cancelled orders lose every action, so there is no way back on screen. **Fix:** Confirm with PO number, vendor and amount; move it to a menu away from Approve. _Partly done 2026-12-24: Asks first, but without vendor or amount, and still sits beside Approve._
- [x] **P1** `app/purchase-order/[id]/page.tsx:164` Approve and Post to costs (167) act at once with no confirmation. **Fix:** Confirm with vendor and total; say what posting changes.
- [x] **P1** `app/purchase-order/[id]/page.tsx:187` On a phone the A4 preview is cut off: amounts, total and signatory are hidden with no scroll cue, so it can be approved without seeing the total. **Fix:** Show a summary (vendor, project, total) above the preview and scale the sheet to fit.
- [ ] **P2** `app/purchase-order/[id]/page.tsx:81` The status update does not check the current status or version, so an order edited or cancelled by someone else is overwritten. **Fix:** Filter the update on the status and version shown; if no row returns, say it changed and reload.
- [ ] **P2** `app/purchase-order/[id]/page.tsx:142` The heading has only the number; vendor and total are only in the document. **Fix:** Add vendor, project and total under the number.
- [ ] **P3** `app/purchase-order/[id]/page.tsx:106` The loading state is one small grey bar with no text. **Fix:** Use a page-shaped skeleton with role=status.
- [ ] **P3** `app/purchase-order/[id]/page.tsx:89` The message prints the raw status value. **Fix:** Say "Purchase order approved."
- [ ] **P2** `app/purchase-order/[id]/page.tsx:168` Edit on an approved or posted PO gives no warning that saving returns it to draft (save_purchase_order sets status = 'draft'). The new post dialog also says it can no longer be cancelled, but editing it makes Cancel available again. **Fix:** Before editing an approved or posted PO, say "Saving changes sends this back to draft for approval". Decide whether posted orders may be edited at all. _(found 2026-12-24)_

### p-overtime (25/40)

- [x] **P1** `app/employee-portal/overtime/page.tsx:854` When requests fail to load the page says "No OT requests. No filings for Dec 23 - Dec 29"; the only error is a 4-second toast. **Fix:** If otLoadError, show "Could not load your OT requests" with a Try again button.
- [x] **P1** `app/employee-portal/overtime/page.tsx:424` Submit has no try/catch: with no signal, or an unreadable file, "Submitting..." never clears and no error is shown. **Fix:** Wrap from fileToBase64 to refresh in try/catch/finally; keep the form.
- [x] **P1** `app/employee-portal/overtime/page.tsx:992` A pending OT request filed with the wrong time cannot be cancelled or edited; only its file can be replaced. **Fix:** Add "Cancel request" with a confirmation, as on Failure to log (needs an API action).
- [ ] **P2** `app/employee-portal/overtime/page.tsx:939` A rejected request shows no reason or next step, unlike leave and failure to log. **Fix:** Return the rejection reason from the API and show it; if none is stored, say "Ask your approver".
- [ ] **P2** `app/employee-portal/overtime/page.tsx:993` Every pending request carries a large "Replace supporting document" box, even when no file was attached. **Fix:** Show a small "Add file" or "Replace file" button that opens the box.
- [ ] **P2** `app/employee-portal/overtime/page.tsx:728` The attachment only accepts PDF/DOC/DOCX. A worker on a phone holds a photo of a clinic slip or receipt, and cannot attach it. **Fix:** Accept image/jpeg and image/png too, in the input, isAllowedFile and the API check, and change the label in lib/employee-portal-request-copy.ts:6 to "Photo or document".
- [ ] **P2** `app/employee-portal/overtime/page.tsx:596` "End date" with "Only needed if overtime spans multiple days beyond the next day" is hard to follow for a field almost nobody needs. **Fix:** Hide it; show "Ends next day, Dec 24" when the end time is earlier than the start.
- [ ] **P2** `app/employee-portal/layout.tsx:121` After 15 idle minutes, for example with the phone locked, the employee is signed out with no warning and the half-filled form is lost. **Fix:** Warn one minute before with "Stay signed in", and keep the form draft in sessionStorage.
- [ ] **P3** `components/BundySessionPicker.tsx:75` "Clock I/O (optional)" and "Does not set OT hours" are unclear. **Fix:** Use "Shift this overtime belongs to (optional)".
- [ ] **P3** `app/employee-portal/overtime/page.tsx:698` Total hours is shown twice: in the grey field and again in a blue box. **Fix:** Keep one.
- [ ] **P3** `app/employee-portal/overtime/page.tsx:774` Submit is greyed out with no reason when a field is missing. **Fix:** Keep it enabled and mark missing fields on submit.
- [ ] **P3** `app/employee-portal/overtime/page.tsx:486` After submitting, the file input still shows the old file name although the file was cleared. **Fix:** Reset the input with a key after submit.
- [ ] **P3** `app/employee-portal/overtime/page.tsx:861` If the list was empty and the reload after filing fails, it still says there are no OT requests, right after one was sent; only a toast shows the failure. **Fix:** Use the Failure to log check: show the error when it is set and no requests are visible. _(found 2026-12-24)_
- [ ] **P3** `app/employee-portal/overtime/page.tsx:171` A failed load is reported twice, by a toast and by the new message in the list. Same on Failure to log, Payslips, My timesheet and Project assignments. **Fix:** Drop the toast on these pages when the in-page error shows. _(found 2026-12-24)_

### p-timesheet (24/40)

- [x] **P1** `app/employee-portal/my-timesheet/page.tsx:163` When the timesheet fails to load the page says "No attendance recorded for this week yet." and suggests filing a Failure to log. Employees may file for days that are fine. **Fix:** If error, show "Could not load your timesheet" with Try again, and hide the filing hint.
- [ ] **P1** `components/EmployeePortalSidebar.tsx:39` Nothing in the app links here: not Home, the sidebar, the More menu or Bundy. No menu item lights up on the page. **Fix:** Add it to the sidebar, Home and EMPLOYEE_PORTAL_MORE_PATHS, or merge it into Bundy and delete the page. _Partly done 2026-12-24: left out of the menu on purpose: before HR saves a week the page leaves out approved OT, night differential and leave. Fix that first, then link it._
- [ ] **P2** `app/employee-portal/my-timesheet/page.tsx:102` The toast shows the raw server text ("Sample server error", "Employee not found"). **Fix:** Use plain wording and log the raw text.
- [ ] **P2** `app/employee-portal/my-timesheet/page.tsx:112` "Live preview - from punches", "Draft", "Reg" and "ND" are payroll terms. **Fix:** Use "Not final yet", "Final", "Regular hours" and "Night hours".
- [ ] **P2** `app/employee-portal/my-timesheet/page.tsx:192` Days that have not happened yet show 0.00 for every figure, the same as an absence. **Fix:** Show "Upcoming" for future dates.
- [ ] **P3** `app/employee-portal/my-timesheet/page.tsx:257` Desktop shows raw dates (2026-12-23) and no time in/out, while the phone shows "Wed, Dec 23" and both times. **Fix:** Use the phone date format and add Time in and Time out columns.
- [ ] **P3** `app/employee-portal/my-timesheet/page.tsx:135` Next goes on without limit into future weeks. **Fix:** Disable it at the current week and add "This week" when looking back.
- [ ] **P3** `app/employee-portal/my-timesheet/page.tsx:202` Dec 24 is "Regular" here but a special holiday on Bundy. This may be sample data, though the two screens do read different holiday lists (bundy/page.tsx:217). **Fix:** Use one holiday source; see the bundy fix.

### dashboard (23/40)

- [x] **P1** `lib/fetch-admin-dashboard.ts:40-129` Every query error is dropped and turned into 0 or an empty list. The error shot shows '₱0', '0 of 0 total employees' and 'No finance approvals pending', the same picture as an empty company. AdminDashboard.tsx:126 has a proper error screen but can never reach it, and the route caches the false zeros. **Fix:** Check .error on each result and throw, so the API returns an error with a JSON message, nothing is cached and the existing 'could not load / Try again' screen shows.
- [x] **P1** `lib/fetch-admin-dashboard.ts:69-72` 'Purchase orders (0)' counts status 'pending', but purchase orders only use draft, approved, posted (app/purchase-order/page.tsx:585). The number stays 0 even with drafts waiting; two drafts are visible in the same shot. **Fix:** Count status 'draft' and label it 'Purchase orders to approve'.
- [x] **P1** `lib/fetch-admin-dashboard.ts:65-68` Pending fund requests count only the first stage. Requests at project_manager_approved and purchasing_officer_approved, the one waiting for management, are left out, so 'finance items need action' is too low for this audience. **Fix:** Count all three open stages (the list already exists in lib/fund-request-approval.ts:55), or show 'Waiting for you' as purchasing_officer_approved.
- [ ] **P2** `lib/fetch-admin-dashboard.ts:73-76` Pending leave counts only 'pending'; the workforce dashboard counts pending, approved_by_pm and approved_by_manager (lib/fetch-hr-dashboard.ts:306). The two dashboards show different totals for the same queue. **Fix:** Share one definition of open leave between both loaders.
- [ ] **P2** `app/dashboard/AdminDashboard.tsx:404 (also :430)` Fund request badges print database values: 'Project_manager_approved', 'Purchasing_officer_approved', 'Management_approved', most of them grey. **Fix:** Use the same readable status labels and colours as the Fund requests page.
- [ ] **P2** `app/dashboard/AdminDashboard.tsx:145-262` Leave, OT and FTL queues, Fund requests and Purchase orders are each linked two or three times above the fold, and 'Pending actions' repeats the finance count. On a phone the first project appears after about 1,750 px. **Fix:** Remove the header Fund requests/Purchase orders buttons, the Performance snapshot button row and the 'Pending actions' card; keep the linked counts.
- [ ] **P2** `app/dashboard/AdminDashboard.tsx:106 and :126` No 'as of' time is shown (lastUpdatedAt is calculated and never used), and a failed Refresh keeps old numbers with no message because errors only show when there is no data. **Fix:** Show 'Updated 2:14 PM' beside Refresh using the time the data arrived, and a line 'Couldn't refresh, showing earlier numbers' when error is set.
- [ ] **P2** `lib/fetch-admin-dashboard.ts:104` Project value adds every project, cancelled and completed included, and reads rows without paging, so the database's default row limit could cut the total once the list is long. **Fix:** Sum on the database side, exclude cancelled projects, and state the scope in the card text.
- [ ] **P2** `components/DashboardLayout.tsx:46-54` The phone menu is a plain div: Esc does not close it, focus stays behind it, the page scrolls under it and screen readers are not told it is a dialog. **Fix:** Render the drawer with the existing Radix Dialog primitive (modal, titled 'Navigation').
- [ ] **P2** `components/GlobalSearch.tsx:125` Top-bar search finds only employees and page names. Staff who work by P.O. number, client or vendor get 'Nothing matches'. **Fix:** Add projects/P.O., clients and vendors to the search, limited by the same canRead checks.
- [ ] **P2** `components/Header.tsx:229` Change password is a bare key icon taking prime space on every page and phone, while the account menu beside it holds only Sign out. **Fix:** Move Change password into the account menu and remove the key button.
- [ ] **P2** `components/ChangePasswordDialog.tsx:89` Staff accounts that can see payroll may set a 4-character password. **Fix:** Require at least 8 characters for variant='dashboard', here and in the API, and say so in the hint.
- [ ] **P3** `app/globals.css:40` Inactive top-bar labels have a calculated contrast of 4.36:1, just under the 4.5:1 needed for this text size. **Fix:** Raise --sidebar-muted lightness from 55% to about 62%.
- [ ] **P3** `components/DashboardTopNav.tsx:62` An open top menu does not mark the page you are on; only the group is highlighted. **Fix:** Set aria-current='page' and an active style with isNavItemActive, as Sidebar.tsx:203 does.
- [ ] **P3** `components/Header.tsx:236` On phones the account button's only name is the initials, e.g. 'TA'. **Fix:** Add aria-label 'Account menu'.
- [ ] **P3** `app/dashboard/AdminDashboard.tsx:181 and :251-411` Copy is uneven: '4 finance item(s)', 'Leave Queue' beside 'Open leave queue', 'View All →' beside 'View all projects', labels ending in full stops, amounts like ₱61,750.5. **Fix:** Use proper plurals, sentence case, no full stop on labels and one peso formatter with two decimals.
- [ ] **P3** `app/dashboard/AdminDashboard.tsx:456` 'New Purchase Order' with a plus icon only opens the purchase order list. **Fix:** Open the new-order form directly, or rename it 'Purchase orders'.

### projects (23/40)

- [x] **P1** `components/projects/PoMasterlistProjectsGrid.tsx:634-647` The cell editor closes before the save finishes. If saving fails, the typed text is gone and the old value returns with only a toast; long invoice schedules and remarks must be retyped. savingCell is never shown, so the old value also flashes back on a normal save. **Fix:** Keep the editor and draft open until the save succeeds; show 'Saving…' in the cell and put the error under the field with Retry.
- [x] **P1** `components/projects/PoMasterlistProjectsGrid.tsx:671-674 and lib/po-masterlist-cell-edit.ts:58` A P.O. amount that is not a number is lost silently: a new job is created with a blank amount and 'Job created', and an inline edit just reverts with no message. **Fix:** Validate the amount in both places and show 'Enter a number, e.g. 125000.50' beside the field; do not submit.
- [x] **P1** `components/projects/PoMasterlistProjectsGrid.tsx:901-925 and :975` Editing works only by double-click or double-tap. The only hint is a hover tooltip, so phone users never see it, and keyboard and screen-reader users cannot edit at all. **Fix:** Make editable cells focusable (Enter or F2 opens), add a visible line 'Double-click a cell to edit', and give phone cards an Edit button.
- [ ] **P2** `components/projects/PoMasterlistProjectsGrid.tsx:480 and :497` Clicking anywhere else saves the half-finished value to the live book, which also syncs to Google Sheets, with no undo. **Fix:** Give the 'Saved' toast an Undo action that patches the previous value back.
- [ ] **P2** `components/projects/PoMasterlistProjectsGrid.tsx:551-566` The API returns syncErrorCount for jobs that failed to reach Google Sheets, but no screen shows it. 'Up to date with Google Sheets' can show while some edits never arrived. **Fix:** When syncErrorCount > 0 show '3 changes have not reached Google Sheets' with a retry, and mark those rows.
- [ ] **P2** `components/projects/PoMasterlistProjectsGrid.tsx:716 and lib/hooks/usePoMasterlistJobs.ts:103` Each letter typed in Search starts a new query with no previous data kept, so the table is replaced by 'Loading jobs…' on every keystroke. **Fix:** Debounce q by about 250 ms and keep the previous rows (placeholderData) while the new ones load.
- [ ] **P2** `components/projects/PoMasterlistProjectsGrid.tsx:860` If jobs cannot load the page says only 'Failed to load jobs.' with no cause or button. Before that it sits on 'Loading jobs…' through the automatic retries, which is what the error shot caught. **Fix:** Show 'Couldn't load jobs. Check your connection' with Try again (refetch), and a table skeleton while loading.
- [ ] **P2** `components/projects/PoMasterlistProjectsGrid.tsx:787-790` Closing New job by clicking outside, Esc or Cancel wipes the form without asking. **Fix:** Ask 'Discard this job?' when any field was filled (shared dialog guard).
- [ ] **P2** `components/projects/PoMasterlistProjectsGrid.tsx:888-943` Rows do not link to the project's own page, so costs, team and progress at /projects/[id] cannot be reached from the Projects list; only the dashboard's five recent projects link there. **Fix:** Return project_id with each job and add an 'Open' link beside the P.O. number when it exists.
- [ ] **P2** `components/projects/PoMasterlistProjectsGrid.tsx:707-771` Five filters and no 'Clear filters', and columns cannot be sorted by date, amount or client. **Fix:** Add one 'Clear filters' button shown when any filter is on, and sortable headers.
- [ ] **P2** `components/projects/PoMasterlistProjectsGrid.tsx:845` A sync failure prints the server's wording, e.g. 'Google Sheets P.O. masterlist is not configured.' That case is only the sample server, but staff cannot act on this wording for any cause. **Fix:** Say what to do: 'Google Sheets isn't connected. Your edits here are safe; tell the system admin', keeping the cause as small detail.
- [ ] **P3** `components/projects/PoMasterlistProjectsGrid.tsx:863` An empty book says 'No jobs match these filters.' although no filter is set (seen in the empty shot). **Fix:** With no search or filter, show 'No jobs yet' with New job; otherwise keep the text and offer Clear filters.
- [ ] **P3** `components/projects/PoMasterlistProjectsGrid.tsx:952-1015` On a phone each job is 11 equal rows with the date first, and seven stacked controls come before the first job. About five jobs take 1,700 px. **Fix:** Lead the card with P.O. number, title, amount and status, fold the rest under 'More', and put the filters behind one Filters button.
- [ ] **P3** `components/projects/PoMasterlistProjectsGrid.tsx:868` P.O. amounts are centred, so digits do not line up for comparison. **Fix:** Right-align the amount column and its header.

### project (26/40)

- [x] **P1** `app/projects/[id]/page.tsx:160-170` Only the project query is checked. If fund requests fail to load, Total cost shows ₱0 and Profit/Loss shows the whole contract value in green at a 100% margin. Failed team, progress and purchase order loads read as 'none'. **Fix:** Check every result's error; for a failed one show 'Couldn't load costs' with Try again and hide the profit card's figure.
- [x] **P1** `app/projects/[id]/page.tsx:184` Update progress ignores the result of the second write. If it fails the history has the new entry but the project percentage stays old, and the toast still says 'Progress updated.' **Fix:** Check the update's error and report it, or do both writes in one server call.
- [x] **P1** `app/projects/[id]/page.tsx:171 and :259` When loading fails the page says 'Project not found' (error shot), which reads as deleted. No retry; the empty and error shots are identical. **Fix:** Keep a loadError state: 'Couldn't load this project' with Try again. Use 'not found' only when the row is really missing.
- [ ] **P2** `app/projects/[id]/page.tsx:174 and :201` Update progress and Assign employee have no saving state, so a double click can add the entry twice. **Fix:** Add a saving flag, disable submit and show 'Saving…'.
- [ ] **P2** `app/projects/[id]/page.tsx:255` Profit/Loss subtracts requests still in review as well as approved ones, and leaves out purchase orders shown on the next tab. The green profit is presented as fact. **Fix:** Label it 'Estimated profit (contract less fund requests, incl. in review)' or use approved cost only.
- [ ] **P2** `app/projects/[id]/page.tsx:514-598` An employee assigned by mistake cannot be removed, ended or edited on this page; progress entries cannot be corrected either. **Fix:** Add 'End assignment' and 'Edit' to team rows, and Edit to progress rows, for people who can manage projects.
- [ ] **P2** `app/projects/[id]/page.tsx:401 and :456` 'New Request' and 'New PO' do not carry the project over, so staff must find the same project again; New PO only opens the list. **Fix:** Pass ?project_id= and preselect it in both forms.
- [ ] **P2** `app/projects/[id]/page.tsx:297-306 and :338-348` Total cost appears twice, and the Costs table and the Fund Requests tab show the same rows. On a phone nine stacked cards come before the first record. **Fix:** Merge Costs and Fund Requests into one tab, drop the second Total cost card and show the figures two per row on phones.
- [ ] **P2** `app/projects/[id]/page.tsx:321` On a phone the tab bar is cut at 'Team' with nothing showing that Progress lies beyond it. **Fix:** Add an edge fade or let tabs wrap to two rows on phones (shared TabsList).
- [ ] **P2** `app/projects/[id]/page.tsx:196` If the employee list fails to load, the Assign dialog opens with an empty dropdown and no explanation. **Fix:** Check the error and show 'Couldn't load employees. Try again' in the dialog.
- [ ] **P3** `app/projects/[id]/page.tsx:526-543 and :611-615` Labels in both dialogs are not tied to their inputs, so tapping a label does nothing and screen readers skip the name. **Fix:** Add matching htmlFor and id.
- [ ] **P3** `app/projects/[id]/page.tsx:334 and :313` 'Costs are now derived from linked fund requests' talks about a past change, and the timeline prints 'Dec 23, 2026 → —'. **Fix:** Write 'Costs come from fund requests. Rejected ones are not counted.' and 'No end date set'.
- [ ] **P3** `app/projects/[id]/page.tsx:288` On a phone Delete is the widest, most prominent control on the page. It does need the typed word 'delete', so this is about weight, not safety. **Fix:** Move Delete into a small 'More' menu or the foot of the page.

### clients (26/40)

- [x] **P1** `app/clients/page.tsx:108 and :423` A failed load shows a toast and then 'No clients yet.' (error and empty shots look the same). **Fix:** Show 'Couldn't load clients' with Try again when isError and the list is empty.
- [x] **P1** `app/clients/page.tsx:128-133` The suggested PO code is worked out from the loaded list. After a failed load, or while loading, New client suggests '01', a code already used by another client; no unique rule on client_code was found in the migrations folder. **Fix:** Disable New client until the list has loaded, and check for a duplicate code before saving with an inline message.
- [x] **P1** `app/clients/page.tsx:151 and :386` The form has no saving state, so a second click on Create can add the client twice. **Fix:** Add a saving flag, disable the button and show 'Saving…' as VendorFormDialog.tsx:396 does.
- [ ] **P2** `app/clients/page.tsx:265-266` The edit form lives inside the block shown only to people who can create clients. Someone allowed to edit but not create sees Edit, clicks it and nothing happens. **Fix:** Move the Dialog outside the canCreateClients check and keep only the New client button inside.
- [ ] **P2** `app/clients/page.tsx:267-273` The dialog trigger is the wrapper around the button. On a phone that wrapper is a full-width two-column grid, so tapping the blank space beside New client opens the form with the last values still in it. **Fix:** Remove DialogTrigger; the button already opens the dialog through handleOpenDialog.
- [ ] **P2** `app/clients/page.tsx:266` Clicking outside, Esc or Cancel drops everything typed without asking. **Fix:** Use the shared 'Discard changes?' guard.
- [ ] **P2** `app/clients/page.tsx:207` The delete message says only 'This can't be undone.' Deleting a client also clears the client link on its P.O. jobs, and the user is not told. Other database refusals are shown raw. **Fix:** State the effect and the number of linked jobs, and suggest marking the client Inactive instead.
- [ ] **P2** `app/clients/page.tsx:154-164` Missing details are reported only as toasts. **Fix:** Show messages under the fields and focus the first one.
- [ ] **P2** `app/clients/page.tsx:473` Columns cannot be sorted, and a client row does not lead to that client's projects. **Fix:** Make PO code, name and status sortable and link the name to /projects filtered by client.
- [ ] **P3** `app/clients/page.tsx:401 and :409` Search and status filter have no accessible name, and the placeholder is cut off on phones. **Fix:** Add aria-label and shorten the placeholder.
- [ ] **P3** `app/clients/page.tsx:448 and :277` Phone cards read 'email' and 'phone' in lowercase beside 'Contact person', and the button says 'New client' while the dialog says 'Add client'. **Fix:** Capitalise the labels and use 'New client' in both.
- [ ] **P3** `app/clients/page.tsx:112` A failed load shows the inline message and also a toast on top of it, which covers the New client button. **Fix:** Drop the toast; the inline message says it with Try again. _(found 2026-12-24)_

### profitability (27/40)

- [x] **P1** `app/project-profitability/page.tsx:93-99,273-305` When the report fails, rows are cleared and the page shows 0.00 for contract, cost and margin with 'No projects found for this period' (error shot). Only a passing toast says otherwise. **Fix:** Keep an error state: hide the totals and show 'Could not load the report' with Retry.
- [x] **P1** `app/project-profitability/page.tsx:79-106,239` Changing a date loads at once, with no check for older replies, while the header and export names already use the new dates. A slow earlier reply can show, and export, one period's numbers under another's dates. **Fix:** Store the dates with the rows, use those in the header and exports, ignore older replies, and disable exports while loading.
- [x] **P1** `app/project-profitability/page.tsx:190-200` The PDF prints the peso sign with jsPDF's built-in font, which has no such glyph, so amounts come out garbled. utils/purchase-order-pdf.ts:9 records this problem. **Fix:** Use the 'PHP 1,234.00' formatter from utils/purchase-order-pdf.ts, moved to a shared helper.
- [ ] **P2** `app/project-profitability/page.tsx:244-258` A start date after the end date is accepted and looks like an empty period. Clearing a date leaves the old numbers. **Fix:** Set min and max on the two inputs and show an inline message. _Partly done 2026-12-24: Old numbers no longer stay, but a cleared date shows 0.00 totals, and start after end is still accepted._
- [ ] **P2** `app/project-profitability/page.tsx:307-345` No search, sort or totals row, so finding the worst project means reading every row. **Fix:** Add project/client search, sortable headers and a loss-first order.
- [ ] **P2** `app/project-profitability/page.tsx:88,237-239` The page does not say that inactive projects are left out or how margin is worked out. **Fix:** Add 'Active projects only. Period margin = ...' using the report's real formula. Check it first: its SQL is not in the repo.
- [ ] **P2** `app/project-profitability/page.tsx:319-332` Phone cards leave out all-time cost and margin. **Fix:** Add both to the card.
- [ ] **P2** `app/project-profitability/page.tsx:390-392` A negative margin looks like any other number. **Fix:** Show negatives in the destructive color with the minus sign.
- [ ] **P3** `app/project-profitability/page.tsx:239` The header shows 2026-12-01 instead of Dec 1, 2026. **Fix:** Format the dates as elsewhere.
- [ ] **P3** `app/project-profitability/page.tsx:260-262` Refresh is the main button though dates load by themselves. **Fix:** Make it a secondary icon button and offer This month and Last month.
- [ ] **P3** `app/project-profitability/page.tsx:243,252` Date labels are not linked to their inputs, and View buttons do not name the project. **Fix:** Add id/htmlFor and an aria-label with the project name; make the project name the link.

### fund-all (27/40)

- [x] **P1** `components/fund-request/FundRequestAllRequests.tsx:96` The load error is never read, so a failure shows "No fund requests filed". **Fix:** Read `error` and show Try again.
- [x] **P1** `components/fund-request/FundRequestAllList.tsx:150` All requests never shows who asked for the money, and search cannot find a requester. **Fix:** Add a Requester column, a line on the phone card, and include it in search.
- [x] **P1** `lib/hooks/useSessionQuery.ts:132` When the week or cutoff changes, the old rows stay under the new date label while loading, and stay for good if that load fails. **Fix:** Clear `data` when the key changes without a cached copy (or store the key with the data), so the page shows its loading or error state.
- [ ] **P2** `components/fund-request/FundRequestAllRequests.tsx:203` The only total is "Active requests 5" above a list of 7, with no explanation. **Fix:** Show total and active together, or label what active excludes.
- [ ] **P2** `components/fund-request/FundRequestAllList.tsx:171` Project titles are cut at 180px although the table has spare width, with no way to read the rest. **Fix:** Let the column grow or wrap to two lines.
- [ ] **P2** `components/fund-request/FundRequestAllList.tsx:150` No sorting by amount, date or status. **Fix:** Add sortable headers for those three.
- [ ] **P2** `components/fund-request/FundRequestAllRequests.tsx:230` The status filter has no accessible name, and "Approved" does not match the badge wording. **Fix:** Label it and reuse the badge text.
- [ ] **P3** `components/fund-request/FundRequestAllList.tsx:178` Amounts have mixed decimals; date needed has no year and is absent on phones. **Fix:** Use one peso and one date formatter in both layouts.

### fund-request (26/40)

- [x] **P1** `components/fund-request/FundRequestApprovalDetail.tsx:981` Any load failure says "Fund request not found.", so people think it was deleted. **Fix:** Separate not found from load failed and offer Try again.
- [ ] **P1** `components/fund-request/FundRequestApprovalDetail.tsx:416` If documents fail to load, the section is simply absent; an approver can approve without knowing attachments exist. **Fix:** Show "Couldn't load documents" with Try again, and "No documents attached" when there are none (line 1241). _Partly done 2026-12-24: Load failure now shows with Try again; still nothing says "No documents attached" when there are none._
- [ ] **P2** `components/fund-request/FundRequestApprovalDetail.tsx:550` Approve saves line items before checking bank and PO details, and is not busy until line 706. A failed check leaves changes saved, and it can be clicked twice. **Fix:** Validate first, set busy at the start, then save.
- [ ] **P2** `components/fund-request/FundRequestApprovalDetail.tsx:1033` Edits to line items and bank details are lost on Back or Reject without warning. **Fix:** Warn when there are unsaved edits.
- [ ] **P2** `components/fund-request/FundRequestApprovalDetail.tsx:1515` The approve confirmation has no requester, project or amount. **Fix:** Include all three.
- [ ] **P2** `components/fund-request/FundRequestApprovalDetail.tsx:1041` The heading is a small "Fund request"; the amount is mid-page and actions are about 1700px down on a phone. **Fix:** Head the page with purpose, requester, amount and status, and keep the actions in a sticky bar.
- [ ] **P2** `components/fund-request/FundRequestApprovalDetail.tsx:1084` The Linked project box repeats the project table. **Fix:** Keep one and add the project link to it.
- [ ] **P2** `components/fund-request/FundRequestApprovalDetail.tsx:1041` History lists past steps but not who acts next. **Fix:** Show "Waiting for: Purchasing Officer".
- [ ] **P2** `app/fund-request/[id]/page.tsx:36` Back always goes to My requests, losing the tab the approver came from. **Fix:** Carry the tab in the URL and return there.
- [ ] **P3** `components/fund-request/FundRequestApprovalDetail.tsx:1084` Peso formats, label casing and all-caps values are mixed. **Fix:** Use one peso formatter and sentence case.

### p-ftl (26/40)

- [ ] **P1** `app/employee-portal/failure-to-log/page.tsx:481` When requests fail to load the page shows 0 pending, 0 approved and "No requests yet"; only a 4-second toast says otherwise. Employees may file twice. **Fix:** If ftlLoadError, replace counts and list with "Could not load your requests" and a Try again button calling refreshFtlRequests({ force: true }). _Partly done 2026-12-24: The list shows the error, but the cards above still say 0 pending, 0 approved, 0 total._
- [x] **P1** `app/employee-portal/failure-to-log/page.tsx:230` Submit has no try/catch: with no signal the fetch throws, "Submitting..." never clears and no error appears. Cancel (line 157) does the same. **Fix:** Wrap both in try/catch/finally and say "No connection. Your request was not sent, try again."
- [x] **P2** `app/employee-portal/failure-to-log/page.tsx:249` A refused request says only "Failed to submit request"; the reason from the API is logged and hidden. **Fix:** Show payload.error, next to the button.
- [ ] **P2** `app/employee-portal/failure-to-log/page.tsx:289` A request approved only by the operations manager is counted under Approved while HR has not approved it. **Fix:** Count it as pending ("Waiting for HR") and keep Approved for status approved.
- [ ] **P2** `app/employee-portal/failure-to-log/page.tsx:304` Three stacked count cards push the form about 480px down on a phone. **Fix:** Use one row of three small counts, or drop them; the list shows each status.
- [ ] **P2** `app/employee-portal/failure-to-log/page.tsx:625` The cancel dialog is a plain div: no Escape, no focus trap, and page content behind stays reachable. **Fix:** Use the AlertDialog already used in components/fund-request/FundRequestAllList.tsx:310.
- [ ] **P2** `app/employee-portal/layout.tsx:121` After 15 idle minutes, for example with the phone locked, the employee is signed out with no warning and the half-filled form is lost. **Fix:** Warn one minute before with "Stay signed in", and keep the form draft in sessionStorage.
- [ ] **P3** `app/employee-portal/failure-to-log/page.tsx:450` Submit is greyed out with no reason shown. **Fix:** Keep it enabled and mark the missing fields on submit.
- [ ] **P3** `app/employee-portal/failure-to-log/page.tsx:352` Total requests includes cancelled ones that the list leaves out, so the numbers can disagree. **Fix:** Use visibleRequests.length.
- [ ] **P3** `app/employee-portal/failure-to-log/page.tsx:367` The form description repeats the page description, then explains auto-close without saying what to do. **Fix:** Say once: "Use this if you missed both time in and time out."

### p-fund-new (24/40)

- [x] **P1** `app/fund-request/new/page.tsx:160` A blank amount is accepted and sent as 0 (line 786), so a request for PHP 0.00 can be submitted; the API only stores the total it is given. **Fix:** Require an amount above 0 on every item here and in app/api/fund-requests/route.ts.
- [ ] **P2** `components/fund-request/FundRequestProjectDetailsFields.tsx:94` The employee must type P.O. number, project title, location, P.O. amount and completion % by hand. Site staff are unlikely to know the P.O. amount, and typing errors break the link to the job. **Fix:** Make P.O. number a search over jobs and fill title, location and amount from it.
- [ ] **P2** `app/fund-request/new/page.tsx:576` Switching Reference basis to Office-related silently erases the typed project details; changing Purpose away from subcontractor erases the subcontractor and progress (line 649). **Fix:** Keep the values and just hide them, leaving them out of the payload.
- [ ] **P2** `app/fund-request/new/page.tsx:1008` Back, the bottom menu and the 15-minute sign-out all drop a long half-filled form without asking. **Fix:** Save a draft in sessionStorage and restore it, or confirm when the form has changes.
- [ ] **P2** `app/fund-request/new/page.tsx:700` Our own checks appear only as a toast at the top while the field may be far down the page. **Fix:** Show the message under the field, and scroll and focus it.
- [ ] **P2** `app/fund-request/new/page.tsx:1396` The attachment only accepts PDF/DOC/DOCX. A worker on a phone holds a photo of a clinic slip or receipt, and cannot attach it. **Fix:** Accept image/jpeg and image/png too, in the input, isAllowedFile and the API check, and change the label in lib/employee-portal-request-copy.ts:6 to "Photo or document".
- [ ] **P2** `components/fund-request/FundRequestProjectDetailsFields.tsx:96` Project field labels are not linked to their inputs, and item name and amount (new/page.tsx:1270) have only placeholders, which vanish once typed. **Fix:** Add id/htmlFor pairs, and visible "Item" and "Amount (PHP)" labels.
- [ ] **P3** `app/fund-request/new/page.tsx:1019` "Approval stream", "Reference basis", "Client-linked requests" and "in accordance with SOP" are office terms. **Fix:** Use "Who approves this", "Is this for a client project?" with Yes/No, and state the actual release day.
- [ ] **P3** `app/fund-request/new/page.tsx:1064` Date can be any past or future day, and Date needed can be before today. **Fix:** Set max to today on Date and min to today on Date needed.
- [ ] **P3** `components/fund-request/FundRequestProjectDetailsFields.tsx:103` Project inputs are 36px tall on phones, below the 44px used elsewhere. **Fix:** Use h-11 sm:h-9.

### p-leave (25/40)

- [x] **P1** `app/employee-portal/leave-request/page.tsx:209` Holidays load for the current year only, and a failed load returns an empty list (line 222). In December, Jan 1 is selectable and counted as a leave day, and the API stores the total it is sent (route.ts:231), so credits can be overcharged. **Fix:** Load through the end of next year, block submit with "Could not load holidays, try again" on failure, and recount total_days on the server.
- [x] **P1** `app/employee-portal/leave-request/page.tsx:1212` A pending leave request cannot be cancelled, though Failure to log has a cancel button and the leave API already supports it (route.ts:311). **Fix:** Add "Cancel request" with a confirmation for the statuses the API allows.
- [x] **P1** `app/employee-portal/leave-request/page.tsx:544` Submit has no try/catch: with no signal "Submitting..." never clears and no error is shown. **Fix:** Wrap in try/catch/finally and say the request was not sent; keep the form.
- [x] **P1** `app/employee-portal/leave-request/page.tsx:599` Opening an attached file reads leave_request_documents from the browser, but portal users have no database login and the table policy requires one, so it should always end in "Unable to fetch document". Read from the policy, not tried live. **Fix:** Serve the file from a portal API route that checks requirePortalEmployee.
- [ ] **P2** `app/employee-portal/leave-request/page.tsx:858` Days that break the 3-day rule can be picked; the refusal comes only after the whole form is filled. **Fix:** Pass minDate = today + 3 for Regular SIL, Vacation and Others, and today only for Emergency and Sick.
- [ ] **P2** `app/employee-portal/leave-request/page.tsx:693` When requests fail to load the counts still show 0 pending and 0 approved above the error. **Fix:** Show a dash in the counts when requestsFetchError is set.
- [x] **P2** `app/employee-portal/leave-request/page.tsx:565` A refused request says only "Failed to submit leave request"; the API reason is hidden. **Fix:** Show createPayload.error.
- [ ] **P2** `app/employee-portal/leave-request/page.tsx:679` Four stacked cards fill the first phone screen, with available credits shown three times. **Fix:** Keep one line: "5 of 5 leave credits left", plus small pending and approved counts.
- [ ] **P2** `app/employee-portal/leave-request/page.tsx:943` The attachment only accepts PDF/DOC/DOCX. A worker on a phone holds a photo of a clinic slip or receipt, and cannot attach it. **Fix:** Accept image/jpeg and image/png too, in the input, isAllowedFile and the API check, and change the label in lib/employee-portal-request-copy.ts:6 to "Photo or document".
- [ ] **P2** `components/MultiDatePicker.tsx:196` On a phone the calendar/list switch is an unlabelled icon that looks like a menu; it and the month arrows have no accessible name. **Fix:** Remove the list view on phones or show its label, and add aria-labels; add aria-pressed and the full date to day buttons.
- [ ] **P2** `app/employee-portal/layout.tsx:121` After 15 idle minutes, for example with the phone locked, the employee is signed out with no warning and the half-filled form is lost. **Fix:** Warn one minute before with "Stay signed in", and keep the form draft in sessionStorage.
- [ ] **P3** `app/employee-portal/leave-request/page.tsx:935` A file chosen under SIL is hidden after switching to LWOP but is still sent. After a successful submit the input still shows the old file name. **Fix:** Show the field for both types, and reset the input with a key after submit.
- [ ] **P3** `app/employee-portal/leave-request/page.tsx:786` "SIL", "LWOP" and "Leave sub-type" are office terms. **Fix:** Label them "Paid leave (SIL)", "Unpaid leave (LWOP)" and "Reason type".
- [ ] **P3** `app/employee-portal/leave-request/page.tsx:327` The load error is copied into its own state and cleared only by Retry. When the phone gets signal back and the list reloads by itself, the error stays over a list that did load. **Fix:** Use leaveQueryError directly and keep the separate state for the invalid session only. _(found 2026-12-24)_

### fund-inbox (27/40)

- [x] **P1** `components/fund-request/FundRequestInbox.tsx:348` A failed load shows zero counts and "No pending requests in this cutoff.". The error and empty screenshots are byte-identical, so approvers think nothing is waiting. **Fix:** Read `error` from useSessionQuery; show a role=alert "Couldn't load requests" with Try again, and hide the counts.
- [x] **P1** `lib/hooks/useSessionQuery.ts:132` When the week or cutoff changes, the old rows stay under the new date label while loading, and stay for good if that load fails. **Fix:** Clear `data` when the key changes without a cached copy (or store the key with the data), so the page shows its loading or error state.
- [x] **P1** `components/fund-request/FundRequestInbox.tsx:776` If a reject or return fails, the typed reason is wiped and the toast hides why ("This request changed..."), and the list is not refreshed. **Fix:** Clear the reason only on success, show the real message and refresh.
- [ ] **P2** `components/fund-request/FundRequestInbox.tsx:1286` The approve confirmation has no requester, project or amount; Approve all gives a count but no peso total. **Fix:** Name the request and amount; show the total for Approve all.
- [ ] **P2** `components/fund-request/FundRequestInbox.tsx:665` Approve all does not say which requests failed. **Fix:** List the failed ones and keep them selected.
- [ ] **P2** `components/ui/metric-card.tsx:27` The count cards filter the list but are plain divs: no keyboard access or pressed state. **Fix:** Render a button with aria-pressed when onClick is given.
- [ ] **P2** `components/fund-request/FundRequestInbox.tsx:849` Four stacked cards push the first request below about 1000px on a phone. **Fix:** Use a compact two-column or single row.
- [ ] **P2** `components/fund-request/FundRequestInbox.tsx:378` The list can flash empty while cutoff details load, and a failure there is not handled. **Fix:** Keep loading until ready and catch the failure.
- [ ] **P2** `components/fund-request/FundRequestInbox.tsx:1116` Cards omit date needed and urgency, and label the project "Area". **Fix:** Add both and use "Project".
- [ ] **P3** `components/fund-request/FundRequestInbox.tsx:1165` The reason label is not tied to its field, and Approve/Reject order differs from the detail page. **Fix:** Add htmlFor/id and use one order.
- [ ] **P3** `components/fund-request/FundRequestClientGroupedInbox.tsx:607` On a phone the payee header scrolls sideways: the peso figure is out of view and the amount in words is cut ("Ten Thousand Three Hundred Eigh"). **Fix:** On phones let the words wrap and keep the peso figure on the first line. _(found 2026-12-24)_

### p-payslips (26/40)

- [x] **P1** `app/employee-portal/payslips/page.tsx:308` When payslips fail to load the page says "No payslips found. Payslips will appear here once available"; the only error is a 4-second toast. **Fix:** If payslipsError, show "Could not load your payslips" with Try again calling refreshPayslips({ force: true }).
- [x] **P1** `app/api/employee-portal/payslips/route.ts:75` Gross pay shown is the higher of the saved gross and a fresh recount from punches, but deductions and net pay are the saved ones. When they differ, gross minus deductions does not equal net on the card. **Fix:** Show the saved gross for approved and paid payslips; do not mix recounted and saved amounts.
- [ ] **P1** `app/employee-portal/payslips/page.tsx:362` Unfinished payslips are listed as "DRAFT" with full amounts and a download button, and nothing says the amounts can still change. **Fix:** Ask payroll whether staff should see drafts. If not, filter them in the API; if yes, label "Not final, may still change" and hide download.
- [ ] **P2** `app/employee-portal/payslips/page.tsx:399` Net pay, the figure people open this page for, is 11px on phones under gross and deductions of the same size. **Fix:** Make net pay the largest text on the card and put gross and deductions on one line beneath.
- [ ] **P2** `app/employee-portal/payslips/page.tsx:530` If the profile fails to load, the dialog stays on "Loading pay rates... refresh the page if this message persists" with no button. **Fix:** Read the profile error and show "Could not load your payslip" with Try again and Close.
- [ ] **P3** `app/employee-portal/payslips/page.tsx:291` The month picker has no linked label, so a screen reader reads only its value. **Fix:** Add aria-label="Month" to the SelectTrigger.
- [ ] **P3** `app/employee-portal/payslips/page.tsx:366` Payslip number and creation time take space above the pay figures. **Fix:** Move both into the opened payslip.
- [ ] **P3** `app/employee-portal/payslips/page.tsx:468` "Scroll if needed - actions are fixed below" describes the layout, not the payslip. **Fix:** Replace it with the pay period.

### workforce (29/40)

- [x] **P1** `app/dashboard/HRDashboard.tsx:141-170` The page never reads the query's error. When the request fails it shows '0 active', 'All active employees assigned to a department' and 'No requests waiting for your action right now', so an approver believes there is nothing to do. The normal, empty and error shots are identical files; the zeros in the normal shot may come from the sample server refusing this request, but the page gives no sign of it either way. **Fix:** Read error from useSessionQuery and, when there is no data, show the same 'could not load / Try again' block as AdminDashboard.tsx:126.
- [x] **P1** `lib/fetch-hr-dashboard.ts:118 and :233-316` Counts and clock-ins that fail to load are returned as 0 or an empty list and then cached, so even with the page fixed a partial failure still looks like 'nobody clocked in'. **Fix:** Throw on query errors, or return which sections failed and show 'Couldn't load' in that card.
- [ ] **P2** `lib/fetch-hr-dashboard.ts:115` 'Currently clocked in' looks only at punches since midnight Manila. Someone who clocked in at 10 PM and is still working disappears from the list at midnight; the company's day starts at 7:00 AM and shifts can stay open 23 hours. **Fix:** Look back 23 hours for each person's latest punch, or use the shared bundy session helper.
- [ ] **P2** `app/dashboard/HRDashboard.tsx:172 and :247` No time is shown for the figures, and a failed Refresh keeps old numbers silently. **Fix:** Show 'Updated h:mm' beside Refresh and a message when refreshing fails.
- [ ] **P2** `app/dashboard/HRDashboard.tsx:367-371` With zero employees the Departments card still says 'All active employees assigned to a department'. **Fix:** Show that sentence only when activeEmployees > 0.
- [ ] **P3** `app/dashboard/HRDashboard.tsx:384` Every card in the employment type block repeats the heading 'Employment type'. **Fix:** Drop the inner label; the card description already says it.
- [ ] **P3** `app/dashboard/HRDashboard.tsx:308 and :369-421` 'click a request to review' is wrong on phones, 'employee(s)' is lazy plural, the missing-department notice appears twice, and the empty type card says only 'No data'. **Fix:** Say 'Open a request to review it', use real plurals, keep one notice and write 'No active employees yet'.

### vendors (26/40)

- [x] **P1** `components/vendor-directory/VendorDirectoryPage.tsx:118 and :211` A failed load shows a brief toast and then 'No vendors found. Add one to use in Purchase Orders.' (seen in the error shot; identical to the empty shot). Staff read it as lost data and may re-add existing records. **Fix:** When isError and there are no records, show 'Couldn't load the list' with a Try again button calling refresh({force:true}); keep the empty text for a real empty list.
- [ ] **P2** `components/vendor-directory/VendorFormDialog.tsx:230` Clicking outside, Esc, X or Cancel closes the form at once and drops everything typed. Reopening resets it (useEffect at :68). **Fix:** When the form differs from its starting values, ask 'Discard changes?' through askConfirm before closing. Put this in one shared guard for all form dialogs.
- [ ] **P2** `components/vendor-directory/VendorDirectoryPage.tsx:135` Delete says only 'This can't be undone.' It does not say that the vendor is cleared from every fund request that used it (fund_requests.vendor_id is ON DELETE SET NULL in supabase/migrations/20260416_fund_request_reference_mode_vendor_fields.sql:32), so past requests lose who was paid. Any other refusal is shown as the raw database message. **Fix:** Count linked fund requests and purchase orders first; if there are any, say so and offer 'Mark inactive' instead of delete. Translate database errors.
- [ ] **P2** `components/vendor-directory/VendorFormDialog.tsx:131-166` Validation errors for phone and email are only toasts and do not say which entry is wrong when there are several. **Fix:** Show the message under the offending input, set aria-invalid and focus it.
- [ ] **P2** `components/vendor-directory/VendorDirectoryPage.tsx:312` The list has no paging or sorting, unlike Clients and Employees, so a long directory becomes one long page, especially as phone cards. **Fix:** Use paginateItems and DashboardTablePagination as app/clients/page.tsx:242 does, and make Name and Status sortable.
- [ ] **P3** `components/vendor-directory/VendorFormDialog.tsx:306 and :345` The repeated phone and email inputs have no label of their own; 'Phone' and 'Email' are not tied to an input. Remove buttons all read 'Remove phone'. **Fix:** Add aria-label 'Phone 1', 'Phone 2', 'Email 1' to inputs and number the remove buttons.
- [ ] **P3** `components/vendor-directory/VendorDirectoryPage.tsx:189` The search box has only a placeholder, which is cut off on the phone shot and disappears when typing. The status filter has no name either. **Fix:** Add aria-label to both controls and shorten the placeholder to 'Search name, TIN or email'.
- [ ] **P3** `components/vendor-directory/VendorDirectoryPage.tsx:75 and :92` Phone and email show larger than the rest of the row because the global p rule (app/globals.css:447) overrides text-sm on the parent. **Fix:** Put text-sm on the p elements, or use span/div.
- [ ] **P3** `components/vendor-directory/VendorDirectoryPage.tsx:121` A failed load shows the inline message and also a toast on top of it, which covers the Add vendor button. **Fix:** Drop the toast; the inline message says it with Try again. _(found 2026-12-24)_

### subcontractors (26/40)

- [x] **P1** `components/vendor-directory/VendorDirectoryPage.tsx:118 and :211` A failed load shows a brief toast and then 'No subcontractors found. Add one to use in fund requests.' (seen in the error shot; identical to the empty shot). Staff read it as lost data and may re-add existing records. **Fix:** When isError and there are no records, show 'Couldn't load the list' with a Try again button calling refresh({force:true}); keep the empty text for a real empty list.
- [ ] **P2** `components/vendor-directory/VendorFormDialog.tsx:230` Clicking outside, Esc, X or Cancel closes the form at once and drops everything typed. Reopening resets it (useEffect at :68). **Fix:** When the form differs from its starting values, ask 'Discard changes?' through askConfirm before closing. Put this in one shared guard for all form dialogs.
- [ ] **P2** `components/vendor-directory/VendorDirectoryPage.tsx:135` Delete says only 'This can't be undone.' It does not say that the vendor is cleared from every fund request that used it (fund_requests.vendor_id is ON DELETE SET NULL in supabase/migrations/20260416_fund_request_reference_mode_vendor_fields.sql:32), so past requests lose who was paid. Any other refusal is shown as the raw database message. **Fix:** Count linked fund requests and purchase orders first; if there are any, say so and offer 'Mark inactive' instead of delete. Translate database errors.
- [ ] **P2** `components/vendor-directory/VendorFormDialog.tsx:131-166` Validation errors for phone and email are only toasts and do not say which entry is wrong when there are several. **Fix:** Show the message under the offending input, set aria-invalid and focus it.
- [ ] **P2** `components/vendor-directory/VendorDirectoryPage.tsx:312` The list has no paging or sorting, unlike Clients and Employees, so a long directory becomes one long page, especially as phone cards. **Fix:** Use paginateItems and DashboardTablePagination as app/clients/page.tsx:242 does, and make Name and Status sortable.
- [ ] **P3** `components/vendor-directory/VendorFormDialog.tsx:306 and :345` The repeated phone and email inputs have no label of their own; 'Phone' and 'Email' are not tied to an input. Remove buttons all read 'Remove phone'. **Fix:** Add aria-label 'Phone 1', 'Phone 2', 'Email 1' to inputs and number the remove buttons.
- [ ] **P3** `components/vendor-directory/VendorDirectoryPage.tsx:189` The search box has only a placeholder, which is cut off on the phone shot and disappears when typing. The status filter has no name either. **Fix:** Add aria-label to both controls and shorten the placeholder to 'Search name, TIN or email'.
- [ ] **P3** `components/vendor-directory/VendorDirectoryPage.tsx:75 and :92` Phone and email show larger than the rest of the row because the global p rule (app/globals.css:447) overrides text-sm on the parent. **Fix:** Put text-sm on the p elements, or use span/div.
- [ ] **P3** `components/vendor-directory/VendorFormDialog.tsx:216-219` If the account name cannot be saved, office staff are told 'Run the vendors account_name migration in Supabase, then try again.' **Fix:** Say 'Couldn't save the account name. Tell the system admin' and log the technical cause.
- [ ] **P3** `components/vendor-directory/VendorDirectoryPage.tsx:121` A failed load shows the inline message and also a toast on top of it, which covers the Add subcontractor button. **Fix:** Drop the toast; the inline message says it with Try again. _(found 2026-12-24)_

### attlog-import (25/40)

- [x] **P1** `app/api/hr/biometric-attlog-import/route.ts (existing punch check)` The duplicate check reads existing punches without paging. This project's selects stop at 1,000 rows, so re-importing a large file can insert punches again even though the page promises to skip exact duplicates. **Fix:** Page through existing punches with .range(), or add a unique index on employee, time and type for biometric punches and insert with ignoreDuplicates.
- [x] **P1** `app/time-entries/attlog-import/page.tsx:584-675` The preview shows only PINs. Unknown or inactive employees are found only after punches are saved, and the import cannot be undone. **Fix:** Match PINs before import, show names in the preview, list unmatched PINs first, and confirm with counts and the date range.
- [ ] **P2** `app/time-entries/attlog-import/page.tsx:353-364,371-374,509-513,540,663` Text is written for a developer: backticks, `employee_code`, `time_entries`, 'normalized punches', 'the sample format you provided'. **Fix:** Rewrite plainly: 'Export AttLog (not AttReport) from the LX50. The PIN must match the employee code in the employee record.'
- [ ] **P2** `app/time-entries/attlog-import/page.tsx:297-299` If no PIN matches, the toast still says 'AttLog import finished' with 0 inserted. **Fix:** Show a warning, 'No punches were imported', and point to the unmatched list.
- [ ] **P2** `app/time-entries/attlog-import/page.tsx:172-173,637-658` Only the first 20 rows and first 20 errors show, with no note that there are more. **Fix:** Say 'Showing 20 of N' and add Show all.
- [ ] **P2** `app/time-entries/attlog-import/page.tsx:368-400,666-673` No way to clear a loaded file or start over, and Import stays active after a finished import. **Fix:** Add 'Choose another file' that clears everything, and disable Import once this file is imported.
- [ ] **P2** `app/time-entries/attlog-import/page.tsx:148-151` If office locations fail to load, the list shows only 'No location tag'. **Fix:** Show 'Could not load locations' with Retry.
- [ ] **P3** `app/time-entries/attlog-import/page.tsx:370,404,534-582` Headings read '1. upload file' because of forced sentence case, and mapping fields exist twice in the code. **Fix:** Use keepCase on the titles; keep one mapping block.
- [ ] **P3** `app/time-entries/attlog-import/page.tsx:411,438,478,556` Select labels are not linked to their controls. **Fix:** Add id and htmlFor pairs.
- [ ] **P3** `app/time-entries/attlog-import/page.tsx:625` Preview times use the computer's own time zone and format. **Fix:** Format in Asia/Manila like the rest of the app.

### payroll (29/40)

- [x] **P1** `app/payroll/page.tsx:1414` When the runs fail to load, the card says 'No payroll runs yet.' and only a passing toast says otherwise. Payroll looks deleted. **Fix:** Branch on payrollRunsError before the empty check: show 'Couldn't load payroll runs' with a Try again button calling refreshPayrollRuns({force:true}).
- [x] **P1** `app/payroll/page.tsx:163` The per-run payslip query ignores its error, so a failed fetch shows ₱0.00 gross and net and falls back to the scope count. **Fix:** Read error from the payslips query and throw it, so the page's error state shows.
- [ ] **P2** `app/payroll/page.tsx:1400` New cutoff opens the dialog with setShowNewRunDialog(true); Radix does not call onOpenChange for that, so the setup at line 1527 never runs. The previous run's people are not preselected, and after creating one run the next dialog opens with blank dates although it says they are prefilled (cleared at line 562). **Fix:** Move the three setup calls into openNewRunDialog (line 499).
- [ ] **P2** `app/payroll/page.tsx:535` Create Run does not check for an existing run in the same week, and the database has no unique rule for it. A second run for the week can be built and paid. **Fix:** Before insert, look for a non-cancelled run with overlapping dates in payrollRuns and ask with askConfirm, naming the existing run; also reject an end date before the start date.
- [ ] **P2** `app/payroll/page.tsx:560` After creating a run the user is returned to the list and must find and open it to continue. **Fix:** Call openRunDetail(data) after the insert.
- [ ] **P3** `app/payroll/page.tsx:1415` The empty state does not say what to do next. **Fix:** Say 'No payroll runs yet. Create a cutoff to start.' and put the New cutoff button there for people allowed to use it.
- [ ] **P3** `app/payroll/page.tsx:1536` The same thing is called cutoff (button), payroll run (dialog, empty state) and Run (Create Run). **Fix:** Use 'cutoff' in the dialog title, empty state, submit button and toasts.
- [ ] **P3** `app/payroll/page.tsx:361` A failed load shows the inline message and also a toast on top of it, which covers the New cutoff button. **Fix:** Drop the toast; the inline message says it with Try again. _(found 2026-12-24)_

### payslips (28/40)

- [x] **P1** `app/payslips/page.tsx:3022` When employees fail to load, the page says 'No employees loaded. Open employees to manage your roster.' and sends the user to another page. The only sign of failure is a toast. **Fix:** Keep a loadError and show 'Couldn't load employees' with Try again; keep the Employees link for a real empty list.
- [ ] **P1** `app/payslips/page.tsx:2262` Saving from this page without a payroll run cannot work: payslips.payroll_run_id is required in the live database, so the user gets a raw database error after typing everything. **Fix:** When a week and employee are chosen, find that week's run and set payrollRunId; if there is none, show 'Create this cutoff in Payroll first' and disable Save.
- [ ] **P2** `app/payslips/page.tsx:333` The period starts on the current, unfinished week, so people usually have to step back to the cutoff being paid. **Fix:** Default to getDefaultPayrollRunWeek() as /payroll does.
- [ ] **P2** `app/payslips/page.tsx:3045` The employee field is 200px wide, so its placeholder and the chosen name are cut off with empty space beside it. **Fix:** Use sm:w-80 or wider, and full width on phones.
- [ ] **P2** `components/EmployeeSearchSelect.tsx:178` The search list has no combobox role, aria-expanded or arrow-key movement. Keyboard users can only type until one match remains. **Fix:** Add role=combobox, aria-expanded, aria-controls, aria-activedescendant and Up/Down/Enter handling; this fixes every page using it.
- [ ] **P3** `app/payslips/page.tsx:2988` The page says both 'cutoff' and 'cut-off'. **Fix:** Use 'cutoff' everywhere, here and at line 3970.

### p-funds (29/40)

- [x] **P1** `components/fund-request/FundRequestMyRequests.tsx:147` When the list fails to load it shows "0", "P0 total" and "No fund requests filed in this cutoff", with no error at all; the hook's error is not read. The cutoff switcher also disappears. **Fix:** Destructure error from useSessionLoader and show "Could not load your fund requests" with Try again; hide the counts. Line 131 also returns an empty list on a staff query error; throw instead.
- [ ] **P2** `components/fund-request/FundRequestMyRequests.tsx:258` On a phone the first request starts about 660px down, under two count cards, a search and a filter. **Fix:** Put the two counts in one line and show search and filter only when there are more than a few requests.
- [ ] **P2** `components/fund-request/FundRequestAllList.tsx:262` The phone status badge wraps to three right-aligned lines: "Pending (Operations Manager)". **Fix:** Put the status on its own full-width line: "Waiting for Operations Manager".
- [ ] **P2** `components/fund-request/FundRequestAllList.tsx:278` View and Edit are bare text links about 20px tall beside a delete button, easy to miss on a phone. **Fix:** Give each a 44px touch height and more space from delete, or make the card open the request and move delete to the detail page.
- [ ] **P3** `components/fund-request/FundRequestMyRequests.tsx:249` "Cutoff period: Friday - Thursday, 10:00 AM Manila" does not say what happens at 10:00 AM. **Fix:** Say "Requests filed after Thursday 10:00 AM go to the next cutoff", if that is the rule.
- [ ] **P3** `components/fund-request/FundRequestMyRequests.tsx:318` The empty state does not say that older requests are under the left arrow. **Fix:** Add "Use the arrows to see other weeks."
- [ ] **P3** `components/employee-portal/EmployeePortalHeader.tsx:79` On phones, log out is an unlabelled icon beside change password and signs out on one tap, dropping anything typed (every portal page). **Fix:** Move log out and change password into the More menu with text labels, or ask "Log out?" first.

### storage (27/40)

- [x] **P1** `lib/platform-storage-monitor.ts:143 and getPlatformStorageMonitorSnapshot` Query and bucket errors are dropped and counted as no files. With every request failing, the page still shows 0 files, 0% used and a fresh time (error shot). **Fix:** Throw when any query or bucket listing fails so the page's error card shows, or mark that module 'Could not check'.
- [ ] **P2** `lib/platform-storage-monitor.ts (document selects)` The file lists load without paging, so counts and sizes stop at 1,000 rows per table and would read low after that. The query also downloads the file contents to measure them. **Fix:** Total sizes in the database with an RPC, or page through the rows.
- [ ] **P2** `lib/hooks/useSessionQuery.ts:122-126` If Refresh fails while saved data exists, the error is dropped and old numbers stay with no message. **Fix:** Set the error in both cases and keep the data, so the page can say 'Could not refresh. Showing figures from 11:00 PM.'
- [ ] **P2** `app/admin/storage-monitor/page.tsx:140-150,162` On first load nothing shows under the header. On later refreshes the button does not spin, because only loading is used, not validating. **Fix:** Show skeleton cards on first load, and use loading || validating on the button.
- [ ] **P2** `app/admin/storage-monitor/page.tsx:212-367` Cache lifetimes, hits and misses, metadata reads and 'this instance' counters take most of the page, and reset at each deploy. The quota note appears twice. **Fix:** Put them in a closed 'Technical details' section and keep usage, recommendations and uploads on top.
- [ ] **P2** `app/admin/storage-monitor/page.tsx:419-433` Recommendations sit near the bottom, after all the counters. **Fix:** Move them under Free tier usage.
- [ ] **P3** `app/admin/storage-monitor/page.tsx:200,206-207,383` 'base64', 'Egress' and 'file(s)' need explaining. **Fix:** Say 'Files stored in the database', 'Downloads', and use proper plurals.
- [ ] **P3** `app/admin/storage-monitor/page.tsx:165-185` Only one of four cards has an icon, so its number sits lower than the others. **Fix:** Remove the icon.
- [ ] **P3** `app/admin/storage-monitor/page.tsx:59-64` Usage bars have no text role. **Fix:** Add role='progressbar' with a label and values.
- [ ] **P3** `app/admin/storage-monitor/page.tsx:171-177` The error card prints the raw server message alone, with no plain sentence and no Try again beside it (Refresh is in the header). **Fix:** Use the shared LoadError with what='the storage figures'. _(found 2026-12-24)_

### reset (26/40)

- [x] **P1** `app/reset-password/page.tsx:74-99,147,154` The effect runs again when sessionAttempted changes, so a ?code= link is exchanged twice. Codes work once, so the second try can fail, show an error and disable the button on a valid link. Read from source, not reproduced. **Fix:** Exchange the code once: guard with a ref, or drop sessionAttempted from the dependencies.
- [x] **P1** `app/reset-password/page.tsx:266-278,282-292` An expired link says to request a new one, but there is no button for it. The dead form stays on screen. **Fix:** Replace the form with 'This link has expired', an email box and 'Send new link' using /api/auth/reset-request.
- [ ] **P2** `app/reset-password/page.tsx:63-67` Any signed-in session enables the form without a reset link (the shot shows this), so whoever is at an unlocked computer can set a new password. The account is not named. **Fix:** Require a recovery event or code; send signed-in users to the normal change-password screen. Show the account email.
- [ ] **P2** `app/reset-password/page.tsx:177-179` Spaces at the start or end are removed without notice, so the password typed may not be the one saved. **Fix:** Do not trim; or reject such spaces with a message.
- [ ] **P2** `app/reset-password/page.tsx:159-172` Mismatch and length errors appear only as toasts. **Fix:** Show them under the fields with aria-invalid and aria-describedby.
- [ ] **P2** `app/reset-password/page.tsx:220-256` The 8-character rule is not shown, and there is no Show password button. **Fix:** Add 'At least 8 characters' under the field and a show/hide button.
- [ ] **P2** `app/reset-password/page.tsx:258-271` While the link is checked, the button is disabled and the page tells people to open the emailed link they just used. **Fix:** Show 'Checking your link...' until the check ends.
- [ ] **P3** `app/reset-password/page.tsx:6,198-207,225,244` Uses react-hot-toast and hand-made inputs, unlike the staff pages, and has no company logo. **Fix:** Use sonner, shared Input, Label and Button, and the logo from the login page.
- [ ] **P3** `app/reset-password/page.tsx:227-255` No autocomplete hint for password managers. **Fix:** Set autoComplete='new-password'.

### purchase-orders (27/40)

- [x] **P1** `app/purchase-order/page.tsx:710` Back or refresh while creating or editing loses every line item without warning. **Fix:** Warn on unsaved changes and put the open form in the URL.
- [ ] **P1** `app/purchase-order/page.tsx:385` If a project has no catalog link, the form sends people to Projects and "then retry", losing what they typed. **Fix:** Create the link from the form, or keep the draft while they fix it. _Partly done 2026-12-24: the message is clearer and nothing typed is lost; the link still cannot be created from the form._
- [ ] **P2** `app/purchase-order/page.tsx:358` Problems are reported one toast at a time, away from the field. **Fix:** Show them beside the fields and focus the first.
- [ ] **P2** `app/purchase-order/page.tsx:857` Removing a line item is immediate, and the icon button has no accessible name. **Fix:** Offer Undo and add aria-label "Remove item N".
- [ ] **P2** `app/purchase-order/page.tsx:172` If vendors or clients fail to load, the pickers just look empty. **Fix:** Show the error with Try again in the picker.
- [ ] **P2** `app/purchase-order/page.tsx:741` Client and project pickers have no visible labels. **Fix:** Add labels like the other fields.
- [ ] **P2** `app/purchase-order/page.tsx:98` Approved and Posted look the same and the difference is not explained. **Fix:** Use different badges and say "Posted to costs".
- [ ] **P2** `app/purchase-order/page.tsx:130` No sorting, date filter or paging; every purchase order is loaded. **Fix:** Page on the server and add sorting and a date filter.
- [ ] **P2** `app/purchase-order/page.tsx:673` Project names are cut at 180px despite spare width. **Fix:** Let the column grow or wrap.
- [ ] **P3** `app/purchase-order/page.tsx:720` On phones Save sits only at the top of a long form. **Fix:** Add a sticky Save bar.
- [ ] **P3** `app/purchase-order/page.tsx:572` Search and status filter have no accessible names; amounts have mixed decimals. **Fix:** Add labels and one peso formatter.
- [ ] **P3** `app/purchase-order/page.tsx:602` The load error is clear but has no Try again button. **Fix:** Add one.

### payout-runs (27/40)

- [x] **P1** `app/payroll/runs/page.tsx:434` On a bonus draft, Post run stays enabled with unsaved amounts and posts the older saved ones. Only small text says to save first, and posting is final. **Fix:** Compare bonusAmounts with the saved lines; disable Post with 'Save amounts first' until they match.
- [x] **P1** `app/payroll/runs/page.tsx:415` Opening another run, or leaving the page, drops typed bonus amounts without asking. **Fix:** Ask with askConfirm when bonus amounts are unsaved, and add a beforeunload guard.
- [x] **P1** `app/payroll/runs/page.tsx:368` On a phone the Open button is outside the visible table with no sign that it scrolls sideways, so runs look unopenable. **Fix:** Use DbMobileBlock cards with a full-width Open button, as /payroll does.
- [ ] **P2** `app/payroll/runs/page.tsx:459` If lines fail to load, 'Loading lines…' stays forever after the toast; 'Loading employees…' at line 480 does the same. **Fix:** Keep an error for each and show it with Try again.
- [ ] **P2** `app/payroll/runs/page.tsx:260` The post and void updates do not check that a row changed. If someone else already acted, the user still sees 'run posted'. **Fix:** Add .select('id') and, when nothing returns, say 'This run was already changed' and reload.
- [ ] **P2** `app/payroll/runs/page.tsx:427` Open shows the details below the list without moving to them, so on long lists or phones nothing seems to happen. **Fix:** Scroll to and focus the details heading after opening.
- [ ] **P2** `app/payroll/runs/page.tsx:433` A draft with 0 people has no Post button and no reason. **Fix:** Show 'Add at least one amount before posting' beside a disabled button.
- [ ] **P2** `app/payroll/runs/page.tsx:364` The load error has no way to retry. **Fix:** Add a Try again button calling loadRuns.
- [ ] **P3** `app/payroll/runs/page.tsx:402` Dates cut from UTC timestamps with slice(0,10) show the previous day for anything done before 8 AM Manila. **Fix:** Format in Asia/Manila as 'Dec 18, 2026' (also line 393).
- [ ] **P3** `app/payroll/runs/page.tsx:350` Build draft is enabled with no 13th month sheet chosen and fails only after the click. **Fix:** Disable it until a file is chosen, with a short reason.

### debit-memos (27/40)

- [x] **P1** `app/payroll/debit-memos/page.tsx:261` Approve acts on one click, with no confirmation of the amount or people being paid. **Fix:** Use askConfirm with title, people and total, as payroll approval does.
- [x] **P1** `app/payroll/debit-memos/page.tsx:310` Confirm paid is final and saves on one click. The typed reference also stays in the box when another memo is opened, so it can be saved on the wrong memo. **Fix:** Clear reference when selectedId changes, and confirm with 'Mark <title> paid with reference X? This can't be undone.'
- [x] **P1** `app/payroll/debit-memos/page.tsx:299` Make BDO file again produces another payable file for a memo that may already be uploaded, with no warning. Uploading both pays everyone twice. **Fix:** For awaiting_ref, confirm: 'A file was already made (name). Only upload the new one if the first was not uploaded.'
- [x] **P1** `app/payroll/debit-memos/page.tsx:111` Updates do not check that a row changed. If the memo moved on, the user still sees 'Confirmed: paid.' or 'approved', and makeFile still downloads a bank file. **Fix:** Add .select('id'); when nothing returns show 'This memo was already changed', reload, return false.
- [x] **P1** `app/payroll/debit-memos/page.tsx:182` On a phone the total is cut off and Open is off screen, while the run name wraps into eight lines. **Fix:** Use DbMobileBlock cards showing name, status, total and a full-width Open button.
- [ ] **P2** `app/payroll/debit-memos/page.tsx:224` Open shows the details below the list without moving to them, so on phones nothing seems to happen. **Fix:** Scroll to and focus the details heading after opening.
- [ ] **P2** `app/payroll/debit-memos/page.tsx:175` The queue mixes finished and waiting memos with no filter, so it gets harder to find today's work. **Fix:** Add Needs action / Paid / All tabs, starting on Needs action.
- [ ] **P2** `components/ui/badge.tsx:23` Amber text on pale amber is about 2.6 to 1 contrast, below the 4.5 to 1 needed for small text. **Fix:** Use text-foreground as the pending variant does.
- [ ] **P2** `app/payroll/debit-memos/page.tsx:100` If names fail to load, the record says 'Prepared by someone' with no error. **Fix:** Handle the error and show 'name unavailable'; add Try again to the load error at line 176.
- [ ] **P3** `app/payroll/debit-memos/page.tsx:200` Dates cut from UTC timestamps with slice(0,10) show the previous day for anything done before 8 AM Manila. Titles also use raw dates such as 2026-12-09. **Fix:** Format in Asia/Manila as 'Dec 9 – 15, 2026' (also lines 230 and 234).

### p-project-time (29/40)

- [x] **P1** `app/employee-portal/project-time/page.tsx:87` When assignments fail to load the page says "No project assignments yet."; the only error is a 4-second toast. **Fix:** If assignmentsError, show "Could not load your projects" with a Try again button.
- [x] **P1** `app/employee-portal/project-time/page.tsx:36` The page reads project_assignments from the browser. Portal users have no database login, and migration 20261106220000 removed that access, so in production assigned projects would never appear. The migration says the table was empty there; the sample server shows a row because it does not apply the rule. **Fix:** Move the read to a portal API route that checks requirePortalEmployee.
- [ ] **P2** `app/employee-portal/page.tsx:70` Home promises "View assigned projects and time", but this page shows no time. **Fix:** Change the Home text to "See the projects you are assigned to."
- [ ] **P3** `app/employee-portal/project-time/page.tsx:126` The same location note and "Open time clock" button repeat on every project card. **Fix:** Show both once, above the list.
- [ ] **P3** `app/employee-portal/project-time/page.tsx:91` The empty state does not say who assigns projects. **Fix:** Add "Your project manager or HR assigns you."
- [ ] **P3** `app/employee-portal/project-time/page.tsx:120` The start and end dates of the assignment are loaded but not shown. **Fix:** Add "Since Dec 1, 2026" to the card.

### p-info (28/40)

- [x] **P1** `components/ProfilePictureUpload.tsx:209` Photos over 1MB are refused, although the text below says large images are compressed. Most phone camera photos are over 1MB. **Fix:** Drop the 1MB check (or raise it to about 15MB) and let compressImage run; change the text to "Large photos are made smaller automatically".
- [ ] **P2** `app/employee-portal/info/page.tsx:122` When the record fails to load, the page claims to show "the information we have on file" but every ID is a dash, Status says "Active" and Date added is the login time (line 82). **Fix:** Show only an error with a Try again button calling refresh({ force: true }); never show made-up status or date.
- [ ] **P2** `app/employee-portal/info/page.tsx:162` HMO and Assigned locations are hard-coded empty (lines 105, 113), so they always read as missing for everyone. **Fix:** Remove both rows until the API returns them.
- [ ] **P2** `components/ProfilePictureUpload.tsx:283` Remove deletes the photo on one tap, with no confirmation or undo. **Fix:** Confirm with "Remove your photo?".
- [ ] **P2** `app/employee-portal/info/page.tsx:219` Fifteen spaced rows make the phone page over two screens; full name repeats first, last and initial. **Fix:** Group as Personal, Government IDs and Employment, drop the repeated name rows and tighten the gap.
- [ ] **P3** `app/employee-portal/info/page.tsx:96` Employee ID is blank because an empty company_id_no passes "??". The empty value may come from sample data, but the fallback should cover it. **Fix:** Use || so employee_code or the session ID is shown.
- [ ] **P3** `app/employee-portal/info/page.tsx:126` "basic information from your session" is technical. **Fix:** Say "We could not find your HR record. Contact HR."

### p-home (29/40)

- [ ] **P2** `app/employee-portal/page.tsx:158` Home never says whether the employee is clocked in, the thing they open the portal to check. **Fix:** Show "Clocked in since 7:58 AM" or "Not clocked in" on the Bundy clock card, from the existing time-entries API; show "Could not check" if it fails.
- [ ] **P2** `app/employee-portal/page.tsx:30` My timesheet exists but is missing from Home, the sidebar and the More menu. **Fix:** Add a "My timesheet" quick link here and in components/EmployeePortalSidebar.tsx:39, and its path to EMPLOYEE_PORTAL_MORE_PATHS in lib/employee-portal-nav.ts:2.
- [ ] **P3** `app/employee-portal/page.tsx:45` Names differ between places: "Fund request" here, "Fund requests" in the menu and page; "OT filing" uses an abbreviation; Payslips opens "My payslips". **Fix:** Use one name per page everywhere, for example "Overtime", "Fund requests", "My payslips".
- [ ] **P3** `app/employee-portal/page.tsx:159` Eight equal cards give clocking in no more weight than My information. **Fix:** Make Bundy clock the first, larger primary card.
- [ ] **P3** `components/employee-portal/EmployeePortalHeader.tsx:79` On phones, log out is an unlabelled icon beside change password and signs out on one tap, dropping anything typed (every portal page). **Fix:** Move log out and change password into the More menu with text labels, or ask "Log out?" first.

### ot-groups (33/40)

- [ ] **P2** `app/overtime-groups/page.tsx:10-26` A dead end kept for old bookmarks. Nothing links here, and the only button goes to Settings, which does not handle approvals. **Fix:** Redirect to /overtime-approval and delete the page.
- [ ] **P3** `app/overtime-groups/page.tsx:14-22` If it stays: 'route by employee position' is unclear, and the title describes the change, not where to go. **Fix:** Title 'Overtime approvals have moved', with a button to OT Approvals.
