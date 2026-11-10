import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { getMailStatus, verifySmtpConnection, sendMail, wrapEmailHtml } from "../src/lib/mail";

// Load .env.local if present
const envFiles = [".env.local", ".env"];
for (const envFile of envFiles) {
  const envPath = resolve(process.cwd(), envFile);
  if (existsSync(envPath)) {
    const raw = readFileSync(envPath, "utf-8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx !== -1) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
        if (key && !(key in process.env)) {
          process.env[key] = val;
        }
      }
    }
  }
}

async function run() {
  console.log("==========================================");
  console.log(" Lumina SMTP Transport Diagnostic Suite");
  console.log("==========================================\n");

  const status = getMailStatus();
  console.log("Transport Status:");
  console.log(` - Transport Type: ${status.transport.toUpperCase()}`);
  console.log(` - Configured:     ${status.configured ? "YES" : "NO"}`);
  console.log(` - From Address:   ${status.from}`);

  if (status.transport === "smtp") {
    console.log(` - SMTP Host:      ${status.host}`);
    console.log(` - SMTP Port:      ${status.port} (${status.secure ? "SSL/TLS Direct" : "STARTTLS"})`);
    console.log(` - SMTP User:      ${status.user}`);
  } else if (status.transport === "resend") {
    console.log(` - Provider:       Resend API`);
  } else {
    console.log("\n[WARN] Neither SMTP nor Resend credentials are set in environment variables.");
    console.log("To configure SMTP, set in .env.local (or Netlify Environment Variables):");
    console.log("  SMTP_HOST=smtp.gmail.com");
    console.log("  SMTP_PORT=587");
    console.log("  SMTP_USER=you@gmail.com");
    console.log("  SMTP_PASS=xxxx-xxxx-xxxx-xxxx (Gmail App Password)");
    console.log("  MAIL_FROM=\"Lumina Stock Tracker <you@gmail.com>\"\n");
    process.exit(1);
  }

  if (status.transport === "smtp") {
    console.log("\nInitiating SMTP Handshake and TLS Authentication Verification...");
    const verifyResult = await verifySmtpConnection();
    if (verifyResult.ok) {
      console.log(`[PASS] ${verifyResult.message}`);
    } else {
      console.error(`[FAIL] ${verifyResult.message}`);
      console.log("\nTroubleshooting common issues:");
      console.log("  1. Gmail: Requires a 16-character 'App Password' (Google Account -> Security -> 2-Step Verification -> App Passwords).");
      console.log("  2. Port: 587 uses STARTTLS (standard); 465 uses direct SSL.");
      console.log("  3. Brevo/SendGrid/AWS: Verify your SMTP API key has mail:send privileges.");
      process.exit(1);
    }
  }

  // Check if a destination email argument was supplied
  const targetEmail = process.argv[2]?.trim();
  if (targetEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    console.log(`\nDispatching live email probe to: ${targetEmail}...`);
    const sendResult = await sendMail({
      to: targetEmail,
      subject: "Lumina Stock Tracker · SMTP CLI Probe",
      text: "This is a verified test email sent via the Lumina SMTP transport plugin.",
      html: wrapEmailHtml(
        "SMTP Verification Probe",
        "Congratulations! Your SMTP transport is verified and sending mail successfully."
      ),
    });

    if (sendResult.ok) {
      console.log(`[PASS] Test email successfully delivered to ${targetEmail}!`);
    } else {
      console.error(`[FAIL] Failed to deliver test email: ${sendResult.error}`);
      process.exit(1);
    }
  } else {
    console.log("\nTip: Pass an email address to test live delivery: npx tsx scripts/test-smtp.ts recipient@domain.com");
  }

  console.log("\n[SUCCESS] SMTP transport diagnostics complete.");
}

run().catch((err) => {
  console.error("Unhandled error:", err);
  process.exit(1);
});
