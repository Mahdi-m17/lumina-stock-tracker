/**
 * Step-Up Authentication Service
 * Rule: Require step-up MFA only for high-risk actions (settings changes, large transactions >= $25k).
 * Low-risk day-to-day actions (browsing, normal trades, watchlists) never require step-up MFA.
 */

export type HighRiskAction =
  | "security_settings"
  | "large_transaction"
  | "delete_account"
  | "transfer_ownership";

export const HIGH_RISK_TRANSACTION_THRESHOLD_USD = 25000;
export const STEP_UP_VALIDITY_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Checks if a proposed action requires step-up MFA re-authentication.
 */
export function isStepUpRequired(params: {
  action: HighRiskAction;
  amount?: number;
  hasMfaEnabled: boolean;
  lastStepUpVerifiedAt?: number;
}): {
  required: boolean;
  reason?: string;
} {
  // If the user does not have MFA configured, step-up cannot be enforced
  if (!params.hasMfaEnabled) {
    return { required: false };
  }

  // Transactions below $25,000 are low-risk and do not require step-up
  if (params.action === "large_transaction") {
    const total = params.amount ?? 0;
    if (total < HIGH_RISK_TRANSACTION_THRESHOLD_USD) {
      return { required: false };
    }
  }

  // Check if user has already completed step-up verification within the 15-minute window
  if (
    params.lastStepUpVerifiedAt &&
    Date.now() - params.lastStepUpVerifiedAt < STEP_UP_VALIDITY_WINDOW_MS
  ) {
    return { required: false };
  }

  const actionLabels: Record<HighRiskAction, string> = {
    security_settings: "Modifying sensitive account security settings",
    large_transaction: `High-value transaction ($${(params.amount ?? 0).toLocaleString()} exceeds $25,000 threshold)`,
    delete_account: "Irreversible account deletion",
    transfer_ownership: "Transferring site administrator ownership",
  };

  return {
    required: true,
    reason: `Step-up authentication required for: ${actionLabels[params.action]}.`,
  };
}
