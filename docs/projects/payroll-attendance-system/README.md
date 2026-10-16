# JEG Ventures Payroll & Attendance System

**Payroll and attendance platform for JEG Ventures Corporation**, a multi-brand food-kiosk
business in the Philippines (main office in Antipolo; brands include Mr. Softy Ice Cream, BBK
Bibingkinitan and Buko Loco).

|        |                                                                |
| ------ | -------------------------------------------------------------- |
| Live   | https://jeg-ventures-corporation.vercel.app (sign-in required) |
| Type   | Client work (enterprise), 2025                                 |
| Role   | Full-stack developer                                           |
| Source | `C:\Users\JAY\jeg-payroll-system` (104 commits)                |

## The problem

Staff across several branches work hourly, daily and part-time shifts. Attendance lived on paper
and spreadsheets, payroll took days of manual computation, and statutory deductions, cash
advances and holiday pay were easy to get wrong.

## What it does

- **Roles:** employee, store manager, HR and CEO, each with their own views and permissions.
- **Branches and templates:** branches per brand, shift templates (day, extended, evening) and
  salary templates per position, with a full salary history per employee.
- **Attendance:** time-in and time-out from a **QR kiosk** at the branch or from the **mobile**
  app. Accounts are bound to a registered device (`DeviceBinding`), so nobody can clock in for
  someone else from another phone.
- **Corrections:** attendance regularization requests and leave requests (sick, vacation and
  more) with approval flows.
- **Holidays:** Philippine regular and special non-working holidays, applied to pay.
- **Incentives and deductions:** daily, monthly, performance, bonus, commission and allowance
  incentives; cash advances, salary loans, emergency loans and cash shortages deducted over
  payroll cycles.
- **Payroll cycles:** compute pay from attendance, holidays, incentives and deductions, apply
  **SSS, PhilHealth, Pag-IBIG and withholding tax** from a statutory rates table, then finalize,
  mark as paid and export.
- **Documents:** PDF payslips (jsPDF) and Excel exports (ExcelJS).
- **13th-month pay** computation, and an **audit log** of sensitive actions.

## Tech stack

| Layer     | Technology                                     | Why                                                          |
| --------- | ---------------------------------------------- | ------------------------------------------------------------ |
| Framework | Next.js 15 (App Router), React 19, TypeScript  | UI and API routes in one project                             |
| State     | Redux Toolkit, TanStack Query                  | Session/UI state plus cached server data                     |
| UI        | Tailwind CSS 4, Lucide, react-window           | Fast, virtualized tables for large attendance lists          |
| Auth      | JWT, bcrypt, device binding                    | Stateless sessions; hashed passwords; one device per account |
| Database  | PostgreSQL with Prisma                         | 19 models, typed queries and migrations                      |
| Documents | jsPDF, ExcelJS                                 | Payslips and spreadsheet exports generated on the server     |
| Hosting   | Vercel, functions pinned to Singapore (`sin1`) | Next to the database; this fixed intermittent timeouts       |

## How it is built

- **Data model (Prisma, 19 models):** `User`, `Employee`, `SalaryHistory`, `CashAdvance`,
  `Branch`, `SalaryTemplate`, `ShiftTemplate`, `DeviceBinding`, `Kiosk`, `Attendance`,
  `Holiday`, `Incentive`, `Regularization`, `LeaveRequest`, `PayrollCycle`, `PayrollRecord`,
  `AuditLog`, `StatutoryRate`, `ThirteenthMonthPay`.
- **API areas** (`src/app/api`): auth, admin, attendance, branches, cash advances, dashboard,
  employees, holidays, incentives, kiosk, leaves, payroll, QR, regularization, salary
  templates, shift templates, 13th-month pay.
- **Deployment:** `vercel.json` pins functions to `sin1` with a 30-second limit for heavy
  payroll routes.

## Notes and limitations

- The production system holds real employee and payroll data, so it was never used for these
  screenshots.

## Screenshots

The sign-in page is from the live site. Every signed-in screen was captured from the app
**running locally on fictional demo data**: a throwaway database seeded with the project's own
seed scripts (branches, templates, 37 holidays, about six months of attendance), then every
person replaced with a made-up name, `@example.com` email and placeholder phone number.

Signed-in screens (desktop, local demo data):

**CEO dashboard: headcount, present and late today, monthly payroll**

![CEO dashboard: headcount, present and late today, monthly payroll](../../../apps/web/public/projects/payroll-attendance-system/dashboard.jpg)

**Payroll cycles with totals, status, mark-as-paid and export**

![Payroll cycles with totals, status, mark-as-paid and export](../../../apps/web/public/projects/payroll-attendance-system/payroll.jpg)

**Attendance log across branches: time-ins, breaks and time-outs**

![Attendance log across branches: time-ins, breaks and time-outs](../../../apps/web/public/projects/payroll-attendance-system/attendance.jpg)

**Employee directory with branch, position and employment type**

![Employee directory with branch, position and employment type](../../../apps/web/public/projects/payroll-attendance-system/employees.jpg)

**13th-month pay computation per employee**

![13th-month pay computation per employee](../../../apps/web/public/projects/payroll-attendance-system/thirteenth-month.jpg)

**Philippine regular and special holidays with pay multipliers**

![Philippine regular and special holidays with pay multipliers](../../../apps/web/public/projects/payroll-attendance-system/holidays.jpg)

**Admin: salary templates, shift templates, branches and statutory rates**

![Admin: salary templates, shift templates, branches and statutory rates](../../../apps/web/public/projects/payroll-attendance-system/admin.jpg)

**Leave management with status counts and filters (no requests in the demo data)**

![Leave management with status counts and filters (no requests in the demo data)](../../../apps/web/public/projects/payroll-attendance-system/leaves.jpg)

Sign-in, from the live site:

| Desktop                                                                                  | Phone                                                                                                      |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| ![Sign-in (live)](../../../apps/web/public/projects/payroll-attendance-system/login.jpg) | ![Sign-in on a phone (live)](../../../apps/web/public/projects/payroll-attendance-system/login-mobile.jpg) |

Full-page captures: [dashboard](dashboard-full.jpg), [payroll](payroll-full.jpg),
[attendance](attendance-full.jpg), [employees](employees-full.jpg), [leaves](leaves-full.jpg),
[holidays](holidays-full.jpg),
[13th-month pay](thirteenth-month-full.jpg), [admin](admin-full.jpg), [sign-in](login-full.jpg).
