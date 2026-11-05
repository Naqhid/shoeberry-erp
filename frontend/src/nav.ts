// Central navigation config: labels, slugs, and groupings shared by the shell + router.

export const groups = [
 { label: "OVERVIEW", items: ["Dashboard", "NPD Tracker"] },
 { label: "PRODUCT DEVELOPMENT", items: ["NPD Request", "Style & Colourways", "Sample Materials", "Sample Planning", "Tech Specification", "BOM", "BOT", "Tech Pack"] },
 { label: "EXECUTION & RELEASE", items: ["Sample Production", "Testing & QC", "Customer Feedback", "Approvals & Release"] },
 { label: "ADMINISTRATION", items: ["Master Data", "Reports & Analytics"] },
] as const;

export const masterNames = ["PED Setup", "Customer / Brand", "Material / Components", "NPD Stage", "Sample Type", "NPD Activity", "Department / Team", "User / Role", "Approval Matrix", "Size Range", "Colourway", "Construction / Process", "Test Standard", "Supplier", "Unit of Measure", "Document Type"] as const;

// Turn a human label into a URL-friendly slug.
export const toSlug = (label: string): string =>
 label
  .toLowerCase()
  .replace(/&/g, "and")
  .replace(/\//g, "-")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "");

// All top-level page labels (flattened from groups).
export const pageLabels: string[] = groups.flatMap((g) => [...g.items]);

// Slug -> label lookups for pages and masters.
export const slugToPage: Record<string, string> = Object.fromEntries(pageLabels.map((label) => [toSlug(label), label]));
export const pageToSlug: Record<string, string> = Object.fromEntries(pageLabels.map((label) => [label, toSlug(label)]));
export const slugToMaster: Record<string, string> = Object.fromEntries(masterNames.map((label) => [toSlug(label), label]));
export const masterToSlug: Record<string, string> = Object.fromEntries(masterNames.map((label) => [label, toSlug(label)]));
