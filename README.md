# Let's Connect

Pool a small group's networks and search them in plain language. See [SPEC.md](SPEC.md) for the design and
[development.md](development.md) for progress.

## Run it

Needs Node 24+ (uses built-in TypeScript stripping and `node:sqlite`).

```bash
npm install
npm run dev
```

- Web app: http://localhost:5173 (you're signed in as Lerato Mokoena by default; use **Switch** to change)
- API: http://localhost:8787
- Data: `.data/lets-connect.db` (SQLite, git-ignored)

## Use it from Claude Code (MCP)

`.mcp.json` registers the `lets-connect` MCP server. Open this folder in Claude Code and approve the server.
Tools: `search_network`, `who_knows`, `list_members`, `list_groups`, `group_overview`, `data_quality`.
Prompt: `find_people` (in Claude Code: `/mcp__lets-connect__find_people`).

Example: *"Use lets-connect to find angel investors in Berlin who have backed B2B SaaS at pre-seed. I'm Lerato."*

Evals: `node --no-warnings server/eval/routes.ts` (expected routes) and `node --no-warnings server/eval/search_recall.ts` (six example requests).

Run the cleaning pipeline by hand: `node --no-warnings server/src/pipeline.ts` (it also runs after every upload).

## Layout

```
server/src/db.ts      SQLite schema
server/src/parse.ts   Detects and parses LinkedIn / Google Contacts CSVs
server/src/store.ts   Data access shared by the API and MCP server
server/src/pipeline.ts Cleaning + merging into people / connections / contacts
server/src/relationships.ts How well each member knows each contact (strong / medium / weak)
server/src/search.ts   Candidate retrieval for search_network
server/eval/           Expected-route and search-recall checks
server/src/api.ts     HTTP API for the web app
server/src/mcp.ts     MCP server (stdio) for Claude Code
web/src/App.tsx       Dashboard: create group, invite, add data
```
