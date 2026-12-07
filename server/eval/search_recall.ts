// Eval: does retrieval find the right people for the six example requests?
// Keywords are the kind Claude derives from each request (see HOW_TO_ANSWER in src/mcp.ts). Retrieval only has
// to put the expected people somewhere in the candidate list; Claude then judges and ranks.
//   node --no-warnings server/eval/search_recall.ts

import { searchNetwork } from '../src/search.ts';

const cases: Array<{ request: string; keywords: string[]; expect: string[] }> = [
  {
    request: 'Angel investors in Berlin who have backed B2B SaaS at pre-seed',
    keywords: ['angel', 'invest', 'investor', 'pre-seed', 'first cheque', 'B2B', 'SaaS', 'software', 'Berlin', 'portfolio'],
    expect: ['Katrin Vogelsang', 'Adaeze Okonkwo', 'Florian Achterberg'],
  },
  {
    request: 'Someone who has scaled a sales team in DACH from zero to 20+ people and could advise us',
    keywords: ['sales', 'DACH', 'from 0', 'from scratch', 'built', 'grew the team', 'scaled', 'CRO', 'Head of Sales', 'VP Sales', 'advising'],
    expect: ['Henrik Sandmann', 'Bettina Kowalczyk', 'Yusuf Demir'],
  },
  {
    request: 'Senior backend engineers with Python and Postgres who might be open to a new role',
    keywords: ['backend', 'Python', 'Postgres', 'PostgreSQL', 'senior', 'open to', 'OpenToWork', 'looking for', 'next role', 'opportunities'],
    expect: ['Tobias Reinholt', 'Chiara Benedetti', 'Ifeoma Adeyemi'],
  },
  {
    request: 'Who could introduce me to someone at Zalando working on logistics or supply chain?',
    keywords: ['Zalando', 'logistics', 'supply chain', 'fulfilment', 'operations'],
    expect: ['Svenja Albrecht', 'Rafael Teixeira', 'Dominik Krause'],
  },
  {
    request: 'Climate tech founders who raised a seed round in the last two years',
    keywords: ['climate', 'carbon', 'battery', 'energy', 'cleantech', 'founder', 'seed', 'raised', 'round'],
    expect: ['Amara Nwosu', 'Lukas Feldmann'],
  },
  {
    request: 'A fractional CFO with experience of fundraising for German GmbHs',
    keywords: ['fractional', 'CFO', 'interim', 'part-time', 'finance', 'GmbH', 'fundraising', 'financing rounds', 'Kapitalerhöhung'],
    expect: ['Anja Riedel', 'Daniel Marquardt'],
  },
];

let found = 0;
let total = 0;
for (const c of cases) {
  const results = searchNetwork({ keywords: c.keywords, limit: 40 });
  const names = results.map((r) => r.name);
  const positions = c.expect.map((n) => `${n} #${names.indexOf(n) + 1 || '–'}`);
  const hits = c.expect.filter((n) => names.includes(n)).length;
  found += hits;
  total += c.expect.length;
  console.log(`${hits === c.expect.length ? 'PASS' : 'MISS'} ${c.request}\n     ${positions.join(', ')}`);
}
console.log(`${found}/${total} expected people retrieved`);
process.exitCode = found === total ? 0 : 1;
