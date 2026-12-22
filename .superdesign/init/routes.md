# PRMS Routes

## Pages

- `/login` -> `app/(auth)/login/page.tsx`
- `/dashboard/administration` -> `app/dashboard/administration/page.tsx`
- `/dashboard/appointments` -> `app/dashboard/appointments/page.tsx`
- `/dashboard/billing` -> `app/dashboard/billing/page.tsx`
- `/dashboard/laboratory` -> `app/dashboard/laboratory/page.tsx`
- `/dashboard` -> `app/dashboard/page.tsx`
- `/dashboard/patients/[patientId]/edit` -> `app/dashboard/patients/[patientId]/edit/page.tsx`
- `/dashboard/patients/[patientId]` -> `app/dashboard/patients/[patientId]/page.tsx`
- `/dashboard/patients` -> `app/dashboard/patients/page.tsx`
- `/dashboard/patients/register` -> `app/dashboard/patients/register/page.tsx`
- `/dashboard/pharmacy` -> `app/dashboard/pharmacy/page.tsx`
- `/dashboard/reports/management` -> `app/dashboard/reports/management/page.tsx`
- `/dashboard/reports/patients` -> `app/dashboard/reports/patients/page.tsx`
- `/page.tsx` -> `app/page.tsx`

## API Route Handlers

- `/api/admin/departments/[departmentId]` -> `app/api/admin/departments/[departmentId]/route.ts`
- `/api/admin/departments` -> `app/api/admin/departments/route.ts`
- `/api/admin/settings` -> `app/api/admin/settings/route.ts`
- `/api/admin/staff/[staffId]/account` -> `app/api/admin/staff/[staffId]/account/route.ts`
- `/api/admin/staff/[staffId]` -> `app/api/admin/staff/[staffId]/route.ts`
- `/api/admin/staff` -> `app/api/admin/staff/route.ts`
- `/api/appointments/[appointmentId]/cancel` -> `app/api/appointments/[appointmentId]/cancel/route.ts`
- `/api/appointments/[appointmentId]/reschedule` -> `app/api/appointments/[appointmentId]/reschedule/route.ts`
- `/api/appointments/[appointmentId]/status` -> `app/api/appointments/[appointmentId]/status/route.ts`
- `/api/appointments/doctors` -> `app/api/appointments/doctors/route.ts`
- `/api/appointments` -> `app/api/appointments/route.ts`
- `/api/auth/login` -> `app/api/auth/login/route.ts`
- `/api/auth/logout` -> `app/api/auth/logout/route.ts`
- `/api/billing/invoices/[invoiceId]/issue` -> `app/api/billing/invoices/[invoiceId]/issue/route.ts`
- `/api/billing/invoices/[invoiceId]` -> `app/api/billing/invoices/[invoiceId]/route.ts`
- `/api/billing/invoices/[invoiceId]/void` -> `app/api/billing/invoices/[invoiceId]/void/route.ts`
- `/api/billing/invoices` -> `app/api/billing/invoices/route.ts`
- `/api/billing/payments` -> `app/api/billing/payments/route.ts`
- `/api/billing/service-charges/[chargeId]` -> `app/api/billing/service-charges/[chargeId]/route.ts`
- `/api/billing/service-charges` -> `app/api/billing/service-charges/route.ts`
- `/api/clinical-encounters/[encounterId]/amendments` -> `app/api/clinical-encounters/[encounterId]/amendments/route.ts`
- `/api/clinical-encounters/[encounterId]/clinical-record` -> `app/api/clinical-encounters/[encounterId]/clinical-record/route.ts`
- `/api/clinical-encounters/[encounterId]/consultation-notes/[noteId]` -> `app/api/clinical-encounters/[encounterId]/consultation-notes/[noteId]/route.ts`
- `/api/clinical-encounters/[encounterId]/consultation-notes` -> `app/api/clinical-encounters/[encounterId]/consultation-notes/route.ts`
- `/api/clinical-encounters/[encounterId]/diagnoses/[diagnosisId]` -> `app/api/clinical-encounters/[encounterId]/diagnoses/[diagnosisId]/route.ts`
- `/api/clinical-encounters/[encounterId]/diagnoses` -> `app/api/clinical-encounters/[encounterId]/diagnoses/route.ts`
- `/api/clinical-encounters/[encounterId]/prescriptions/[prescriptionId]` -> `app/api/clinical-encounters/[encounterId]/prescriptions/[prescriptionId]/route.ts`
- `/api/clinical-encounters/[encounterId]/prescriptions` -> `app/api/clinical-encounters/[encounterId]/prescriptions/route.ts`
- `/api/clinical-encounters/[encounterId]` -> `app/api/clinical-encounters/[encounterId]/route.ts`
- `/api/clinical-encounters/[encounterId]/treatment-plans/[planId]` -> `app/api/clinical-encounters/[encounterId]/treatment-plans/[planId]/route.ts`
- `/api/clinical-encounters/[encounterId]/treatment-plans` -> `app/api/clinical-encounters/[encounterId]/treatment-plans/route.ts`
- `/api/clinical-encounters` -> `app/api/clinical-encounters/route.ts`
- `/api/laboratory/requests/[requestId]/amendments` -> `app/api/laboratory/requests/[requestId]/amendments/route.ts`
- `/api/laboratory/requests/[requestId]/results` -> `app/api/laboratory/requests/[requestId]/results/route.ts`
- `/api/laboratory/requests/[requestId]/status` -> `app/api/laboratory/requests/[requestId]/status/route.ts`
- `/api/laboratory/requests` -> `app/api/laboratory/requests/route.ts`
- `/api/laboratory/tests/[testId]` -> `app/api/laboratory/tests/[testId]/route.ts`
- `/api/laboratory/tests` -> `app/api/laboratory/tests/route.ts`
- `/api/patients/[patientId]/clinical-history` -> `app/api/patients/[patientId]/clinical-history/route.ts`
- `/api/patients/[patientId]` -> `app/api/patients/[patientId]/route.ts`
- `/api/patients/report` -> `app/api/patients/report/route.ts`
- `/api/patients` -> `app/api/patients/route.ts`
- `/api/patients/search` -> `app/api/patients/search/route.ts`
- `/api/pharmacy/dispenses` -> `app/api/pharmacy/dispenses/route.ts`
- `/api/pharmacy/medicines/[medicineId]/inventory` -> `app/api/pharmacy/medicines/[medicineId]/inventory/route.ts`
- `/api/pharmacy/medicines/[medicineId]` -> `app/api/pharmacy/medicines/[medicineId]/route.ts`
- `/api/pharmacy/medicines` -> `app/api/pharmacy/medicines/route.ts`
- `/api/pharmacy/prescriptions` -> `app/api/pharmacy/prescriptions/route.ts`
- `/api/reports` -> `app/api/reports/route.ts`

## Key Route Summary

- `/` — fictional hospital landing page.
- `/login` — staff authentication.
- `/dashboard` — role-aware operational overview.
- `/dashboard/patients` — patient directory/search.
- `/dashboard/patients/register` — patient registration.
- `/dashboard/patients/[patientId]` — patient detail/edit workflows.
- `/dashboard/appointments` — appointment management.
- `/dashboard/pharmacy` — medicine, inventory, and dispensing.
- `/dashboard/laboratory` — tests, requests, and results.
- `/dashboard/billing` — invoices, payments, and charges.
- `/dashboard/reports/*` — patient and management reports.
- `/dashboard/administration` — staff, departments, and settings.