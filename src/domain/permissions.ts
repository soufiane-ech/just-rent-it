/**
 * Business capabilities by verification/account status. Every professional operation in the
 * services checks the relevant capability against the business row loaded from the database
 * (never against client-provided state).
 */
import type { BusinessStatus } from "./state-machines";

export type BusinessCapabilities = {
  editProfile: boolean;
  submitForReview: boolean;
  manageDraftProducts: boolean;
  submitProducts: boolean;
  publishProducts: boolean;
  respondToRequests: boolean;
  manageReservations: boolean;
  manageAvailability: boolean;
  message: boolean;
};

export function businessCapabilities(status: BusinessStatus): BusinessCapabilities {
  const approved = status === "approved";
  const suspended = status === "suspended";
  const preparing = status === "draft" || status === "rejected";
  return {
    editProfile: approved || preparing,
    submitForReview: preparing,
    // Professionals may prepare draft listings before approval.
    manageDraftProducts: approved || preparing || status === "submitted" || status === "under_review",
    submitProducts: approved,
    publishProducts: approved,
    respondToRequests: approved,
    // A suspended business keeps access to existing reservations to close them properly.
    manageReservations: approved || suspended,
    manageAvailability: approved,
    message: approved || suspended,
  };
}

export type PlatformRole = "user" | "admin";

/** Admin access requires the admin role AND an enabled second factor. */
export function canAccessAdmin(user: { role: string; twoFactorEnabled: boolean | null; banned: boolean | null }) {
  return user.role === "admin" && user.twoFactorEnabled === true && user.banned !== true;
}
