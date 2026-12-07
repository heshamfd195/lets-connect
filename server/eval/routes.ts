// Eval: does each expected person get the expected best route? Expected answers come from a manual read of
// the data (SPEC.md, "How I'll know results are good"). Run after uploading all four exports:
//   node --no-warnings server/eval/routes.ts

import { db } from '../src/db.ts';
import { routesTo } from '../src/relationships.ts';
// [person slug, expected best member, expected strength]
const expected: Array<[string, string, string]> = [
  ['katrin-vogelsang', 'Jonas Weber', 'strong'],
  ['adaeze-okonkwo', 'Lerato Mokoena', 'strong'],
  ['florian-achterberg', 'Lerato Mokoena', 'medium'],
  ['henrik-sandmann', 'Jonas Weber', 'strong'],
  ['bettina-kowalczyk', 'Tom Okafor', 'medium'],
  ['yusuf-demir', 'Priya Nair', 'weak'],
  ['tobias-reinholt', 'Priya Nair', 'strong'],
  ['chiara-benedetti', 'Jonas Weber', 'weak'],
  ['svenja-albrecht', 'Tom Okafor', 'strong'],
  ['rafael-teixeira', 'Priya Nair', 'weak'],
  ['dominik-krause', 'Tom Okafor', 'strong'],
  ['amara-nwosu', 'Lerato Mokoena', 'strong'],
  ['lukas-feldmann', 'Tom Okafor', 'weak'],
  ['anja-riedel', 'Lerato Mokoena', 'medium'],
  ['daniel-marquardt', 'Tom Okafor', 'strong'],
];
let pass = 0;
for (const [slug, member, strength] of expected) {
  const p = db.prepare('SELECT id, name FROM people WHERE id LIKE ?').get(`%/in/${slug}%`) as { id: string; name: string };
  const routes = routesTo(p.id);
  const best = routes[0];
  const ok = best.member === member && best.strength === strength;
  if (ok) pass++;
  console.log(ok ? 'PASS' : 'FAIL', p.name.padEnd(20), '→', routes.map((r) => `${r.member.split(' ')[0]}:${r.strength}(${r.score})`).join(' '), ok ? '' : `   expected ${member}:${strength}`);
}
console.log(`${pass}/${expected.length} routes as expected`);
process.exitCode = pass === expected.length ? 0 : 1;
const s = routesTo((db.prepare("SELECT id FROM people WHERE id LIKE '%svenja-albrecht%'").get() as { id: string }).id)[0];
console.log('summary example:', s.summary);
