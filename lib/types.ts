export const CANONICAL_SKILLS = [
  "Listening",
  "Reading",
  "Grammar",
  "Vocabulary",
  "Writing",
  "Speaking",
] as const;

export type CanonicalSkill = (typeof CANONICAL_SKILLS)[number];

export interface LanguageRecord {
  id: string;
  name: string;
  status: string;
  currentLevel: string;
  targetLevel: string;
}

export interface ResourceRecord {
  id: string;
  name: string;
  languageIds: string[];
  type: string;
  skills: string[];
  level: string;
  status: string;
  link: string | null;
}

export interface DailyTrackingRecord {
  id: string;
  sessionTitle: string;
  date: string | null;
  createdTime: string;
  languageIds: string[];
  resourceIds: string[];
  skills: string[];
  durationMin: number | null;
  completed: boolean;
  notes: string;
}

export interface MockTestRecord {
  id: string;
  testName: string;
  date: string | null;
  createdTime: string;
  languageIds: string[];
  level: string | null;
  score: number | null;
  maxScore: number | null;
  weakAreas: string[];
  notes: string;
}

export interface DailyMission {
  resourceId: string;
  resourceTitle: string;
  resourceType: string;
  resourceLevel: string;
  resourceStatus: string;
  link: string | null;
  targetSkill: string;
  suggestedDurationMin: number;
  sessionTitle: string;
  reason: string;
  isWeakAreaPriority: boolean;
}

export interface LanguageProgress {
  languageId: string;
  languageName: string;
  currentLevel: string;
  targetLevel: string;
  nextLevelUp: string | null;
  progressPercent: number;
}

export interface RecentSessionSummary {
  id: string;
  sessionTitle: string;
  date: string | null;
  skills: string[];
  durationMin: number | null;
}

export interface LatestMockTestSummary {
  testName: string;
  date: string | null;
  score: number | null;
  maxScore: number | null;
  weakAreas: string[];
}

export interface TodayResponse {
  mode: "notion" | "demo";
  date: string;
  progress: LanguageProgress | null;
  mission: DailyMission | null;
  streak: number;
  completedCount: number;
  completedTodayCount: number;
  recentSkills: string[];
  recentSessions: RecentSessionSummary[];
  latestMockTest: LatestMockTestSummary | null;
  emptyReason?: string;
}

export interface CompleteSessionRequest {
  languageId: string;
  resourceId: string;
  resourceTitle: string;
  sessionTitle?: string;
  targetSkill: string;
  durationMin: number;
  notes?: string;
  date?: string;
  demo?: boolean;
}
