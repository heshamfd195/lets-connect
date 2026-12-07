import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.ts';
import { computeRelationships } from './relationships.ts';

// Phase 2: turn raw uploaded rows into one clean record per person.
// Rebuilt from scratch on every run (small data, so this stays simple and repeatable).

const ENRICHMENT_FILE =
  process.env.ENRICHMENT_FILE ?? path.resolve(import.meta.dirname, '../../enrichment/public_profiles.jsonl');

db.exec(`
  CREATE TABLE IF NOT EXISTS people (
    id              TEXT PRIMARY KEY,          -- normalised LinkedIn URL
    url             TEXT NOT NULL,
    name            TEXT NOT NULL,             -- cleaned display name
    headline        TEXT,
    about           TEXT,
    location        TEXT,
    company         TEXT,                      -- current, best source
    title           TEXT,
    skills          TEXT,                      -- JSON array
    enriched_at     TEXT,                      -- enrichment fetched_at, null if not enriched
    snapshot_stale  INTEGER NOT NULL DEFAULT 0 -- connection row's company differs from enrichment
  );

  -- Who in the group knows whom (one row per member-person pair, duplicates removed).
  CREATE TABLE IF NOT EXISTS connections (
    member_id         INTEGER NOT NULL,
    person_id         TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    connected_on      TEXT,
    snapshot_company  TEXT,
    snapshot_title    TEXT,
    email             TEXT,                    -- private: never returned to the group or MCP
    PRIMARY KEY (member_id, person_id)
  );

  -- Google Contacts, matched to a LinkedIn person by name where possible.
  CREATE TABLE IF NOT EXISTS contacts (
    id          INTEGER PRIMARY KEY,
    member_id   INTEGER NOT NULL,
    person_id   TEXT REFERENCES people(id) ON DELETE SET NULL,
    name        TEXT NOT NULL,
    company     TEXT,
    title       TEXT,
    note        TEXT,                          -- private: used only for relationship strength
    match       TEXT NOT NULL                  -- 'name+company' | 'name' | 'none'
  );

  CREATE TABLE IF NOT EXISTS pipeline_runs (
    id      INTEGER PRIMARY KEY,
    ran_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    report  TEXT NOT NULL
  );
`);

// Free-text job descriptions from enrichment (rare, but they carry facts like "Raised €2.5m seed (2025)").
try {
  db.exec('ALTER TABLE people ADD COLUMN details TEXT');
} catch {
  // column already exists
}

// ---------- cleaning helpers ----------

export function normaliseUrl(raw: string | undefined): string {
  if (!raw) return '';
  let u = raw.trim().toLowerCase().split(/[?#]/)[0];
  u = u.replace(/^http:\/\//, 'https://').replace('://linkedin.com', '://www.linkedin.com');
  return u.replace(/\/+$/, '');
}

const TITLE_PREFIX = /^(dr\.?|prof\.?)\s+/i;
const TITLE_SUFFIX = /,?\s*\b(mba|phd|ph\.d\.|msc|cfa)\b\.?$/i;

/** Display name: no emojis or titles, all-caps words fixed, accents kept. */
export function cleanName(first: string, last: string): string {
  let name = `${first ?? ''} ${last ?? ''}`
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  name = name.replace(TITLE_PREFIX, '').replace(TITLE_SUFFIX, '').trim();
  return name
    .split(' ')
    .map((w) => (w.length > 1 && w === w.toUpperCase() && /\p{L}/u.test(w) ? w[0] + w.slice(1).toLowerCase() : w))
    .join(' ');
}

/** Key for comparing names across sources: lowercase, no accents, no punctuation. */
const nameKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const isDeleted = (first: string, last: string) => /^linkedin member$/i.test(`${first} ${last}`.trim());

// ---------- enrichment (stands in for an enrichment API) ----------

type Enrichment = {
  profile_url: string;
  full_name: string;
  headline: string | null;
  location: string | null;
  about: string | null;
  experience: Array<{ company?: string; title: string; start?: string; end?: string; description?: string | null }>;
  skills: string[];
  fetched_at: string;
};

function loadEnrichment(): Map<string, Enrichment> {
  const map = new Map<string, Enrichment>();
  if (!fs.existsSync(ENRICHMENT_FILE)) return map;
  for (const line of fs.readFileSync(ENRICHMENT_FILE, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const e = JSON.parse(line) as Enrichment;
    const id = normaliseUrl(e.profile_url);
    const existing = map.get(id);
    if (!existing || e.fetched_at > existing.fetched_at) map.set(id, e); // newest wins
  }
  return map;
}

// ---------- the run ----------

export type PipelineReport = {
  members: number;
  connection_rows: number;
  deleted_accounts_removed: number;
  duplicates_removed: number;
  names_cleaned: number;
  unique_people: number;
  shared_by_2_plus: number;
  enriched: number;
  not_enriched: number;
  stale_snapshots: number;
  google_contacts: number;
  google_matched: number;
  google_not_on_linkedin: number;
  relationships: { strong: number; medium: number; weak: number };
};

type RawRow = { member_id: number; kind: string; data: string };

export function runPipeline(): PipelineReport {
  const raw = db.prepare('SELECT member_id, kind, data FROM raw_rows ORDER BY id').all() as RawRow[];
  const enrichment = loadEnrichment();

  type Draft = { url: string; names: Map<string, number>; snapshot?: [string, string] };
  const people = new Map<string, Draft>();
  const links = new Map<string, { member_id: number; person_id: string; row: Record<string, string> }>();
  let connectionRows = 0;
  let deleted = 0;
  let dupes = 0;
  let namesCleaned = 0;

  for (const r of raw.filter((r) => r.kind === 'connections')) {
    connectionRows++;
    const row = JSON.parse(r.data) as Record<string, string>;
    const first = row['First Name'] ?? '';
    const last = row['Last Name'] ?? '';
    const id = normaliseUrl(row['URL']);
    if (!id || isDeleted(first, last)) {
      deleted++;
      continue;
    }
    const key = `${r.member_id}|${id}`;
    if (links.has(key)) {
      dupes++;
      continue;
    }
    links.set(key, { member_id: r.member_id, person_id: id, row });

    const name = cleanName(first, last);
    if (name !== `${first} ${last}`.trim()) namesCleaned++;
    const p: Draft = people.get(id) ?? { url: id, names: new Map() };
    p.names.set(name, (p.names.get(name) ?? 0) + 1);
    if (row['Company'] || row['Position']) p.snapshot ??= [row['Company'] ?? '', row['Position'] ?? ''];
    people.set(id, p);
  }

  let enriched = 0;
  let stale = 0;
  const contacts: Array<[number, string | null, string, string, string, string, string]> = [];

  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM contacts; DELETE FROM connections; DELETE FROM people;');

    const insertPerson = db.prepare(
      `INSERT INTO people (id, url, name, headline, about, location, company, title, skills, enriched_at, snapshot_stale, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const byNameKey = new Map<string, string[]>();

    for (const [id, p] of people) {
      const e = enrichment.get(id);
      const commonName = [...p.names.entries()].sort((a, b) => b[1] - a[1])[0][0];
      // Current job: the enrichment headline is the most deliberate signal ("Head of Ops @ Forto"), then the
      // connection snapshot. The enrichment job history is not used: its current entries are often noise
      // (e.g. Tobias Reinholt left his job, but his history shows a current DevOps role elsewhere).
      const fromHeadline = e?.headline?.match(/^(.+?)\s+(?:@|at)\s+([^|🚀]+?)\s*(?:🚀|\||$)/u);
      const company = fromHeadline?.[2] ?? (p.snapshot?.[0] || null);
      const title = fromHeadline?.[1] ?? (p.snapshot?.[1] || e?.headline?.split('|')[0].trim() || null);
      const isStale = Boolean(
        e && p.snapshot && company && p.snapshot[0].toLowerCase() !== company.toLowerCase(),
      );
      if (e) enriched++;
      if (isStale) stale++;
      const name = e ? cleanName(e.full_name, '') : commonName;
      insertPerson.run(
        id,
        `https://${id.replace(/^https:\/\//, '')}`,
        name,
        e?.headline ?? null,
        e?.about ?? null,
        e?.location ?? null,
        company,
        title,
        JSON.stringify(e?.skills ?? []),
        e?.fetched_at ?? null,
        isStale ? 1 : 0,
        e?.experience.map((x) => x.description).filter(Boolean).join(' ') || null,
      );
      const k = nameKey(name);
      byNameKey.set(k, [...(byNameKey.get(k) ?? []), id]);
    }

    const insertLink = db.prepare(
      `INSERT INTO connections (member_id, person_id, connected_on, snapshot_company, snapshot_title, email)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const { member_id, person_id, row } of links.values()) {
      insertLink.run(
        member_id,
        person_id,
        row['Connected On'] || null,
        row['Company'] || null,
        row['Position'] || null,
        row['Email Address'] || null,
      );
    }

    // Google Contacts have no LinkedIn URL: match on the cleaned name, use the company to break ties.
    const companyOf = db.prepare('SELECT company FROM people WHERE id = ?');
    for (const r of raw.filter((r) => r.kind === 'google_contacts')) {
      const row = JSON.parse(r.data) as Record<string, string>;
      const name = cleanName(row['First Name'] ?? '', row['Last Name'] ?? '');
      const org = row['Organization Name'] ?? '';
      const candidates = byNameKey.get(nameKey(name)) ?? [];
      let personId: string | null = null;
      let match = 'none';
      if (candidates.length === 1) {
        personId = candidates[0];
        const c = (companyOf.get(personId) as { company: string | null }).company ?? '';
        match = org && c.toLowerCase() === org.toLowerCase() ? 'name+company' : 'name';
      } else if (candidates.length > 1) {
        personId =
          candidates.find((id) => (companyOf.get(id) as { company: string | null }).company?.toLowerCase() === org.toLowerCase()) ??
          null;
        match = personId ? 'name+company' : 'none';
      }
      contacts.push([r.member_id, personId, name, org, row['Organization Title'] ?? '', row['Notes'] ?? '', match]);
    }
    const insertContact = db.prepare(
      'INSERT INTO contacts (member_id, person_id, name, company, title, note, match) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    for (const c of contacts) insertContact.run(...c);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const relationships = computeRelationships();

  const knownBy = new Map<string, number>();
  for (const l of links.values()) knownBy.set(l.person_id, (knownBy.get(l.person_id) ?? 0) + 1);

  const report: PipelineReport = {
    members: new Set(raw.map((r) => r.member_id)).size,
    connection_rows: connectionRows,
    deleted_accounts_removed: deleted,
    duplicates_removed: dupes,
    names_cleaned: namesCleaned,
    unique_people: people.size,
    shared_by_2_plus: [...knownBy.values()].filter((n) => n > 1).length,
    enriched,
    not_enriched: people.size - enriched,
    stale_snapshots: stale,
    google_contacts: contacts.length,
    google_matched: contacts.filter((c) => c[1]).length,
    google_not_on_linkedin: contacts.filter((c) => !c[1]).length,
    relationships,
  };
  db.prepare('INSERT INTO pipeline_runs (report) VALUES (?)').run(JSON.stringify(report));
  return report;
}

export function lastReport(): (PipelineReport & { ran_at: string }) | null {
  const row = db.prepare('SELECT ran_at, report FROM pipeline_runs ORDER BY id DESC LIMIT 1').get() as
    | { ran_at: string; report: string }
    | undefined;
  return row ? { ...JSON.parse(row.report), ran_at: row.ran_at } : null;
}

// `node src/pipeline.ts` runs it once and prints the report.
if (import.meta.filename === path.resolve(process.argv[1] ?? '')) {
  console.log(JSON.stringify(runPipeline(), null, 2));
}
