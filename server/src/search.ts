import { db } from './db.ts';
import { routesTo } from './relationships.ts';
import type { Route } from './relationships.ts';

// Phase 4, retrieval half. Claude (through MCP) turns the request into keywords, this finds a broad set of
// candidates, and Claude then judges every condition, ranks, and explains. Keyword traps like
// "Backed by great angels" are fine here: retrieval is meant to over-include, Claude filters.

type PersonRow = {
  id: string;
  name: string;
  headline: string | null;
  about: string | null;
  location: string | null;
  company: string | null;
  title: string | null;
  skills: string;
  details: string | null;
  enriched_at: string | null;
};

export type Candidate = {
  name: string;
  profile: string;
  headline: string | null;
  current: string | null;
  location: string | null;
  about: string | null;
  details: string | null;
  skills: string[];
  profile_as_of: string | null;
  match_score: number;
  matched: string[];
  routes: Array<Route & { you: boolean }>;
};

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

// Field weights: the headline and about text are the deliberate signals.
const FIELDS: Array<[keyof PersonRow, number]> = [
  ['headline', 3],
  ['about', 2],
  ['details', 2],
  ['title', 2],
  ['company', 1.5],
  ['skills', 1],
  ['location', 1],
];

export function searchNetwork(opts: {
  keywords: string[];
  memberIds?: number[];
  asMemberId?: number;
  limit?: number;
}): Candidate[] {
  const terms = [...new Set(opts.keywords.map((k) => fold(k.trim())).filter((k) => k.length > 1))];
  const asName = opts.asMemberId
    ? (db.prepare('SELECT name FROM members WHERE id = ?').get(opts.asMemberId) as { name: string } | undefined)?.name
    : undefined;

  // Only people someone in the group actually knows.
  const people = (
    opts.memberIds
      ? db
          .prepare(
            `SELECT DISTINCT p.* FROM people p JOIN connections c ON c.person_id = p.id
             WHERE c.member_id IN (${opts.memberIds.map(() => '?').join(',')})`,
          )
          .all(...opts.memberIds)
      : db.prepare('SELECT * FROM people').all()
  ) as PersonRow[];

  const scored = people.map((p) => {
    let score = 0;
    const matched = new Set<string>();
    for (const [field, weight] of FIELDS) {
      const text = fold(String(p[field] ?? ''));
      for (const t of terms)
        if (text.includes(t)) {
          score += weight;
          matched.add(t);
        }
    }
    score += matched.size * 2; // reward matching several different terms over one term many times
    return { p, score, matched: [...matched] };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 40)
    .map(({ p, score, matched }) => ({
      name: p.name,
      profile: p.id,
      headline: p.headline,
      current: [p.title, p.company].filter(Boolean).join(' @ ') || null,
      location: p.location,
      about: p.about,
      details: p.details,
      skills: JSON.parse(p.skills) as string[],
      profile_as_of: p.enriched_at,
      match_score: Math.round(score * 10) / 10,
      matched,
      routes: routesTo(p.id, opts.memberIds).map((r) => ({ ...r, you: r.member === asName })),
    }));
}
