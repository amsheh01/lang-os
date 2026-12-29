import { getTodayIsoDate, selectDailyMission } from "./scheduler";
import type {
  DailyTrackingRecord,
  LanguageRecord,
  MockTestRecord,
  ResourceRecord,
  TodayResponse,
} from "./types";

function offsetDateIso(daysAgo: number): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() - daysAgo);
  return now.toISOString().slice(0, 10);
}

const DEMO_LANGUAGE: LanguageRecord = {
  id: "demo-lang-de",
  name: "German",
  status: "Started",
  currentLevel: "B1",
  targetLevel: "C1",
};

const DEMO_RESOURCES: ResourceRecord[] = [
  {
    id: "demo-res-listening-1",
    name: "Easy German Podcast — Alltag in Berlin",
    languageIds: ["demo-lang-de"],
    type: "Podcast",
    skills: ["Listening"],
    level: "B1",
    status: "In Progress",
    link: "https://www.easygerman.org/podcast",
  },
  {
    id: "demo-res-speaking-1",
    name: "Goethe B1 Sprechen — Shadowing Dialogues",
    languageIds: ["demo-lang-de"],
    type: "Audio Drill",
    skills: ["Speaking"],
    level: "B1",
    status: "Not Started",
    link: "https://www.goethe.de/en/spr/kup/prf/prf/gb1/ueb.html",
  },
  {
    id: "demo-res-reading-1",
    name: "Deutsche Welle Top-Thema mit Vokabeln",
    languageIds: ["demo-lang-de"],
    type: "Article",
    skills: ["Reading", "Vocabulary"],
    level: "B1",
    status: "In Progress",
    link: "https://learngerman.dw.com/de/top-thema/s-55861562",
  },
  {
    id: "demo-res-grammar-1",
    name: "Grammatik Aktiv B1+ — Nebensätze & Konjunktiv II",
    languageIds: ["demo-lang-de"],
    type: "Textbook",
    skills: ["Grammar"],
    level: "B2",
    status: "In Progress",
    link: "https://www.cornelsen.de/empfehlungen/grammatik-aktiv",
  },
  {
    id: "demo-res-writing-1",
    name: "Goethe B1 Schreiben — Opinion Essay Prompt #7",
    languageIds: ["demo-lang-de"],
    type: "Workbook",
    skills: ["Writing"],
    level: "B1",
    status: "Not Started",
    link: "https://www.goethe.de/en/spr/kup/prf/prf/gb1/ueb.html",
  },
  {
    id: "demo-res-vocab-1",
    name: "Anki Deck — Goethe B1/B2 Core 2000",
    languageIds: ["demo-lang-de"],
    type: "Flashcards",
    skills: ["Vocabulary"],
    level: "B1",
    status: "In Progress",
    link: "https://apps.ankiweb.net/",
  },
  {
    id: "demo-res-completed",
    name: "Nicos Weg A2 Complete Review",
    languageIds: ["demo-lang-de"],
    type: "Course",
    skills: ["Listening", "Grammar"],
    level: "A2",
    status: "Completed",
    link: "https://learngerman.dw.com/",
  },
];

const DEMO_MOCK_TESTS: MockTestRecord[] = [
  {
    id: "demo-mock-1",
    testName: "Goethe-Zertifikat B1 Mock #3",
    date: offsetDateIso(4),
    createdTime: `${offsetDateIso(4)}T10:00:00.000Z`,
    languageIds: ["demo-lang-de"],
    level: "B1",
    score: 74,
    maxScore: 100,
    weakAreas: ["Listening", "Speaking"],
    notes: "Fast spoken dialogue in Teil 3; need smoother connector phrases.",
  },
];

function buildInitialTracking(): DailyTrackingRecord[] {
  return [
    {
      id: "demo-track-5",
      sessionTitle: "Grammar: Grammatik Aktiv B1+ — Passiv",
      date: offsetDateIso(1),
      createdTime: `${offsetDateIso(1)}T18:30:00.000Z`,
      languageIds: ["demo-lang-de"],
      resourceIds: ["demo-res-grammar-1"],
      skills: ["Grammar"],
      durationMin: 30,
      completed: true,
      notes: "Completed exercises 1-4.",
    },
    {
      id: "demo-track-4",
      sessionTitle: "Reading: Deutsche Welle Top-Thema",
      date: offsetDateIso(2),
      createdTime: `${offsetDateIso(2)}T17:15:00.000Z`,
      languageIds: ["demo-lang-de"],
      resourceIds: ["demo-res-reading-1"],
      skills: ["Reading"],
      durationMin: 25,
      completed: true,
      notes: "",
    },
    {
      id: "demo-track-3",
      sessionTitle: "Vocabulary: Anki Deck — Goethe B1/B2 Core 2000",
      date: offsetDateIso(3),
      createdTime: `${offsetDateIso(3)}T09:00:00.000Z`,
      languageIds: ["demo-lang-de"],
      resourceIds: ["demo-res-vocab-1"],
      skills: ["Vocabulary"],
      durationMin: 20,
      completed: true,
      notes: "",
    },
    {
      id: "demo-track-2",
      sessionTitle: "Writing: Opinion Paragraph Practice",
      date: offsetDateIso(4),
      createdTime: `${offsetDateIso(4)}T20:10:00.000Z`,
      languageIds: ["demo-lang-de"],
      resourceIds: ["demo-res-writing-1"],
      skills: ["Writing"],
      durationMin: 30,
      completed: true,
      notes: "",
    },
    {
      id: "demo-track-1",
      sessionTitle: "Listening: Easy German Podcast Ep. 340",
      date: offsetDateIso(5),
      createdTime: `${offsetDateIso(5)}T19:00:00.000Z`,
      languageIds: ["demo-lang-de"],
      resourceIds: ["demo-res-listening-1"],
      skills: ["Listening"],
      durationMin: 25,
      completed: true,
      notes: "",
    },
  ];
}

// Keep in-memory state across dev hot-reloads
const globalForDemo = globalThis as unknown as {
  __langOsDemoTracking?: DailyTrackingRecord[];
};

function getDemoTracking(): DailyTrackingRecord[] {
  if (!globalForDemo.__langOsDemoTracking) {
    globalForDemo.__langOsDemoTracking = buildInitialTracking();
  }
  return globalForDemo.__langOsDemoTracking;
}

export function getDemoTodayPlan(): TodayResponse {
  return selectDailyMission({
    activeLanguage: DEMO_LANGUAGE,
    resources: DEMO_RESOURCES,
    dailyTracking: getDemoTracking(),
    mockTests: DEMO_MOCK_TESTS,
    todayIso: getTodayIsoDate(),
    mode: "demo",
  });
}

export function addDemoCompletedSession(input: {
  sessionTitle: string;
  date: string;
  languageId: string;
  resourceId: string;
  skills: string[];
  durationMin: number;
  notes?: string;
}): { id: string } {
  const id = `demo-track-${Date.now()}`;
  const tracking = getDemoTracking();
  tracking.unshift({
    id,
    sessionTitle: input.sessionTitle,
    date: input.date,
    createdTime: new Date().toISOString(),
    languageIds: [input.languageId],
    resourceIds: [input.resourceId],
    skills: input.skills,
    durationMin: input.durationMin,
    completed: true,
    notes: input.notes ?? "",
  });
  return { id };
}

export function resetDemoStore(): void {
  globalForDemo.__langOsDemoTracking = buildInitialTracking();
}
