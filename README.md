# Let's Connect

A small group pools their networks (LinkedIn exports and Google Contacts) and searches them in plain English.
Every answer gives:

1. **The right people, ranked,** each with a short reason grounded in their profile.
2. **The best route:** who in the group knows them, and how well (strong / medium / weak).

> Built in about 2 hours for the Delta build challenge. Design: [SPEC.md](SPEC.md) · Progress log:
> [development.md](development.md) · The six example requests and their answers: [OUTPUTS.md](OUTPUTS.md)

---

## The problem

The person you need is often already in a friend's network, but you can't see it:
- Each person's network lives in their own LinkedIn, inbox and memory.
- Job titles in exports go out of date.
- "Connected" looks the same for a godparent and a stranger from 2015.

Let's Connect merges the group's networks into one clean index. It lets you search it by meaning, not
keywords, and tells you whom to ask for the intro.

## How it works

```
 Web app (React)                      SQLite (.data/)                    Claude Code
 ───────────────                      ───────────────                    ───────────
 create group, invite,   ── upload ─▶ raw_rows ─▶ cleaning pipeline ─▶ people        ◀── MCP: search_network
 mock sign-up, add data                          (dedupe, merge,       connections        who_knows, …
 "Clean network" report                           enrich, match)       contacts
                                                        │               relationships
                                                        └── scoring ──▶ (strong/medium/weak)
```

| Part | What it does | Code |
|---|---|---|
| **Upload** | Detects each CSV by its header, including the notes lines at the top of LinkedIn's `Connections.csv`. Re-uploading a type replaces it. | `server/src/parse.ts` |
| **Cleaning pipeline** | Normalises URLs; drops duplicates and "LinkedIn Member" rows; cleans names (all caps, emojis, Dr./MBA); merges each person across members; attaches enrichment (newest `fetched_at`); matches Google Contacts by name with company as tie-breaker. Runs after every upload. | `server/src/pipeline.ts` |
| **Relationships** | Scores each member–contact pair from message count, personal vs networking wording, two-way contact, recency and Google note type. Produces strong / medium / weak plus a summary that's safe to show the group. | `server/src/relationships.ts` |
| **Search** | Claude turns the request into keywords → `search_network` returns up to 40 candidates with profile text and routes → Claude checks every condition, rejects traps, ranks, explains. | `server/src/search.ts`, `server/src/mcp.ts` |
| **Web app** | Dashboard (pre-signed-in, switchable by name): create a group, invite link, add data, "Clean network" report. Invite links open a mock sign-up: details → add data → join. | `web/src/App.tsx` |
| **HTTP API** | Sessions by name, groups, invites, uploads, pipeline report. | `server/src/api.ts` |

**Search runs in Claude Code, not the web page.** Claude is the LLM, so no API key sits in a browser. The
dashboard handles setup and data; Claude Code handles questions.

## Run it

Needs **Node 24+** (built-in TypeScript stripping and `node:sqlite`; no build step). The challenge data pack is not in
the repo: put the four `*_linkedin_export/` folders and `enrichment/` in the repo root.

```bash
npm install
npm run dev
```

- **Web app:** http://localhost:5173. You start as Lerato Mokoena; **Switch** changes the user.
- **API:** http://localhost:8787 · **Data:** `.data/lets-connect.db` (git-ignored)
- **Load the data:** upload each member's CSVs in **Add your data**, or go through an invite link as that member.

### Search from Claude Code

`.mcp.json` registers the `lets-connect` MCP server. Open this folder in Claude Code, approve the server (`/mcp`),
then ask:

> *I'm Lerato. Find angel investors in Berlin who have backed B2B SaaS at pre-seed.*

| Tool / prompt | Purpose |
|---|---|
| `search_network(keywords, group_id?, as_member?, limit?)` | Candidates + routes for a request (includes the answering instructions) |
| `who_knows(name, group_id?)` | Who in the group knows a named person, strongest first |
| `list_members`, `list_groups`, `group_overview` | Group structure and who has shared what |
| `data_quality(rerun?)` | What the cleaning pipeline did |
| prompt `find_people` | `/mcp__lets-connect__find_people`: guided request |

## Results

**Cleaning:** 968 connection rows become 528 people. 4 duplicates and 4 deleted accounts removed, 71 names cleaned,
320 people known by 2+ members, 456 enriched / 72 not, Google Contacts 60 matched / 15 not on LinkedIn. All of
these match a manual analysis of the data.

**Relationships:** 960 member–contact links: 56 strong, 86 medium, 818 weak. Most connections were never messaged.

**The six example requests:** see [OUTPUTS.md](OUTPUTS.md). In short:

| Request | Top answer | Route |
|---|---|---|
| Berlin angels, B2B SaaS, pre-seed | Katrin Vogelsang | Jonas, strong |
| DACH sales team 0 → 20+, adviser | Henrik Sandmann (best adviser fit: Bettina Kowalczyk) | Jonas, strong |
| Senior backend, Python + Postgres, open to move | Tobias Reinholt | Priya, strong |
| Intro to Zalando logistics | Svenja Albrecht | Tom, strong |
| Climate founders, seed in last 2 years | Amara Nwosu | Lerato, strong |
| Fractional CFO, GmbH fundraising | Anja Riedel (warmest route: Daniel Marquardt via Tom) | Lerato, medium |

All 16 expected people were found and every known trap was excluded. The run also found a valid answer the manual
analysis missed (Ole Thomsen, Ostrom, €6m seed 2025).

### Evals

```bash
node --no-warnings server/eval/routes.ts          # 15/15 expected best routes
node --no-warnings server/eval/search_recall.ts   # 16/16 expected people retrieved, all in the top 5
```

Expected answers come from reading the data by hand before building (SPEC.md, "How I'll know results are good").
**Caveat:** the recall eval's keywords were written knowing the answers. The stronger test is a fresh Claude Code
session choosing its own keywords.

## Decisions and trade-offs

- **The profile URL is the identity.** It was reliable once normalised: no URL belonged to two people. Names
  differ across exports in 53 cases, so names are only used for display and for Google Contacts, which have no URL.
- **Headline beats job history.** The enrichment job history is noisy (jobs ending before they start; a "current"
  DevOps role for someone who says he left his job). The current role comes from the headline, then the connection
  snapshot.
- **Relationship strength uses rules, not an LLM.** This changes SPEC.md. Rules give the same answer every time,
  every label can be explained, and private messages and notes never leave the server. "Strong" needs at least one
  personal message or a close note, so lots of networking contact tops out at medium.
- **Retrieval over-includes; Claude filters.** Keyword traps ("Backed by great angels", a student "looking for
  internships", a 2021 seed round) are left in the candidates on purpose. Claude rejects them by checking each
  condition.
- **Fit and route are shown separately.** Sometimes the best fit has a weak route and a good fit has a strong one.
  The answer shows both instead of multiplying them into one score.
- **Privacy:** the group sees profiles, who knows whom, and a strength label with a summary of the contact pattern.
  Never message text, Google notes, emails or phone numbers. MCP tools only return those allowed fields.

## How I used AI

I set the scope, design and order of work (SPEC.md, then one PR per phase). Claude Code wrote the code block by
block. Every block was checked against numbers from a manual read of the data, through tests over the API, MCP over
stdio, the browser, and the evals. Times I stepped in, or the checks caught something:

| Caught | Fix |
|---|---|
| The preview tool's `PORT` variable made the API take the web app's port | API uses its own `API_PORT` |
| The current job came from noisy enrichment history (Tobias "at Klarvio") | Headline → connection snapshot; history not used |
| The relationship eval flagged Tom → Amara as strong from three "coffee?" messages | Strong now needs a personal message or close note |
| Two key facts (Yusuf's 24-person team, Lukas's 2025 seed) lived only in job descriptions the pipeline dropped | Kept as `people.details` |
| A draft of OUTPUTS.md quoted a private Google note | Replaced with the privacy-safe summary; checked the file for notes and emails |
| The eval keywords were written knowing the answers | Stated openly here and in OUTPUTS.md |

## Left out

- Real authentication (name lookup only)
- Live LinkedIn / Gmail connectors (files only)
- Per-member privacy toggles
- A network visualiser
- Search in the web UI
- A tuned ranking model
- Large-network scale (embedding search)

## Next steps

1. Re-run the six requests in a fresh Claude Code session and compare with OUTPUTS.md.
2. Privacy toggles per member (hide a contact, leave a group removes their data).
3. Search box in the web app via a server-side Claude API call.
4. Embedding retrieval for networks too large to over-include.
5. Accept the LinkedIn export as a zip.

## Layout

```
SPEC.md                       Spec, written before any code
development.md                Phase-by-phase task list and what was checked
OUTPUTS.md                    The six example requests and their answers
.mcp.json                     Registers the MCP server for Claude Code
server/src/db.ts              SQLite schema
server/src/parse.ts           Detects and parses LinkedIn / Google Contacts CSVs
server/src/store.ts           Members, groups, invites, uploads
server/src/pipeline.ts        Cleaning and merging into people / connections / contacts
server/src/relationships.ts   Strong / medium / weak per member–contact pair
server/src/search.ts          Candidate retrieval for search_network
server/src/mcp.ts             MCP server (stdio): tools and the find_people prompt
server/src/api.ts             HTTP API for the web app
server/eval/                  Route and search-recall evals
web/src/App.tsx               Dashboard, invite sign-up page, Clean network report
```
