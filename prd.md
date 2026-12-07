# Product Requirements Document (PRD)

## COMPCLAIM -- Component Claim Management System

**Document Version:** 1.0\
**Status:** Draft\
**Project Name:** COMPCLAIM\
**Document Date:** 2 December 2026

------------------------------------------------------------------------

## 1. Product Overview

### 1.1 Product Summary

COMPCLAIM is a web-based Component Claim Management System designed to
manage yearly component allocations, record component claims, calculate
claimable quantities and monetary values, and monitor remaining
balances.

The system replaces manual calculation and fragmented record-keeping
with a centralized platform. It supports three claim types---Pertukaran,
Dummy, and BER---which are recorded separately for reporting but consume
the same shared yearly allocation for each component.

### 1.2 Problem Statement

Managing component claims through spreadsheets and PDF records can make
it difficult to: - Track yearly component allocations and remaining
balances. - Calculate claimable quantities and claim amounts
consistently. - Monitor claims made under Pertukaran, Dummy, and BER. -
Identify whether a new claim exceeds the available yearly limit. -
Maintain accurate historical records and generate reports. - Import
existing component and claim information without introducing duplicate
or invalid records.

### 1.3 Product Vision

Provide a reliable and easy-to-use system that centralizes component
claim records, automates yearly balance calculations, and gives
authorized users clear visibility of claim activity and remaining
allocations.

### 1.4 Objectives

-   Centralize component, allocation, and claim information.
-   Calculate yearly claimable quantity and remaining quantity
    automatically.
-   Enforce one shared yearly limit across all three claim types for
    each component.
-   Calculate claim values in Malaysian Ringgit (RM).
-   Allow Admin and Staff users to access functions according to their
    roles.
-   Support manual data entry and PDF/Excel-based data import.
-   Provide searchable claim history and useful reports.

------------------------------------------------------------------------

## 2. Goals and Success Measures

  -----------------------------------------------------------------------
  Goal                                Success Measure
  ----------------------------------- -----------------------------------
  Accurate yearly calculation         System results match the approved
                                      allocation and claim calculation
                                      rules.

  Prevent over-claiming               A claim that exceeds the remaining
                                      yearly quantity is rejected.

  Shared allocation enforcement       Pertukaran, Dummy, and BER all
                                      reduce the same component-year
                                      balance.

  Reliable records                    Claims retain their date, type,
                                      quantity, unit price, amount, and
                                      creator.

  Easier monitoring                   Users can view yearly balances and
                                      claim summaries without manual
                                      recalculation.

  Safer data import                   Imported data can be reviewed and
                                      validated before it is saved.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 3. User Roles and Permissions

### 3.1 Admin

Admin manages the system's master data and has administrative access.

**Requirements:** - View the dashboard and system summaries. - Create,
view, update, and deactivate component categories and components. -
Manage yearly component allocations. - View claim records and reports. -
Import component allocation and historical claim data. - Manage Staff
and Admin user access. - Review audit records. - Correct or cancel
records through controlled system functions, with changes recorded in
the audit log.

### 3.2 Staff

Staff uses the system to submit and monitor component claims.

**Requirements:** - Sign in securely. - View component information and
available yearly balances permitted by the system. - Calculate and
submit claims. - View claim submission results and claim history
permitted by the system. - View relevant claim summaries and reports.

**Submission rule:** Staff claims are submitted directly to the system.
There is no Admin approval workflow.

**Access clarification:** The detailed visibility scope for Staff (for
example, own claims only or all users' claims) must be confirmed before
production implementation. The system must not expose information beyond
the permissions assigned to the Staff role.

------------------------------------------------------------------------

## 4. Scope

### 4.1 In Scope

1.  User authentication and role-based access.
2.  Dashboard and claim summaries.
3.  Component category management.
4.  Component management.
5.  Yearly component allocation management.
6.  Claim calculation by quantity and RM amount.
7.  Claim submission for Pertukaran, Dummy, and BER.
8.  Shared yearly allocation enforcement.
9.  Monthly claim records and claim history.
10. PDF and Excel import with validation and preview.
11. Reports and data export.
12. Audit trail for important changes.

### 4.2 Out of Scope

The following are not included in the initial release unless approved as
a future enhancement: - Multi-level claim approval. - Automatic approval
by Admin. - Integration with external finance, procurement, or inventory
systems. - Automatic extraction that saves PDF data without user
review. - Mobile native applications. - Predictive analytics or AI-based
claim recommendations.

------------------------------------------------------------------------

## 5. Business Rules

### BR-01: Claim Types

The system supports three claim types: - Pertukaran - Dummy - BER

Each type must be identifiable and reportable separately.

### BR-02: Shared Yearly Limit

All three claim types consume the same yearly allocation for the same
component and year. The system must not provide a separate yearly cap
for each claim type.

### BR-03: Yearly Claimable Quantity

The yearly claimable quantity is calculated using:

`Yearly Claimable = Yearly Quantity - Source Balance`

The original yearly quantity and source balance must be retained as
source allocation data.

### BR-04: Total Claimed Quantity

The total claimed quantity is the sum of valid claim quantities for the
same component and claim year across all three claim types:

`Total Claimed = Pertukaran + Dummy + BER`

### BR-05: Remaining Claimable Quantity

The remaining quantity is calculated as:

`Remaining Claimable = Yearly Claimable - Total Claimed`

The remaining balance must be recalculated from claim records. Users
must not manually edit the calculated remaining balance.

### BR-06: Claim Year

A claim belongs to the year determined by its claim date. Claims from
another year must not reduce the selected year's allocation.

### BR-07: Claim Quantity Validation

-   Claim quantity must be greater than zero.
-   A claim must not exceed the remaining yearly quantity.
-   The system must validate the latest balance when a claim is
    submitted.
-   If the requested quantity exceeds the remaining balance, the system
    must reject the submission and explain why.

### BR-08: Claim Amount

The claim amount is calculated using:

`Claim Amount = Claim Quantity × Unit Price`

The system must display monetary values in RM.

### BR-09: Historical Unit Price

The unit price used at the time of a claim must be retained with the
claim item. A later change to the component's default price must not
alter historical claim amounts.

### BR-10: Negative Source Balance

Negative source balance values found in the source allocation data must
be preserved. They must not be rejected merely because they are
negative.

### BR-11: Direct Submission

Staff submissions are recorded directly. No Admin approval status or
approval queue is required.

### BR-12: Auditability

Important administrative changes and claim corrections or cancellations
must be recorded, including the user, action, date/time, and affected
record.

------------------------------------------------------------------------

## 6. Calculation Requirements

### 6.1 Example

For a component with: - Yearly Quantity: 400 - Source Balance: 262

The calculation is:

`Yearly Claimable = 400 - 262 = 138`

If the component has the following claims in the same year: -
Pertukaran: 10 - Dummy: 5 - BER: 2

Then:

`Total Claimed = 10 + 5 + 2 = 17`

`Remaining Claimable = 138 - 17 = 121`

All three claim types reduce the same balance.

### 6.2 Utilization

The system may display allocation utilization as:

`Utilization (%) = (Total Claimed / Yearly Claimable) × 100`

The system must handle zero or negative yearly claimable values safely
and must not display an invalid division result.

------------------------------------------------------------------------

## 7. Functional Requirements

Priority definitions: - **Must:** Required for the initial usable
release. - **Should:** Important, but can follow after core
functionality. - **Could:** Optional enhancement.

### FR-01: Authentication and User Access

**Priority:** Must

-   Users must sign in before accessing protected pages.
-   The system must support Admin and Staff roles.
-   Access to pages and actions must be checked on the server.
-   Users must not be able to grant themselves Admin privileges.
-   Unauthorized access must be denied.

### FR-02: Dashboard

**Priority:** Should

The dashboard should display: - Total active components. - Total yearly
claimable quantity. - Total claimed quantity. - Total remaining
claimable quantity. - Total claim amount (RM). - Claim summaries by
type. - Monthly claim trend. - Recent claim activity. - Components with
low or exhausted remaining balances.

Dashboard figures must follow the selected year where a year filter is
provided.

### FR-03: Component Category Management

**Priority:** Must

Admin must be able to: - Add a category. - View category records. -
Update category details. - Deactivate a category when it is no longer
used.

Initial source categories include: - Personal Computer - Notebook -
Barcode Printer - Printer - Scanner - Barcode Scanner

The category list must be configurable rather than permanently
hard-coded.

### FR-04: Component Management

**Priority:** Must

Admin must be able to: - Add and update component records. - Assign each
component to a category. - Set or update its default unit price. -
Activate or deactivate a component. - Search and filter components.

A component must be identifiable consistently across allocation and
claim records.

### FR-05: Yearly Allocation Management

**Priority:** Must

Admin must be able to: - Create yearly allocation records for
components. - Enter yearly quantity. - Enter source balance. - Enter or
update the applicable source allocation information. - View calculated
yearly claimable quantity. - Filter allocations by year and category.

The system must prevent duplicate allocation records for the same
component and year unless an explicit update process is used.

### FR-06: Claim Calculator

**Priority:** Must

The calculator must allow an authorized user to: - Select a claim
date. - Select a component category. - Select a component. - Select a
claim type. - View the applicable yearly claimable quantity. - View
total claimed and remaining quantity. - Enter the requested quantity. -
View the applicable unit price. - View the calculated claim amount
before submission.

The calculator is a preview. The server/database must perform the
authoritative validation again during submission.

### FR-07: Claim Submission

**Priority:** Must

-   Staff and Admin users with permission can submit a claim.
-   A claim must include a date, creator, claim type, component,
    quantity, and unit price.
-   The system must calculate the claim amount.
-   The system must validate the shared remaining quantity at submission
    time.
-   Successful claims must update the calculated remaining balance.
-   Failed claims must not create partial or inconsistent records.
-   The system must prevent concurrent submissions from exceeding the
    shared limit.

### FR-08: Monthly Claims

**Priority:** Must

Users with permission must be able to: - Filter claim records by month
and year. - View claims grouped by component. - View Pertukaran, Dummy,
and BER quantities separately. - View total quantity claimed. - View
total claim amount (RM).

The meaning of any imported source field such as "Total Claimable by
month" must be verified before it is mapped to a transaction quantity or
amount.

### FR-09: Claim History

**Priority:** Must

The system must provide searchable claim history with relevant fields: -
Claim reference. - Claim date. - Component category. - Component. -
Claim type. - Quantity. - Unit price. - Total amount. - Submitted by.

Only users with the appropriate permission may view or modify each
record.

### FR-10: Data Import

**Priority:** Should

The system should support: - Yearly component allocation import. -
Historical monthly claim import. - Excel import. - PDF data extraction
where the source format permits.

Import process: 1. Upload file. 2. Extract available data. 3. Map
extracted fields to system fields. 4. Validate required fields and data
formats. 5. Detect possible duplicates. 6. Display a preview. 7. Allow
the user to correct or exclude invalid rows. 8. Require user
confirmation. 9. Save valid data. 10. Display an import result summary.

The system must not silently save uncertain or incorrectly mapped data.

### FR-11: Reports and Export

**Priority:** Should

The system should generate reports for: - Yearly component allocation. -
Remaining yearly allocation. - Claims by type. - Monthly claims. -
Claims by component. - Claim amounts in RM. - Historical claim activity.

Reports should support PDF and Excel export where practical.

### FR-12: User Management

**Priority:** Should

Admin should be able to: - View users. - Assign or change user roles. -
Activate or deactivate access where supported. - Review user-related
activity.

### FR-13: Audit Log

**Priority:** Should

The system should record important events such as: - Allocation creation
or update. - Component creation or update. - Claim correction or
cancellation. - Import confirmation. - User role changes.

Audit records should be protected from unauthorized modification.

------------------------------------------------------------------------

## 8. Data Requirements

The initial data model should contain the following entities.

  -----------------------------------------------------------------------
  Entity                  Purpose                 Important Fields
  ----------------------- ----------------------- -----------------------
  Profiles                User details and role   user ID, full name,
                                                  email, role

  Categories              Component categories    category ID, category
                                                  name, status

  Equipment Models        Equipment model         model ID, model name,
                          references, including   category
                          BER-related models      
                          where applicable        

  Components              Component master        component ID, category
                          records                 ID, component name,
                                                  default unit price,
                                                  status

  Yearly Allocations      Annual allocation data  component ID, year,
                                                  yearly quantity, source
                                                  balance

  Claims                  Claim header            claim ID, reference,
                                                  claim date, created by

  Claim Items             Individual component    claim ID, component ID,
                          claim lines             claim type, quantity,
                                                  unit price snapshot,
                                                  total amount

  Import Batches          Import tracking         batch ID, file name,
                                                  import type, status,
                                                  uploaded by

  Audit Logs              Activity tracking       user ID, action, record
                                                  type, record ID,
                                                  timestamp

  System Settings         Configurable system     setting key, setting
                          settings                value
  -----------------------------------------------------------------------

### 8.1 Data Integrity

-   Each yearly allocation must reference an existing component.
-   Each claim item must reference an existing claim and component.
-   Claim type must be one of the supported values.
-   Quantity must be positive.
-   Unit price must be valid and non-negative unless an approved
    business rule states otherwise.
-   Historical claim unit prices must be retained.
-   Allocation and claim records must be linked to the correct year.
-   Duplicate imports must be detected or controlled.

------------------------------------------------------------------------

## 9. User Interface Requirements

### 9.1 Design Direction

The interface should use a professional enterprise-style design with: -
Navy or dark blue as the primary color. - White and light neutral
backgrounds. - Clear typography and readable data tables. - Consistent
spacing and form layouts. - Responsive layouts for desktop, tablet, and
mobile browsers.

### 9.2 Main Navigation

Suggested navigation: 1. Dashboard 2. Components 3. Yearly Allocations
4. Claim Calculator 5. Monthly Claims 6. Claim History 7. Reports 8.
Import Data 9. User Management (Admin only) 10. Settings

### 9.3 Key Screens

-   Login
-   Dashboard
-   Component list and component form
-   Yearly allocation list and allocation form
-   Claim calculator and submission form
-   Monthly claim summary
-   Claim history and claim details
-   Import wizard and import preview
-   Reports
-   User management
-   Settings

------------------------------------------------------------------------

## 10. Non-Functional Requirements

### NFR-01: Security

-   Enforce authentication and role-based authorization.
-   Apply database row-level security (RLS).
-   Validate sensitive operations on the server/database.
-   Do not expose privileged database keys in browser code.
-   Protect user sessions and sensitive configuration.

### NFR-02: Data Consistency

-   Claim submission and balance validation must be atomic.
-   Concurrent submissions must not exceed the yearly shared limit.
-   Failed submissions must not leave incomplete claim records.

### NFR-03: Performance

-   Common pages and searches should load within an acceptable time
    under expected organizational usage.
-   Use pagination for large claim histories.
-   Add database indexes for common filters such as year, claim date,
    category, component, and creator.

### NFR-04: Usability

-   Forms must use clear labels and validation messages.
-   Remaining balances must be easy to identify.
-   Error messages must explain what the user needs to correct.
-   Users must be able to review imported data before saving.

### NFR-05: Maintainability

-   Keep calculation logic centralized and testable.
-   Separate UI, business logic, database access, and validation.
-   Use database migrations to track schema changes.
-   Document important business rules and system configuration.

### NFR-06: Auditability

-   Important changes must retain who performed the action and when it
    occurred.
-   Historical claim amounts must remain reproducible.

### NFR-07: Compatibility

-   The web application should support current versions of major desktop
    browsers.
-   The interface should be responsive on common mobile browsers.

------------------------------------------------------------------------

## 11. Validation and Error Handling

The system must provide clear messages for cases including: - Required
field is missing. - Claim quantity is zero or negative. - Requested
quantity exceeds the remaining yearly allocation. - No allocation exists
for the selected component and year. - Component is inactive. - Invalid
claim date. - Unsupported claim type. - Duplicate or potentially
duplicate imported record. - Missing component mapping during import. -
Invalid or unreadable import file. - User does not have permission to
perform the action.

For import errors, the system should identify the affected row and
explain the issue where possible.

------------------------------------------------------------------------

## 12. Acceptance Criteria

The initial release is acceptable when the following tests pass.

  -----------------------------------------------------------------------
  ID                      Scenario                Expected Result
  ----------------------- ----------------------- -----------------------
  AC-01                   Yearly quantity is 400  Yearly claimable is
                          and source balance is   138.
                          262                     

  AC-02                   Claims are Pertukaran   Total claimed is 17 and
                          10, Dummy 5, and BER 2  remaining is 121.

  AC-03                   A new claim exceeds the Submission is rejected.
                          remaining quantity      

  AC-04                   A claim is made under   The same shared yearly
                          any of the three claim  balance is reduced.
                          types                   

  AC-05                   A claim is dated in a   It affects only the
                          different year          allocation for its own
                                                  year.

  AC-06                   Component default price Historical claim amount
                          changes after an        remains unchanged.
                          earlier claim           

  AC-07                   A source allocation has The value is retained
                          a negative balance      and the formula is
                                                  applied.

  AC-08                   Two users submit claims The system prevents the
                          concurrently against a  combined successful
                          limited balance         claims from exceeding
                                                  the limit.

  AC-09                   Staff attempts to       The action is denied.
                          change yearly           
                          allocation data without 
                          permission              

  AC-10                   An imported file        The system flags them
                          contains invalid dates  for review before
                          or duplicate-looking    saving.
                          rows                    

  AC-11                   A claim is corrected or The balance is
                          cancelled by an         recalculated and the
                          authorized user         action is audited.

  AC-12                   A user without          Access is denied.
                          permission opens a      
                          restricted page or      
                          performs a restricted   
                          action                  
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 13. Recommended Technical Approach

The following is a proposed implementation stack, not a mandatory
business requirement.

  Layer                      Recommended Technology
  -------------------------- -----------------------------------------------
  Frontend and application   Next.js (App Router) with TypeScript
  UI styling                 Tailwind CSS and shadcn/ui
  Backend services           Next.js Server Actions / Route Handlers
  Database                   Supabase PostgreSQL
  Authentication             Supabase Auth
  Authorization              Role checks and PostgreSQL Row-Level Security
  Form validation            React Hook Form and Zod
  Tables                     TanStack Table
  Charts                     Recharts
  Excel processing           SheetJS (`xlsx`)
  PDF processing             `pdfjs-dist` and suitable PDF tooling
  Date handling              `date-fns`
  Icons                      Lucide

### 13.1 Critical Implementation Note

The database must enforce the shared yearly claim limit during claim
submission. Frontend calculations are for display and preview only. The
final validation and insertion should run in one database transaction or
equivalent atomic operation, with suitable locking to protect against
simultaneous submissions.

------------------------------------------------------------------------

## 14. Import Considerations and Source Data

The existing source material contains yearly component allocation
information, a BER model listing, and historical monthly claim records.

Import handling must account for: - Different layouts between yearly
allocation data and monthly claim records. - Blank or malformed
values. - Invalid or ambiguous dates. - Possible spreadsheet formula
errors such as `#REF!`. - Component names that may need mapping to the
component master list. - Historical records that may already exist in
the system. - Source columns whose meaning is not sufficiently clear.

In particular, a source column labelled "Total Claimable by month" must
be checked against the original record structure before it is treated as
a claimed quantity or monetary amount.

The import process must preserve source values and provide a review step
for uncertain records. Scanned or image-based PDFs may require OCR and
manual verification.

------------------------------------------------------------------------

## 15. Risks and Mitigation

  -----------------------------------------------------------------------
  Risk                    Impact                  Mitigation
  ----------------------- ----------------------- -----------------------
  Incorrect               Incorrect claim         Verify field meaning
  interpretation of       balances                and provide import
  source PDF fields                               preview.

  Duplicate historical    Inflated claimed        Use import batches,
  imports                 quantity                duplicate checks, and
                                                  confirmation.

  Concurrent claim        Over-claiming           Use atomic database
  submissions                                     validation and row
                                                  locking.

  Incorrect user          Unauthorized data       Apply server-side role
  permissions             access                  checks and database
                                                  RLS.

  Component naming        Claims linked to wrong  Use a controlled
  inconsistency           component               component master list
                                                  and import mapping.

  Changes to component    Historical totals       Store unit price
  prices                  change incorrectly      snapshots on claim
                                                  items.

  Invalid historical      Claims assigned to      Flag invalid dates and
  dates                   wrong year              require correction
                                                  before import.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 16. Delivery Plan

A suggested implementation sequence:

  -----------------------------------------------------------------------
  Phase                               Deliverables
  ----------------------------------- -----------------------------------
  1\. Foundation                      Next.js project, Supabase
                                      connection, database schema and
                                      migrations

  2\. Authentication                  Login, profiles, Admin/Staff roles,
                                      authorization and RLS

  3\. Master Data                     Categories, components and
                                      equipment models

  4\. Yearly Allocations              Allocation entry, listing and
                                      yearly calculation

  5\. Claim Processing                Calculator, shared-limit validation
                                      and direct claim submission

  6\. Claim Records                   Monthly claims, claim history and
                                      audit trail

  7\. Dashboard and Reports           KPIs, charts, filters and exports

  8\. Import                          PDF/Excel upload, mapping,
                                      validation, preview and
                                      confirmation

  9\. Testing and Deployment          Security tests, calculation tests,
                                      user acceptance testing and
                                      deployment
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 17. Open Questions Requiring Confirmation

The following details have not yet been fully defined and should be
confirmed before final production release:

1.  **Staff claim visibility:** Can Staff view only their own claims, or
    all claims made by other users?
2.  **Staff report access:** Which dashboard and report totals may Staff
    view?
3.  **Claim editing/cancellation:** Can Staff edit or cancel their own
    claims, or is this restricted to Admin?
4.  **Allocation updates:** What should happen if an Admin changes a
    yearly allocation after claims have already been recorded?
5.  **Claim reference format:** What reference numbering format should
    be used?
6.  **Import source mapping:** What exactly do all monthly source
    columns represent, especially "Total Claimable by month"?
7.  **Historical import policy:** Should all historical monthly records
    be imported, or only records from selected years?
8.  **Currency and rounding:** Confirm whether all prices use RM and
    whether monetary values are rounded to two decimal places.
9.  **Deletion policy:** Should claims be physically deleted, or should
    they be cancelled/voided while retaining the audit history?

These questions do not prevent development of the core database and
calculation engine, but their answers are needed to finalize
permissions, import mapping, and operational policies.

------------------------------------------------------------------------

## 18. Definition of Done

The initial COMPCLAIM release is complete when: - Admin and Staff can
sign in with the correct permissions. - Admin can maintain categories,
components, and yearly allocations. - Authorized users can calculate and
submit claims. - Pertukaran, Dummy, and BER share one yearly limit per
component. - The system calculates quantities and RM amounts
correctly. - Over-limit and concurrent claims are safely rejected. -
Monthly claims and claim history can be searched. - Important changes
are auditable. - Import data can be previewed and validated before
saving. - Acceptance tests pass. - The application is deployed to the
agreed environment with secure configuration.

------------------------------------------------------------------------

**End of Document**
