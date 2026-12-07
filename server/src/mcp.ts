import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getGroup, listGroups, listMembers } from './store.ts';
import { lastReport, runPipeline } from './pipeline.ts';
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

await server.connect(new StdioServerTransport());
