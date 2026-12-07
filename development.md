# Development: Let's Connect

Task list for the build. Follows [SPEC.md](SPEC.md). Status: ✅ done · 🔨 in progress · ⬜ to do

## Phase 1: Foundation (this PR)
- ✅ Monorepo: `server/` (Node + TypeScript, SQLite) and `web/` (React + Vite)
- ✅ SQLite schema: members, groups, group_members, uploads, raw_rows
- ✅ HTTP API for the web app (session by name, groups, invites, uploads)
- ✅ MCP server for Claude Code (`.mcp.json`): list members, list groups, group overview
- ✅ Dashboard (user is pre-logged-in, switchable by name):
  - ✅ Create a group
  - ✅ Invite people (invite link + "Preview invite page")
  - ✅ Invite page (mock sign-up): group name + link → 1. your details (name, one-click demo people)
    → 2. add your data (or skip) → 3. join (shows what the group will and won't see) → dashboard
  - ✅ Add your own data (upload LinkedIn CSVs / Google Contacts CSV; file type auto-detected)

Checked: uploads via the API (row counts match the data: Lerato 242 connections / 274 messages, Tom 75
Google contacts; non-CSV files rejected), MCP tools over stdio, create group + invite + join in the browser,
the full invite page flow as Priya, and the upload box via a simulated file drop.
Not yet checked: picking files with the native file dialog (the browser pane can't attach local files).

## Phase 2: Cleaning pipeline (`server/src/pipeline.ts`)
- ✅ Parse uploads into tables: `people` (one per person), `connections` (who knows whom), `contacts` (Google)
- ✅ Normalise URLs, drop duplicates and "LinkedIn Member" rows, clean names (capitals, emojis, Dr./MBA)
- ✅ Merge the same person across members (one record per URL)
- ✅ Attach enrichment (newest `fetched_at` per person). Current job: headline first, then connection
  snapshot. The enrichment job history is not used: its "current" entries are often noise
- ✅ Match Google Contacts by name, company as tie-breaker
- ✅ Runs after every upload; `GET /api/pipeline`, MCP tool `data_quality`; "Clean network" card on the dashboard
- ✅ Counts match the hand analysis: 968 rows → 528 people, 4 duplicates, 4 deleted, 320 shared,
  456 enriched / 72 not, Google 60 matched / 15 not on LinkedIn
- ⬜ Known gap: the report covers everyone who uploaded, not one group (group scoping comes with search)

## Phase 3: Relationships
- ⬜ Signals per member–contact: message count, warm vs cold templates, two-way, recency, Google note
- ⬜ Strength label: strong / medium / weak

## Phase 4: Search (MCP + Claude)
- ⬜ MCP tool `search_network`: returns candidate profiles (allowed fields only)
- ⬜ Claude ranks, explains, and attaches the best route + other routes
- ⬜ Run the 6 example requests and save the outputs

## Phase 5: Privacy + visualise
- ⬜ Privacy block: show/hide per field or contact; MCP never returns messages, notes, emails
- ⬜ Simple network visualiser with filters (company, role, location, member)

## Phase 6: Test (last 10 min)
- ⬜ Run the 6 requests against the expected answers in SPEC.md
- ⬜ Write up decisions and trade-offs

## Later
- Upload the LinkedIn export as a zip
- Real auth instead of name lookup
