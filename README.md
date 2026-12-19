# Structura

Romanian construction management MVP. Built with React, TypeScript, Vite and Supabase. Dates use the browser's local calendar. Amounts are in RON.

## Run locally

Use Node 22.18+ or a current LTS release and npm. Configure the Supabase URL and publishable key in `.env.local` as described below before starting Vite. The Windows commands below use PowerShell.

```powershell
Set-Location D:\Claude\construction_manager
npm.cmd ci
npm.cmd run dev
```

Open the local URL printed by Vite and sign in. Users without a company can create one or wait for an administrator to add them. New companies start with an empty dashboard. The app requires Supabase for all company data and file storage. Missing configuration blocks access to the workspace.

## Connect a new Supabase project

1. Create a fresh Supabase project. From the SQL editor, run each file once in this order, in full. Each is a separate transaction.
   1. [Initial schema and policies](supabase/migrations/20261217000000_initial.sql)
   2. [Additional work and timesheet checks](supabase/migrations/20261217000100_changes.sql)
   3. [Site tasks, evidence links and history](supabase/migrations/20261218000000_site_tasks.sql)
   4. [Estimates, portal access, forecasts and scheduling](supabase/migrations/20261218000100_commercial.sql)
2. These migrations expect Supabase Auth and Storage. They create the private `site-documents` bucket and company policies. No production seed data, user passwords or service credentials are included. Keep the `private` schema outside the exposed API schemas. If you apply these files with a migration runner, skip the SQL editor step to avoid running them twice.
3. Enable email/password sign-up and confirmation. Set the Auth site URL to your app origin, for example `http://localhost:5173` for local use. Configure the deployed origin before inviting real users.
4. Copy `.env.example` to `.env.local` and supply the project's URL and **publishable** key.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

All VITE variables are public browser configuration. Keep secrets and service-role keys out of this project. Restart Vite after any change. In Vercel, set both variables for the Production environment and redeploy after changing them. Serve `dist/` over HTTPS. Navigation uses URL hashes.

5. Create and confirm the owner's account, sign in, and create the company. The first user becomes administrator. Add a site, then test a purchase and a document download.
6. Each teammate signs up and confirms their own email. They can wait at the company screen. The administrator opens **Setări → Membru**, enters the confirmed email and selects the role. The teammate refreshes the page. A user with multiple memberships can switch company in Settings.
7. Test a read-only account, a separate company, revocation after refresh, and actual file upload/download against your hosted project before using real business records.

## Find your way around

- Choose **Companie** for the workspace or **Portal client** for shared offers and sites. Both use a confirmed user account. The choice changes the destination after sign-in. Permissions are still checked by Supabase.
- On the empty dashboard, choose a new estimate or a site you already have under contract. **Ghid** opens illustrated topics with steps and links. On a working page it starts with the relevant topic.
- Press **Ctrl+K** or **Cmd+K** to find records and sections by name or activity. Try “pontaj”, “calendar” or “facturi”. On a phone use the bottom bar for common pages and **Mai multe** to see all sections.
- Each site has **Activitate** for tasks, materials and daily reports, **Buget și profit** for budgets, forecasts and extra work, and **Documente și client** for documents and portal access. Non-admins see **Documente**. The browser remembers the current section in the URL.

## From estimate to site

1. Open **Devize → Deviz nou**. Enter a unique offer number, customer, job, location, validity, VAT percentage and up to 100 lines. Use unit prices and internal costs before VAT. Amounts are rounded to bani per line and VAT is calculated once on the subtotal. The offer expiry date uses the Europe/Bucharest calendar.
2. Save the draft, review the client version, then choose **Emite oferta** to lock the terms. **Tipărește / PDF** prints the client version. Client notes are public to the recipient. Use **Copiază devizul** with a new number to prepare a revision. The original remains a separate offer. Revoke portal access to obsolete versions.
3. Record an external decision with a reference, or have the client respond in the portal. The portal records an account decision and timestamp. It does not collect a digital signature. Refresh after an external response. The first decision is final and expired offers cannot be accepted.
4. On an accepted offer choose **Creează șantier** and enter the lead and deadline. Conversion creates one site, uses the cost total as its budget and locks the net sales total as its contract value. Track approved additions under extra work.

## Client access

Share the app's `/#portal` link directly. The client registers and confirms their email. They can open the portal without creating or joining a company. Administrators grant access from an issued offer or a site using **Portal client → Acordă acces**. Each record has one independent recipient. Select specific site photos and documents to share. Changing the email clears the selection. Save access and send the link manually. The app does not email invitations.

An offer grants access only to the client version. A site grants access to the site name, company, location, progress, deadline and selected files. Upload photos under **Documente** first. Never add a customer as a company member for portal access, since members can read internal records. Revocation blocks further portal requests for the record and its files. Already downloaded data remains with the recipient.

## Site coordination

1. In **Sarcini**, add a task or a defect. Enter a responsible person or crew, a deadline, an area and any instructions. Names are labels for coordinating work. They do not create accounts or send invitations.
2. Link one purchase request and one existing site file if relevant. Upload photos to **Documente** first. The same-site rule is enforced by the database. The work plan flags rejected requests, late or short deliveries, materials requested after the task deadline and unconfirmed supplies for tasks due within seven days. The indicators use order and receipt records. Check actual availability with the crew.
3. Filter by site, person, type and status. **Tipărește** gives a printable handout that can be saved as a PDF from the browser. The handout and CSV use only the filtered rows. Check free text for sensitive information before sharing.
4. Start work, submit a completion note for verification and close the task or reopen it with a reason. Administrators and managers can perform all steps. History shows the latest 100 snapshots with the actor and time. The app rejects stale edits. Refresh to see changes by other users.

**Planificare** shows two or four weeks at a time. Tasks without a start date appear on their deadline. Click a bar to set dates or drag horizontally and confirm. Only open and in-progress tasks can move. The schedule flags overlap on inclusive dates for the same crew name across sites, plus risks such as materials due after the start. Use consistent names.

## Purchasing and budget control

**Profit la finalizare** on a site forecasts revenue from the initial contract plus accepted, completed and billed additions, each counted once. Enter the initial contract manually for sites created without an estimate. Use net amounts consistently. The automatic cost forecast takes the highest of the budget, expenses plus open commitments and expenses divided by the completed fraction when progress is positive. At 100% it uses recorded and committed costs. A manual remaining-cost estimate replaces the automatic allowance. Include only uncommitted future costs and update it as new costs are recorded. Clear it to return to automatic mode. **Financiar** ranks sites by projected margin. These estimates depend on recorded costs and current progress.

At **Aprovizionare → Adaugă factura**, optionally select a UBL Invoice XML file in RON (up to 5 MB). The browser reads the invoice number, issue date, supplier and lines locally. Choose one line per received purchase, review units, quantity, net unit price and any invoice-wide adjustments, then save. The importer skips lines that cannot reproduce the line total at the supported precision. It does not upload the XML, convert units, read PDFs or connect to a tax service. Manual entry remains available.

**Financiar** compares sites by available budget. **Șantiere** shows the individual orders behind each site's commitments. Available budget equals the initial cost budget less recorded expenses and unbilled orders. Before receipt the order uses the selected price times ordered quantity. After the single final receipt it uses received quantity. Once invoiced, the actual invoice replaces the commitment. Paying it clears the outstanding amount without adding a second expense. Completed extra work awaiting billing is shown separately.

**Aprovizionare** shows the available budget after each candidate quote and warns about overruns before confirmation. The unit price ceiling assumes the entire available amount could go toward this order. The 90-day comparison uses invoiced quantities as weights across the company and links to the source bills. It matches material and unit names ignoring case and extra spaces. It does not convert units or adjust for freight, quality or taxes. Use consistent names and pricing terms. These figures cover recorded costs and orders only.

## Other workflows

- **Panou general** combines lifetime totals, a monthly chart, project progress and actionable alerts. Ctrl+K opens company search.
- **Șantiere** stores budgets, deadlines, assigned leads, progress, daily reports and files. Click a project name to manage it. Extra work goes from proposal through acceptance, completion and billing. The recorded reference points to an existing approval. It does not collect a client signature. Enter the actual customer receipt separately in Financiar.
- **Aprovizionare** handles a material request, approval or rejection, competing quotes, order confirmation, final receipt, supplier invoice and payment confirmation. Quotes are entered manually per unit, including any allocated delivery costs. Use one consistent VAT basis. One request covers one material, one final receipt and one invoice. Purchase changes produce an append-only history. To handle a stale edit, reload before trying again.
- **Gestiune** shows stock by delivery and site. A receipt brings material into stock. Record consumption against the corresponding delivery.
- **Financiar** combines manual expenses and receipts with purchase invoices on their invoice date, including outstanding bills. Avoid double entry. The dashboard balance is receipts less recorded expenses. It is not a bank balance or profit forecast. No payments, orders or invoices are sent externally.
- **Personal**, **Utilaje**, **Documente** and **Rapoarte** cover employees, site timesheets, equipment assignments, service reminders, private files and daily logs. Employees are separate from sign-in accounts. The hosted file limit is 5 MB per file for PDF, PNG and JPEG.
- **Asistent** shows remaining budgets after orders, tasks with material risks, outstanding invoices and available materials. No AI provider or API key is needed.
- Finance, daily reports and timesheets support CSV export.

## Access and boundaries

Company access uses the signed-in Supabase user. All members can read the entire company, including finance, staff and documents. Managers and administrators can write operational records. Only administrators manage access. There is no separate role per site or dual approval requirement. An existing manager can approve their own request. Restrict sign-ups appropriately before wider rollout.

Composite foreign keys enforce company boundaries. Database triggers validate purchase transitions, preserve approved prices and quantities, require an explanation for mismatched invoices before marking paid, and check stock and hours. File access is authorized by company and document path. File upload and metadata insert are separate operations. An interrupted insert can leave an orphan object for an administrator to clean up.

The client loads company rows in pages into memory. Use **Reîncarcă datele** for updates made by others. Most records are append-only. General corrections, cancellations after approval, split invoices and deliveries, warehouse transfers, automated PDF extraction, payroll, accounting integrations and a conversational AI assistant are outside this first version.

## Verification

```powershell
npm.cmd run build
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:browser
```

The database test runs all migrations in disposable PGlite with local stand-ins for Supabase Auth and Storage. It checks access boundaries, conversion, stale decisions and revocation. Calculation tests cover materials, invoice comparisons, schedules, offers and profitability. The browser tests start their own Vite servers, check missing configuration and exercise signed-in workflows against a simulated Supabase endpoint. Screenshots and printable samples go to the ignored `test-results/` directory. Set `CHROMIUM_PATH` to use an existing compatible browser. The suite does not connect to hosted Supabase.

Source modules are under `src/`. See `model.ts` and `planning.ts` for data and calculations, `store.ts` for persistence, `main.tsx` for sign-in and `Workspace.tsx` for navigation.
