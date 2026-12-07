# Example request outputs

The six requests from the brief, run through Let's Connect on 7 Dec 2026.

**How these were produced**
- **Data:** all four members' exports were uploaded and cleaned (528 people). Search covers all four members' networks.
- **Retrieval:** the `search_network` code (`server/src/search.ts`), called with the keywords below, top 12 candidates.
- **Judging and ranking:** done by Claude (the LLM layer) following the `find_people` instructions in `server/src/mcp.ts`, using only what the tool returned.
- **The asker** is chosen per request so routes can say "you".
- **Honesty note:** these were run from the build session, not a fresh Claude Code session, and the keywords were written by someone who already knew the expected answers (see SPEC.md, "How I'll know results are good"). A fresh session choosing its own keywords is the stronger test.

Route strength comes from message patterns and Google Contacts notes (`server/src/relationships.ts`). Message and note text are never shown.

---

## 1. Angel investors in Berlin who have backed B2B SaaS at pre-seed
*Asked by Lerato. Keywords: angel, invest, investor, pre-seed, first cheque, B2B, SaaS, software, Berlin, portfolio*

| # | Person | Why they fit | Best route |
|---|---|---|---|
| 1 | **Katrin Vogelsang**, Angel investor, Berlin | 40+ pre-seed/seed B2B SaaS investments; writes €25–50k first cheques, mostly in Berlin (portfolio: Moss, Kenjo, Fieldsense) | **Jonas, strong** (11 messages, mostly personal, last Oct 2026). You: weak (one message) → **ask Jonas** |
| 2 | **Adaeze Okonkwo**, CEO @ Quillbase, Business Angel, Berlin | Backs pre-seed B2B SaaS founders, often as first cheque; in the Atlantic Labs angel syndicate | **You, strong** (13 messages, mostly personal) → reach out directly |
| 3 | **Florian Achterberg**, VP Operations @ Personio, Berlin | Angel invests in early B2B software (pre-seed and seed), ~15 investments | **You, medium** (5 messages, networking) |

**Possible, unconfirmed:** Moritz Lindqvist, "Business Angel", Berlin. His profile says nothing about B2B SaaS or pre-seed. Route: Jonas, weak.
**Excluded:**
- Lena Brückner: angel, but consumer/D2C in Munich.
- VC investment managers (Creandum, Visionaries Club, IBB): funds investing at Series A+, not angels.
- Founders whose profiles say "backed by great angels": they're backed by angels, not angels themselves.

## 2. Someone who has scaled a sales team in DACH from zero to 20+ people and could advise us
*Asked by Lerato. Keywords: sales, DACH, from 0, from scratch, built, grew the team, scaled, CRO, Head of Sales, VP Sales, advising*

| # | Person | Why they fit | Best route |
|---|---|---|---|
| 1 | **Henrik Sandmann**, VP Sales @ Pliant, Berlin | First sales hire at Mondu in 2021, built the DACH team to 28 AEs and SDRs in two years; now doing it again at Pliant | **Jonas, strong** (10 messages, mostly personal). You: weak → **ask Jonas** |
| 2 | **Bettina Kowalczyk**, Fractional CRO, Munich | Grew Personio's DACH sales team from 3 to 40; now advises seed–Series A companies on their first sales team (best fit for "advise us") | **Tom, medium** (4 messages, networking; in his contacts, met in person) |
| 3 | **Yusuf Demir**, Regional Director Sales DACH @ Celonis, Munich | Built Celonis' Mittelstand sales team from scratch, now 24 people | Priya, **weak** (one message) |

**Trade-off:** Bettina is the best fit for advice, but Henrik has the strongest route.
**Excluded:**
- Marcus Whitfield: scaled a team from 5 to 60, but in the US.
- Heads of Sales with no evidence of building a team from zero.

## 3. Senior backend engineers with Python and Postgres who might be open to a new role
*Asked by Priya. Keywords: backend, Python, Postgres, PostgreSQL, senior, open to, OpenToWork, looking for, next role, opportunities*

| # | Person | Why they fit | Best route |
|---|---|---|---|
| 1 | **Tobias Reinholt**, Senior Backend Engineer, Berlin | 8 years; Python, FastAPI, PostgreSQL. Left Tier Mobility in Oct 2026 and is looking for his next role in Berlin | **You, strong** (11 messages, mostly personal) |
| 2 | **Chiara Benedetti**, Backend Engineer, Berlin | #OpenToWork; 6 years Python, Postgres, AWS; Kenjo is winding down its Berlin office | Jonas, weak (one message) |
| 3 | **Ifeoma Adeyemi**, Senior Software Engineer @ Raisin, Berlin | Python/Django, Postgres, Kafka; open to new opportunities **from Q1 2027** (later, not now) | You, weak (one message) |

**Strong fit, but no sign of wanting to move:** Paweł Zieliński (Staff Engineer @ Forto, "Python and PostgreSQL person"). Route: you, medium; Tom, medium.
**Excluded:**
- Mia Sommerfeld: Python and Postgres, but a student looking for internships.
- Senior backend engineers using other stacks (Rust, Kotlin, Go).

## 4. Who could introduce me to someone at Zalando working on logistics or supply chain?
*Asked by Lerato. Keywords: Zalando, logistics, supply chain, fulfilment, operations*

| # | Introducer → person | Why | Strength |
|---|---|---|---|
| 1 | **Tom → Svenja Albrecht**, Director Logistics Operations @ Zalando, Berlin | Leads logistics operations at Zalando | **Tom, strong**: close personal relationship in his contacts; 6 messages, mostly personal |
| 2 | **Tom → Dominik Krause**, Head of Ops @ Forto (ex-Zalando), Hamburg | Not at Zalando now, but spent 6 years in Zalando's fulfilment network team and is "still close to the team" | **Tom, strong**: close personal relationship; 12 messages |
| 3 | **Priya → Rafael Teixeira**, Supply Chain Analytics @ Zalando, Berlin | Works on supply chain at Zalando | Priya, weak (one message) |

**Answer:** ask **Tom** to introduce you to Svenja directly. Dominik is a second path through Tom.
**Excluded:** supply-chain and operations people at other companies.

## 5. Climate tech founders who raised a seed round in the last two years
*Asked by Jonas. Keywords: climate, carbon, battery, energy, cleantech, founder, seed, raised, round. Today = 7 Dec 2026, so the window is Dec 2024 onwards.*

| # | Person | Why they fit | Best route |
|---|---|---|---|
| 1 | **Amara Nwosu**, Founder @ Brightloop (battery recycling), Berlin | Climate tech; closed the seed round in March 2026, led by Speedinvest | **Lerato, strong** (6 messages, mostly personal). Tom: medium |
| 2 | **Ole Thomsen**, Co-Founder @ Ostrom (green energy), Berlin | Raised a €6m seed in 2025 to make home energy simple and green | **You, medium** (4 messages, both ways) |
| 3 | **Lukas Feldmann**, CTO & co-founder @ Fieldsense (soil carbon measurement), Munich | Raised a €2.5m seed in 2025 from Extantia and angels | Tom, weak (one message) |

**Also relevant:** Uludağ Mansız, co-founder & CTO of Ostrom. Same company and round as Ole, but his own profile doesn't mention it. Route: **Tom, strong**.
**Excluded:**
- **Greta Lindholm** (Nuvanta, carbon accounting): raised her seed in 2021, outside the window, even though you know her well (strong).
- Katrin Vogelsang and Anja Riedel: investors and finance people, not climate founders.
- Founders of non-climate companies.

## 6. A fractional CFO with experience of fundraising for German GmbHs
*Asked by Lerato. Keywords: fractional, CFO, interim, part-time, finance, GmbH, fundraising, financing rounds, Kapitalerhöhung*

| # | Person | Why they fit | Best route |
|---|---|---|---|
| 1 | **Anja Riedel**, Fractional CFO, Berlin | Part-time CFO for 3–4 startups at a time; ran 12 financing rounds for German GmbHs, including the notary process and cap tables | **You, medium** (4 messages, networking). Jonas: weak |
| 2 | **Daniel Marquardt**, Interim / part-time CFO, Hamburg | Former CFO at Cargoboard; now interim CFO for growth companies in Germany. GmbH fundraising isn't stated explicitly | **Tom, strong** (close personal relationship; 12 messages) |

**Trade-off:** Anja is the better fit and you already know her. Daniel has the warmest route, through Tom.
**Excluded:**
- Bettina Kowalczyk: a fractional CRO, not a CFO.
- Ursula Bach: an in-house CFO at Siemens, not fractional.
- Finance managers.
- A tax adviser (Steuerberater): not a CFO.

---

## What this run showed
- **All 16 expected people were found and ranked as expected.** Every trap from the data analysis was excluded.
- **New finding:** the expected list for request 5 was incomplete. **Ole Thomsen** (Ostrom, €6m seed in 2025) is a valid answer that the manual analysis missed. The search found what a keyword-only check of my own expectations would not have.
- **Fit and route often pull against each other** (requests 2 and 6). The output shows both instead of hiding one.
