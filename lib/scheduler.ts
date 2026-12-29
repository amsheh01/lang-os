import {
  getActiveLanguage,
  getDailyTrackingForLanguage,
  getMockTestsForLanguage,
  getResourcesForLanguage,
} from "./notion";
import {
  CANONICAL_SKILLS,
  type DailyMission,
  type DailyTrackingRecord,
  type LanguageProgress,
  type LanguageRecord,
  type LatestMockTestSummary,
  type MockTestRecord,
  type RecentSessionSummary,
  type ResourceRecord,
  type TodayResponse,
} from "./types";

const LEVEL_LADDERS: readonly (readonly string[])[] = [
  ["A0", "A1", "A2", "B1", "B2", "C1", "C2"],
  ["N5", "N4", "N3", "N2", "N1"],
  ["HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5", "HSK 6"],
  ["TOPIK 1", "TOPIK 2", "TOPIK 3", "TOPIK 4", "TOPIK 5", "TOPIK 6"],
  [
    "Beginner",
    "Elementary",
    "Intermediate",
    "Upper-Intermediate",
    "Advanced",
    "Proficient",
    "Fluent",
  ],
  ["Level 1", "Level 2", "Level 3", "Level 4", "Level 5", "Level 6"],
];

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

export function normalizeSkill(skill: string): string {
  const cleaned = skill.trim();
  if (!cleaned) return "";

  const token = cleaned.toLowerCase();
  const aliasMap: Record<string, string> = {
    listening: "Listening",
    listen: "Listening",
    audio: "Listening",
    reading: "Reading",
    read: "Reading",
    grammar: "Grammar",
    vocabulary: "Vocabulary",
    vocab: "Vocabulary",
    kanji: "Vocabulary",
    writing: "Writing",
    write: "Writing",
    speaking: "Speaking",
    speak: "Speaking",
    pronunciation: "Speaking",
    conversation: "Speaking",
  };

  return aliasMap[token] ?? cleaned;
}

function findLevelPosition(
  level: string
): { ladder: readonly string[]; index: number } | null {
  const target = normalizeToken(level);
  if (!target) return null;

  for (const ladder of LEVEL_LADDERS) {
    const idx = ladder.findIndex((entry) => normalizeToken(entry) === target);
    if (idx !== -1) {
      return { ladder, index: idx };
    }
  }
  return null;
}

export function getNextLevelUp(currentLevel: string): string | null {
  const pos = findLevelPosition(currentLevel);
  if (!pos) return null;
  if (pos.index + 1 < pos.ladder.length) {
    return pos.ladder[pos.index + 1];
  }
  return null;
}

export function computeLevelProgress(
  currentLevel: string,
  targetLevel: string
): number {
  if (!currentLevel || !targetLevel) return 0;
  if (normalizeToken(currentLevel) === normalizeToken(targetLevel)) return 100;

  const currentPos = findLevelPosition(currentLevel);
  const targetPos = findLevelPosition(targetLevel);

  if (
    currentPos &&
    targetPos &&
    currentPos.ladder === targetPos.ladder &&
    targetPos.index > 0
  ) {
    if (currentPos.index >= targetPos.index) return 100;
    return Math.max(
      8,
      Math.min(95, Math.round((currentPos.index / targetPos.index) * 100))
    );
  }

  return 35;
}

export function getTodayIsoDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function extractIsoDay(dateValue: string | null): string | null {
  if (!dateValue) return null;
  const match = dateValue.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return utc.toISOString().slice(0, 10);
}

export function calculateStreak(
  completedSessions: DailyTrackingRecord[],
  todayIso: string
): number {
  const uniqueDays = new Set<string>();
  for (const session of completedSessions) {
    if (!session.completed) continue;
    const day = extractIsoDay(session.date);
    if (day) {
      uniqueDays.add(day);
    }
  }

  if (uniqueDays.size === 0) return 0;

  let cursor = uniqueDays.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
  if (!uniqueDays.has(cursor)) {
    return 0;
  }

  let streak = 0;
  while (uniqueDays.has(cursor)) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }

  return streak;
}

function sortByDateDesc<T extends { date: string | null; createdTime: string }>(
  records: T[]
): T[] {
  return [...records].sort((a, b) => {
    const dayA = extractIsoDay(a.date) ?? "";
    const dayB = extractIsoDay(b.date) ?? "";
    if (dayA !== dayB) {
      return dayB.localeCompare(dayA);
    }
    return b.createdTime.localeCompare(a.createdTime);
  });
}

export function suggestDurationMinutes(
  targetSkill: string,
  resourceType: string
): number {
  const typeToken = resourceType.trim().toLowerCase();

  if (
    typeToken.includes("mock") ||
    typeToken.includes("exam") ||
    typeToken.includes("test")
  ) {
    return 45;
  }
  if (
    typeToken.includes("flashcard") ||
    typeToken.includes("anki") ||
    typeToken.includes("srs") ||
    typeToken.includes("app")
  ) {
    return 20;
  }
  if (
    typeToken.includes("podcast") ||
    typeToken.includes("video") ||
    typeToken.includes("youtube") ||
    typeToken.includes("audio")
  ) {
    return 25;
  }
  if (
    typeToken.includes("textbook") ||
    typeToken.includes("course") ||
    typeToken.includes("book")
  ) {
    return 30;
  }

  const skillDefaults: Record<string, number> = {
    Listening: 25,
    Reading: 30,
    Grammar: 25,
    Vocabulary: 20,
    Writing: 30,
    Speaking: 25,
  };

  return skillDefaults[targetSkill] ?? 25;
}

export interface SchedulerInput {
  activeLanguage: LanguageRecord | null;
  resources: ResourceRecord[];
  dailyTracking: DailyTrackingRecord[];
  mockTests: MockTestRecord[];
  todayIso?: string;
  mode?: "notion" | "demo";
}

/**
 * Pure deterministic decision engine that picks today's single study session
 * with zero manual planning.
 */
export function selectDailyMission(input: SchedulerInput): TodayResponse {
  const todayIso = input.todayIso ?? getTodayIsoDate();
  const mode = input.mode ?? "notion";

  if (!input.activeLanguage) {
    return {
      mode,
      date: todayIso,
      progress: null,
      mission: null,
      streak: 0,
      completedCount: 0,
      completedTodayCount: 0,
      recentSkills: [],
      recentSessions: [],
      latestMockTest: null,
      emptyReason:
        'No active language found. Set a row in your Notion Languages database to Status = "Started".',
    };
  }

  const lang = input.activeLanguage;
  const nextLevelUp = getNextLevelUp(lang.currentLevel);

  const progress: LanguageProgress = {
    languageId: lang.id,
    languageName: lang.name || "Active Language",
    currentLevel: lang.currentLevel || "Unspecified",
    targetLevel: lang.targetLevel || "Unspecified",
    nextLevelUp,
    progressPercent: computeLevelProgress(lang.currentLevel, lang.targetLevel),
  };

  // 1. Analyze Daily Tracking (completed entries for active language, newest first)
  const completedTracking = sortByDateDesc(
    input.dailyTracking.filter(
      (entry) =>
        entry.completed &&
        (entry.languageIds.length === 0 || entry.languageIds.includes(lang.id))
    )
  );

  const completedCount = completedTracking.length;
  const completedTodayCount = completedTracking.filter(
    (entry) => extractIsoDay(entry.date) === todayIso
  ).length;
  const streak = calculateStreak(completedTracking, todayIso);

  const last3Entries = completedTracking.slice(0, 3);
  const recentSessions: RecentSessionSummary[] = last3Entries.map((entry) => ({
    id: entry.id,
    sessionTitle: entry.sessionTitle,
    date: extractIsoDay(entry.date),
    skills: entry.skills.map(normalizeSkill).filter(Boolean),
    durationMin: entry.durationMin,
  }));

  const lastSession = last3Entries[0] ?? null;
  const lastSessionSkills = new Set(
    (lastSession?.skills ?? []).map(normalizeSkill).filter(Boolean)
  );
  const lastSessionResourceId = lastSession?.resourceIds[0] ?? null;

  // Track earliest recency index (0 = most recent, 1 = 2nd most recent, 2 = 3rd most recent)
  const skillRecency = new Map<string, number>();
  const recentSkillsOrdered: string[] = [];
  last3Entries.forEach((entry, idx) => {
    for (const rawSkill of entry.skills) {
      const skill = normalizeSkill(rawSkill);
      if (!skill) continue;
      if (!skillRecency.has(skill)) {
        skillRecency.set(skill, idx);
        recentSkillsOrdered.push(skill);
      }
    }
  });

  // 2. Analyze latest Mock Test for Weak Areas
  const languageMockTests = sortByDateDesc(
    input.mockTests.filter(
      (test) =>
        test.languageIds.length === 0 || test.languageIds.includes(lang.id)
    )
  );
  const latestTest = languageMockTests[0] ?? null;
  const weakAreas = (latestTest?.weakAreas ?? [])
    .map(normalizeSkill)
    .filter(Boolean);
  const weakAreaSet = new Set(weakAreas);

  const latestMockTest: LatestMockTestSummary | null = latestTest
    ? {
        testName: latestTest.testName,
        date: extractIsoDay(latestTest.date),
        score: latestTest.score,
        maxScore: latestTest.maxScore,
        weakAreas,
      }
    : null;

  // 3. Filter eligible Resources:
  //    - belongs to active language
  //    - Status != "Completed"
  //    - Level matches Current Level or one level up
  const allowedLevelTokens = new Set<string>();
  if (lang.currentLevel) {
    allowedLevelTokens.add(normalizeToken(lang.currentLevel));
  }
  if (nextLevelUp) {
    allowedLevelTokens.add(normalizeToken(nextLevelUp));
  }

  const eligibleResources = input.resources.filter((resource) => {
    const matchesLanguage =
      resource.languageIds.length === 0 ||
      resource.languageIds.includes(lang.id);
    if (!matchesLanguage) return false;

    if (normalizeToken(resource.status) === "completed") return false;

    if (allowedLevelTokens.size > 0 && resource.level) {
      if (!allowedLevelTokens.has(normalizeToken(resource.level))) {
        return false;
      }
    }

    return true;
  });

  if (eligibleResources.length === 0) {
    const levelLabel = nextLevelUp
      ? `${lang.currentLevel} or ${nextLevelUp}`
      : lang.currentLevel || "your current level";
    return {
      mode,
      date: todayIso,
      progress,
      mission: null,
      streak,
      completedCount,
      completedTodayCount,
      recentSkills: recentSkillsOrdered,
      recentSessions,
      latestMockTest,
      emptyReason: `No unfinished resources found for ${lang.name} at level ${levelLabel}. Add a resource with Status "Not Started" or "In Progress".`,
    };
  }

  // 4. Map eligible resources to skills
  const resourcesBySkill = new Map<string, ResourceRecord[]>();
  const extraSkills: string[] = [];

  for (const resource of eligibleResources) {
    const normalizedSkills = resource.skills.map(normalizeSkill).filter(Boolean);
    const effectiveSkills =
      normalizedSkills.length > 0 ? normalizedSkills : ["Reading"];

    for (const skill of effectiveSkills) {
      const existing = resourcesBySkill.get(skill);
      if (existing) {
        existing.push(resource);
      } else {
        resourcesBySkill.set(skill, [resource]);
        if (
          !(CANONICAL_SKILLS as readonly string[]).includes(skill) &&
          !extraSkills.includes(skill)
        ) {
          extraSkills.push(skill);
        }
      }
    }
  }

  const candidateSkills = [
    ...CANONICAL_SKILLS.filter((skill) => resourcesBySkill.has(skill)),
    ...extraSkills,
  ];

  // Determine canonical rotation anchor from the most recent canonical skill practiced
  let rotationAnchorIdx = -1;
  for (const skill of recentSkillsOrdered) {
    const idx = (CANONICAL_SKILLS as readonly string[]).indexOf(skill);
    if (idx !== -1) {
      rotationAnchorIdx = idx;
      break;
    }
  }

  function rotationDistance(skill: string): number {
    const idx = (CANONICAL_SKILLS as readonly string[]).indexOf(skill);
    if (idx === -1) return 100;
    if (rotationAnchorIdx === -1) return idx;
    const diff =
      (idx - rotationAnchorIdx + CANONICAL_SKILLS.length) %
      CANONICAL_SKILLS.length;
    return diff === 0 ? CANONICAL_SKILLS.length : diff;
  }

  // Score each candidate skill:
  //   Tier 1: Weak area, NOT in last 3 sessions
  //   Tier 2: Weak area, NOT back-to-back (appeared 2-3 sessions ago)
  //   Tier 3: Regular skill, NOT in last 3 sessions (rotates cleanly through all 6)
  //   Tier 4: Regular skill, NOT back-to-back (appeared 2-3 sessions ago)
  //   Tier 5: Back-to-back fallback (only when no other skill has resources)
  const rankedSkills = [...candidateSkills].sort((a, b) => {
    const tierOf = (skill: string): number => {
      const isBackToBack = lastSessionSkills.has(skill);
      const recency = skillRecency.get(skill);
      const isWeak = weakAreaSet.has(skill);

      if (isBackToBack) return 5;
      if (isWeak && recency === undefined) return 1;
      if (isWeak && recency !== undefined) return 2;
      if (!isWeak && recency === undefined) return 3;
      return 4;
    };

    const tierDiff = tierOf(a) - tierOf(b);
    if (tierDiff !== 0) return tierDiff;

    // Prefer skills practiced longer ago (higher recency index = older)
    const recencyA = skillRecency.get(a) ?? 99;
    const recencyB = skillRecency.get(b) ?? 99;
    if (recencyA !== recencyB) return recencyB - recencyA;

    // Tie-break by canonical rotation order after the most recently practiced skill
    return rotationDistance(a) - rotationDistance(b);
  });

  const targetSkill = rankedSkills[0];
  const isWeakAreaPriority = weakAreaSet.has(targetSkill);

  // 5. Pick the single best resource for targetSkill
  const currentLevelToken = normalizeToken(lang.currentLevel);
  const matchingResources = resourcesBySkill.get(targetSkill) ?? eligibleResources;

  const rankedResources = [...matchingResources].sort((a, b) => {
    // Avoid repeating the exact same resource from the immediate last session
    const aWasLast = a.id === lastSessionResourceId ? 1 : 0;
    const bWasLast = b.id === lastSessionResourceId ? 1 : 0;
    if (aWasLast !== bWasLast) return aWasLast - bWasLast;

    // Prefer resources matching Current Level over one-level-up stretch material
    const aExactLevel =
      currentLevelToken && normalizeToken(a.level) === currentLevelToken
        ? 0
        : 1;
    const bExactLevel =
      currentLevelToken && normalizeToken(b.level) === currentLevelToken
        ? 0
        : 1;
    if (aExactLevel !== bExactLevel) return aExactLevel - bExactLevel;

    // Prefer "In Progress" for momentum over "Not Started"
    const aInProgress = normalizeToken(a.status) === "inprogress" ? 0 : 1;
    const bInProgress = normalizeToken(b.status) === "inprogress" ? 0 : 1;
    if (aInProgress !== bInProgress) return aInProgress - bInProgress;

    // Prefer resources with a clickable link available
    const aHasLink = a.link ? 0 : 1;
    const bHasLink = b.link ? 0 : 1;
    if (aHasLink !== bHasLink) return aHasLink - bHasLink;

    return a.name.localeCompare(b.name);
  });

  const chosenResource = rankedResources[0];
  const suggestedDurationMin = suggestDurationMinutes(
    targetSkill,
    chosenResource.type
  );

  // 6. Build transparent single-line decision rationale
  const lastSkillLabel = Array.from(lastSessionSkills)[0];
  let reason: string;
  if (isWeakAreaPriority && latestTest) {
    reason = lastSkillLabel && lastSkillLabel !== targetSkill
      ? `Prioritized ${targetSkill} from weak areas in ${latestTest.testName}, rotating off ${lastSkillLabel}.`
      : `Prioritized ${targetSkill} based on weak areas from ${latestTest.testName}.`;
  } else if (recentSkillsOrdered.length > 0) {
    const avoided = recentSkillsOrdered.slice(0, 3).join(", ");
    reason = `Rotated to ${targetSkill} to keep skills balanced (recent: ${avoided}).`;
  } else {
    reason = `Starting your ${lang.name} rotation with ${targetSkill} at ${chosenResource.level || lang.currentLevel}.`;
  }

  const mission: DailyMission = {
    resourceId: chosenResource.id,
    resourceTitle: chosenResource.name,
    resourceType: chosenResource.type || "Study Material",
    resourceLevel: chosenResource.level || lang.currentLevel,
    resourceStatus: chosenResource.status || "Not Started",
    link: chosenResource.link,
    targetSkill,
    suggestedDurationMin,
    sessionTitle: `${targetSkill}: ${chosenResource.name}`,
    reason,
    isWeakAreaPriority,
  };

  return {
    mode,
    date: todayIso,
    progress,
    mission,
    streak,
    completedCount,
    completedTodayCount,
    recentSkills: recentSkillsOrdered,
    recentSessions,
    latestMockTest,
  };
}

/**
 * Orchestrates live Notion reads and runs the automated decision engine.
 */
export async function getTodayStudyPlan(
  todayIso: string = getTodayIsoDate()
): Promise<TodayResponse> {
  const activeLanguage = await getActiveLanguage();

  if (!activeLanguage) {
    return selectDailyMission({
      activeLanguage: null,
      resources: [],
      dailyTracking: [],
      mockTests: [],
      todayIso,
      mode: "notion",
    });
  }

  const [resources, dailyTracking, mockTests] = await Promise.all([
    getResourcesForLanguage(activeLanguage.id),
    getDailyTrackingForLanguage(activeLanguage.id),
    getMockTestsForLanguage(activeLanguage.id),
  ]);

  return selectDailyMission({
    activeLanguage,
    resources,
    dailyTracking,
    mockTests,
    todayIso,
    mode: "notion",
  });
}
