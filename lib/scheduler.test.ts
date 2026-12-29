import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateStreak,
  getNextLevelUp,
  selectDailyMission,
} from "./scheduler";
import type {
  DailyTrackingRecord,
  LanguageRecord,
  MockTestRecord,
  ResourceRecord,
} from "./types";

const ACTIVE_LANG: LanguageRecord = {
  id: "lang-1",
  name: "Japanese",
  status: "Started",
  currentLevel: "N4",
  targetLevel: "N2",
};

const SAMPLE_RESOURCES: ResourceRecord[] = [
  {
    id: "res-listen",
    name: "N4 Listening Drill",
    languageIds: ["lang-1"],
    type: "Podcast",
    skills: ["Listening"],
    level: "N4",
    status: "In Progress",
    link: "https://example.com/listen",
  },
  {
    id: "res-read",
    name: "NHK Easy News",
    languageIds: ["lang-1"],
    type: "Article",
    skills: ["Reading"],
    level: "N4",
    status: "Not Started",
    link: "https://example.com/read",
  },
  {
    id: "res-grammar",
    name: "Tobira N3 Bridge Grammar",
    languageIds: ["lang-1"],
    type: "Textbook",
    skills: ["Grammar"],
    level: "N3", // one level up from N4
    status: "In Progress",
    link: "https://example.com/grammar",
  },
  {
    id: "res-vocab",
    name: "Core 2k Anki",
    languageIds: ["lang-1"],
    type: "Flashcards",
    skills: ["Vocabulary"],
    level: "N4",
    status: "In Progress",
    link: "https://example.com/vocab",
  },
  {
    id: "res-write",
    name: "Journal Prompts N4",
    languageIds: ["lang-1"],
    type: "Workbook",
    skills: ["Writing"],
    level: "N4",
    status: "Not Started",
    link: "https://example.com/write",
  },
  {
    id: "res-speak",
    name: "Shadowing Japanese N4",
    languageIds: ["lang-1"],
    type: "Audio",
    skills: ["Speaking"],
    level: "N4",
    status: "Not Started",
    link: "https://example.com/speak",
  },
  {
    id: "res-too-hard",
    name: "N1 Literature Anthology",
    languageIds: ["lang-1"],
    type: "Book",
    skills: ["Reading"],
    level: "N1",
    status: "Not Started",
    link: "https://example.com/n1",
  },
  {
    id: "res-done",
    name: "Genki II Completed",
    languageIds: ["lang-1"],
    type: "Textbook",
    skills: ["Grammar"],
    level: "N4",
    status: "Completed",
    link: "https://example.com/genki",
  },
];

test("getNextLevelUp handles CEFR, JLPT, and HSK ladders", () => {
  assert.equal(getNextLevelUp("A2"), "B1");
  assert.equal(getNextLevelUp("N4"), "N3");
  assert.equal(getNextLevelUp("HSK 2"), "HSK 3");
  assert.equal(getNextLevelUp("C2"), null);
});

test("prioritizes latest Mock Test weak areas and avoids back-to-back repeats", () => {
  const mockTests: MockTestRecord[] = [
    {
      id: "mock-old",
      testName: "Mock #1",
      date: "2026-12-01",
      createdTime: "2026-12-01T10:00:00.000Z",
      languageIds: ["lang-1"],
      level: "N4",
      score: 60,
      maxScore: 100,
      weakAreas: ["Writing"],
      notes: "",
    },
    {
      id: "mock-latest",
      testName: "Mock #2",
      date: "2026-12-25",
      createdTime: "2026-12-25T10:00:00.000Z",
      languageIds: ["lang-1"],
      level: "N4",
      score: 72,
      maxScore: 100,
      weakAreas: ["Listening", "Speaking"],
      notes: "",
    },
  ];

  // Yesterday was Listening (a weak area), so today must NOT repeat Listening and should pick Speaking
  const dailyTracking: DailyTrackingRecord[] = [
    {
      id: "t-1",
      sessionTitle: "Listening: N4 Listening Drill",
      date: "2026-12-28",
      createdTime: "2026-12-28T18:00:00.000Z",
      languageIds: ["lang-1"],
      resourceIds: ["res-listen"],
      skills: ["Listening"],
      durationMin: 25,
      completed: true,
      notes: "",
    },
  ];

  const result = selectDailyMission({
    activeLanguage: ACTIVE_LANG,
    resources: SAMPLE_RESOURCES,
    dailyTracking,
    mockTests,
    todayIso: "2026-12-29",
  });

  assert.ok(result.mission);
  assert.equal(result.mission.targetSkill, "Speaking");
  assert.equal(result.mission.isWeakAreaPriority, true);
  assert.equal(result.streak, 1);
  assert.equal(result.completedCount, 1);
});

test("excludes completed and out-of-level resources while allowing one level up", () => {
  const result = selectDailyMission({
    activeLanguage: ACTIVE_LANG,
    resources: [
      SAMPLE_RESOURCES[2], // N3 Grammar (one level up -> allowed)
      SAMPLE_RESOURCES[6], // N1 Reading (too hard -> excluded)
      SAMPLE_RESOURCES[7], // N4 Completed -> excluded
    ],
    dailyTracking: [],
    mockTests: [],
    todayIso: "2026-12-29",
  });

  assert.ok(result.mission);
  assert.equal(result.mission.resourceId, "res-grammar");
  assert.equal(result.mission.targetSkill, "Grammar");
});

test("rotates cleanly through skills across 6 consecutive completions without back-to-back repeats", () => {
  const tracking: DailyTrackingRecord[] = [];
  const pickedSkills: string[] = [];

  for (let i = 0; i < 6; i++) {
    const plan = selectDailyMission({
      activeLanguage: ACTIVE_LANG,
      resources: SAMPLE_RESOURCES,
      dailyTracking: tracking,
      mockTests: [],
      todayIso: "2026-12-29",
    });

    assert.ok(plan.mission);
    pickedSkills.push(plan.mission.targetSkill);

    tracking.unshift({
      id: `session-${i}`,
      sessionTitle: plan.mission.sessionTitle,
      date: "2026-12-29",
      createdTime: `2026-12-29T10:0${i}:00.000Z`,
      languageIds: ["lang-1"],
      resourceIds: [plan.mission.resourceId],
      skills: [plan.mission.targetSkill],
      durationMin: plan.mission.suggestedDurationMin,
      completed: true,
      notes: "",
    });
  }

  // All 6 canonical skills should be visited once without any repetition
  assert.equal(new Set(pickedSkills).size, 6);
  for (let i = 1; i < pickedSkills.length; i++) {
    assert.notEqual(pickedSkills[i], pickedSkills[i - 1]);
  }
});

test("calculateStreak counts consecutive days ending today or yesterday", () => {
  const makeEntry = (day: string): DailyTrackingRecord => ({
    id: day,
    sessionTitle: "Session",
    date: day,
    createdTime: `${day}T12:00:00.000Z`,
    languageIds: ["lang-1"],
    resourceIds: ["res-1"],
    skills: ["Reading"],
    durationMin: 20,
    completed: true,
    notes: "",
  });

  // Streak alive through yesterday
  assert.equal(
    calculateStreak(
      [makeEntry("2026-12-28"), makeEntry("2026-12-27"), makeEntry("2026-12-26")],
      "2026-12-29"
    ),
    3
  );

  // Gap breaks streak
  assert.equal(
    calculateStreak(
      [makeEntry("2026-12-26"), makeEntry("2026-12-25")],
      "2026-12-29"
    ),
    0
  );
});
