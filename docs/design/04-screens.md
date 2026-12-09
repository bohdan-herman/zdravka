# Zdravka — screens

> Components: [`03-components.md`](03-components.md) · Tokens:
> [`02-design-system.md`](02-design-system.md) · Platforms:
> [`05-native-platforms.md`](05-native-platforms.md).
> Prototypes: [`prototypes/`](prototypes/) · Screenshots: [`screenshots/`](screenshots/).
>
> Widths: **phone** = iOS 393 pt / Android 412 dp (and 375 for the smallest
> supported); **tablet** = 768 pt (iPad in Expo Go, large Android); **desktop**
> = ≥ 1280 px (web pages only — the app has no desktop).
> State keys used in every table: **first-run empty · no results · loading ·
> partial · recoverable error · unrecoverable · offline · no permission ·
> success**. "—" means the state cannot occur on that screen, with the reason.
> All copy is Czech UI; people, children and health data are fictional.

---

## A. Native app (medic, leader)

### A1. Dnes (Today) — hero

Prototype: [`prototypes/today.html`](prototypes/today.html) ·
Screenshots: `today-ios-light|dark.png`, `today-android-light|dark.png`,
`today-undo-ios-light|dark.png`, `today-empty-ios-light.png`,
`today-ios-more-contrast-light.png`.

**Purpose:** give the right dose to the right child now and record it.
**Primary action:** swipe a dose row (tap for the sheet).

**Hierarchy (ranked):** 1 safety alerts (possible double dose, then reminder
permission problems) · 2 the current or overdue round with its rows · 3 tick
and other follow-up checks due today · 4 later rounds today · 5 *Zapsat*.

```
Phone (393)                                  
┌───────────────────────────────────────────┐
│ 7:41                         ✈ ▭          │ status (airplane = offline)
│                     [☁̸ Offline · 2 čekají]│ sync pill (header trailing)
│ Dnes                                      │ large title (iOS) / 28 title (Android)
│ pá 17. 7. · den 6 ze 14 · Bobří řeka 2026 │
│┌─────────────────────────────────────────┐│
││⚠ Možná dvojitá dávka          Vyřešit › ││ danger callout, one tap target
││  Jakub Veselý · Zyrtec, čt 19:30        ││
││  Tereza 19:34 · Jana 19:41              ││
│└─────────────────────────────────────────┘│
│ (◔1/3) PRÁVĚ TEĎ                          │ ring 44 + tag
│        07:30 Ranní léky                   │ title-2 tabular
│ ─────────────────────────────────────────  │
│ ● Anička Dvořáková            Podáno      │ given
│   Ventolin · 2 vdechy      07:32 · Tereza │
│ ○ Matyáš Procházka                        │ open → swipe
│   Euthyrox · 50 µg, nalačno               │
│ ○ Sofie Králová ⚠alergie               ›  │
│   Medikinet · 10 mg, 1 tableta            │
│ → podáno  ← odmítnuto  ⇇ dlouze: není tu  │ hint (first 3 swipes)
│ Kontroly                                  │
│ ⌕ Eliška Černá                   dnes  ›  │
│   Klíště, pravé podpaží · kontrola den 3  │
│ Další kola                                │
│ 12:00 Polední léky              1 dítě ›  │
│ 19:30 Večerní léky              4 děti ›  │
│ 21:00 Na noc                    2 děti (+)│ FAB (iOS round / Android extended)
│ [ Dnes | Děti | Došlé³ | Tábor ]          │ native tabs
└───────────────────────────────────────────┘
```

- **Phone:** as above; round rows are full-bleed; the FAB floats over the
  list's last 72 pt (list has 120 pt bottom inset so the last row clears it).
- **Tablet (768):** two columns — left 360: alerts, rounds list (each round a
  row with ring); right: the selected round's rows (default: current). Follow-
  ups and later rounds move under the rounds list. FAB stays bottom-trailing of
  the right pane.
- **Leader:** same screen; with the per-device setting *Moje oddíly* (local
  only, picked from the existing group names — no schema change) the rounds
  show only those groups' children; medic-only actions hidden in the sheet.

**Round selection logic:** "current" = earliest round today with open slots
whose time is ≤ now + 30 min; overdue rounds (> 30 min late with open slots)
stay at the top with *PO ČASE*; a finished round collapses to one line
(*07:30 Ranní léky · hotovo 3/3*).

| State | Design |
|---|---|
| First-run empty (no plans) | Icon `sun`, *Dnes žádné léky ani kontroly.* *Až přidáte dítěti lék s časem podání, objeví se tady jako kolo s připomínkou. Úraz nebo klíště zapíšete tlačítkem Zapsat.* [*Přidat lék*] (medic) — leaders get the text without the button. Screenshot `today-empty-ios-light.png`. |
| Quiet day (plans exist, nothing left today) | Rounds collapsed as *hotovo*, then *Zítra 07:30 · Ranní léky · 3 děti*. No celebration. |
| No results | — (no search on this screen) |
| Loading | Local DB answers in one frame; skeleton only on first sync of a joined or demo camp (ring + header + 3 rows, static). |
| Partial | Sync running: rows from other devices appear in place without reordering the row under the finger (updates are deferred while a gesture is active). |
| Recoverable error | Local write failed (disk full): toast *Záznam se nepodařilo uložit — v telefonu není místo. Uvolněte místo a zkuste to znovu.*, row returns to open. |
| Unrecoverable | Camp purged (410) or membership revoked (403): full-screen *Tento tábor už v telefonu není* with the reason and *Zpět na začátek*. |
| Offline | Only the sync pill changes (*Offline* / *Offline · 2 čekají*); queued rows show a clock before the time. Nothing disabled. |
| No permission | Notifications denied: info callout *Připomínky jsou na tomto telefonu vypnuté. Kola uvidíte tady, ale telefon nezazvoní.* [*Otevřít nastavení*]. Android exact alarms refused: amber callout *Připomínky mohou přijít pozdě* [*Povolit*]. Max two callouts. |
| Success | Swipe commit: haptic + circle fill + ring step + undo toast (`today-undo-*`). Round complete: ring turns to check, header greys, collapses after 2 s. |

**Microinteractions:** swipe (spring-snap, thresholds 28 % / 62 %) · ring
advance 300 ms `ease-out` · undo toast in 200 ms `ease-out`, out 150 ms
`ease-in` · sync pill width morph 150 ms · notification tap opens *Dnes*
scrolled to that round with the round header highlighted (`accent-subtle`
fading out over 1 s; none with reduced motion).

**Keyboard (iPad / Android with keyboard):** ↑/↓ move between dose rows,
→ given, ← refused, ⇧← not here, Enter opens the sheet, ⌘Z / Ctrl+Z undo,
N = *Zapsat*. No animation on keyboard commits.

**Edge content:** 12 children in one round (list just grows; ring segments stay
readable up to 20, beyond shows a solid arc) · long names
*Bára Šťastná-Vondráčková* (truncate name, never the dose) · long medicine
*Medikinet retard 20 mg, 1 tableta ráno po jídle, nekousat* (wraps to 2 lines)
· 6 rounds in a day (later rounds stay one line each) · midnight rounds
(*00:30 Noční*) belong to the day they were planned for · DST weekend (times
are wall clock; ADR-0008).

### A2. Dose sheet (tap on a dose row) and PRN log

**Purpose:** record a dose without gestures; see the slot history.
**Primary action:** *Podáno*.

Phone: medium-detent sheet: child name (title-3) + group; allergy strip if any;
medicine (body 700), dose, route, instructions (*nalačno, zapít vodou*);
buttons stacked full width: *Podáno* (primary 56), *Odmítnuto*, *Není tu ·
připomenu za 60 min*, *Jiné…* (skipped + required note); history (*07:41 Podáno
· Jana · čeká na odeslání*). Tablet: centred form sheet 540.

PRN (*Zapsat → Lék podle potřeby*): child picker → the child's as-needed
medicines as large rows (*EpiPen 0,3 mg*, *Paralen 500 mg*) + *Jiný lék* →
dose prefilled from the plan, time *teď* → *Zapsat podání*.

States: offline = same; plan discontinued meanwhile (sync) = banner in the
sheet *Lék byl mezitím ukončen (Tereza, 8:02). Podání přesto zapsat?*;
leader on a medic-only plan = buttons replaced by *Tento lék podává jen
zdravotník.* Success = sheet closes, toast with undo.

### A3. Resolve a possible double dose

**Purpose:** a person decides what happened; nothing is deleted (US-08).
**Primary action:** *Uložit rozhodnutí*.

Sheet (large): title *Možná dvojitá dávka*; facts block: child, medicine, slot
(*čt 16. 7. · 19:30*), the two records (*Tereza · 19:34 · telefon Tereza*,
*Jana · 19:41 · telefon Jana*); step 1 *Zkontrolujte dítě.* (static
instruction with the child's group and guardian call button); radio *Podána
jedna dávka · Podány dvě dávky · Nejasné*; note (required for *dvě* and
*nejasné*, placeholder *Co jste udělali, např. kontrola po hodině, volán
rodič*); *Uložit rozhodnutí*.
After saving: the card on *Dnes* becomes a one-line resolved row for the rest of
the day; the entry appears in the child's timeline and the parent report.
States: offline = works (append-only), shows queued; already resolved on
another phone (sync) = sheet shows the other resolution and *Přidat poznámku*.
Edge: three devices recorded *given* → lists all three.

### A4. Zapsat — entry composer (US-09)

**Purpose:** log an incident in ≤ 3 taps + text. **Primary:** *Uložit*.

Flow: FAB → kind sheet (6 large rows with icons: *Úraz · Nemoc · Klíště · Lék
podle potřeby · Poznámka · Kontakt s rodičem*) → child (skipped if opened from a
child card) → form. Form (iOS large sheet / Android full-screen dialog):
*Dítě* row · *Kdy* (*Teď · 14:20*, tap → picker, camp time) · kind-specific
fields · *Co se stalo* (summary, 140 chars, required) · *Podrobnosti*
(optional) · *Rodiče uvidí ve zprávě* switch (default on; off for e.g. an
observation the medic keeps internal — the report lists only visible entries)
· sticky *Uložit*.
Kind fields: Úraz → optional body map mini (tap opens A5 in "place" mode) +
*Ošetření*; Nemoc → *Teplota* (°C, numeric, 34–43, decimal comma); Kontakt
s rodičem → *S kým* + *Jak* (telefon / osobně / zpráva).
States: validation error (summary empty) → inline + focus; offline → saves
locally, pill shows queue; discard with changes → confirmation. Success →
sheet closes, toast *Zapsáno · Tomáš Novák* + *Zobrazit*.
Edge: free text with emoji or very long text (4000 max, counter appears at
3600); time in the future → *Čas je v budoucnosti. Opravdu?* inline warning.

### A5. Klíště — tick on the body map (US-10) — hero

Prototype: [`prototypes/tick.html`](prototypes/tick.html) · Screenshots:
`tick-ios-light|dark.png`, `tick-android-light|dark.png`.

**Purpose:** record where and when a tick was found and schedule the checks.
**Primary action:** long-press the bite location, then *Uložit klíště*.

**Hierarchy:** 1 body map with the pin and region · 2 front/back · 3 child and
time · 4 *Odstraněno celé* · 5 consequence (checks) next to the save button.

```
Phone (iOS large sheet; Android full-screen dialog)
┌───────────────────────────────────────────┐
│ Zrušit            Klíště                  │  (Android: ×  Nové klíště)
│ Dítě   Tomáš Novák · Vydry             ›  │
│ Kdy    Dnes 7:44                 Změnit   │
│ [ Zepředu |  Zezadu ]                     │
│                  ◯                        │
│                 /█\                       │
│          P     / █ \      L               │  P/L = child's right/left
│               ▕  █  ▏                     │
│                ▕ ▏▕ ▏  ┌levé koleno┐      │  inverse label above pin
│                ▕ ▏▕●▏  └────▾─────┘       │  accent pin + halo
│                 ▔  ▔                      │
│ Podržte prst na místě přisátí · Vybrat ze seznamu
│ Odstraněno celé                      (●━) │
│───────────────────────────────────────────│ sticky footer
│ 🗓 Kontroly po 20. 7. a pá 31. 7. (po táboře → zpráva rodičům)
│ [            Uložit klíště             ]  │
└───────────────────────────────────────────┘
```

- **Tablet:** body map left (60 %), form right; save in the form column.
- Opened from a child card: child preset; from Today's FAB: child picker first.

| State | Design |
|---|---|
| First-run empty | Map without pins, hint *Podržte prst na místě přisátí*; *Uložit* enabled but asks for a place: *Ukažte na mapě, kde klíště bylo.* |
| No results | Region list search (*Vybrat ze seznamu*): *Oblast „…“ neznáme. Vyberte nejbližší, nebo zapište místo do poznámky.* |
| Loading | — (local) |
| Partial | Pin placed but *Kdy* in the past > 24 h → follow-up dates recomputed and shown before saving. |
| Recoverable error | Save failed locally → toast + keep the form. |
| Unrecoverable | — |
| Offline | Same; queued. |
| No permission | Leader: allowed (append-only). |
| Success | Sheet closes; toast *Klíště zapsáno · Tomáš Novák*; *Dnes* gains *Kontrola klíštěte · den 3* on 20. 7.; follow-ups after the camp end go to the report (shown in the footer copy before saving). |

**Microinteractions:** long press 350 ms → `spring-pin` drop + haptic;
drag adjusts with region ticks; segment switch keeps the pin on its view (a
pin on the back is shown as a small marker on the segment label *Zezadu · 1*).
**Keyboard:** Tab to *Vybrat ze seznamu*; arrows move the pin 2 % per press
when the map is focused (with region announcements).
**Edge:** several ticks at once → after save, *Přidat další klíště* keeps child
and time; tick at a boundary (knee/popliteal) → the region with the nearest
centre, editable via the list; children 6–15 years share one neutral figure.

### A6. Follow-up check (den 3 / den 14)

Sheet from *Dnes → Kontroly*: child, place (*levé koleno*, mini map), when
the tick was found, radio *V pořádku · Zarudnutí · Horečka · Jiné* + note
(required unless *V pořádku*), *Uložit kontrolu*. *Zarudnutí* or *Horečka*
shows an info line *Informujte rodiče — kontakt je v kartě dítěte* with the
call button (Act 258/2000 Sb. § 11 [S53]). Overdue checks stay on *Dnes* with
*PO TERMÍNU* until done.

### A7. Děti (children list, US-03)

**Purpose:** find a child fast. **Primary:** tap a child; medic: *Přidat dítě*
(header `+`).

Phone: large title *Děti* + count (*46*), search in the header, sort toggle
(*Podle oddílu · Podle příjmení*), sections by group with sticky headers.
Rows: name, second line allergies in `danger-text` or *bez alergií* + age;
trailing pill icon if medicines today. Tablet: list + child card split.

| State | Copy / design |
|---|---|
| First-run empty | *Zatím žádné děti.* *Přidejte dítě ručně, nebo pošlete rodičům odkaz a údaje vyplní sami.* [*Přidat dítě*] |
| No results | *Nikdo se jménem „Šimo“ není.* *Hledání nerozlišuje diakritiku. Zkuste příjmení nebo oddíl.* |
| Loading | First sync skeleton (8 rows). |
| Partial | Child added offline on this phone: clock icon until synced. |
| Recoverable error | Sync conflict on a child edit → pill *1 problém*. |
| Offline | Unchanged. |
| No permission | Leader: no `+`, no edit; list identical. |
| Success | New child appears in its group with a 1 s `accent-subtle` highlight. |
Edge: 200 children (FlashList), groups of 1, names with diacritics sorted by
Czech collation (`Intl.Collator('cs')`: *Č* after *C*, *Ch* after *H*).

### A8. Karta dítěte (child card, US-12) — hero

Prototype: [`prototypes/child.html`](prototypes/child.html) · Screenshots:
`child-ios-light|dark.png`, `child-android-light|dark.png`.

**Purpose:** everything critical about one child, now. **Primary action:** call
the guardian / *Zapsat* for this child.

**Hierarchy:** 1 critical strip (allergies, medicines, insurer, guardian +
call) · 2 timeline (*Deník*) · 3 body map (*Tělo*) · 4 documents.

```
Phone
┌───────────────────────────────────────────┐
│ ‹ Děti                          🔗   ⋯    │ link = parent link sheet
│ Tomáš Novák                               │ title-1
│ 10 let · Vydry · nar. 3. 5. 2016          │
│┌⚠ Alergie: arašídy───────────────────────┐│ danger callout (only if allergies)
││  Anafylaxe. Adrenalinové pero je v      ││
││  lékárničce, krabička T. N.             ││
│└─────────────────────────────────────────┘│
│ Léky        Zyrtec 10 mg · 19:30          │
│             EpiPen 0,3 mg · při anafylaxi │
│ Pojišťovna  111 · VZP                     │
│ Zástupce    Petra Nováková          (📞)  │ 48 call button
│             +420 777 123 456              │
│ [ Deník | Tělo · 2 | Dokumenty · 2 ]      │
│ Dnes                                      │
│ 07:44  Klíště · levé koleno               │
│        Odstraněno celé…                   │
│        🗓 Kontroly po 20. 7. a pá 31. 7.  │
│        🕒 Tereza · čeká na odeslání        │
│ Středa 15. 7.                             │
│ 19:32  Podáno · Zyrtec 10 mg              │
│ 14:26  Úraz · odřený pravý loket          │
│ 14:20  Úraz · odřené pravé koleno [opraveno] (struck through)
│                                       (+) │
└───────────────────────────────────────────┘
```

- **Critical strip on scroll:** collapses into a sticky one-line bar under the
  header: *⚠ arašídy · Zyrtec 19:30 · 📞* (allergy first, always visible).
- **Tělo:** body map front/back with numbered pins + list of places and dates.
- **Dokumenty:** grid of thumbnails 2 columns (kind, source *od rodiče* /
  *vyfoceno*, date, status *čeká na nahrání* / *v telefonu* / *jen online*),
  *Vyfotit dokument* button. Leaders never see this segment.
- **Tablet:** strip and segments left (360), selected segment content right.
- **Corrections (US-11):** long press an entry → *Opravit záznam* (opens the
  composer prefilled; saving appends a correction); the original stays, struck
  through, tagged *opraveno*, with *→ oprava 14:26* link.

| State | Design |
|---|---|
| First-run empty (new child) | Strip shows *Bez alergií · Žádné léky · Pojišťovna neuvedena* (explicit "none", never blank); Deník: *Zatím žádné záznamy. Úraz, klíště nebo kontakt s rodičem zapíšete tlačítkem Zapsat.* |
| No results | — |
| Loading | Older timeline pages: footer spinner *Načítám starší záznamy…* |
| Partial | Documents not yet downloaded: thumbnail placeholder + *Stáhne se na Wi-Fi* [*Stáhnout teď*]. |
| Recoverable error | Document download failed: *Dokument se nestáhl. Zkusíme to znovu na Wi-Fi.* |
| Unrecoverable | Child removed on another device: *Dítě bylo z tábora odebráno (Tereza, 8:02). Záznamy zůstávají v deníku.* |
| Offline | Unchanged; parent-link button shows *potřebuje signál* in its sheet. |
| No permission | Leader: no edit, no documents, no parent link. |
| Success | New entry slides into *Dnes* group (200 ms) with a highlight. |
Edge: 8 allergies (strip shows the first two + *a další 6*, tap expands);
no guardian phone (*Telefon chybí — doplňte v úpravách*); child left early
(*Odjezd 18. 7. 10:00* grey banner — a noun, not the gendered *Odjel*; rounds exclude them).

### A9. Child editor and plan editor (US-03, US-04, medic)

Full-screen form (both platforms), sections *Dítě* (jméno, příjmení,
narození — three numeric fields den/měsíc/rok, oddíl), *Zdraví* (alergie,
chronická onemocnění, poznámky), *Zákonný zástupce* (jméno, telefon),
*Pojišťovna* (select). Plan editor: *Lék* (název), *Dávka* (as prescribed —
helper *Aplikace dávky nepočítá.*), *Podání* (route segmented), *Kdy*
(time chips + *Přidat čas*, or *Jen podle potřeby*), *Od – do* (dates within
the camp), *Pokyny*. Prefilled from a parent submission: each prefilled field
shows *od rodiče* in `info-text` until edited; a top info callout *Údaje
z dotazníku (Petra Nováková, 10. 7.). Zkontrolujte je.*
States: conflict on save (another medic changed it) → *Sync problems* entry
with *Použít znovu*; validation errors inline. Success → toast *Uloženo*.

### A10. Odkaz pro rodiče (parent link, US-13)

Sheet from the child card: explains *Rodič vyplní zdravotní dotazník a v den
odjezdu podepíše prohlášení. Odkaz je jen pro toto dítě.*; primary *Sdílet
odkaz* (system share sheet with a prefilled Czech message); secondary
*Kopírovat*; status (*Odesláno 8. 7. · otevřeno 9. 7. · dotazník vyplněn*);
*Zrušit a vytvořit nový* (confirmation). Offline: primary disabled with the
reason in the sheet: *Odkaz se vytváří na serveru, potřebuje signál.* Error:
*Odkaz se nepodařilo vytvořit. Zkuste to znovu.*

### A11. Došlé (inbox, US-16) — hero

Prototype: [`prototypes/inbox.html`](prototypes/inbox.html) · Screenshots:
`inbox-ios-light|dark.png`, `inbox-android-light|dark.png`.

**Purpose:** triage what parents sent. **Primary action:** *Převzít* (accept
into the child card / plan).

**Hierarchy:** 1 departure board summary (in the declaration window) · 2 unread
submissions, newest first · 3 flagged · 4 handled.

```
Phone
┌───────────────────────────────────────────┐
│                     [☁✓ Synchronizováno]  │
│ Došlé                                     │
│┌Tabule odjezdu              dnes v 9:00 ›┐│ only on the day before + departure day
││▆▆▆▆▆▆|▆|▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆  ││ red | amber | green, missing first
││6 chybí · 2 příliš brzy · 38 platných z 46││
│└─────────────────────────────────────────┘│
│ [Nepřečtené · 4 | Vše | Označené · 1]     │
│ ● Adéla Šťastná-Vondráčková          7:38 │
│   Prohlášení o bezinfekčnosti · Lišky     │
│   ✓ Platné · podpis: Lenka Šťastná, 7:36  │
│ ●▶ Převzít │ Tomáš Novák            7:21  │ swipe right in progress
│            │ Změna léků · Vydry           │
│ ● Kryštof Růžička                    7:02 │
│   ⚠ Příliš brzy · podepsáno už pá 10. 7.  │
│ [ Dnes | Děti | Došlé⁶ | Tábor ]          │ badge = missing declarations today
└───────────────────────────────────────────┘
```

- **Badge rule:** outside the declaration window = unread count; on the day
  before and on departure day = children without a valid declaration (the
  tab's accessible label says which: *Došlé, 6 dětí bez platného prohlášení*).
- **Detail** (tap): parent's answers as a definition list, changes against the
  child card highlighted (*Nový lék*, *Změna alergií*), photos, signature image
  for declarations, actions *Převzít* · *Bez změn* · *Označit*.
- **Tablet:** list left, detail right.

| State | Design |
|---|---|
| First-run empty | *Zatím nic nedošlo.* *Pošlete rodičům odkaz z karty dítěte — dotazníky a prohlášení se objeví tady.* (iOS Expo Go adds: *Na iPhonu se nové položky ukážou po otevření aplikace.*) |
| Inbox zero | *Všechno vyřízeno.* + last handled time. |
| No results | Filter *Označené* empty: *Nic označeného.* |
| Loading | First sync skeleton (board + 4 rows). |
| Partial | Photo attached but not downloaded: *foto se stáhne na Wi-Fi*. |
| Recoverable error | Accept opens an editor whose child was removed: *Dítě už v táboře není. Položku můžete jen archivovat.* |
| Offline | Triage works (reviews are append-only and queue); new submissions cannot arrive — pill shows *Offline*, the board shows *Stav ze 7:20*. |
| No permission | Leaders do not have this tab. |
| Success | Accept → editor opens prefilled; on return the row shows *Převzato* and leaves *Nepřečtené* after 1 s. |
**Push (Android):** *Došlé: 1 nové* — tap opens Došlé. **Edge:** 40
declarations in 20 minutes (list grows; the board updates counts; no toast per
item) · a parent submits twice (both shown, newest marked *nahrazuje 7:02*).

### A12. Tabule odjezdu (departure board, US-17) — hero

Prototype: [`prototypes/departure.html`](prototypes/departure.html) ·
Screenshots: `departure-ios-light|dark.png`, `departure-android-light|dark.png`.

**Purpose:** at the bus, see who cannot board yet. **Primary action:** call the
guardian of a missing child.

**Hierarchy:** 1 three counts (missing / too early / valid) as big tabular
numbers [P7] · 2 data freshness · 3 *Chybí* list with call/resend · 4 *Příliš
brzy* · 5 *Platná* (collapsed).

Phone: pushed from Došlé (tab bar stays); title *Tabule odjezdu*; subtitle
*ne 12. 7. · autobus v 9:00 · prohlášení platí 11.–12. 7.*; three-column
summary with dividers; freshness line; grouped list; header search (*Hledat
dítě*) when > 20 rows. Tablet: summary across the top, three columns
side by side.

| State | Design |
|---|---|
| First-run empty (no children) | *Na tabuli zatím nikdo není. Přidejte děti a pošlete rodičům odkazy.* |
| Before the window | *Prohlášení jde podepsat od so 11. 7.* + count of links sent / opened. |
| All valid | Big *46 / 46* in `success-text`, *Všechna prohlášení jsou platná.* |
| No results | Search: *Nikdo takový na tabuli není.* |
| Loading | — (local) |
| Partial / stale | Pill *Stav ze 7:20* + line *Slabý signál. Podpisy po 7:20 se ukážou po synchronizaci.* |
| Recoverable error | Resend link offline: *Odkaz pošlete, až bude signál. Zatím můžete zavolat.* |
| Offline | Works from the last sync (US-17). |
| No permission | Medic only. |
| Success | A newly valid child moves from *Chybí* to *Platná* with a 200 ms height change; counts tick (no count-up animation). |
**Edge:** signed at 23:59 the day before (valid) · signed on departure day
after the bus left (valid, shown with time) · child with no guardian phone
(*Telefon chybí*, call disabled with reason).

### A13. Tábor (camp tab)

Rows: *Tým* (members, roles, *Pozvat* → QR sheet, revoke), *Odkazy pro
rodiče* (status per child), *Zprávy pro rodiče* (A14), *Nastavení*
(*Připomínky na tomto telefonu*, *Připomenout znovu za 30 / 60 / 120 min*,
*Vzhled*, *Vibrace*, *Vyšší kontrast*), *Synchronizace* (problems + *Diagnostika*),
*Zabezpečení* (lock, Expo Go note), *Tábor* (name, dates, time zone; close),
*Účet* (*Odhlásit*, *Smazat účet*). Demo camps show *Ukončit ukázku*.

**Synchronizace / Problémy:** list of conflicts and rejections with what
happened and actions (*Použít znovu*, *Zahodit*); empty: *Žádné problémy.
Poslední synchronizace dnes 7:41.* **Diagnostika:** outbox size, last sync,
cursor, scheduled notifications (*48 naplánováno do so 18. 7. 7:30*), exact
alarm permission, app version — tabular, copyable.

**Diagnostika — rows that exist since M0** (the engineer's copy, reviewed
2026-12-08). Two-line rows (label footnote `text-secondary`, value body), the
row is one accessibility element (*Server, Dostupný · verze 0.1.0*). In
Expo Go the *Nešifrovaný demo režim* notice (03) is the first element.

| Row | Values |
|---|---|
| *Databáze v telefonu* (M0: *Lokální databáze*) | *Otevírám…* · *Šifrovaná (SQLCipher 4.6.1)* · *Nešifrovaná (Expo Go)* · *Nejde otevřít. Zavřete aplikaci a otevřete ji znovu.* |
| *Prostředí* | *Expo Go* · *Samostatná aplikace* (M0: *Vlastní build* — jargon) |
| *Server* | *Ověřuji…* · *Dostupný · verze 0.1.0* · *Nedostupný. Zkontrolujte připojení.* · *Adresa serveru není nastavená* |
| *Přihlášení zařízení* | *Ověřuji…* · *Nepřihlášeno* · *Přihlašuji…* · *Přihlášeno* · *Přihlášení se nepovedlo. Zkuste to znovu.* |

The M0 spike button *Přihlásit zařízení* (primary, 56) stays only while sign-in
is a manual spike; from M1 the device signs in during onboarding and the row
is read-only. Progress words are first-person present (*Otevírám…*, as
*Ukládám* in 03 § Buttons) — gender-neutral, no past tense.

**Smazat účet (US-22):** explanation, last-medic guard (*Jste poslední
zdravotník tábora. Nejdřív předejte tábor nebo ho ukončete.*), destructive
alert, then wipe.

### A14. Zprávy pro rodiče (publish reports, US-19)

Checklist screen: *Zprávy uvidí rodiče na stejném odkazu po zadání data
narození dítěte.*; preview per child (opens the web report in an in-app
browser); counts (*46 zpráv · 12 s klíštětem · 3 s kontrolou po táboře*);
primary *Zveřejnit zprávy* (online, confirmation). After: *Zveřejněno
26. 7. 10:14* + *Skrýt zprávy*.

### A15. Onboarding, create camp, join, demo (US-01, US-02, US-23)

Welcome (no tabs): wordmark, one sentence *Zdravotnický deník tábora, který
funguje i bez signálu.*, three choices: *Založit tábor* (primary), *Připojit se
k táboru* (scan QR), *Vyzkoušet demo* (*Smyšlený tábor Bobří řeka 2026*).
Create camp: *Vaše jméno*, *Název tábora*, *Od – do*, *Časové pásmo* (default
Praha) → *Založit* (online; offline state explains it once needs signal) →
primers (notifications; Android exact alarms) → *Dnes* empty state.
Demo: *Připravuji ukázkový tábor…* with the first-sync skeleton (≤ 5 s), then
*Dnes* at day 6; the demo notice is the last row of every tab root's list and
the first row of *Tábor* (03 § Demo notice). Errors: daily cap reached — *Ukázek je
dnes moc. Zkuste to zítra, nebo si pusťte video na webu.*

### A16. Lock screen and privacy cover (US-20)

See components. Lock on cold start and after 5 min in the background; cover on
every switch to the app switcher.

### A17. Storage gate — *Data v telefonu nelze zašifrovat* (ADR-0012 § 1a)

Added in the M0 review (2026-12-08); copy by the engineer, approved.

**Purpose:** a build without SQLCipher must not store health data, and must say
why and what to do. **Primary action:** none in M0; from M7.2 *Stáhnout
aktuální verzi* (opens the landing page's Android download in the browser).

**Layout (all widths):** rendered by the root layout *instead of* the
navigator — no header, no tabs, nothing behind it (like the lock, A16).
Error-state layout (03 § Error states, unrecoverable): canvas, left-aligned in a
`ScrollView` with 16 margins, starting 96 below the safe-area top (not
vertically centred); icon `shield-alert` 32 in `text-secondary`; title (title-3,
`accessibilityRole="header"`); text (body, `text-secondary`); the action at the
bottom of the content (secondary button, 48) once it exists. Tablet: the same
column, max 560 wide.

**Copy:**
- Title: *Data v telefonu nelze zašifrovat*
- Text: *Tato verze aplikace nemá šifrování databáze, a proto zdravotní záznamy
  neukládá. Nainstalujte aktuální verzi aplikace.*
- Action (M7.2+): *Stáhnout aktuální verzi*

**States:** the only state is the block itself; first-run, empty, loading,
offline and permission states cannot occur (nothing opens). At 200 % text the
column scrolls; nothing clips. Screen readers start on the title.

---

## B. Web pages (parents, reviewers)

All web pages: Next.js static export, `cs` language, light/dark by
`prefers-color-scheme` with no toggle, no cookies, no analytics. Phone-first;
desktop shows the same column centred.

### B1. Rodičovský formulář `/f` — questionnaire (US-14) — hero

Prototype: [`prototypes/parent-form.html`](prototypes/parent-form.html) ·
Screenshots: `parent-form-375-light|dark.png`, `parent-form-error-375-light.png`.

**Purpose:** tell the medic about the child's health from a phone, in a few
minutes, without losing anything. **Primary action:** *Pokračovat* (each step),
*Odeslat* (last step).

Every step starts with the demo notice (03 § Demo notice).

**Steps** (one topic per page [S42]): 1 *Kontakt* (your name, phone) · 2
*Zdraví* (allergies, chronic conditions, insurer) · 3 *Léky* (list of medicines
with dose and times, or *nebere žádné léky*) · 4 *Dokumenty* (photo of the
health certificate) · 5 *Kontrola* (review with *Změnit* links [S43]) → *Odeslat*.

```
375                                   Desktop (≥1280): same 560 column centred,
┌──────────────────────────────┐      sticky footer becomes an inline button row
│ ✚ Zdravka                    │
│ Bobří řeka 2026 · 12.–25. 7. · Tomáš
│ ▬▬▬ ▬▬▬ ▬▬▬ ─── ───          │ 5 steps
│ Krok 3 z 5 · Léky  ✓ Uloženo v telefonu 14:02
│ Jaké léky bude Tomáš na táboře brát?   (H1 28)
│ Jen léky, které má podávat zdravotník…│
│ ☐ Tomáš nebere žádné léky    │
│ ─────────────────────────────│
│ Lék 1                Odebrat │
│ Název léku  [Zyrtec        ] │
│ Dávka       [10 mg, 1 tableta]
│ Kdy podávat [19:30 ×] [+ Přidat čas]
│ ☐ Jen když je potřeba        │
│ [ + Přidat další lék ]       │
│──────────────────────────────│ sticky, safe-area aware
│ [←]  [      Pokračovat      ]│
└──────────────────────────────┘
```

- **Tablet (768):** same column (560) centred; footer inline under the form.
- **Autosave:** every field change writes the draft to `localStorage` (24 h,
  ADR/M5.2) and updates *Uloženo v telefonu 14:02* (polite live region). On
  return: *Pokračujete tam, kde jste skončili (krok 3).*

| State | Design |
|---|---|
| First-run empty | Step 1 opens with the context: *Dobrý den, tento formulář je pro dítě Tomáš na tábor Bobří řeka 2026 (12.–25. 7.). Zabere asi 5 minut. Odpovědi se průběžně ukládají v tomto telefonu.* (Name in the nominative as an apposition to *dítě* — decision 7; *pro Tomáš* alone is ungrammatical. Corrected in the M1–M7 review.) |
| No results | — |
| Loading | Context fetch (`/parent/context`): static header renders at once, body shows a 3-line skeleton; slow 3G budget LCP ≤ 2 s. |
| Partial | Draft restored; photo upload in progress while moving to step 5 (*Dokument se ještě nahrává — odeslat můžete, až doběhne.*). |
| Recoverable error | Field errors inline + error summary on *Pokračovat* (`parent-form-error-375-light.png`); network error on submit: *Odeslání se nepovedlo, spojení spadlo. Odpovědi zůstaly uložené. [Zkusit znovu]*. |
| Unrecoverable | Revoked or expired link: *Tento odkaz už neplatí. Požádejte zdravotníka tábora o nový.* (no data shown). Camp purged: *Tábor skončil a jeho data se podle zákona smazala.* |
| Offline | Banner under the header: *Jste offline. Vyplňovat můžete dál, odeslat půjde, až bude signál.* Submit queues until online (button: *Odeslat, až bude signál*). |
| No permission | Link for a different stage (e.g. report not yet published): *Zpráva bude k dispozici po skončení tábora.* |
| Success | *Hotovo, dotazník dorazil zdravotníkovi.* *Pokud se něco změní, otevřete tento odkaz znovu a pošlete změnu.* Draft cleared. |

**Microinteractions:** step change = instant (no slide), scroll to top, focus
on H1; autosave status updates without motion; time chips add with a 150 ms
fade. **Keyboard:** Enter in the last field of a step = *Pokračovat*; all
controls reachable by Tab; Back = previous step (history entry per step).
**Edge:** 10 medicines (max; *Přidat další lék* hides with the reason) · 6
times per medicine · names with diacritics and hyphens · paste of a whole
prescription into *Dávka* (100 chars max, counter at 80) · iOS autofill of
name and phone · 200 % zoom (single column, sticky footer becomes static).

### B2. Prohlášení o bezinfekčnosti (declaration, US-15) — hero

Prototype: [`prototypes/declaration.html`](prototypes/declaration.html) ·
Screenshots: `declaration-375-light|dark.png`, `declaration-375-full-light.png`,
`declaration-typed-375-light.png`.

**Purpose:** sign the legally required declaration on the departure day or the
day before. **Primary action:** *Podepsat a odeslat*.

**Hierarchy:** 0 demo notice · 1 date and validity (*Neděle 12. 7. 2026 · Dnes
je den odjezdu — prohlášení platí.*) · 2 three statements (all required) · 3
typed name · 4 signature (drawn, or the approved *name + statements*
alternative) · 5 legal note ending with the demo notice · 6 button.

**Signature — approved (author, 2026-12-08):** drawn signature by default;
*Nemůžu se podepsat prstem* switches to the accessible alternative where the
typed name and the ticked statements are the signature (03 § Signature pad).
Screenshots: `declaration-375-full-light.png` (drawn, with the alternative
button), `declaration-typed-375-light.png` (alternative chosen).

Statements (gender-neutral, child in nominative): *Prohlašuji, že Tomáš* —
*nejeví známky akutního onemocnění (horečka, průjem, kašel, vyrážka),* ·
*nemá nařízenou karanténu ani jiné opatření hygienika nebo lékaře,* · *nemá za
poslední 2 týdny známý kontakt s infekční nemocí.* (kept as written, decided by
the author 2026-12-08; marked as demo content — the demo notice says it is not
legal or medical advice [S53]).

| State | Design |
|---|---|
| Too early (before the day before) | Date box amber: *Prohlášení jde podepsat až v sobotu 11. 7.* *Zákon chce podpis nejdříve den před odjezdem. Odkaz si nechte, bude fungovat.* Form hidden. |
| Too late (after departure day) | *Prohlášení už podepsat nejde — tábor odjel 12. 7.* |
| Loading | Context fetch skeleton. |
| Recoverable error | Missing statement / name / signature: error summary + inline; submit network error as B1. |
| Unrecoverable | Revoked link as B1. |
| Offline | As B1; the signature stays drawn. |
| Already signed | *Prohlášení je podepsané (Petra Nováková, 12. 7. 7:36).* + *Podepsat znovu* (a new one supersedes). |
| Success | *Hotovo, prohlášení dorazilo zdravotníkovi.* + time; the medic's board updates on next sync. |

**Desktop:** same 560 column; the pad works with a mouse. **Landscape phone:**
the pad grows to 60 % of the viewport height. **Edge:** device date wrong →
the server decides validity by camp time zone; the page shows the server's
date.

### B3. Zpráva z tábora `/r` — report (US-19) — hero

Prototype: [`prototypes/report.html`](prototypes/report.html) · Screenshots:
`report-375-light|dark.png`, `report-1440-light.png`.

**Purpose:** tell the family what happened and what to watch.
**Primary action:** read; secondary *Vytisknout*.

**Gate first:** *Pro zobrazení zprávy zadejte datum narození dítěte* — three
numeric fields *Den · Měsíc · Rok* [S44], *Zobrazit zprávu*. Wrong date:
*Datum nesouhlasí. Zkontrolujte ho, máte ještě 4 pokusy.* Rate-limited:
*Příliš mnoho pokusů. Zkuste to za 15 minut.*

**Hierarchy:** 0 demo notice (the watch advice is demo content, not medical
advice — author's decision 2026-12-08) · 1 child + camp + medic · 2 three
counts (ticks, injuries, doses given / planned) · 3 *Na co dávat pozor* (only if there is something: tick
watch until a date, checks due after the camp) · 4 ticks and injuries with the
numbered body map · 5 medicines table · 6 other entries · 7 retention note.

- **375:** single column, maps side by side above the list.
- **Desktop (1440):** 720 column; a 320 maps column left of the list, front and back side by side at 150 each, so a numbered pin stays ≥ 22 px on screen (revised in the M1–M7 verification: two figures in 220 made the numbers illegible).
- **Print:** A4, no header actions, black on white regardless of theme, body
  map printed with numbered pins, page breaks avoid splitting an entry.

| State | Design |
|---|---|
| Nothing happened | *Během tábora jsme nezapsali žádný úraz ani klíště.* + medicines table if any. |
| Not yet published | *Zpráva bude k dispozici po skončení tábora (od 26. 7.).* |
| Loading | Skeleton of title + counts. |
| Recoverable error | *Zprávu se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu.* |
| Unrecoverable | After purge: *Zpráva už není k dispozici. Data tábora se po 6 měsících podle zákona smazala.* |
| Offline | Same recoverable message; once loaded, the page works offline until closed. |
| Success | — |
**Edge:** 5 ticks (pins 1–5, list order = numbering) · a correction (only the
corrected version shown, with *opraveno* note) · doses refused (*13 z 14 ·
1 odmítnuto 18. 7.*) · entries marked not visible to parents are omitted.

### B4. Landing `/` + web-only demo (US-24) — hero

Prototype: [`prototypes/landing.html`](prototypes/landing.html) · Screenshots:
`landing-1440-light|dark.png`, `landing-1440-full-light.png`,
`landing-375-light|dark.png`.

**Purpose:** let a reviewer understand the product in one screen and try the
parent flow without installing anything. **Primary action:** *Stáhnout pro
Android*; secondary *Vyzkoušet formulář rodiče*.

**Hierarchy:** 1 headline + one-sentence promise · 2 the real app screenshot ·
3 actions + honest fine print (APK, iPhone via a video recorded in Expo Go,
fictional data) · 4 **English block** (approved by the author 2026-12-08) ·
5 *Jeden den na táboře* (four timed moments, not feature cards) · 6 *Rodiče nic
neinstalují* + the demo panel · 7 *Pod kapotou* (ADR links) · 8 footer (demo
notice, not a medical device, privacy).

**English block** — a `<section lang="en">` directly under the hero, one
heading and one paragraph plus three links, so a reviewer who does not read
Czech knows what this is and how to try it:

> **In English** — Zdravka is an offline-first health diary for the medic of a
> Czech children's camp: medication rounds with reminders that work in
> airplane mode, ticks on a body map, parents' questionnaires and declarations
> in one inbox, and a health report for every family after the camp.
> **Try it:** install the Android APK · open the parent-form demo in this
> browser (nothing to install) · watch the iPhone video (the app runs in Expo
> Go). A portfolio project — demo data, not legal or medical advice.

Layout: 1440 — a two-column band (label column 3/12 *In English*, text 7/12),
top and bottom hairlines; 375 — stacked, links as a vertical list of 48 rows.
The links use the same targets as the Czech buttons (APK, `#rodice`, video).

- **1440:** 12-column grid; hero 7/5 split; day timeline in four columns
  under a 2 px rule; demo section 6/6.
- **768:** hero stacks (text, then the phone at 320); timeline 2 × 2.
- **375:** single column; buttons full width; phone screenshot after the
  buttons; nav collapses into a menu (modal, APG).

**Demo panel states:** idle (Turnstile widget + *Otevřít ukázkový formulář*)
· verifying (*Ověřuji…*) · creating (*Připravuji smyšlený tábor…*, ≤ 5 s) →
opens `/f#t=…` in the same tab · Turnstile failed (*Ověření se nepovedlo.
Zkuste to znovu.*) · daily cap (*Ukázek je dnes moc. Zkuste to zítra, nebo si
pusťte video.*) · offline (*Jste offline.* — the widget reloads on the `online` event) · switched off (server 503 `unavailable`, e.g. no Turnstile secret: *Ukázka formuláře je teď vypnutá. Pusťte si video, nebo si stáhněte aplikaci pro Android.* with the video link; no retry button, because retrying cannot help — added in the M1–M7 review). **Video:** poster frame from the
real app, captions in Czech and English, no autoplay.

Copy (no "revolutionize", no fake metrics): H1 *Zdravotnický deník, který
funguje i bez signálu.* · lead *Léky na čas s připomínkou v režimu letadlo,
klíšťata na mapě těla, prohlášení od rodičů v jedné schránce a zpráva pro
každou rodinu po táboře.*

### B5. `/privacy`

Plain document page in the 720 column, headings per topic (what data, where,
how long, who sees it, rights, contact), *Ukázkový projekt — data jsou
smyšlená* at the top. Last-updated date in the header.

---

## C. Cross-screen behaviour

- **Notification → screen:** round reminder → *Dnes* at that round; re-reminder
  → the dose sheet of that child; tick check → the follow-up sheet; *Došlé: 1
  nové* (Android) → Došlé. App lock comes first when due.
- **Undo window:** 5 s on dose commits and inbox triage; composer saves have
  no undo (corrections instead).
- **Sync arrivals:** never reorder or remove the row under the user's finger;
  apply after the gesture ends. New items get a 1 s highlight; nothing else
  moves.
- **Text size 200 %:** every hero screen was specified to reflow: dose rows
  grow, round header wraps, critical strip becomes a vertical list, inbox
  summary wraps to 3 lines, sticky footers become static on the web.
