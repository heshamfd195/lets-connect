import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getGroup, listGroups, listMembers } from './store.ts';
import { lastReport, runPipeline } from './pipeline.ts';
import { routesTo } from './relationships.ts';
import { db } from './db.ts';
import { searchNetwork } from './search.ts';
import { findOrCreateMember } from './store.ts';
import type { Group } from './store.ts';

// MCP server for Claude Code (stdio). Reads the same SQLite database as the web app.
// Search: Claude turns a request into keywords, search_network retrieves candidates with routes,
// and Claude judges, ranks and explains (see the find_people prompt).
// Privacy rule: tools never return message text, Google notes, emails or phone numbers.

const server = new McpServer({ name: 'lets-connect', version: '0.1.0' });

const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] });

function summariseGroup(g: Group) {
  return {
    id: g.id,
    name: g.name,
    owner: g.owner,
    members: g.members.map((m) => ({
      name: m.name,
      data: Object.fromEntries(m.uploads.map((u) => [u.kind, u.row_count])),
    })),
  };
}

server.registerTool(
  'list_members',
  {
    title: 'List members',
    description: "Everyone who has used Let's Connect, and which data files each has uploaded (row counts per file type).",
    inputSchema: {},
  },
  () =>
    json(
      listMembers().map((m) => ({
        name: m.name,
        data: Object.fromEntries(m.uploads.map((u) => [u.kind, u.row_count])),
      })),
    ),
);

server.registerTool(
  'list_groups',
  {
    title: 'List groups',
    description: 'All groups with their owner, members, and how much data each member has shared.',
    inputSchema: {},
  },
  () => json(listGroups().map(summariseGroup)),
);

server.registerTool(
  'group_overview',
  {
    title: 'Group overview',
    description: 'One group in detail: members and the data each has uploaded, plus raw totals before cleaning.',
    inputSchema: { group_id: z.number().int().describe('Group id from list_groups') },
  },
  ({ group_id }) => {
    const group = getGroup(group_id);
    if (!group) return { ...json({ error: `No group with id ${group_id}` }), isError: true };
    const totals: Record<string, number> = {};
    for (const m of group.members) for (const u of m.uploads) totals[u.kind] = (totals[u.kind] ?? 0) + u.row_count;
    return json({ ...summariseGroup(group), raw_totals_before_cleaning: totals });
  },
);

server.registerTool(
  'data_quality',
  {
    title: 'Data quality report',
    description:
      'What the cleaning pipeline did to the pooled data: unique people, duplicates and deleted accounts removed, ' +
      'names cleaned, enrichment coverage, out-of-date job snapshots, and Google Contacts matched to LinkedIn.',
    inputSchema: { rerun: z.boolean().optional().describe('Run the pipeline again first (default false)') },
  },
  ({ rerun }) => json(rerun ? runPipeline() : (lastReport() ?? runPipeline())),
);

server.registerTool(
  'who_knows',
  {
    title: 'Who knows this person',
    description:
      'Find people in the pooled network by name and show who in the group knows them, and how well ' +
      '(strong / medium / weak, strongest first). Summaries describe the pattern of contact only, never message text.',
    inputSchema: {
      name: z.string().min(2).describe('Full or partial name, e.g. "Svenja Albrecht" or "Svenja"'),
      group_id: z.number().int().optional().describe('Only count routes through members of this group'),
    },
  },
  ({ name, group_id }) => {
    const members = group_id === undefined ? undefined : getGroup(group_id)?.members.map((m) => m.id);
    const people = db
      .prepare('SELECT id, name, headline, company, title, location FROM people WHERE name LIKE ? ORDER BY name LIMIT 10')
      .all(`%${name}%`) as Array<{ id: string; name: string; headline: string | null; company: string | null; title: string | null; location: string | null }>;
    return json(
      people.map((p) => ({
        name: p.name,
        profile: p.id,
        headline: p.headline,
        current: [p.title, p.company].filter(Boolean).join(' @ ') || null,
        location: p.location,
        routes: routesTo(p.id, members),
      })),
    );
  },
);

const HOW_TO_ANSWER = `How to answer a request with search_network:
1. Turn the request into 6-15 keywords, including synonyms and related words (e.g. "angel investor" ->
   angel, invest, investor, pre-seed, seed, cheque, business angel, portfolio). Search once, or a few times
   with different keywords if the first results look thin.
2. Judge every candidate against EVERY condition in the request (role, place, sector, stage, seniority,
   dates, availability). Read the headline, about and details text; do not trust a keyword match alone.
   Watch for traps: founders "backed by" angels are not angels; a student "looking for internships" is not
   a senior engineer; a fundraise outside the time window does not count (use today's date from the result).
3. Return the people who fit, best first, usually 3-5. For each: name, current role, one-line reason that
   quotes or paraphrases their profile, then the route: who in the group knows them and how well
   (strong / medium / weak + the summary). If the best fit has only a weak route and another good fit has a
   strong one, say so. Mark people the asker already knows as "you know them".
4. For "who could introduce me to someone at X" requests, lead with the introducer.
Never invent people or facts; only use what the tool returned.`;

server.registerTool(
  'search_network',
  {
    title: 'Search the pooled network',
    description:
      "Find candidates in the group's pooled network for a plain-English request. Pass keywords you derive " +
      'from the request (with synonyms); returns up to 40 candidates with profile text and routes (who in the ' +
      'group knows them, strong / medium / weak). Then judge, rank and explain.\n\n' +
      HOW_TO_ANSWER,
    inputSchema: {
      keywords: z.array(z.string()).min(1).describe('Keywords and synonyms derived from the request'),
      group_id: z.number().int().optional().describe('Search only the networks of this group (from list_groups)'),
      as_member: z.string().optional().describe('Name of the person asking, so routes can say "you know them"'),
      limit: z.number().int().min(5).max(80).optional().describe('Max candidates (default 40)'),
    },
  },
  ({ keywords, group_id, as_member, limit }) => {
    const group = group_id === undefined ? undefined : getGroup(group_id);
    if (group_id !== undefined && !group) return { ...json({ error: `No group with id ${group_id}` }), isError: true };
    const asMemberId = as_member ? findOrCreateMember(as_member).id : undefined;
    const candidates = searchNetwork({ keywords, memberIds: group?.members.map((m) => m.id), asMemberId, limit });
    return json({
      today: new Date().toISOString().slice(0, 10),
      searched: group ? `group "${group.name}" (${group.members.map((m) => m.name).join(', ')})` : 'all members',
      candidates,
    });
  },
);

server.registerPrompt(
  'find_people',
  {
    title: 'Find people in the pooled network',
    description: 'Answer a request like "Angel investors in Berlin who back B2B SaaS at pre-seed" with ranked people, reasons and routes.',
    argsSchema: {
      request: z.string().describe('What you are looking for, in plain English'),
      as_member: z.string().optional().describe('Your name, e.g. Lerato Mokoena'),
    },
  },
  ({ request, as_member }) => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text: `Request: ${request}\nAsked by: ${as_member ?? 'a group member'}\n\nUse the lets-connect search_network tool.\n${HOW_TO_ANSWER}`,
        },
      },
    ],
  }),
);

await server.connect(new StdioServerTransport());
