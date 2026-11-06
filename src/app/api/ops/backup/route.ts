import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { canAccessFoundry } from "@/lib/site-owner";
import { logAccessFailure, logAdminActivity } from "@/lib/audit-logger";
import {
  createAutomatedBackup,
  listBackupManifests,
  getBackupManifest,
  getLatestBackupManifest,
  getBackupScheduleInfo,
  testBackupRestoration,
  replicateBackupOffsite,
  createOfflineExportBundle,
  pruneBackupHistory,
  resolveBackupDir,
} from "@/lib/backup-service";
import fs from "node:fs";
import path from "node:path";

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/ops/backup", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  if (!canAccessFoundry(user)) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/backup",
      reason: "Forbidden - staff role required",
      actor: user,
      requiredRole: "admin|owner",
    });
    return jsonError("Backups management is only for the site owner and administrators.", 403);
  }

  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");
  const backupId = searchParams.get("id");

  // Download encrypted snapshot file for cold storage
  if (action === "download") {
    if (user.role !== "owner") {
      await logAccessFailure(request, {
        endpoint: "/api/ops/backup?action=download",
        reason: "Forbidden - only owner can download encrypted database archives",
        actor: user,
        requiredRole: "owner",
      });
      return jsonError("Only the site owner can download encrypted database archives.", 403);
    }

    const manifest = backupId ? getBackupManifest(backupId) : getLatestBackupManifest();
    if (!manifest) {
      return jsonError("Backup snapshot not found.", 404);
    }

    const backupDir = resolveBackupDir();
    const filePath = path.join(backupDir, manifest.database.filename);
    if (!fs.existsSync(filePath)) {
      return jsonError("Backup file missing on disk.", 404);
    }

    const fileBuffer = fs.readFileSync(filePath);

    await logAdminActivity(request, {
      event: "admin.backup.downloaded",
      actor: user,
      action: "Downloaded encrypted backup file for offline vaulting",
      details: { backupId: manifest.id, filename: manifest.database.filename, size: fileBuffer.byteLength },
    });

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${manifest.database.filename}"`,
        "Content-Length": String(fileBuffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  }

  // Export full offline package bundle (manifest + base64 payload + instructions)
  if (action === "export-offline") {
    if (user.role !== "owner") {
      await logAccessFailure(request, {
        endpoint: "/api/ops/backup?action=export-offline",
        reason: "Forbidden - only owner can export offline cold storage packages",
        actor: user,
        requiredRole: "owner",
      });
      return jsonError("Only the site owner can export offline cold storage packages.", 403);
    }

    try {
      const bundle = createOfflineExportBundle(backupId || undefined);

      await logAdminActivity(request, {
        event: "admin.backup.offline_export",
        actor: user,
        action: "Exported offline air-gapped backup bundle",
        details: { backupId: bundle.manifest.id, sha256: bundle.sha256 },
      });

      return NextResponse.json(
        { ok: true, bundle },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (err) {
      return jsonError(err instanceof Error ? err.message : "Failed to export offline bundle", 500);
    }
  }

  // Default: Return schedule info, latest backup, and history of manifests
  const schedule = getBackupScheduleInfo();
  const backups = listBackupManifests();
  const latest = getLatestBackupManifest();

  return NextResponse.json(
    {
      ok: true,
      schedule,
      latest,
      backups,
      count: backups.length,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/ops/backup [POST]", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  if (user.role !== "owner") {
    await logAccessFailure(request, {
      endpoint: "/api/ops/backup [POST]",
      reason: "Forbidden - only owner can trigger backup and restore operations",
      actor: user,
      requiredRole: "owner",
    });
    return jsonError("Only the site owner can manage backups and trigger restoration tests.", 403);
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "create" | "test-restore" | "replicate-offsite" | "prune";
    backupId?: string;
    retentionCount?: number;
  };

  const action = body.action || "create";

  // Action: Run test restoration
  if (action === "test-restore") {
    try {
      const testResult = testBackupRestoration(body.backupId);

      await logAdminActivity(request, {
        event: "admin.backup.restoration_tested",
        actor: user,
        action: "Executed automated backup restoration integrity test",
        details: {
          backupId: testResult.backupId,
          ok: testResult.ok,
          durationMs: testResult.durationMs,
          integrityCheck: testResult.integrityCheck,
          foreignKeyErrors: testResult.foreignKeyErrors,
        },
      });

      return NextResponse.json(
        { ok: true, restorationTest: testResult },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (err) {
      return jsonError(err instanceof Error ? err.message : "Restoration test failed", 500);
    }
  }

  // Action: Replicate offsite
  if (action === "replicate-offsite") {
    try {
      const manifest = body.backupId ? getBackupManifest(body.backupId) : getLatestBackupManifest();
      if (!manifest) {
        return jsonError("Backup snapshot not found.", 404);
      }

      const offsiteResult = replicateBackupOffsite(manifest);

      await logAdminActivity(request, {
        event: "admin.backup.offsite_replicated",
        actor: user,
        action: "Replicated backup snapshot to offsite vault",
        details: { backupId: manifest.id, destination: offsiteResult.destination, provider: offsiteResult.provider },
      });

      return NextResponse.json(
        { ok: true, offsiteResult },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (err) {
      return jsonError(err instanceof Error ? err.message : "Offsite replication failed", 500);
    }
  }

  // Action: Prune backup history
  if (action === "prune") {
    const pruneResult = pruneBackupHistory(body.retentionCount);

    await logAdminActivity(request, {
      event: "admin.backup.pruned",
      actor: user,
      action: "Pruned backup snapshots per retention policy",
      details: pruneResult,
    });

    return NextResponse.json(
      { ok: true, ...pruneResult },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // Action: Create automated backup snapshot (default)
  try {
    const { manifest, restorationTest, offsiteResult } = createAutomatedBackup({
      trigger: "manual",
      verifyRestoration: true,
      replicateOffsite: true,
    });

    await logAdminActivity(request, {
      event: "admin.backup.created",
      actor: user,
      action: "Created AES-256-GCM encrypted backup snapshot with restoration test & offsite replication",
      details: {
        backupId: manifest.id,
        filename: manifest.database.filename,
        sizeBytes: manifest.database.sizeBytes,
        encryptedSha256: manifest.database.encryptedSha256,
        restorationOk: restorationTest?.ok,
        offsiteOk: offsiteResult?.ok,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        manifest,
        restorationTest,
        offsiteResult,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Backup creation failed", 500);
  }
}
