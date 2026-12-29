"use client";

import { useCallback, useEffect, useState } from "react";
import { CANONICAL_SKILLS, type TodayResponse } from "@/lib/types";

interface ApiErrorState {
  message: string;
  code?: string;
  missingEnvVars?: string[];
}

function formatReadableDate(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export default function MissionBoard() {
  const [data, setData] = useState<TodayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<ApiErrorState | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [showLogOptions, setShowLogOptions] = useState(false);
  const [durationInput, setDurationInput] = useState<number>(25);
  const [notesInput, setNotesInput] = useState("");
  const [missionKey, setMissionKey] = useState(0);

  const applyTodayPayload = useCallback((todayData: TodayResponse) => {
    setData(todayData);
    setMissionKey((k) => k + 1);
    if (todayData.mission) {
      setDurationInput(todayData.mission.suggestedDurationMin);
    }
    setNotesInput("");
    setShowLogOptions(false);
  }, []);

  const loadToday = useCallback(
    async (options?: { demo?: boolean; reset?: boolean }) => {
      const useDemo = options?.demo ?? demoMode;
      const shouldReset = options?.reset ?? false;

      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        if (useDemo) params.set("demo", "true");
        if (shouldReset) params.set("reset", "true");
        const query = params.toString();
        const url = query ? `/api/today?${query}` : "/api/today";

        const response = await fetch(url, { cache: "no-store" });
        const payload = await response.json();

        if (!response.ok) {
          setData(null);
          setError({
            message: payload.error || "Unable to load today's study session.",
            code: payload.code,
            missingEnvVars: payload.missingEnvVars,
          });
          return;
        }

        applyTodayPayload(payload as TodayResponse);
      } catch {
        setError({
          message: "Network error while contacting /api/today.",
          code: "NETWORK_ERROR",
        });
      } finally {
        setLoading(false);
      }
    },
    [applyTodayPayload, demoMode]
  );

  useEffect(() => {
    let active = true;

    async function fetchInitial() {
      try {
        const response = await fetch("/api/today", { cache: "no-store" });
        const payload = await response.json();
        if (!active) return;

        if (!response.ok) {
          setData(null);
          setError({
            message: payload.error || "Unable to load today's study session.",
            code: payload.code,
            missingEnvVars: payload.missingEnvVars,
          });
          return;
        }

        applyTodayPayload(payload as TodayResponse);
      } catch {
        if (!active) return;
        setError({
          message: "Network error while contacting /api/today.",
          code: "NETWORK_ERROR",
        });
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void fetchInitial();
    return () => {
      active = false;
    };
  }, [applyTodayPayload]);

  async function handleMarkComplete() {
    if (!data?.mission || !data?.progress || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          languageId: data.progress.languageId,
          resourceId: data.mission.resourceId,
          resourceTitle: data.mission.resourceTitle,
          sessionTitle: data.mission.sessionTitle,
          targetSkill: data.mission.targetSkill,
          durationMin: durationInput || data.mission.suggestedDurationMin,
          notes: notesInput,
          date: data.date,
          demo: data.mode === "demo",
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        setError({
          message: result.error || "Failed to log session completion.",
          code: result.code,
        });
        return;
      }

      const completedSkill = data.mission.targetSkill;
      setFeedbackBanner(
        `Logged ${completedSkill} session to Daily Tracking — next mission ready.`
      );

      await loadToday({ demo: data.mode === "demo" });
    } catch {
      setError({
        message: "Network error while saving completion to Notion.",
        code: "NETWORK_ERROR",
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleEnterDemo() {
    setDemoMode(true);
    setFeedbackBanner(null);
    void loadToday({ demo: true, reset: true });
  }

  function handleExitDemo() {
    setDemoMode(false);
    setFeedbackBanner(null);
    void loadToday({ demo: false });
  }

  const weakAreaSet = new Set(data?.latestMockTest?.weakAreas ?? []);
  const recentSkillSet = new Set(data?.recentSkills ?? []);

  return (
    <div className="min-h-screen flex flex-col bg-[#EEEEEE] text-[#222831]">
      {/* Top Architectural Bar */}
      <header className="w-full bg-[#222831] text-[#FFFFFF]">
        <div className="max-w-2xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="w-6 h-6 rounded-[4px] bg-[#FFFFFF]/10 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="w-2.5 h-2.5 bg-[#00ADB5] rounded-[2px]" />
            </span>
            <span className="font-mono text-sm font-semibold tracking-[0.16em] uppercase">
              LANG-OS
            </span>
            {data?.mode === "demo" && (
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] px-2 py-0.5 rounded bg-[#00ADB5]/20 text-[#00ADB5]">
                Demo
              </span>
            )}
          </div>

          <div className="flex items-center gap-3.5 sm:gap-5 font-mono text-xs tabular-nums">
            {data?.progress && (
              <>
                <div className="flex items-center gap-1.5" title="Active daily streak">
                  <span className="text-[#FFFFFF]/55">STREAK</span>
                  <span className="font-semibold text-[#00ADB5]">
                    {data.streak}d
                  </span>
                </div>
                <div
                  className="flex items-center gap-1.5"
                  title="Total completed sessions"
                >
                  <span className="text-[#FFFFFF]/55">DONE</span>
                  <span className="font-semibold text-[#FFFFFF]">
                    {data.completedCount}
                  </span>
                </div>
              </>
            )}

            {data?.mode === "demo" && (
              <button
                id="exit-demo-btn"
                type="button"
                onClick={handleExitDemo}
                className="text-[11px] text-[#FFFFFF]/70 hover:text-[#FFFFFF] underline underline-offset-4 transition-colors cursor-pointer"
              >
                Setup
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Centered Stage */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-6 py-10 sm:py-14 flex flex-col justify-center">
        {/* Completion Feedback Toast */}
        {feedbackBanner && (
          <div
            role="status"
            className="mb-6 px-4 py-3 rounded-lg bg-[#222831] text-[#FFFFFF] text-sm flex items-start sm:items-center justify-between gap-4 animate-mission-enter"
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <svg
                className="w-4 h-4 mt-0.5 sm:mt-0 text-[#00ADB5] shrink-0"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.25 7.333a1 1 0 0 1-1.422.004L3.296 9.3a1 1 0 1 1 1.414-1.414l4.032 4.032 6.548-6.622a1 1 0 0 1 1.414-.006Z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="leading-snug">{feedbackBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-xs font-mono text-[#FFFFFF]/60 hover:text-[#FFFFFF] shrink-0 cursor-pointer"
              aria-label="Dismiss notification"
            >
              OK
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && !data && (
          <section
            aria-label="Loading daily mission"
            className="bg-[#FFFFFF] rounded-xl border border-[#222831]/10 p-8 sm:p-10 shadow-[0_1px_2px_rgba(34,40,49,0.05),0_16px_40px_-16px_rgba(34,40,49,0.12)]"
          >
            <div className="h-3 w-36 bg-[#EEEEEE] rounded animate-pulse mb-6" />
            <div className="h-8 w-3/4 bg-[#EEEEEE] rounded animate-pulse mb-3" />
            <div className="h-4 w-1/2 bg-[#EEEEEE] rounded animate-pulse mb-8" />
            <div className="h-12 w-full bg-[#EEEEEE] rounded animate-pulse mb-8" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="h-12 bg-[#EEEEEE] rounded-lg animate-pulse" />
              <div className="h-12 bg-[#EEEEEE] rounded-lg animate-pulse" />
            </div>
          </section>
        )}

        {/* Notion Not Configured Setup Card */}
        {!loading && error?.code === "NOTION_NOT_CONFIGURED" && (
          <section
            aria-labelledby="setup-heading"
            className="bg-[#FFFFFF] rounded-xl border border-[#222831]/10 p-8 sm:p-10 shadow-[0_1px_2px_rgba(34,40,49,0.05),0_16px_40px_-16px_rgba(34,40,49,0.12)] animate-mission-enter"
          >
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#00ADB5] mb-3">
              Notion Setup Required
            </p>
            <h1
              id="setup-heading"
              className="text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[#222831] mb-3"
            >
              Connect your Notion workspace
            </h1>
            <p className="text-[15px] leading-relaxed text-[#222831]/70 mb-6">
              Add your Notion integration token and four database IDs to{" "}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[#EEEEEE] text-[#222831]">
                .env.local
              </code>{" "}
              to activate live zero-planning daily missions.
            </p>

            <div className="rounded-lg bg-[#222831] text-[#FFFFFF] p-4 mb-6 font-mono text-xs leading-6 overflow-x-auto">
              {(error.missingEnvVars ?? []).map((envVar) => (
                <div key={envVar} className="flex items-center gap-2.5">
                  <span className="text-[#00ADB5]">•</span>
                  <span>{envVar}=...</span>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                id="launch-demo-btn"
                type="button"
                onClick={handleEnterDemo}
                className="flex-1 h-12 px-5 rounded-lg bg-[#00ADB5] hover:bg-[#00959C] text-[#FFFFFF] font-semibold text-sm tracking-[-0.01em] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Preview Interactive Demo</span>
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
              <button
                id="retry-notion-btn"
                type="button"
                onClick={() => void loadToday({ demo: false })}
                className="h-12 px-5 rounded-lg bg-[#EEEEEE] hover:bg-[#E2E4E7] text-[#222831] font-semibold text-sm transition-colors cursor-pointer"
              >
                Retry Notion
              </button>
            </div>
          </section>
        )}

        {/* Generic Error Card */}
        {!loading && error && error.code !== "NOTION_NOT_CONFIGURED" && (
          <section
            role="alert"
            className="bg-[#FFFFFF] rounded-xl border border-[#222831]/10 p-8 shadow-[0_1px_2px_rgba(34,40,49,0.05),0_16px_40px_-16px_rgba(34,40,49,0.12)]"
          >
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#222831]/55 mb-2">
              Sync Error
            </p>
            <h1 className="text-xl font-bold tracking-[-0.02em] text-[#222831] mb-2">
              Could not load today&apos;s mission
            </h1>
            <p className="text-sm text-[#222831]/70 mb-6">{error.message}</p>
            <button
              id="retry-error-btn"
              type="button"
              onClick={() => void loadToday()}
              className="h-11 px-5 rounded-lg bg-[#222831] hover:bg-[#191E25] text-[#FFFFFF] font-semibold text-sm transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </section>
        )}

        {/* Main Active Mission View */}
        {data && !error && (
          <div className="space-y-6">
            {/* Compact Language Progress Strip */}
            {data.progress && (
              <section aria-label="Active language progress" className="px-1">
                <div className="flex items-baseline justify-between gap-4 mb-2.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-base font-bold tracking-[-0.015em] text-[#222831]">
                      {data.progress.languageName}
                    </span>
                    {data.completedTodayCount > 0 && (
                      <span className="font-mono text-[11px] text-[#00ADB5] font-medium">
                        {data.completedTodayCount} logged today
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#222831] flex items-center gap-2">
                    <span>{data.progress.currentLevel}</span>
                    <span className="text-[#00ADB5]" aria-hidden="true">
                      →
                    </span>
                    <span className="text-[#222831]/55">
                      {data.progress.targetLevel}
                    </span>
                  </div>
                </div>
                <div
                  className="h-1.5 w-full rounded-full bg-[#222831]/10 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={data.progress.progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${data.progress.languageName} progression from ${data.progress.currentLevel} to ${data.progress.targetLevel}`}
                >
                  <div
                    className="h-full bg-[#00ADB5] rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${data.progress.progressPercent}%` }}
                  />
                </div>
              </section>
            )}

            {/* Single Daily Mission Card */}
            {data.mission ? (
              <article
                key={missionKey}
                aria-labelledby="mission-title"
                className="bg-[#FFFFFF] rounded-xl border border-[#222831]/10 p-7 sm:p-10 shadow-[0_1px_2px_rgba(34,40,49,0.05),0_18px_42px_-18px_rgba(34,40,49,0.14)] animate-mission-enter"
              >
                {/* Mission Top Metadata */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-[#EEEEEE]">
                  <div className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#222831]/55">
                    <span className="font-semibold text-[#222831]">
                      Today&apos;s Mission
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatReadableDate(data.date)}</span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-[5px] bg-[#00ADB5] text-[#FFFFFF] font-mono text-[11px] font-semibold uppercase tracking-[0.1em]">
                      {data.mission.targetSkill}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#222831] px-2.5 py-1 rounded-[5px] bg-[#EEEEEE]">
                      {durationInput} MIN
                    </span>
                  </div>
                </div>

                {/* Mission Core Content */}
                <div className="py-7">
                  <h1
                    id="mission-title"
                    className="text-2xl sm:text-[30px] font-bold tracking-[-0.025em] leading-[1.2] text-[#222831] mb-3.5"
                  >
                    {data.mission.resourceTitle}
                  </h1>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-[#222831]/60 mb-6">
                    <span>{data.mission.resourceType}</span>
                    <span aria-hidden="true">·</span>
                    <span>Level {data.mission.resourceLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{data.mission.resourceStatus}</span>
                    {data.mission.isWeakAreaPriority && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#00ADB5] font-semibold">
                          Mock Test Priority
                        </span>
                      </>
                    )}
                  </div>

                  {/* Decision Engine Rationale */}
                  <p className="text-[14px] leading-relaxed text-[#222831]/75 pl-3.5 border-l-2 border-[#00ADB5]">
                    {data.mission.reason}
                  </p>
                </div>

                {/* Optional Minimal Session Adjustment */}
                <div className="pb-6">
                  {!showLogOptions ? (
                    <button
                      id="toggle-session-options-btn"
                      type="button"
                      onClick={() => setShowLogOptions(true)}
                      className="font-mono text-[11px] text-[#222831]/50 hover:text-[#222831] transition-colors cursor-pointer"
                    >
                      + Adjust duration or add session notes
                    </button>
                  ) : (
                    <div className="p-4 rounded-lg bg-[#EEEEEE]/70 border border-[#222831]/8 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3">
                      <div>
                        <label
                          htmlFor="session-duration-input"
                          className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#222831]/60 mb-1"
                        >
                          Minutes
                        </label>
                        <input
                          id="session-duration-input"
                          type="number"
                          min={5}
                          max={240}
                          step={5}
                          value={durationInput}
                          onChange={(e) =>
                            setDurationInput(
                              Math.max(1, Number(e.target.value) || 0)
                            )
                          }
                          className="w-full h-9 px-3 rounded-md bg-[#FFFFFF] border border-[#222831]/15 font-mono text-sm text-[#222831] tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="session-notes-input"
                          className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#222831]/60 mb-1"
                        >
                          Notes (optional)
                        </label>
                        <input
                          id="session-notes-input"
                          type="text"
                          value={notesInput}
                          onChange={(e) => setNotesInput(e.target.value)}
                          placeholder="Key takeaway, tricky phrases, or page number..."
                          className="w-full h-9 px-3 rounded-md bg-[#FFFFFF] border border-[#222831]/15 text-sm text-[#222831] placeholder:text-[#222831]/35"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Primary Action Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {data.mission.link ? (
                    <a
                      id="open-resource-link"
                      href={data.mission.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-12 px-5 rounded-lg bg-[#222831] hover:bg-[#181D24] text-[#FFFFFF] font-semibold text-sm tracking-[-0.01em] transition-all active:scale-[0.99] flex items-center justify-center gap-2"
                    >
                      <span>Open Resource</span>
                      <svg
                        className="w-4 h-4 text-[#00ADB5]"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          fillRule="evenodd"
                          d="M5.22 14.78a.75.75 0 0 0 1.06 0l7.22-7.22v5.69a.75.75 0 0 0 1.5 0v-7.5a.75.75 0 0 0-.75-.75h-7.5a.75.75 0 0 0 0 1.5h5.69l-7.22 7.22a.75.75 0 0 0 0 1.06Z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </a>
                  ) : (
                    <button
                      id="open-resource-disabled"
                      type="button"
                      disabled
                      className="h-12 px-5 rounded-lg bg-[#EEEEEE] text-[#222831]/45 font-semibold text-sm cursor-not-allowed flex items-center justify-center"
                    >
                      No External Link
                    </button>
                  )}

                  <button
                    id="mark-complete-btn"
                    type="button"
                    disabled={submitting || loading}
                    onClick={() => void handleMarkComplete()}
                    className="h-12 px-5 rounded-lg bg-[#00ADB5] hover:bg-[#00959C] disabled:opacity-60 text-[#FFFFFF] font-semibold text-sm tracking-[-0.01em] transition-all active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:cursor-wait"
                  >
                    {submitting ? (
                      <>
                        <span
                          className="w-4 h-4 border-2 border-[#FFFFFF]/40 border-t-[#FFFFFF] rounded-full animate-spin"
                          aria-hidden="true"
                        />
                        <span>Logging Session...</span>
                      </>
                    ) : (
                      <>
                        <svg
                          className="w-4 h-4"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.25 7.333a1 1 0 0 1-1.422.004L3.296 9.3a1 1 0 1 1 1.414-1.414l4.032 4.032 6.548-6.622a1 1 0 0 1 1.414-.006Z"
                            clipRule="evenodd"
                          />
                        </svg>
                        <span>Mark Complete</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            ) : (
              /* Empty State Card */
              <section className="bg-[#FFFFFF] rounded-xl border border-[#222831]/10 p-8 sm:p-10 shadow-[0_1px_2px_rgba(34,40,49,0.05),0_16px_40px_-16px_rgba(34,40,49,0.12)]">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#00ADB5] mb-2">
                  No Mission Available
                </p>
                <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#222831] mb-3">
                  Ready for your next study target
                </h1>
                <p className="text-sm leading-relaxed text-[#222831]/70 mb-6">
                  {data.emptyReason ||
                    "Add an unfinished resource in Notion matching your current level to generate today's mission."}
                </p>
                <button
                  id="refresh-mission-btn"
                  type="button"
                  onClick={() => void loadToday()}
                  className="h-11 px-5 rounded-lg bg-[#222831] hover:bg-[#191E25] text-[#FFFFFF] font-semibold text-sm transition-colors cursor-pointer"
                >
                  Refresh from Notion
                </button>
              </section>
            )}

            {/* Skill Rotation Strip */}
            {data.progress && (
              <section
                aria-label="Six-skill rotation status"
                className="px-1 pt-1"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#222831]/50">
                    Skill Rotation
                  </span>
                  {data.latestMockTest && (
                    <span className="font-mono text-[10px] text-[#222831]/50 truncate max-w-[65%]">
                      Latest Mock: {data.latestMockTest.testName}
                      {data.latestMockTest.score !== null &&
                      data.latestMockTest.maxScore !== null
                        ? ` (${data.latestMockTest.score}/${data.latestMockTest.maxScore})`
                        : ""}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {CANONICAL_SKILLS.map((skill) => {
                    const isActive = data.mission?.targetSkill === skill;
                    const isRecent = recentSkillSet.has(skill);
                    const isWeak = weakAreaSet.has(skill);

                    return (
                      <div
                        key={skill}
                        className={`rounded-lg px-3 py-2.5 transition-colors border ${
                          isActive
                            ? "bg-[#222831] text-[#FFFFFF] border-[#222831]"
                            : "bg-[#FFFFFF] text-[#222831] border-[#222831]/8"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActive
                                ? "bg-[#00ADB5]"
                                : isWeak
                                  ? "bg-[#00ADB5]/70"
                                  : "bg-[#222831]/15"
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={`font-mono text-[9px] uppercase tracking-[0.08em] ${
                              isActive
                                ? "text-[#00ADB5]"
                                : isRecent
                                  ? "text-[#222831]/35"
                                  : isWeak
                                    ? "text-[#00ADB5]"
                                    : "text-[#222831]/40"
                            }`}
                          >
                            {isActive
                              ? "Now"
                              : isRecent
                                ? "Recent"
                                : isWeak
                                  ? "Weak"
                                  : "Ready"}
                          </span>
                        </div>
                        <p
                          className={`text-xs font-semibold truncate ${
                            isActive
                              ? "text-[#FFFFFF]"
                              : isRecent
                                ? "text-[#222831]/45"
                                : "text-[#222831]"
                          }`}
                        >
                          {skill}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
