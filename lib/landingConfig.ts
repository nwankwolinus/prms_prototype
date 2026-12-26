/**
 * lib/landingConfig.ts
 * Verified configuration, architectural summary, and complexity metrics
 * for the SRSH PRMS Prototype Preview landing page.
 */
import { LOGIN_ROUTE } from "@/utils/constants";
import { UserRole } from "@/types";
import type { AppointmentOperation } from "@/lib/appointmentAuthorization";
import type { BillingOperation } from "@/lib/billingPolicy";
import type { Sprint8Operation } from "@/lib/sprint8Policy";

export type RoleCheck =
  | { policy: "appointment"; operation: AppointmentOperation }
  | { policy: "billing"; operation: BillingOperation }
  | { policy: "clinical-read" }
  | { policy: "clinical-write" }
  | { policy: "patient-read" }
  | { policy: "patient-create" }
  | { policy: "sprint8"; operation: Sprint8Operation };

export interface LandingRoleLine {
  text: string;
  check: RoleCheck;
}

export const LANDING_ROLES: Record<UserRole, { label: string; screenshotId: string; can: LandingRoleLine[]; cant: LandingRoleLine[] }> = {
  [UserRole.ADMIN]: {
    label: "Administrator", screenshotId: "roles-sidebar-admin",
    can: [
      { text: "Manage staff accounts and roles.", check: { policy: "sprint8", operation: "administration" } },
      { text: "Set up service charges.", check: { policy: "billing", operation: "serviceCharges.manage" } },
      { text: "Read clinical records.", check: { policy: "clinical-read" } },
    ],
    cant: [
      { text: "Create or change appointments.", check: { policy: "appointment", operation: "create" } },
      { text: "Create clinical encounters.", check: { policy: "clinical-write" } },
    ],
  },
  [UserRole.DOCTOR]: {
    label: "Doctor", screenshotId: "roles-sidebar-doctor",
    can: [
      { text: "Create and update clinical encounters.", check: { policy: "clinical-write" } },
      { text: "View your permitted appointments.", check: { policy: "appointment", operation: "list" } },
      { text: "Request laboratory tests.", check: { policy: "sprint8", operation: "laboratory.requests.create" } },
    ],
    cant: [
      { text: "Create or reschedule appointments.", check: { policy: "appointment", operation: "create" } },
      { text: "Record laboratory results.", check: { policy: "sprint8", operation: "laboratory.requests.manage" } },
    ],
  },
  [UserRole.RECEPTIONIST]: {
    label: "Receptionist", screenshotId: "roles-sidebar-receptionist",
    can: [
      { text: "Register patients.", check: { policy: "patient-create" } },
      { text: "Create and reschedule appointments.", check: { policy: "appointment", operation: "create" } },
      { text: "Record payments.", check: { policy: "billing", operation: "payments.record" } },
    ],
    cant: [
      { text: "Read or update clinical records.", check: { policy: "clinical-read" } },
      { text: "Manage pharmacy inventory.", check: { policy: "sprint8", operation: "pharmacy.manage" } },
    ],
  },
  [UserRole.PHARMACIST]: {
    label: "Pharmacist", screenshotId: "roles-sidebar-pharmacist",
    can: [
      { text: "Manage medicines and inventory.", check: { policy: "sprint8", operation: "pharmacy.manage" } },
      { text: "Dispense prescriptions.", check: { policy: "sprint8", operation: "pharmacy.manage" } },
    ],
    cant: [
      { text: "Create laboratory requests.", check: { policy: "sprint8", operation: "laboratory.requests.create" } },
      { text: "Record laboratory results.", check: { policy: "sprint8", operation: "laboratory.requests.manage" } },
    ],
  },
  [UserRole.LABORATORY_TECHNICIAN]: {
    label: "Lab Technician", screenshotId: "roles-sidebar-lab-technician",
    can: [
      { text: "Manage laboratory tests and requests.", check: { policy: "sprint8", operation: "laboratory.tests.manage" } },
      { text: "Enter laboratory results.", check: { policy: "sprint8", operation: "laboratory.requests.manage" } },
    ],
    cant: [
      { text: "Create laboratory requests.", check: { policy: "sprint8", operation: "laboratory.requests.create" } },
      { text: "Manage pharmacy inventory.", check: { policy: "sprint8", operation: "pharmacy.manage" } },
    ],
  },
};

export const DEMO_ENTRY_URL = process.env.NEXT_PUBLIC_DEMO_URL ?? "/login";
export function getDemoLinkAttributes(url = DEMO_ENTRY_URL): {
  href: string;
  target?: "_blank";
  rel?: "noopener noreferrer";
} {
  return url.startsWith("http")
    ? { href: url, target: "_blank", rel: "noopener noreferrer" }
    : { href: url };
}

export function isScreenshotSlotVisible(exists: boolean, isProduction: boolean): boolean {
  return exists || !isProduction;
}

export const PHOTOGRAPHER_CREDIT = "<photographer name>";
export const WHATSAPP_URL = process.env.NEXT_PUBLIC_WHATSAPP_URL || undefined;

export interface LandingScreenshot {
  id: string;
  filename: string;
  alt: string;
  width: 1440;
  height: 900;
  captureInstruction: string;
}

export const LANDING_SCREENSHOTS: readonly LandingScreenshot[] = [
  { id: "double-booking-refused", filename: "double-booking-refused.webp", alt: "Appointment screen showing an overlapping doctor booking refused", width: 1440, height: 900, captureInstruction: "Capture the appointment screen after an overlapping appointment for the same doctor is refused." },
  { id: "invoice-payments", filename: "invoice-payments.webp", alt: "Billing screen payment records showing amount, method, and invoice allocation", width: 1440, height: 900, captureInstruction: "Capture the Billing screen payment records list with amount, method, and invoice allocation visible." },
  { id: "roles-sidebar-doctor", filename: "roles-sidebar-doctor.webp", alt: "PRMS sidebar for a Doctor role", width: 1440, height: 900, captureInstruction: "Capture the authenticated demo sidebar for a Doctor account." },
  { id: "roles-sidebar-receptionist", filename: "roles-sidebar-receptionist.webp", alt: "PRMS sidebar for a Receptionist role", width: 1440, height: 900, captureInstruction: "Capture the authenticated demo sidebar for a Receptionist account." },
  { id: "roles-sidebar-admin", filename: "roles-sidebar-admin.webp", alt: "PRMS sidebar for an Administrator role", width: 1440, height: 900, captureInstruction: "Capture the authenticated demo sidebar for an Administrator account." },
  { id: "roles-sidebar-pharmacist", filename: "roles-sidebar-pharmacist.webp", alt: "PRMS sidebar for a Pharmacist role", width: 1440, height: 900, captureInstruction: "Capture the authenticated demo sidebar for a Pharmacist account." },
  { id: "roles-sidebar-lab-technician", filename: "roles-sidebar-lab-technician.webp", alt: "PRMS sidebar for a Lab Technician role", width: 1440, height: 900, captureInstruction: "Capture the authenticated demo sidebar for a Lab Technician account." },
  { id: "lab-result-entry", filename: "lab-result-entry.webp", alt: "Laboratory result entry form", width: 1440, height: 900, captureInstruction: "Capture a demo laboratory request while a technician is entering a result." },
  { id: "patient-record", filename: "patient-record.webp", alt: "Patient record view in PRMS", width: 1440, height: 900, captureInstruction: "Capture a demo patient record view with synthetic data only." },
  { id: "dashboard", filename: "dashboard.webp", alt: "PRMS main dashboard", width: 1440, height: 900, captureInstruction: "Capture the main dashboard after signing into the demo with synthetic data." },
] as const;

export const SITE_BRAND = {
  shortName: "SRSH PRMS",
  title: "SRSH PRMS | Prototype Preview",
  hospitalName: "St. Raphael Specialist Hospital",
  systemName: "Patient Record Management System",
  badge: "Prototype Preview",
} as const;

export const PRIMARY_CTA = {
  label: "Explore the PRMS",
  href: LOGIN_ROUTE,
} as const;

export const PROTOTYPE_DISCLAIMER =
  "All displayed patient records are synthetic sample data. No real patient information is used." as const;

export interface CapabilityItem {
  id: string;
  title: string;
  summary: string;
  scopeNote: string;
}

export const PATIENT_CAPABILITIES: readonly CapabilityItem[] = [
  {
    id: "registration",
    title: "Patient Registration",
    summary:
      "Structured intake for demographics, emergency contacts, allergies, blood group, and initial clinical metadata with inline validation.",
    scopeNote: "Schema-validated intake",
  },
  {
    id: "records",
    title: "Structured Patient Records",
    summary:
      "Centralised longitudinal record view organising medical history, consultations, prescriptions, laboratory results, and billing entries.",
    scopeNote: "Audit-ready record layout",
  },
  {
    id: "search",
    title: "Patient Search & Directory",
    summary:
      "Fast query and filtering across registered synthetic patient profiles so staff can locate charts without navigating cluttered tables.",
    scopeNote: "Role-scoped retrieval",
  },
  {
    id: "clinical-coordination",
    title: "Appointments, Lab & Pharmacy",
    summary:
      "Dedicated department views connecting reception scheduling, clinical consultations, diagnostic lab orders, and medication dispensing.",
    scopeNote: "5-role RBAC workflow",
  },
  {
    id: "reporting",
    title: "Patient & Management Reports",
    summary:
      "Printable clinical summary views and aggregated operational reporting generated from verified database queries.",
    scopeNote: "Print & summary support",
  },
  {
    id: "access-control",
    title: "Role-Based Access & Security",
    summary:
      "HTTP-only JWT session enforcement, route-level protection, origin checks, and rate-limited authentication across Admin, Doctor, Receptionist, Pharmacist, and Lab Technician roles.",
    scopeNote: "Fail-closed boundaries",
  },
];

export interface StackLayer {
  name: string;
  role: string;
  detail: string;
}

export const TECH_STACK: readonly StackLayer[] = [
  {
    name: "TypeScript",
    role: "Static Type Safety",
    detail:
      "Strict end-to-end typing across domain models, API payloads, role permissions, and UI components.",
  },
  {
    name: "Next.js",
    role: "App Router & Route Protection",
    detail:
      "Server-rendered React views paired with protected API route handlers and request-boundary enforcement.",
  },
  {
    name: "React",
    role: "Component Architecture",
    detail:
      "Modular clinical forms, shared UI primitives, and responsive layouts tailored for desktop and tablet workflows.",
  },
  {
    name: "MongoDB",
    role: "Document Persistence",
    detail:
      "Mongoose-modeled collections for synthetic patient records, clinical encounters, appointments, billing, and audit logs.",
  },
];

export interface MetricSnapshotItem {
  label: string;
  value: string;
  sublabel: string;
}

/**
 * Sourced directly from Sprint 10 static analysis extraction
 * (`metrics-extraction-2026-12-09T10-25-10-036Z.json` & `docs/sprint10-quality-security-review.md`).
 */
export const MAINTAINABILITY_METRICS: readonly MetricSnapshotItem[] = [
  {
    label: "Measured Functions",
    value: "835",
    sublabel: "Parsed across TypeScript & TSX modules",
  },
  {
    label: "Mean McCabe CC",
    value: "2.78",
    sublabel: "Total CC 2,324; only 8 functions > 10",
  },
  {
    label: "Mean Halstead Volume",
    value: "428.49",
    sublabel: "Vocabulary mean 26.52 · Difficulty 6.77",
  },
  {
    label: "Mean Halstead Effort",
    value: "7,893.11",
    sublabel: "Targeted refactoring verified (CC 12 → 5)",
  },
];

export const EXPLORE_HIGHLIGHTS: readonly string[] = [
  "Staff authentication portal at /login protected by signed HTTP-only JWT cookies and Upstash rate limiting.",
  "Role-based workspace navigation spanning Administration, Doctor, Receptionist, Pharmacy, and Laboratory modules.",
  "Interactive patient registration, directory search, record inspection, and synthetic operational reporting.",
];
