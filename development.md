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

## Phase 3: Relationships (`server/src/relationships.ts`)
- ✅ Signals per member–contact: messages, personal vs light wording, both ways, recency, Google note kind
- ✅ Score = 3 × personal + light + 2 if both ways + up to 2 for recency + 10 (close note) / 3 (friendly note).
  Strong ≥ 10 *and* at least one personal message or a close note; medium ≥ 4; otherwise weak
- ✅ Rules, not an LLM (a change from SPEC.md): consistent, explainable, and messages/notes never leave the server
- ✅ Privacy-safe summary per route, e.g. "6 messages, mostly personal, both ways; last Aug 2026; in their
  contacts as a close, personal relationship". No message or note text
- ✅ MCP tool `who_knows(name, group_id?)`: people by name + routes, strongest first, optionally only via one group
- ✅ Eval `server/eval/routes.ts`: 15/15 expected best routes (e.g. Svenja → Tom strong, Yusuf → Priya weak)
- Fixed while checking: Tom → Amara came out strong on 3 "coffee?" messages; light contact now tops out at medium

## Phase 4: Search (MCP + Claude) (`server/src/search.ts`)
- ✅ Claude turns the request into keywords → MCP tool `search_network(keywords, group_id?, as_member?)` returns
  up to 40 candidates (profile text + routes, allowed fields only) → Claude judges every condition, ranks, explains
- ✅ Retrieval over-includes on purpose (headline ×3, about/details/title ×2, company, skills, location);
  traps like "Backed by great angels" are left for Claude to reject (instructions in the tool + `find_people` prompt)
- ✅ Only people someone in the group knows; routes limited to the group; `you: true` when the asker knows them;
  `today` returned for date windows
- ✅ Enrichment job descriptions kept as `details` (two hold key facts: Yusuf's 24-person team, Lukas's 2025 seed)
- ✅ Eval `server/eval/search_recall.ts`: 16/16 expected people retrieved, all in the top 5
- ⚠️ The eval's keywords were written by me knowing the answers. The real test is Claude choosing keywords itself
- ✅ Ran the 6 example requests; outputs in [OUTPUTS.md](OUTPUTS.md). All 16 expected people found, all traps excluded,
  plus one valid answer the manual analysis missed (Ole Thomsen, Ostrom, €6m seed 2025)
- ⬜ Re-run in a fresh Claude Code session where Claude picks its own keywords

## Phase 5: Privacy + visualise
- ⬜ Privacy block: show/hide per field or contact; MCP never returns messages, notes, emails
- ⬜ Simple network visualiser with filters (company, role, location, member)

## Phase 6: Test (last 10 min)
- ✅ Run the 6 requests against the expected answers in SPEC.md (see OUTPUTS.md)
- ⬜ Write up decisions and trade-offs

## Later
- Upload the LinkedIn export as a zip
- Real auth instead of name lookup
