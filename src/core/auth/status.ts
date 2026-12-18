export const USER_STATUSES = ["active", "suspended", "closed"] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

/** Only active accounts may hold sessions, use eligibility and move money. */
export function isActiveUserStatus(status: string | null | undefined): boolean {
  return status === "active";
}
