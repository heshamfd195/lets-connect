import { parse } from 'csv-parse/sync';

export type UploadKind = 'connections' | 'messages' | 'profile' | 'positions' | 'google_contacts';

// Each export file is recognised by its header row, not its file name.
const HEADER_SIGNATURES: Array<[UploadKind, string[]]> = [
  ['connections', ['First Name', 'Last Name', 'URL', 'Connected On']],
  ['messages', ['CONVERSATION ID', 'FROM', 'TO', 'CONTENT']],
  ['google_contacts', ['First Name', 'Last Name', 'E-mail 1 - Value']],
  ['profile', ['First Name', 'Last Name', 'Headline', 'Geo Location']],
  ['positions', ['Company Name', 'Title', 'Started On']],
];

export type ParsedFile = { kind: UploadKind; rows: Record<string, string>[] };

export function parseExportFile(text: string): ParsedFile {
  const clean = text.replace(/^﻿/, '');
  const lines = clean.split(/\r?\n/);

  // LinkedIn's Connections.csv starts with a few lines of notes before the header,
  // so look for the first line (among the first 10) that matches a known header.
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const header = lines[i];
    const kind = HEADER_SIGNATURES.find(([, cols]) => cols.every((c) => header.includes(c)))?.[0];
    if (!kind) continue;
    const rows = parse(lines.slice(i).join('\n'), {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
    }) as Record<string, string>[];
    return { kind, rows };
  }
  throw new Error('Not a recognised LinkedIn export or Google Contacts CSV');
}
