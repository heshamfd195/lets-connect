# SPEC: Let's Connect

Pooled network search for small groups.

## Goal
A small group pools their networks (LinkedIn exports + Google Contacts) and searches them in
plain language. Each result gives: (1) the right people, ranked, with a short reason, and
(2) the best route: who in the group knows them, and how well.

## What I'm building
Two parts sharing one backend and database:
- **React app** (setup and browsing): upload data, create a group, invite, privacy, visualise.
- **MCP server** (search): Claude Code connects to it. Requests, queries and ranking happen there.

## Flow (phases)
1. **Identify:** type your name. If you already exist, you're looked up; otherwise you're created. No auth.
2. **Group:** create a named group and get an invite link. Anyone with the link joins.
3. **Upload:** add your LinkedIn export (zip/CSVs) and optional Google Contacts.
4. **Clean (pipeline, code):** skip the export's notes lines, normalise URLs (lowercase, no trailing `/`),
   drop duplicates and "LinkedIn Member" rows, clean names for display, merge the same person
   across members, attach enrichment (newer data wins).
5. **Visualise:** a simple view of the pooled network: people, who knows whom, filters
   (company, role, location, member).
6. **Relationships (basic):** the pipeline computes simple signals per member–contact pair:
   message count, recency, two-way, Google note. The LLM turns them into strong / medium / weak.
7. **Search (MCP + Claude):** a plain-English request returns ranked people, a one-line reason each,
   and the best route plus other routes.

## Privacy (simple)
- Each member chooses what the group can see (a show/hide toggle per field or contact).
- Shared by default: contact profile, who knows them, strength label.
- Never shown or returned by MCP tools: message text, Google notes, emails, phone numbers.

## Stack
- React (Vite) single-page app
- Backend + MCP server: TypeScript (Node), sharing one SQLite database
- LLM: Claude, through Claude Code via MCP (no API key in the browser)

## Build order (2-hour budget)
1. Cleaning pipeline + database  2. MCP search tool + routes  3. Run the 6 example requests
4. Upload + group/invite UI  5. Privacy toggles  6. Visualiser
If time runs out, 4–6 shrink. Search quality comes first.

## Assumptions
- The test group is Lerato, Jonas, Priya and Tom, with the files provided.
- "Today" is 7 Dec 2026 (for "last two years").
- When the enrichment data is newer, it beats the connection snapshot.
- Google contacts are matched by name (they have no URL).
- The searcher picks who they are (e.g. Lerato), so a route can say "you know them".

## How I'll know results are good
Run the 6 example requests and check each against an expected list:
- The right people are in the top 3 (e.g. #1 Katrin Vogelsang; #4 Svenja Albrecht).
- Traps are excluded (e.g. "Backed by great angels" founders; Greta Lindholm, whose seed was in 2021;
  a student "looking for internships").
- The route is correct (e.g. Svenja → Tom, strong; Katrin → Jonas, strong).
- No duplicate people, no deleted accounts.
- Data counts after cleaning: 528 unique people, 4 duplicates and 4 "LinkedIn Member" rows removed.
Score = checks passed. Re-run after every change.

## Me and AI
- I decide the design and the flow; Claude writes the code block by block.
- I review each block with tests and tools before moving on.
- I step in when the output misses the expected checks above, and record those moments.

## Leaving out
- Authentication and real accounts (name lookup only)
- Live connectors (LinkedIn/Gmail APIs, CRMs); files only
- External services other than Claude (the enrichment file stands in for an enrichment API)
- A tuned or trained ranking model; the relationship scoring is basic
- Deployment (runs locally)
- Scale (large networks, embedding search)
