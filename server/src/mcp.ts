import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getGroup, listGroups, listMembers } from './store.ts';
import { lastReport, runPipeline } from './pipeline.ts';
import { routesTo } from './relationships.ts';
import { db } from './db.ts';
import type { Group } from './store.ts';

// MCP server for Claude Code (stdio). Reads the same SQLite database as the web app.
// Phase 1 exposes the group structure; search tools come in phase 4.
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

await server.connect(new StdioServerTransport());
