# Workday Clone: Leave & Claims

A small-company HR portal in the style of Workday, built on **Next.js (App Router)** and **Supabase** (Postgres, Auth, Row-Level Security). It replaces the "Excel form, email, forward, re-key into a tracker" routine with one online workflow.

It implements the workflows from the AIA activity sheets:

| Activity | What it needs | Where it lives |
|---|---|---|
| **1.1** Automated Leave Request & Approval | Online form, balance + team-clash check at apply time, routing to the right supervisor, one-click approve/reject, reminder after 1 working day and escalation after 2, tracker and balance update on approval, notifications, audit trail, monthly summary for HR | `leave_*` tables, `submit_leave_request`, `decide_leave_request`, `process_approval_reminders`, `monthly_leave_report`, `/leave`, `/approvals`, `/calendar`, `/hr/report` |
| **1.2** Leave & Claims Approval Portal | Standard templates with `LV-` / `CL-` references, validation (blocks and flags), Department Head approval, Master Leave Record against contract entitlements, claims register, Finance payment queue, status tracking, CSV export | `claims`, `claim_lines`, `leave_ledger`, `leave_entitlements`, `/claims`, `/finance`, `/hr`, `/api/export/*` |

## Roles

| Role | Can do |
|---|---|
| Employee | Apply for leave, submit claims, see own balances and requests, see the team calendar |
| Approver (anyone with direct reports) | Approve or reject their reports' leave and claims (reject needs a remark) |
| HR | Staff, entitlements, public holidays, Master Leave Record, monthly report, onboarding, performance, recruiting, CSV export. Tick **Pays claims** on HR > Staff for the HR person who also pays or returns approved claims (never their own) |
| Director | Approves for people with no manager, can step in when an approver is away, read-only view of all leave |

Nobody can approve or pay their own request, enforced in the database.

### Double approval

On HR > Staff, tick **2nd approval** for anyone whose leave and claims need two approvals. Their manager approves first; the request then goes to the **Executive Director** (the active Director who reports to nobody) for the second approval. Leave is only booked, and a claim only goes to Finance, after the second approval. Either approver can reject (a remark is required). The same person can never give both approvals, and only the Executive Director can give the second one. Reminders and escalation restart when a request reaches the second approver. The setting is stamped on each request when it is submitted, so changing it later does not affect requests already in flight.

### Performance appraisal

Built around the SRA Performance Appraisal Form (Mid-Year in May, Year-End in November), 3-point scale (3 Exceeds, 2 Meets, 1 Needs Improvement). HR launches a cycle at **HR > Performance**. Flow: employee self-appraisal (objectives and KPIs, five core competencies, development needs, aspirations) -> supervisor assessment (competency ratings, overall rating and reasons) -> Executive Director's overall rating (skipped when the supervisor or the employee is the Executive Director) -> supervisor records the discussion and next-period objectives -> the employee, supervisor and Executive Director each sign off. The supervisor and ED assessments are hidden from the employee until the discussion stage (enforced by row-level security). Past paper appraisals are added as a closed cycle with the signed form attached and the final rating.

## Business rules (enforced in Postgres, not in the browser)

Blocking errors, shown with a clear message and nothing saved:
overlapping leave, working days = 0 (weekend or public-holiday-only), request across two calendar years, over balance (annual, wellness, compassionate), unpaid leave while annual leave remains, missing medical certificate file for sick and hospitalisation leave, missing receipt file, future-dated expense, no declaration, reject without a remark, pay without a payment reference.

Flags shown to the approver (do not block): short notice, retrospective request, team clash, over the sick-leave entitlement or the combined 60-day cap, claim line over the category limit, expense older than 90 days.

Joiners are pro-rated (completed months in the joining year, rounded to half a day). Working days exclude weekends and the public holidays in `public_holidays` (MOM 2026 and 2027 are loaded).

## Database

Migrations are in `supabase/migrations/`, applied in order:

1. `schema`: tables, enums, constraints (including a no-overlap exclusion constraint and an append-only audit trail)
2. `functions`: all rules, routing, reminders, reports
3. `rls_and_privileges`: row-level security; signed-in users get read access only, writes go through the functions
4. `seed_reference_and_demo_data`: leave types, claim categories, MOM holidays, a fictional 8-person company
5. `schedule_reminders`: `pg_cron` job, weekdays 09:00 Singapore time

The Supabase project for this repo is **`workday-clone`** (ref `tfjyrxliosvhuwutepzi`, region `ap-southeast-1`) and already has these applied. To start a fresh project instead, run the five files in order in the SQL editor.

## Run locally

```bash
npm install
cp .env.example .env.local     # URL + publishable key of your Supabase project
npm run dev
```

## Deploy to Vercel

1. Import the GitHub repo in Vercel (framework is detected as Next.js; `vercel.json` pins the Singapore region).
2. Add two environment variables (Production and Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. In Supabase, go to **Authentication > URL Configuration**: set **Site URL** to your Vercel domain and add `https://<your-domain>/auth/callback` to **Redirect URLs**.
4. Keep **Confirm email** switched on (Authentication > Sign In / Providers > Email). Staff records link to a sign-in by email, and confirmation is what proves the person owns that address.

Only the public (publishable) key is used. Never add the `service_role` key to this app.

## First sign-in: claim your staff record

Sign-ins link to a staff record by **confirmed email**. The demo staff use `@example.com` addresses, so point one of them at your real email first (SQL editor in Supabase):

```sql
update public.employees set email = 'you@yourcompany.com' where employee_no = 'E002'; -- HR Manager
```

Then open the app, choose **Create an account** with that email, confirm it, and sign in. As HR you can edit every other person's email, manager, department and role on the **HR > Staff** page; each person links automatically the first time they sign in with the matching confirmed email.

To use your own people instead of the demo company, add them on the Staff page and untick Active for the demo rows.

## Replace the defaults before go-live

- **Entitlements**: HR > Entitlements. Defaults: annual 18 (unused days carry forward in full and can be used until the end of the following year; HR runs **Carry unused annual leave** each January), flexible wellness 3 (use within the same year, never carried forward), outpatient sick 14, hospitalisation 46, compassionate 3. Statutory family leave (see below) has no stored entitlement.
- **Claim limits**: the per-line limits on `claim_categories` are placeholders for finance policy.
- **Approval chain**: set "Reports to" for each person. Department Heads should report to the Director.

## Known limitations

- Notifications are **in-app only** (bell and Notifications page). Email, Outlook or Teams delivery needs an email provider wired to the `notifications` table, for example a Supabase Edge Function or Database Webhook.
- Claims carry the **receipt as an uploaded file** on each line (private storage; only the claimant, approvers, HR and the Director can open it). The app does not detect the same receipt being claimed twice, so approvers have to check.
- Public-holiday and entitlement defaults are Singapore-specific.
- The Supabase client is untyped and `noImplicitAny` is off in `tsconfig.json`. Generate types (`supabase gen types typescript`) and re-enable it when you want stricter checking.

## Project layout

```
app/                 Next.js routes ((app) = signed-in area, hr/ = HR tabs, api/export = CSV)
components/          Client forms and action buttons
lib/                 Supabase clients, session helper, formatting
middleware.ts        Session refresh and redirect to /login
supabase/migrations/ Database schema, rules, RLS, seed data
```


## MOM statutory family leave

Maternity (80 days for a Singapore citizen child, else 60), paternity (20 days for births from 1 Apr 2025, else 10), shared parental (50 days for births from 1 Apr 2026, 30 days for births 1 Apr 2025 to 31 Mar 2026, within 12 months of birth), childcare (6 days, or 2 if the child is not a citizen, youngest child under 7) and extended childcare (2 days, youngest child 7 to 12). Days are working days on a 5-day week, so they are the weekly entitlement x 5.

Eligibility is checked when someone applies, from **Family details** on the employee's profile (gender and each child's date of birth, citizenship and whether the parents are married). Employees and HR can edit it; nobody else can see it. Checks: 3 months of service (before the birth for maternity, paternity and shared parental; at the start date for childcare), gender, citizenship, marriage for paternity, age of the youngest child, and days already used for that child (or that year for childcare). Maternity, paternity and shared parental requests may span two calendar years.

Not covered or not verified: adoption leave, unpaid infant care leave, paternity for births before April 2025 (treated as 10 days), and special cases (miscarriage, stillbirth, employees with under 3 months of service who may qualify for reduced pay). Confirm unusual cases with MOM.

## Marriage leave

Company policy, not statutory: 5 working days, paid, once per employee for their whole time at the company, and only for employees who have a marriage date under Family details (earlier requests count across all years), and a marriage certificate must be uploaded with the request. The approver and HR can open the certificate on the request. The leave only appears for employees with a marriage date (the solemnisation date, not the banquet), and can only be taken from that date up to 6 months after it, with 14 days' notice (short notice is flagged to the approver). The system does not check that date against the leave dates, so the approver should compare the certificate with the dates asked for.

## Changing a start date

HR > Staff: click the date in the Joined column, pick the new date and click away to save. Leave entitlements already created are not recalculated; adjust them on HR > Entitlements if the change affects them.

## Recording leave that was already approved

HR > Record leave: pick the person, leave type and dates, optionally who approved it and a note. It is saved as approved (flag "Recorded by HR"), takes the days off the balance, shows on the calendar and reports, and is written to the audit trail. There is no approver step and no balance block (going over the balance shows a warning). Leave that crosses a year end is entered as two entries. HR cannot record their own leave; another HR person has to. Use it for 2026 leave (so carry-forward is right) and for 2027 leave already approved on paper.

## Keeping a free Supabase project awake

Free Supabase projects pause after about a week without activity. A Vercel cron job (vercel.json) calls `/api/keepalive` every day at 10:00 Singapore time, which runs `public.keepalive()` (returns the time, touches no data). If the project is ever paused anyway, restore it in the Supabase dashboard. Moving to the Pro plan removes the need for this. Free projects also have no backups, so download the CSV exports (HR page, Finance page) regularly and keep them in Google Drive.
