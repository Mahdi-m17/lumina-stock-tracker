import crypto from "node:crypto";

type AttemptRecord = {
  ip: string;
  identifier: string;
  timestamp: number;
  success: boolean;
};

// In-memory sliding window for login risk assessment (15-minute window)
const attempts: AttemptRecord[] = [];
const WINDOW_MS = 15 * 60 * 1000;
const FAILED_ATTEMPTS_CAPTCHA_THRESHOLD = 3;

/**
 * Prunes expired records outside the 15-minute sliding window.
 */
function pruneExpired() {
  const cutoff = Date.now() - WINDOW_MS;
  while (attempts.length > 0 && attempts[0].timestamp < cutoff) {
    attempts.shift();
  }
}

/**
 * Records an authentication attempt for risk signal analysis.
 */
export function recordAuthAttempt(ip: string, identifier: string, success: boolean): void {
  pruneExpired();
  attempts.push({
    ip,
    identifier: identifier.trim().toLowerCase(),
    timestamp: Date.now(),
    success,
  });
}

/**
 * Assesses whether a CAPTCHA or security challenge is justified.
 * Rule: Show a CAPTCHA ONLY when risk signals justify it (>= 3 failed attempts in window)—NOT by default.
 */
export function getLoginRiskStatus(ip: string, identifier: string = ""): {
  riskScore: number;
  failedCount: number;
  captchaRequired: boolean;
  reason?: string;
} {
  pruneExpired();
  const now = Date.now();
  const cutoff = now - WINDOW_MS;
  const idLower = identifier.trim().toLowerCase();

  const relevant = attempts.filter(
    (a) => a.timestamp >= cutoff && (a.ip === ip || (idLower && a.identifier === idLower)),
  );

  const failedCount = relevant.filter((a) => !a.success).length;

  // Normal / benign traffic: zero CAPTCHA by default
  if (failedCount < FAILED_ATTEMPTS_CAPTCHA_THRESHOLD) {
    return {
      riskScore: Math.min(failedCount * 15, 30),
      failedCount,
      captchaRequired: false,
    };
  }

  // Elevated risk: 3 or more failed attempts within 15 minutes
  return {
    riskScore: Math.min(50 + failedCount * 15, 100),
    failedCount,
    captchaRequired: true,
    reason: `Elevated failed attempts (${failedCount}) detected. Security verification challenge required.`,
  };
}

/**
 * Resets risk history for an IP/identifier upon successful login.
 */
export function clearAuthRisk(ip: string, identifier: string): void {
  const idLower = identifier.trim().toLowerCase();
  for (let i = attempts.length - 1; i >= 0; i--) {
    if (attempts[i].ip === ip || attempts[i].identifier === idLower) {
      attempts.splice(i, 1);
    }
  }
}

interface ActiveChallenge {
  token: string;
  expectedAnswer: string;
  expiresAt: number;
}

const activeChallenges = new Map<string, ActiveChallenge>();

/**
 * Generates an accessible risk-based math or token challenge.
 */
export function generateRiskCaptcha(): {
  token: string;
  prompt: string;
  question: string;
} {
  const num1 = Math.floor(Math.random() * 8) + 2;
  const num2 = Math.floor(Math.random() * 8) + 1;
  const sum = num1 + num2;
  const token = crypto.randomUUID();
  const prompt = `Security check: What is ${num1} + ${num2}?`;

  activeChallenges.set(token, {
    token,
    expectedAnswer: String(sum),
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return {
    token,
    prompt,
    question: prompt,
  };
}

/**
 * Verifies a submitted risk challenge solution.
 */
export function verifyRiskCaptcha(token?: string, answer?: string): boolean {
  if (!token || !answer) return false;
  const challenge = activeChallenges.get(token);
  if (!challenge) return false;
  activeChallenges.delete(token);

  if (Date.now() > challenge.expiresAt) return false;
  return challenge.expectedAnswer === answer.trim();
}
