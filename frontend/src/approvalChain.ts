export type ApprovalStep = { id: number; role: string; approver: string; status: string; comment?: string };

// Default approval chain seeded when a request is submitted.
// Role names must match plm_roles.role_name so each role holder can act on their step.
export const defaultApprovalChain = (): ApprovalStep[] => [
  { id: 1, role: "Design Manager", approver: "—", status: "Pending" },
  { id: 2, role: "PED Manager", approver: "—", status: "Pending" },
  { id: 3, role: "Commercial / Costing", approver: "—", status: "Pending" },
];
