# Zdravka — design direction

> Stage: DESIGN · Date: 2026-12-08 · Inputs: [`../01-brief.md`](../01-brief.md),
> [`../02-architecture.md`](../02-architecture.md), ADRs, research in
> [`00-research.md`](00-research.md) (IDs `[S…]`, `[P…]`).

## The situation we design for

A 21-year-old volunteer medic stands between tents at 07:30 with one phone,
46 children, three of whom need medicine now. Signal comes and goes. The sun is
on the screen. A child is pulling at her sleeve. At 21:30 she does the night
check in a dark tent next to sleeping children. On departure day she stands at
a bus with a queue of parents. Later a parent opens a link on a slow phone at a
bus stop.

Every decision below is judged against those four moments.

## Personality

**Steady, exact, quick** — not playful, not clinical, not alarming.

- *Steady*: the interface does not change shape when the network does. Offline
  is a quiet word in a pill, not a red banner.
- *Exact*: times, doses and body sides are unambiguous — tabular figures, a
  typeface that separates `1`, `l` and `I`, laterality from the child's point
  of view, absolute dates beside relative ones.
- *Quick*: the next action is one gesture or one tap away and answers in the
  same frame (local writes, no spinners).

## Principles (testable in review)

1. **The next dose is readable in one second.** On *Dnes*, at 375 × 667 pt and
   the default text size, the current round's time, each child's name, the
   medicine and the dose are visible without scrolling, and the primary action
   is reachable with the thumb of the hand holding the phone. *Test:* screenshot
   at 375 × 667; the round header and its first three rows are above the fold;
   the FAB and every swipe start inside the bottom two-thirds. [S33, P3, P7]
2. **Readable in sunlight and in a dark tent.** Body and secondary text reach
   **7:1** in the light theme; nothing interactive is below 3:1; the dark theme
   uses no pure black and no pure white and is designed, not inverted.
   *Test:* `node docs/design/scripts/contrast.mjs` passes; dark screenshots show
   lighter raised surfaces, not shadows. [S6, S15, S25]
3. **Offline is a state, not an error.** Turning on airplane mode changes the
   sync pill and nothing else: no banner, no disabled buttons, no empty lists.
   The few online-only actions (create camp, invite, parent link) say so where
   they are, before the tap. *Test:* compare `today-*` screenshots with and
   without connectivity; only the pill differs. [ADR-0008, P8]
4. **Nothing medical disappears.** Doses and diary entries are never edited in
   place: a correction is a new entry, the original stays visible and marked
   *opraveno*; a possible double dose is a red card until a person resolves it.
   Undo exists only for 5 s after a swipe. *Test:* the child timeline shows the
   corrected entry; the double-dose card has no dismiss control. [ADR-0008]
5. **Every gesture has a button.** Swipe, long press and drawing each have a
   single-tap path and a screen-reader action that does the same thing.
   *Test:* every flow in the demo script completes with VoiceOver / TalkBack and
   with single taps only. [S16, S22, S38]

## Typography

**One family: Atkinson Hyperlegible Next** (Braille Institute, 2025), used on
the web pages and in the app. [S27, S28]

Why this face for this product:

- **Doses are text.** `1 tableta`, `0,5 ml`, `10 mg`, `Il` in drug names: the
  face was drawn to keep easily confused characters apart (slashed zero, flagged
  one, distinct `I`/`l`), which turns a typographic detail into a safety
  property.
- **Outdoor and tired reading.** Open counters and generous spacing hold up at
  arm's length, in glare and at 200 % text size.
- **Czech.** The Google Fonts build ships a `latin-ext` subset (U+0100–02BA);
  a headless render of *Příliš žluťoučký kůň úpěl ďábelské ódy* and of every
  Czech diacritic in regular and bold confirmed correct glyphs, including the
  apostrophe-form carons on `ď` and `ť`.
- **Numbers.** `font-variant-numeric: tabular-nums` was measured in the browser:
  `1111111111` and `0000000000` render at identical widths with the feature on
  (proportional by default), so times and counts align in columns.
- **Self-hostable.** `next/font/google` lists the family (weights 200–800 and a
  variable axis, subsets `latin` and `latin-ext`); the app loads it with
  `@expo-google-fonts/atkinson-hyperlegible-next` through `expo-font`, which
  runs in Expo Go.

Why not the alternatives:

- **Inter** — excellent UI face, but its `I`/`l`/`1` are close at small sizes
  and it is the default look of a thousand dashboards; nothing in it argues
  for this product.
- **System fonts (SF Pro / Roboto)** — the best native integration, but two
  faces with different numerals means the same dose looks different on the
  medic's and the leader's phone, and the web pages would be a third face. The
  native feel comes from navigation, gestures, sheets and haptics, not from the
  typeface. System chrome (tab labels, status bar, alerts) stays in the system
  font because the OS draws it.
- **A second (mono) family** — not needed: tabular figures cover the columns.

Weights in use: 400 (text), 600 (labels, names), 700 (titles, buttons, times).
500 is loaded only for Android tab labels if the native bar ever uses the app
font.

## Colour concept

- **One accent: first-aid green** (`oklch(0.50 0.125 152)`, `#12773d`), the
  green of the first-aid safety sign. The red cross is a protected emblem in
  Czech law [S54], so the mark is a white cross on green, and the same hue is the
  accent. It is spent on: the primary button, selection, focus, the *given*
  state, the progress ring.
- **Success shares the accent hue** on purpose. A given dose is the product's
  main success; one green keeps the palette to one "go" colour.
- **Status hues carry meaning only:** red = danger (allergy, possible double
  dose, missing declaration), amber = attention (refused, signed too early,
  inexact alarms), blue = information (*not here*, settings notices). Every
  status is also an icon and a word (WCAG 1.4.1).
- **Neutrals are tinted 155°** (towards the accent) at very low chroma, so the
  greys read as "paper in the shade", not as blue-grey software.
- **Dark theme for the night check:** canvas `oklch(0.18 …)` (not black),
  primary text `oklch(0.95 …)` (not white), raised surfaces lighter than the
  canvas, solids carry dark text.
- **Glass is the system's, never ours** [S7]. iOS 26 draws the tab bar and
  navigation bar in Liquid Glass; every surface the app draws is opaque.

## Density

- **Medic screens are list-dense but target-generous**: 72 pt two-line rows,
  hairline dividers instead of cards, hierarchy from weight and colour [S30].
  Only alerts are filled blocks.
- **Parent pages are airy**: one topic per step, 17 px text, 56 px fields, a
  sticky primary button [S42].
- **The landing page is editorial**: left-aligned, one real screenshot, plain
  prose, no feature-card grid.

## Motion personality

**Physical, brief, explanatory.** Motion shows where a thing went: a committed
row settles into its new state, the ring fills by one segment, a pin drops onto
the knee. Springs exist only under a finger (swipe, pin). Feedback is
≤ 200 ms; only sheets and the ring take 300 ms. Repeated actions (each swipe of
a round, keyboard steps on the web) do not get extra animation. Haptics
underline commits and thresholds and are never decoration [S2, S12, S35, S36].
With reduced motion, everything still happens — it just does not move.

## Voice and tone

Czech, formal *vy* (*vykání*) for everyone — the same app is used by a medic,
leaders and parents, often strangers. Plain words, verbs on buttons, the
important word first [S48]. Errors say what happened and what to do next [S46].

House rules:

- **No gendered verb forms about people whose gender the app does not know.**
  Write `Tereza · 19:34`, not *Podala Tereza*; `podpis: Lenka Šťastná`, not
  *podepsala*. Statements about a child avoid past-tense agreement.
- **No declension of names.** Names appear in the nominative, in label
  positions (`Dítě: Tomáš`), never inside a sentence that would need *Tomáše*.
- **Czech plurals via ICU rules:** `1 dítě · 2–4 děti · 5 dětí`,
  `1 čeká · 2 čekají · 5 čeká`, `1 záznam · 2 záznamy · 5 záznamů`.
- **Numbers and dates in `cs-CZ`:** `7:30` in running text and `07:30` in
  aligned columns; `pá 17. 7.`; `12.–25. 7. 2026`; `0,5 ml`; `1 234` with a
  narrow no-break space; relative dates (`včera`) always with the absolute date
  on long press / hover.
- **No exclamation marks, no emoji, no blame.** Not *Chyba!* but what happened.
- **String expansion:** English is planned. Labels must survive +40 % width:
  no fixed-width buttons, two-line wrap allowed in rows, truncation only for
  names with the full name in the accessibility label.

Example copy (Czech UI; English gloss for reviewers):

| Moment | Czech (UI) | Gloss |
|---|---|---|
| Primary button | **Uložit klíště** | Save tick |
| Swipe labels | **Podáno** · **Odmítnuto** · **Není tu · připomenu za 60 min** | Given · Refused · Not here, reminder in 60 min |
| Empty state (*Dnes*) | **Dnes žádné léky ani kontroly.** Kola se objeví, až dítěti přidáte lék s časem podání. *[Přidat lék]* | No medicines or checks today. Rounds appear once you add a medicine with a time. |
| Empty state (*Došlé*) | **Všechno vyřízeno.** Nové dotazníky a prohlášení od rodičů se objeví tady. Odkaz pro rodiče pošlete z karty dítěte. | All done. New questionnaires and declarations appear here. Send the parent link from the child's card. |
| Offline (pill) | **Offline · 2 čekají** | Offline · 2 waiting |
| Error (online-only action) | **Odkaz pro rodiče potřebuje signál.** Vytvoříme ho, až bude telefon online — nebo to zkuste znovu u brány. *[Zkusit znovu]* | The parent link needs signal. … |
| Error (parent form) | **Napište dávku, např. 10 mg nebo 1 tableta.** | Write the dose, e.g. 10 mg or 1 tablet. |
| Error (declaration window) | **Prohlášení jde podepsat až v sobotu 11. 7.** Zákon chce podpis nejdříve den před odjezdem. Odkaz si nechte, bude fungovat. | You can sign from Saturday 11 July. The law requires it no earlier than the day before departure. |
| Confirmation (destructive) | **Odebrat dítě z tábora?** Anna Malá · Lišky. Záznamy zůstanou v deníku, dítě zmizí ze seznamů a kol. *[Odebrat] [Zrušit]* | Remove the child from the camp? (name in the nominative, as a label) Records stay in the diary… |
| Success toast | **Podáno · Matyáš Procházka** *[Zpět]* | Given · Matyáš Procházka [Undo] |
| Success (parent) | **Hotovo, prohlášení dorazilo zdravotníkovi.** Můžete zavřít stránku. Po táboře tu najdete zprávu. | Done, the declaration reached the medic. … |
| Demo notice (web pages, app lists) | **Ukázková data · nejde o právní ani zdravotní radu** | Demo data · not legal or medical advice |
| Lock-screen notification | **07:30 · Ranní léky: 3 děti** | (no names, no health data — ADR-0009) |
