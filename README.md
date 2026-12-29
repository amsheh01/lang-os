# Lang-OS

A minimalist, zero-planning daily language study operating system built with **Next.js (App Router, TypeScript, Tailwind CSS)** and **Notion**.

## Architecture

- **[`lib/notion.ts`](lib/notion.ts)** — Typed Notion integration (`@notionhq/client` v5) connecting to your four Notion databases and logging completed study sessions.
- **[`lib/scheduler.ts`](lib/scheduler.ts)** — Deterministic automated decision engine that selects today's single study mission:
  1. Finds the active language (`Status = "Started"`).
  2. Checks the latest **Mock Tests** entry for `Weak Areas` to prioritize weak skills.
  3. Checks the last 3 completed **Daily Tracking** entries to rotate across `Listening`, `Reading`, `Grammar`, `Vocabulary`, `Writing`, and `Speaking` without back-to-back repetition.
  4. Filters **Resources** for the active language at `Current Level` (or one level up) where `Status != "Completed"`.
  5. Returns one clear mission with resource title, clickable link, target skill, suggested duration, and decision rationale.
- **[`app/api/today/route.ts`](app/api/today/route.ts)** — `GET /api/today` returning the selected daily mission, active language progress (`Current Level → Target Level`), streak, and completed count.
- **[`app/api/complete/route.ts`](app/api/complete/route.ts)** — `POST /api/complete` creating a checked-off row in **Daily Tracking**.
- **[`app/page.tsx`](app/page.tsx)** & **[`components/MissionBoard.tsx`](components/MissionBoard.tsx)** — High-contrast minimalist UI using Charcoal Grey (`#222831`), Pure White (`#FFFFFF`), Electric Teal (`#00ADB5`), and Soft Light Grey (`#EEEEEE`).

## Notion Database Schemas

Create four Notion databases and share each with your Notion internal integration:

| Database | Required Properties |
| --- | --- |
| **Languages** | `Language` (Title), `Status` (Select: `Started`, `Not Started`), `Current Level` (Select), `Target Level` (Select) |
| **Resources** | `Resource Name` (Title), `Language` (Relation), `Type` (Select), `Skill` (Multi-select), `Level` (Select), `Status` (Select: `Not Started`, `In Progress`, `Completed`), `Link` (URL) |
| **Daily Tracking** | `Session Title` (Title), `Date` (Date), `Language` (Relation), `Resource` (Relation), `Skill` (Multi-select), `Duration (min)` (Number), `Completed` (Checkbox), `Notes` (Text) |
| **Mock Tests** | `Test Name` (Title), `Date` (Date), `Language` (Relation), `Level` (Select), `Score` (Number), `Max Score` (Number), `Weak Areas` (Multi-select), `Notes` (Text) |

## Getting Started

1. Copy `.env.example` to `.env.local` and fill in your Notion credentials:

```bash
cp .env.example .env.local
```

```env
NOTION_API_KEY=secret_...
NOTION_LANGUAGES_DB_ID=...
NOTION_RESOURCES_DB_ID=...
NOTION_DAILY_TRACKING_DB_ID=...
NOTION_MOCK_TESTS_DB_ID=...
```

2. Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. If Notion credentials are not configured yet, the UI displays a setup checklist and includes an optional **Preview Interactive Demo** mode to test the automated rotation workflow locally.
