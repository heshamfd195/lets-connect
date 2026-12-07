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

## Phase 2: Cleaning pipeline
- ⬜ Skip the notes lines in Connections.csv (done at upload) and parse into tables
- ⬜ Normalise URLs, drop duplicates and "LinkedIn Member" rows, clean names for display
- ⬜ Merge the same person across members (one record per URL)
- ⬜ Attach enrichment (newer `fetched_at` wins over the connection snapshot)
- ⬜ Match Google Contacts by name (+ company)
- ⬜ Check counts: 528 unique people, 4 duplicates, 4 deleted accounts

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
