import {
  APIErrorCode,
  Client,
  collectPaginatedAPI,
  isFullDatabase,
  isFullPage,
  isNotionClientError,
  type PageObjectResponse,
  type QueryDataSourceFilter,
  type QueryDataSourceSort,
} from "@notionhq/client";
import type {
  DailyTrackingRecord,
  LanguageRecord,
  MockTestRecord,
  ResourceRecord,
} from "./types";

export const REQUIRED_NOTION_ENV_VARS = [
  "NOTION_API_KEY",
  "NOTION_LANGUAGES_DB_ID",
  "NOTION_RESOURCES_DB_ID",
  "NOTION_DAILY_TRACKING_DB_ID",
  "NOTION_MOCK_TESTS_DB_ID",
] as const;

export type NotionEnvVar = (typeof REQUIRED_NOTION_ENV_VARS)[number];

export interface NotionConfig {
  apiKey: string;
  languagesDbId: string;
  resourcesDbId: string;
  dailyTrackingDbId: string;
  mockTestsDbId: string;
}

export class NotionConfigurationError extends Error {
  readonly code = "NOTION_NOT_CONFIGURED";
  readonly missingEnvVars: NotionEnvVar[];

  constructor(missingEnvVars: NotionEnvVar[]) {
    super(
      `Missing required Notion environment variables: ${missingEnvVars.join(", ")}`
    );
    this.name = "NotionConfigurationError";
    this.missingEnvVars = missingEnvVars;
  }
}

export function getMissingNotionEnvVars(): NotionEnvVar[] {
  return REQUIRED_NOTION_ENV_VARS.filter((key) => {
    const value = process.env[key];
    return !value || value.trim().length === 0;
  });
}

export function isNotionConfigured(): boolean {
  return getMissingNotionEnvVars().length === 0;
}

export function getNotionConfig(): NotionConfig {
  const missing = getMissingNotionEnvVars();
  if (missing.length > 0) {
    throw new NotionConfigurationError(missing);
  }

  return {
    apiKey: process.env.NOTION_API_KEY!.trim(),
    languagesDbId: process.env.NOTION_LANGUAGES_DB_ID!.trim(),
    resourcesDbId: process.env.NOTION_RESOURCES_DB_ID!.trim(),
    dailyTrackingDbId: process.env.NOTION_DAILY_TRACKING_DB_ID!.trim(),
    mockTestsDbId: process.env.NOTION_MOCK_TESTS_DB_ID!.trim(),
  };
}

let cachedClient: { apiKey: string; client: Client } | null = null;
const dataSourceIdCache = new Map<string, string>();

export function getNotionClient(): Client {
  const { apiKey } = getNotionConfig();
  if (!cachedClient || cachedClient.apiKey !== apiKey) {
    cachedClient = {
      apiKey,
      client: new Client({ auth: apiKey }),
    };
  }
  return cachedClient.client;
}

/**
 * Resolves a Notion database ID to its primary data_source_id for @notionhq/client v5
 * (Notion API 2025-09-03). Falls back to using the ID directly if a data source ID
 * was supplied in the environment variable.
 */
async function resolveDataSourceId(databaseId: string): Promise<string> {
  const cached = dataSourceIdCache.get(databaseId);
  if (cached) {
    return cached;
  }

  const notion = getNotionClient();
  try {
    const db = await notion.databases.retrieve({ database_id: databaseId });
    if (isFullDatabase(db) && db.data_sources.length > 0) {
      const dsId = db.data_sources[0].id;
      dataSourceIdCache.set(databaseId, dsId);
      return dsId;
    }
  } catch (error) {
    if (
      isNotionClientError(error) &&
      error.code === APIErrorCode.ObjectNotFound
    ) {
      // Allow direct data_source_id values if the user provided one instead of database_id.
      dataSourceIdCache.set(databaseId, databaseId);
      return databaseId;
    }
    throw error;
  }

  dataSourceIdCache.set(databaseId, databaseId);
  return databaseId;
}

async function queryDatabasePages(
  databaseId: string,
  options: {
    filter?: QueryDataSourceFilter;
    sorts?: QueryDataSourceSort[];
    pageSize?: number;
  } = {}
): Promise<PageObjectResponse[]> {
  const notion = getNotionClient();
  const dataSourceId = await resolveDataSourceId(databaseId);

  const results = await collectPaginatedAPI(notion.dataSources.query, {
    data_source_id: dataSourceId,
    filter: options.filter,
    sorts: options.sorts,
    page_size: options.pageSize ?? 100,
    result_type: "page",
  });

  return results.filter(isFullPage);
}

// --- Property extraction helpers ---

type NotionProperty = PageObjectResponse["properties"][string] | undefined;

function extractTitle(prop: NotionProperty): string {
  if (!prop || prop.type !== "title") return "";
  return prop.title.map((t) => t.plain_text).join("").trim();
}

function extractRichText(prop: NotionProperty): string {
  if (!prop || prop.type !== "rich_text") return "";
  return prop.rich_text.map((t) => t.plain_text).join("").trim();
}

function extractSelect(prop: NotionProperty): string {
  if (!prop) return "";
  if (prop.type === "select") {
    return prop.select?.name?.trim() ?? "";
  }
  if (prop.type === "status") {
    return prop.status?.name?.trim() ?? "";
  }
  return "";
}

function extractMultiSelect(prop: NotionProperty): string[] {
  if (!prop || prop.type !== "multi_select") return [];
  return prop.multi_select
    .map((item) => item.name.trim())
    .filter((name) => name.length > 0);
}

function extractRelationIds(prop: NotionProperty): string[] {
  if (!prop || prop.type !== "relation") return [];
  return prop.relation.map((rel) => rel.id);
}

function extractNumber(prop: NotionProperty): number | null {
  if (!prop || prop.type !== "number") return null;
  return typeof prop.number === "number" ? prop.number : null;
}

function extractCheckbox(prop: NotionProperty): boolean {
  if (!prop || prop.type !== "checkbox") return false;
  return Boolean(prop.checkbox);
}

function extractDate(prop: NotionProperty): string | null {
  if (!prop || prop.type !== "date") return null;
  return prop.date?.start ?? null;
}

function extractUrl(prop: NotionProperty): string | null {
  if (!prop || prop.type !== "url") return null;
  return prop.url?.trim() || null;
}

// --- Database parsers ---

function parseLanguagePage(page: PageObjectResponse): LanguageRecord {
  const props = page.properties;
  return {
    id: page.id,
    name: extractTitle(props["Language"]),
    status: extractSelect(props["Status"]),
    currentLevel: extractSelect(props["Current Level"]),
    targetLevel: extractSelect(props["Target Level"]),
  };
}

function parseResourcePage(page: PageObjectResponse): ResourceRecord {
  const props = page.properties;
  return {
    id: page.id,
    name: extractTitle(props["Resource Name"]),
    languageIds: extractRelationIds(props["Language"]),
    type: extractSelect(props["Type"]),
    skills: extractMultiSelect(props["Skill"]),
    level: extractSelect(props["Level"]),
    status: extractSelect(props["Status"]),
    link: extractUrl(props["Link"]),
  };
}

function parseDailyTrackingPage(page: PageObjectResponse): DailyTrackingRecord {
  const props = page.properties;
  return {
    id: page.id,
    sessionTitle: extractTitle(props["Session Title"]),
    date: extractDate(props["Date"]),
    createdTime: page.created_time,
    languageIds: extractRelationIds(props["Language"]),
    resourceIds: extractRelationIds(props["Resource"]),
    skills: extractMultiSelect(props["Skill"]),
    durationMin: extractNumber(props["Duration (min)"]),
    completed: extractCheckbox(props["Completed"]),
    notes: extractRichText(props["Notes"]),
  };
}

function parseMockTestPage(page: PageObjectResponse): MockTestRecord {
  const props = page.properties;
  return {
    id: page.id,
    testName: extractTitle(props["Test Name"]),
    date: extractDate(props["Date"]),
    createdTime: page.created_time,
    languageIds: extractRelationIds(props["Language"]),
    level: extractSelect(props["Level"]) || null,
    score: extractNumber(props["Score"]),
    maxScore: extractNumber(props["Max Score"]),
    weakAreas: extractMultiSelect(props["Weak Areas"]),
    notes: extractRichText(props["Notes"]),
  };
}

// --- Public Notion Queries & Mutations ---

export async function getLanguages(): Promise<LanguageRecord[]> {
  const { languagesDbId } = getNotionConfig();
  const pages = await queryDatabasePages(languagesDbId);
  return pages.map(parseLanguagePage);
}

export async function getActiveLanguage(): Promise<LanguageRecord | null> {
  const { languagesDbId } = getNotionConfig();
  const pages = await queryDatabasePages(languagesDbId, {
    filter: {
      property: "Status",
      select: { equals: "Started" },
    },
  });

  if (pages.length === 0) {
    return null;
  }

  return parseLanguagePage(pages[0]);
}

export async function getResourcesForLanguage(
  languageId: string
): Promise<ResourceRecord[]> {
  const { resourcesDbId } = getNotionConfig();
  const pages = await queryDatabasePages(resourcesDbId, {
    filter: {
      and: [
        {
          property: "Language",
          relation: { contains: languageId },
        },
        {
          property: "Status",
          select: { does_not_equal: "Completed" },
        },
      ],
    },
  });

  return pages.map(parseResourcePage);
}

export async function getDailyTrackingForLanguage(
  languageId: string
): Promise<DailyTrackingRecord[]> {
  const { dailyTrackingDbId } = getNotionConfig();
  const pages = await queryDatabasePages(dailyTrackingDbId, {
    filter: {
      property: "Language",
      relation: { contains: languageId },
    },
    sorts: [
      { property: "Date", direction: "descending" },
      { timestamp: "created_time", direction: "descending" },
    ],
  });

  return pages.map(parseDailyTrackingPage);
}

export async function getMockTestsForLanguage(
  languageId: string
): Promise<MockTestRecord[]> {
  const { mockTestsDbId } = getNotionConfig();
  const pages = await queryDatabasePages(mockTestsDbId, {
    filter: {
      property: "Language",
      relation: { contains: languageId },
    },
    sorts: [
      { property: "Date", direction: "descending" },
      { timestamp: "created_time", direction: "descending" },
    ],
  });

  return pages.map(parseMockTestPage);
}

export interface CreateDailyTrackingInput {
  sessionTitle: string;
  date: string; // YYYY-MM-DD
  languageId: string;
  resourceId: string;
  skills: string[];
  durationMin: number;
  notes?: string;
}

export async function createDailyTrackingEntry(
  input: CreateDailyTrackingInput
): Promise<{ id: string; url: string | null }> {
  const { dailyTrackingDbId } = getNotionConfig();
  const notion = getNotionClient();
  const dataSourceId = await resolveDataSourceId(dailyTrackingDbId);

  const response = await notion.pages.create({
    parent: {
      type: "data_source_id",
      data_source_id: dataSourceId,
    },
    properties: {
      "Session Title": {
        title: [
          {
            type: "text",
            text: { content: input.sessionTitle },
          },
        ],
      },
      Date: {
        date: { start: input.date },
      },
      Language: {
        relation: [{ id: input.languageId }],
      },
      Resource: {
        relation: [{ id: input.resourceId }],
      },
      Skill: {
        multi_select: input.skills
          .map((skill) => skill.trim())
          .filter(Boolean)
          .map((name) => ({ name })),
      },
      "Duration (min)": {
        number: input.durationMin,
      },
      Completed: {
        checkbox: true,
      },
      Notes: {
        rich_text: input.notes?.trim()
          ? [
              {
                type: "text",
                text: { content: input.notes.trim() },
              },
            ]
          : [],
      },
    },
  });

  return {
    id: response.id,
    url: isFullPage(response) ? response.url : null,
  };
}
