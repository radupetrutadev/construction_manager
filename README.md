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

## Site coordination

1. In **Sarcini**, add a task or a defect. Enter a responsible person or crew, a deadline, an area and any instructions. Names are labels for coordinating work. They do not create accounts or send invitations.
2. Link one purchase request and one existing site file if relevant. Upload photos to **Documente** first. The same-site rule is enforced by the database. The work plan flags rejected requests, late or short deliveries, materials requested after the task deadline and unconfirmed supplies for tasks due within seven days. The indicators use order and receipt records. Check actual availability with the crew.
3. Filter by site, person, type and status. **Tipărește** gives a printable handout that can be saved as a PDF from the browser. The handout and CSV use only the filtered rows. Check free text for sensitive information before sharing.
4. Start work, submit a completion note for verification and close the task or reopen it with a reason. Administrators and managers can perform all steps. History shows the latest 100 snapshots with the actor and time. The app rejects stale edits. Refresh to see changes by other users.

## Purchasing and budget control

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

The database test runs all migrations in disposable PGlite with local stand-ins for Supabase Auth and Storage. Planning tests check materials, invoice comparisons and cost calculations. The browser tests start their own Vite servers, check missing configuration and exercise signed-in workflows against a simulated Supabase endpoint. Screenshots and a sample work plan go to the ignored `test-results/` directory. Set `CHROMIUM_PATH` to use an existing compatible browser. The suite does not connect to hosted Supabase.

Source modules are under `src/`. See `model.ts` and `planning.ts` for data and calculations, `store.ts` for persistence, `main.tsx` for sign-in and `Workspace.tsx` for navigation.
