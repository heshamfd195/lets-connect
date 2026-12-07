import { db } from './db.ts';

// Phase 3: how well each member knows each of their connections.
// Rules, not a model: every label can be explained from the signals, and the raw messages and notes
// never leave this file. Only counts, a label and a privacy-safe summary are stored.

db.exec(`
  CREATE TABLE IF NOT EXISTS relationships (
    member_id     INTEGER NOT NULL,
    person_id     TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    messages      INTEGER NOT NULL,
    personal      INTEGER NOT NULL,     -- messages that read like a close relationship
    light         INTEGER NOT NULL,     -- networking / first-contact messages
    two_way       INTEGER NOT NULL,
    last_message  TEXT,
    note_kind     TEXT,                 -- 'close' | 'friendly' | null (from Google Contacts notes)
    score         REAL NOT NULL,
    strength      TEXT NOT NULL,        -- 'strong' | 'medium' | 'weak'
    summary       TEXT NOT NULL,        -- safe to show the group: no message text, no note text
    PRIMARY KEY (member_id, person_id)
  );
`);

// Message wording that signals a close relationship vs. a light, networking one.
const PERSONAL = [
  /happy birthday/i,
  /call tomorrow/i,
  /thanks so much for the intro/i,
  /great seeing you/i,
  /dinner/i,
  /christmas party/i,
  /sending over the deck/i,
];
const LIGHT = [
  /thanks for connecting/i,
  /e-meet/i,
  /congrats on the new role/i,
  /up for a coffee/i,
  /quick question/i,
];

// Google Contacts notes. Their text stays private; only the kind is used.
const CLOSE_NOTE = /godfather|godmother|close friend|family|very trusted|best friend/i;
const FRIENDLY_NOTE = /coffee|met at|intro via|neighbour|neighbor|football|worked together/i;

type Message = { FROM: string; 'SENDER PROFILE URL': string; 'RECIPIENT PROFILE URLS': string; DATE: string; CONTENT: string };
type Signals = { messages: number; personal: number; light: number; sent: number; received: number; last: string | null };

const norm = (u: string) => u.trim().toLowerCase().replace(/\/+$/, '');
const toIso = (d: string) => d.replace(' UTC', 'Z').replace(' ', 'T');

export function computeRelationships(now = new Date()) {
  db.exec('DELETE FROM relationships');

  const links = db.prepare('SELECT member_id, person_id FROM connections').all() as Array<{
    member_id: number;
    person_id: string;
  }>;
  const signals = new Map<string, Signals>();

  // Messages, per member. The member's own LinkedIn URL is the one that appears in (almost) every message.
  const members = db.prepare("SELECT DISTINCT member_id FROM raw_rows WHERE kind = 'messages'").all() as Array<{
    member_id: number;
  }>;
  for (const { member_id } of members) {
    const msgs = (
      db.prepare("SELECT data FROM raw_rows WHERE member_id = ? AND kind = 'messages'").all(member_id) as Array<{
        data: string;
      }>
    ).map((r) => JSON.parse(r.data) as Message);

    const urlCount = new Map<string, number>();
    for (const m of msgs)
      for (const u of [m['SENDER PROFILE URL'], ...m['RECIPIENT PROFILE URLS'].split(',')])
        if (u.trim()) urlCount.set(norm(u), (urlCount.get(norm(u)) ?? 0) + 1);
    const self = [...urlCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

    for (const m of msgs) {
      const sender = norm(m['SENDER PROFILE URL']);
      const fromSelf = sender === self;
      const others = fromSelf ? m['RECIPIENT PROFILE URLS'].split(',').map(norm).filter((u) => u && u !== self) : [sender];
      for (const person of others) {
        const key = `${member_id}|${person}`;
        const s = signals.get(key) ?? { messages: 0, personal: 0, light: 0, sent: 0, received: 0, last: null };
        s.messages++;
        if (PERSONAL.some((p) => p.test(m.CONTENT))) s.personal++;
        else if (LIGHT.some((p) => p.test(m.CONTENT))) s.light++;
        if (fromSelf) s.sent++;
        else s.received++;
        const iso = toIso(m.DATE);
        if (!s.last || iso > s.last) s.last = iso;
        signals.set(key, s);
      }
    }
  }

  // Google Contacts notes (only Tom has them in the test data).
  const notes = new Map<string, 'close' | 'friendly'>();
  for (const c of db.prepare("SELECT member_id, person_id, note FROM contacts WHERE person_id IS NOT NULL AND note != ''").all() as Array<{
    member_id: number;
    person_id: string;
    note: string;
  }>) {
    const kind = CLOSE_NOTE.test(c.note) ? 'close' : FRIENDLY_NOTE.test(c.note) ? 'friendly' : null;
    if (kind) notes.set(`${c.member_id}|${c.person_id}`, kind);
  }

  const insert = db.prepare(
    `INSERT INTO relationships (member_id, person_id, messages, personal, light, two_way, last_message, note_kind, score, strength, summary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const counts = { strong: 0, medium: 0, weak: 0 };

  db.exec('BEGIN');
  for (const { member_id, person_id } of links) {
    const key = `${member_id}|${person_id}`;
    const s = signals.get(key) ?? { messages: 0, personal: 0, light: 0, sent: 0, received: 0, last: null };
    const note = notes.get(key) ?? null;
    const twoWay = s.sent > 0 && s.received > 0;
    const monthsAgo = s.last ? (now.getTime() - Date.parse(s.last)) / (30.4 * 24 * 3600 * 1000) : Infinity;

    // Weights: a personal message counts 3x a light one; replying both ways, recent contact and a
    // Google note add on top. A "close" note (family, godparent) is strong on its own.
    const score =
      s.personal * 3 +
      s.light +
      (twoWay ? 2 : 0) +
      (monthsAgo <= 6 ? 2 : monthsAgo <= 12 ? 1 : 0) +
      (note === 'close' ? 10 : note === 'friendly' ? 3 : 0);
    // "Strong" needs real closeness: at least one personal message or a close note. Lots of light,
    // networking contact (e.g. three "coffee?" messages) tops out at medium.
    const close = s.personal > 0 || note === 'close';
    const strength = score >= 10 && close ? 'strong' : score >= 4 ? 'medium' : 'weak';
    counts[strength]++;

    insert.run(
      member_id,
      person_id,
      s.messages,
      s.personal,
      s.light,
      twoWay ? 1 : 0,
      s.last,
      note,
      score,
      strength,
      summarise(s, twoWay, note),
    );
  }
  db.exec('COMMIT');
  return counts;
}

/** A sentence the whole group may see: patterns only, never message or note text. */
function summarise(s: Signals, twoWay: boolean, note: 'close' | 'friendly' | null): string {
  const parts: string[] = [];
  if (s.messages === 0) parts.push('connected, never messaged');
  else {
    const kind = s.personal >= s.light && s.personal > 0 ? 'personal' : 'light, networking';
    parts.push(`${s.messages} message${s.messages === 1 ? '' : 's'}, mostly ${kind}${twoWay ? ', both ways' : ', one way'}`);
    if (s.last) parts.push(`last ${new Date(s.last).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`);
  }
  if (note === 'close') parts.push('in their contacts as a close, personal relationship');
  if (note === 'friendly') parts.push('in their contacts, met in person');
  return parts.join('; ');
}

export type Route = { member: string; strength: string; score: number; summary: string };

/** Everyone in the given members' networks who knows this person, strongest first. */
export function routesTo(personId: string, memberIds?: number[]): Route[] {
  const rows = db
    .prepare(
      `SELECT m.id AS member_id, m.name AS member, r.strength, r.score, r.summary
       FROM relationships r JOIN members m ON m.id = r.member_id
       WHERE r.person_id = ? ORDER BY r.score DESC`,
    )
    .all(personId) as Array<Route & { member_id: number }>;
  return rows
    .filter((r) => !memberIds || memberIds.includes(r.member_id))
    .map(({ member, strength, score, summary }) => ({ member, strength, score, summary }));
}
