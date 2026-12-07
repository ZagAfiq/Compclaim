# COMPCLAIM — Component Claim Management System

Built from `prd.md` (Version 1.0) using **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas**, **Recharts**, **SheetJS (`xlsx`)**, **jsPDF**, and **pdfjs-dist**.

## Implemented Features

- **Database & Atomic Transactions (MongoDB Atlas):** Uses the official `mongodb` Node.js driver (`src/lib/mongodb.ts`, `src/lib/db.ts`) with unique indexes, automatic initial PRD data seeding, and replica-set ACID transactions (`session.withTransaction`) to prevent concurrent over-claiming (`AC-08`).
- **Authentication & Role-Based Access (`FR-01`, `NFR-01`):** Signed `HttpOnly` cookie sessions with `scrypt` password hashing and server-side `Admin` / `Staff` enforcement on every page and API route.
- **Executive Dashboard (`FR-02`):** Year-filtered KPIs (active components, yearly claimable, total claimed, remaining balance, total RM value), breakdown by claim type (`Pertukaran`, `Dummy`, `BER`), monthly stacked bar chart, low/exhausted balance alerts, and recent claim activity.
- **Master Data (`FR-03`, `FR-04`):** Manage configurable Component Categories (seeded with Personal Computer, Notebook, Barcode Printer, Printer, Scanner, Barcode Scanner), Components with default unit prices (RM) and active/inactive toggle, and Equipment Models with BER flags.
- **Yearly Allocations (`FR-05`, `BR-03`, `BR-10`):** Manage annual allocations per `(component, year)`, preserving negative source balances and automatically computing `Yearly Claimable = Yearly Quantity - Source Balance`, `Total Claimed`, `Remaining Claimable`, and safe utilization %.
- **Claim Calculator & Atomic Submission (`FR-06`, `FR-07`, `BR-02`, `BR-07`, `BR-09`, `BR-11`):** Live calculation preview + direct submission without an approval queue. Server enforces shared yearly limits inside a MongoDB transaction and snapshots `unit_price_snapshot` on claim items.
- **Monthly Claims & Claim History (`FR-08`, `FR-09`, `AC-11`):** Component-grouped monthly breakdown (`Pertukaran`, `Dummy`, `BER`, total qty, RM total), searchable/paginated claim history, and Admin claim correction/cancellation with mandatory audit reasons.
- **Reports & Export (`FR-11`):** Yearly allocation, claims by component/type (RM), and historical activity reports with one-click **Excel (`.xlsx`)** and **PDF (`.pdf`)** export.
- **Data Import Wizard (`FR-10`, `AC-10`, Section 14):** Upload Excel (`.xlsx`/`.xls`/`.csv`) or text-based PDFs, download templates, map fields, detect `#REF!`/formula errors, invalid dates, missing components, and duplicate rows, review/exclude rows in preview, and confirm batch import.
- **User Management, Settings & Audit Trail (`FR-12`, `FR-13`, Section 17):** Admin management of users, operational policy toggles (Staff visibility scope, self-cancel policy, reference prefix, low-balance threshold), and immutable audit logs.

## Environment Setup (`.env`)

1. Open `.env` in the project root and replace `MONGODB_URI` with your **MongoDB Atlas** connection string:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/compclaim?retryWrites=true&w=majority&appName=COMPCLAIM
   MONGODB_DB_NAME=compclaim
   COMPCLAIM_SESSION_SECRET=<random-secret>
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```
2. In MongoDB Atlas **Network Access**, whitelist your IP address (or `0.0.0.0/0` for local development).
3. Start the app and check `GET http://localhost:3000/api/health` to verify the MongoDB Atlas connection. Initial demo accounts and PRD sample data are seeded automatically on first connection.

## Demo Credentials

- **Admin:** `admin@compclaim.local` / `Admin123!`
- **Staff:** `staff@compclaim.local` / `Staff123!`

## Running Locally

```bash
npm install
npm test
npm run build
npm run dev
```

Open `http://localhost:3000`.
