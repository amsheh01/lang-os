import { NextRequest, NextResponse } from "next/server";
import { isNotionClientError } from "@notionhq/client";
import { addDemoCompletedSession } from "@/lib/demo-store";
import {
  createDailyTrackingEntry,
  getMissingNotionEnvVars,
  isNotionConfigured,
  NotionConfigurationError,
} from "@/lib/notion";
import { getTodayIsoDate } from "@/lib/scheduler";
import type { CompleteSessionRequest } from "@/lib/types";

export async function POST(request: NextRequest) {
  let body: Partial<CompleteSessionRequest>;
  try {
    body = (await request.json()) as Partial<CompleteSessionRequest>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload.", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  const languageId = body.languageId?.trim();
  const resourceId = body.resourceId?.trim();
  const resourceTitle = body.resourceTitle?.trim();
  const targetSkill = body.targetSkill?.trim();
  const durationMin =
    typeof body.durationMin === "number" && Number.isFinite(body.durationMin)
      ? Math.max(1, Math.min(300, Math.round(body.durationMin)))
      : 25;

  if (!languageId || !resourceId || !targetSkill) {
    return NextResponse.json(
      {
        error:
          "Missing required fields: languageId, resourceId, and targetSkill are required.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  const date =
    body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : getTodayIsoDate();

  const sessionTitle =
    body.sessionTitle?.trim() ||
    `${targetSkill}: ${resourceTitle || "Study Session"}`;

  const notes = body.notes?.trim() ?? "";

  if (body.demo === true) {
    const created = addDemoCompletedSession({
      sessionTitle,
      date,
      languageId,
      resourceId,
      skills: [targetSkill],
      durationMin,
      notes,
    });
    return NextResponse.json(
      {
        ok: true,
        mode: "demo",
        id: created.id,
        sessionTitle,
        date,
      },
      { status: 201 }
    );
  }

  if (!isNotionConfigured()) {
    return NextResponse.json(
      {
        error: "Notion integration is not configured yet.",
        code: "NOTION_NOT_CONFIGURED",
        missingEnvVars: getMissingNotionEnvVars(),
      },
      { status: 503 }
    );
  }

  try {
    const created = await createDailyTrackingEntry({
      sessionTitle,
      date,
      languageId,
      resourceId,
      skills: [targetSkill],
      durationMin,
      notes,
    });

    return NextResponse.json(
      {
        ok: true,
        mode: "notion",
        id: created.id,
        url: created.url,
        sessionTitle,
        date,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof NotionConfigurationError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          missingEnvVars: error.missingEnvVars,
        },
        { status: 503 }
      );
    }

    if (isNotionClientError(error)) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
        },
        { status: 502 }
      );
    }

    console.error("[POST /api/complete] Unexpected error:", error);
    return NextResponse.json(
      {
        error: "Failed to log completed session in Notion.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}
