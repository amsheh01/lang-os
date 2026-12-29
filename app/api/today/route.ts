import { NextRequest, NextResponse } from "next/server";
import { isNotionClientError } from "@notionhq/client";
import { getDemoTodayPlan, resetDemoStore } from "@/lib/demo-store";
import {
  getMissingNotionEnvVars,
  isNotionConfigured,
  NotionConfigurationError,
} from "@/lib/notion";
import { getTodayStudyPlan } from "@/lib/scheduler";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const useDemo = searchParams.get("demo") === "true";
  const shouldResetDemo = searchParams.get("reset") === "true";

  if (useDemo) {
    if (shouldResetDemo) {
      resetDemoStore();
    }
    return NextResponse.json(getDemoTodayPlan(), {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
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
    const plan = await getTodayStudyPlan();
    return NextResponse.json(plan, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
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

    console.error("[GET /api/today] Unexpected error:", error);
    return NextResponse.json(
      {
        error: "Failed to build today's study session.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}
