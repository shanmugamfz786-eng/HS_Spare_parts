import { NextResponse } from "next/server";
import {
  runOrphanCleanupWorkerBatch,
  runOrphanCleanupDryRun,
  type WorkerBatchReport,
  type CleanupDryRunReport,
} from "@/features/admin/orphan-cleanup-worker";
import {
  DEFAULT_BATCH_SIZE,
  HARD_MAX_BATCH_SIZE,
  INVOCATION_DEADLINE_BUFFER_MS,
  ESTIMATED_WORST_CASE_JOB_MS,
  validateCronAuthorization,
} from "@/features/admin/media-cleanup-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // 60-second bounded execution limit for serverless runtime

/**
 * Parses and clamps the requested batch size.
 * Enforces a hard maximum limit (5) to guarantee bounded execution time.
 */
function parseBoundedBatchSize(rawParam: string | null): number {
  if (!rawParam) return DEFAULT_BATCH_SIZE;
  const parsed = parseInt(rawParam, 10);
  if (isNaN(parsed) || parsed < 1) return DEFAULT_BATCH_SIZE;
  return Math.min(parsed, HARD_MAX_BATCH_SIZE);
}

/**
 * Handles scheduled cron triggers or operator dry-run invocations.
 */
async function handleCleanupRequest(request: Request): Promise<NextResponse> {
  const authHeader = request.headers.get("authorization");
  const authResult = validateCronAuthorization(authHeader);

  if (!authResult.authorized) {
    return NextResponse.json(
      {
        success: false,
        error: authResult.error,
      },
      {
        status: authResult.status,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  }

  // Parse query parameters
  const url = new URL(request.url);
  const isDryRunRequested = url.searchParams.get("dryRun") === "true";
  const batchSize = parseBoundedBatchSize(url.searchParams.get("batchSize"));

  try {
    if (isDryRunRequested) {
      const dryRunReport: CleanupDryRunReport = await runOrphanCleanupDryRun({
        batchSize,
      });

      return NextResponse.json(
        {
          success: true,
          mode: "dry_run",
          timestamp: dryRunReport.timestamp,
          batchSize,
          totalCandidates: dryRunReport.totalCandidates,
          summary: dryRunReport.summary,
          inspections: dryRunReport.inspections.map((i) => ({
            queueId: i.queueId,
            canonicalPublicId: i.canonicalPublicId,
            folder: i.folder,
            resourceType: i.resourceType,
            verdict: i.verdict,
            isEligible: i.isEligible,
            reason: i.reason,
            matchedEntity: i.matchedEntity,
          })),
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
          },
        }
      );
    }

    // Active worker execution path (gated by ENABLE_ORPHAN_CLEANUP_WORKER)
    // Enforce strict invocation deadline (50s) to guarantee response before Vercel 60s hard kill
    const invocationDeadlineMs = Date.now() + (maxDuration * 1000) - INVOCATION_DEADLINE_BUFFER_MS;

    const report: WorkerBatchReport = await runOrphanCleanupWorkerBatch({
      batchSize,
      deadlineMs: invocationDeadlineMs,
    });

    return NextResponse.json(
      {
        success: true,
        mode: "active",
        executed: report.executed,
        reason: report.reason,
        workerId: report.workerId,
        startedAt: report.startedAt,
        completedAt: report.completedAt,
        jobsClaimed: report.jobsClaimed,
        skippedDueToBudget: report.skippedDueToBudget ?? 0,
        batchSizeLimit: batchSize,
        summary: report.summary,
        outcomes: report.outcomes.map((o) => ({
          jobId: o.jobId,
          canonicalPublicId: o.canonicalPublicId,
          status: o.status,
          attempts: o.attempts,
          reason: o.reason,
          errorClassification: o.errorClassification,
        })),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal worker error";
    // Never expose database credentials or stack traces
    const sanitized = message.replace(/postgres:\/\/[^@]+@/g, "postgres://[redacted]@");

    return NextResponse.json(
      {
        success: false,
        error: "INTERNAL_WORKER_ERROR",
        message: sanitized,
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  }
}

export async function GET(request: Request) {
  return handleCleanupRequest(request);
}

export async function POST(request: Request) {
  return handleCleanupRequest(request);
}
