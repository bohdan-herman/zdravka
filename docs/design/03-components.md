# Zdravka — components and patterns

> Tokens: [`02-design-system.md`](02-design-system.md). Platform rules and the
> haptics map: [`05-native-platforms.md`](05-native-platforms.md). Rendered
> states: [`screenshots/states-1440-light.png`](screenshots/states-1440-light.png)
> and `-dark.png` (prototype [`prototypes/states.html`](prototypes/states.html)).
>
> **Primitives.** Native: React Native core components with accessibility
> props, Native Tabs, native stack and sheets, Gesture Handler and Reanimated —
> no third-party UI kit. Web (four static pages): **React Aria Components**
> is the recommended headless layer (best touch and screen-reader behaviour,
> locale-aware `DateField` for the `cs-CZ` birth-date gate); the engineer
> records the choice in an ADR. No shadcn/ui.
>
> State names used below: default · pressed (touch) / hover (web) ·
> focus-visible · disabled · loading · error · plus component-specific ones.

## Buttons

**Anatomy:** container · optional leading icon (20) · label · optional
trailing spinner.

| Variant | Use | Colours |
|---|---|---|
| Primary | One per screen region: *Uložit klíště*, *Pokračovat*, *Podepsat a odeslat* | `accent-solid` / `text-on-accent`; pressed `accent-solid-hover` |
| Secondary | *Zrušit*, *Přidat lék*, *Zkusit znovu* | `bg-control` / `text-primary`; pressed `bg-control-pressed` |
| Outline | Second action on web pages: *Přidat další lék* | transparent, 1.5 px `border-strong` |
| Ghost | Inline: *Změnit*, *Smazat* (signature), header actions | `accent-text`, no container until pressed |
| Danger | *Smazat tábor*, *Odebrat* | `danger-solid` / `text-on-danger` |
| On-danger | Action inside a danger callout | `bg-raised` + `danger-border` ring + `danger-strong` text |

**Sizes:** `lg` 56 (sticky footers, web primary) · `md` 48 (default) · `sm` 40
visual with a 48 hit area (inside rows and callouts).
**States:** pressed = darker fill within 100 ms, no scale; focus-visible = 2 px
ring, 2 px offset; disabled = `bg-control` + `text-disabled` (used rarely —
prefer an enabled button that explains what is missing, e.g. *Zbývá zaškrtnout
1 prohlášení*); loading = spinner replaces the leading icon, label changes to
the gerund (*Ukládám*), width locked, `aria-busy`.
**Keyboard (web):** Enter/Space; primary in a form submits on Enter in the last
field. **A11y:** native `button` / `accessibilityRole="button"`; icon-only
buttons need `accessibilityLabel`. **Mobile:** sticky footer buttons are full
width; on the web ≥ 640 px they size to content.

## Icon button

48 × 48 hit area, 24 icon, `text-primary` (iOS header icons `accent-text`).
Only for phone, back, close, more, share, link. Always labelled
(*Volat Petra Nováková*, *Odkaz pro rodiče*). Pressed: circular `bg-control`.

## Text field (with validation)

**Anatomy:** label (body 600) · field (56 high, `radius-md`, `bg-raised`,
1.5 px `border-strong`) · helper (footnote, `text-secondary`) · error (footnote
600, `danger-text`, leading `circle-alert`).
**Variants:** single line · multiline (min 3 lines, grows to 8) · with unit
suffix (`°C`) · phone (`+420` prefix, numeric keyboard) · time (opens picker).
**States:** default · focus (2 px `focus-ring` inset) · filled · error (2 px
`danger-solid`, error replaces helper) · disabled (`bg-control`, `text-disabled`)
· read-only (no border, text only).
**Validation timing** [S45]: no errors while typing a new value; validate on
blur; once a field has shown an error, re-validate live and clear it as soon as
it is valid. On submit with errors: web shows an error summary at the top
(*Zkontrolujte jeden údaj* + links) and moves focus to it [S42]; native moves
focus to the first invalid field and plays the *Save blocked* haptic.
**Copy rule:** errors say how to fix it — *Číslo má mít 9 číslic, např. 777 123
456.* — never *Neplatný vstup*.
**A11y:** label is the accessible name; helper/error via `aria-describedby` /
`accessibilityHint`; `aria-invalid`; `autocomplete` on the web (`name`, `tel`).
Inputs never block paste [S14]. **Mobile:** 17 px text (no iOS zoom), correct
keyboard type, `enterKeyHint="next"`.

## Select / combobox

- **Child picker** (composer, PRN): a searchable list in a sheet. Row = name +
  group; recent children first (last 5 used today), then A–Z. Type-to-filter
  ignores diacritics (*sima* finds *Šimon*). Empty search result: *Nikdo se
  jménem „xyz“. Zkontrolujte překlep, nebo dítě přidejte.* with *Přidat dítě*.
- **Insurer** (parent form, child editor): native select of the seven Czech
  codes with names (*111 · VZP*, *201 · VoZP*, *205 · ČPZP*, *207 · OZP*,
  *209 · ZPŠ*, *211 · ZPMV*, *213 · RBP*).
- **Route** (plan editor): segmented for the three common (*ústy*, *inhalace*,
  *na kůži*) + *Další…* select.
States: closed · open · filtered · no results · disabled. Keyboard (web):
React Aria ComboBox — arrows, Enter, Escape. A11y: `combobox` + `listbox`;
native list rows are buttons with the full name. Mobile: always a sheet, never
a dropdown under the field.

## Checkbox

24 × 24 box inside a 48 row; the whole row is the target. Off: 1.5 px
`border-strong` on `bg-raised`; on: `accent-solid` with a white check; mixed:
dash. Error: box gets `danger-solid` border and the group shows one error line.
Used for declaration statements, *Jen když je potřeba*, *Nebere žádné léky*.
A11y: native checkbox (web) / `accessibilityRole="checkbox"` +
`accessibilityState.checked`.

## Radio group

Rows of 56 with a 24 radio; used in the resolve-double-dose sheet (*Podána
jedna dávka · Podány dvě dávky · Nejasné*) and the follow-up check outcome
(*V pořádku · Zarudnutí · Horečka · Jiné*). Arrow keys move on the web
(APG radio). Native: each row is `accessibilityRole="radio"`.

## Switch

Native `Switch` on both platforms, `trackColor.true = accent-solid`,
`false = gray 8` (≥ 3:1). Always inside a 56 row with a label on the left;
tapping the label toggles. Used for *Odstraněno celé*, *Připomínky na tomto
telefonu*, *Vibrace*. Changes apply immediately; no save button.

## Segmented control / in-screen tabs

iOS segmented control (track `bg-control`, selected `bg-segment-selected` +
`shadow-1`); Android Material segmented buttons (outlined, selected
`accent-subtle` + check). 2–3 segments, labels ≤ 14 characters, counts after a
dot (*Tělo · 2*). Changing segment swaps content with no slide (a 150 ms fade
at most). A11y: `tablist`/`tab` with `selected`.

## Lists and the "data table"

The product has no desktop data grid. Its tabular needs are lists on a phone:

- **Children list (Děti):** FlashList, sections by group (*Bobři · 12*) with
  sticky section headers, A–Z inside a group; sort toggle *Podle oddílu /
  Podle příjmení*; header search; row = name (600), second line = allergies in
  `danger-text` if any, else group + age; trailing markers: pill icon if the
  child has medicines today, clock if something is queued. Row tap → child
  card. Long press → sheet with *Zapsat*, *Odkaz pro rodiče*, *Volat zástupci*.
  Virtualised; 46 children is the demo, 200 must scroll at 60 fps.
- **Departure board:** grouped by status (*Chybí*, *Příliš brzy*, *Platná*,
  the last collapsed), counts in headers, row actions *Volat* and *Poslat
  odkaz znovu* as 48 icon buttons.
- **Report medicines (web):** a real `<table>` with `<th scope>`; numbers
  right-aligned, tabular; on < 480 px the table stays (three short columns).
No multi-select in the MVP (bulk actions are not needed for 46 children).

## Generic row

Min 56 (single) / 72 (double). Leading slot 24–28, title (body 600), meta
(footnote, `text-secondary`), trailing slot (time, count, chevron). Divider
`border-subtle` from the text edge. Pressed: `bg-control` over the whole row,
100 ms. Two-line wrap allowed; names truncate with ellipsis, full name in the
accessible label.

## Dose row (swipe-to-record) — signature component

**Anatomy:** status circle 28 (open: 2 px `dose-open` ring) · name (body 600) +
allergy marker (`triangle-alert` + *alergie*, `danger-text`) · medicine (600)
· dose and route (footnote) · trailing outcome (*Podáno* + `07:32 · Tereza`) or
chevron when open. Full-bleed, ≥ 72 high.

**Gestures** (P5, [S35, S38]):

| Gesture | Threshold | Reveal | Commit |
|---|---|---|---|
| Swipe right | 28 % of width | Green panel, `check` + *Podáno* at the leading edge | `dose.record given` |
| Swipe left | 28 % | Amber panel, *Odmítnuto* + `hand` at the trailing edge | `refused` |
| Long swipe left | 62 % | Panel turns blue, *Není tu · připomenu za 60 min* + `user-x` | `absent` + re-reminder |
| Tap | — | Dose sheet (below) | — |

- Commit on release if past the threshold **or** if released with velocity
  > 800 pt/s in the same direction past 15 %; otherwise spring back
  (`spring-snap`). Committing slides the face back to 0 with `spring-snap`
  while the status circle fills (150 ms) — the row does not leave the list.
- The ring in the round header advances one segment (300 ms, `ease-out`).
- **Undo toast** for 5 s: *Podáno · Matyáš Procházka [Zpět]*. Undo appends a
  correction (latest record wins), never deletes.
- A recorded row can be swiped again to change the outcome; the history keeps
  both (shown in the dose sheet).
- Horizontal swipe needs 10 pt of horizontal movement with < 30° angle before
  it claims the gesture, so vertical scrolling never records a dose.
- **States:** open · swiping (face `shadow-1`) · armed · given · given + queued
  (`clock-3` before the time, *čeká na odeslání* in a11y) · refused · not here
  (dashed blue ring + chip *znovu v 8:41*) · possible double dose (row tinted
  `danger-subtle`, `copy` icon, *Vyřešit*) · resolved · disabled for leaders
  when the plan is medic-only (*Jen pro zdravotníka* in the sheet) · past
  round (open rows show *nezapsáno* in `warning-text`).
- **Dose sheet (tap):** child + medicine + dose + route + instructions
  (*nalačno*), allergy strip if any, three 56 buttons *Podáno* (primary),
  *Odmítnuto*, *Není tu*, *Jiné…* (skipped with a note), and the slot's history.
  This is the single-pointer path for WCAG 2.5.7 [S16].
- **Screen readers:** the row is one element: *„Matyáš Procházka, Euthyrox 50
  mikrogramů nalačno, nepodáno“*; actions *Podáno*, *Odmítnuto*, *Není tu*,
  *Otevřít detail* via `accessibilityActions` (VoiceOver rotor, TalkBack
  actions menu) [S22]. After a commit, announce *Podáno, 2 ze 3* politely.
- **Reduced motion:** no slide; the panel colour appears under the finger, the
  circle fills instantly, haptics unchanged.
- **Hint line** under the first round: *→ podáno · ← odmítnuto · ⇇ dlouze:
  není tu*, shown until the user has committed three swipes; hidden at text
  size > 150 %.

## Round header and progress ring

Ring 44 (5 stroke, track `ring-track`, fill `ring-fill`, round caps) with
*1/3* inside (caption 700, tabular); next to it *PRÁVĚ TEĎ* (caption 700,
`accent-text`, only for the current round), time (title-2 700, tabular) and the
round name (*Ranní léky*). Complete round: ring full, label becomes a check,
header text `text-secondary`, round collapses to one line after 2 s (not
animated beyond a 200 ms height change; none with reduced motion). Overdue
round (> 30 min, open doses): *PO ČASE* in `warning-text`. A11y: ring is an
image with *Podáno 1 ze 3*.

## Inbox row (Došlé)

Unread dot 10 (`accent-solid`) · child name (700 unread / 600 read) · kind +
group (footnote) · time (tabular, trailing) · summary (footnote, one or two
lines; status word with icon first: *Platné*, *Příliš brzy*, *Převzato*).
Gestures: swipe right *Převzít* (green, opens the prefilled child or plan
editor after commit); swipe left reveals *Bez změn* (gray 9) and *Označit*
(amber); full left swipe = *Bez změn*. Tap opens the detail with the same three
actions. Screen-reader actions mirror them. Read state = no dot, weight 600.

## Sync pill

Header trailing item, 32 high (48 hit area), `radius-full`.

| State | Icon | Label | Colours |
|---|---|---|---|
| Synced | `cloud-check` | *Synchronizováno* (after 10 s: hidden to icon only on tab roots) | `bg-control`, icon `success-text` |
| Syncing | `refresh-cw` (spinning 1 s) | *Synchronizuji…* | `bg-control` |
| Offline, nothing queued | `cloud-off` | *Offline* | `bg-control` |
| Offline, queued | `cloud-off` | *Offline · 2 čekají* | `bg-control`, text primary |
| Online, sending | `cloud-upload` | *Odesílám 2* | `bg-control` |
| Stale (> 30 min since a successful pull while online attempts fail, or on boards that depend on fresh data) | `history` | *Stav ze 7:20* | `warning-subtle` |
| Problem (conflict / rejected) | `triangle-alert` | *1 problém* | `warning-subtle` |
| Session ended (re-join needed) | `key-round` | *Znovu připojit* | `warning-subtle` |

Width morphs with `duration-fast` `ease-out`; text cross-fades. Tap opens the
*Synchronizace* sheet: last successful sync, queued items by type, problems
list with actions, *Synchronizovat teď*, link to *Diagnostika*. Announced
politely only on transitions to *problem* or *session ended*. Never red:
nothing about sync is dangerous on its own (P3).

## Callout (alert)

Filled block, `radius-md`, 12/16 padding, icon 20 + title (body 700) + text
(footnote) + optional action. Variants: danger (`danger-subtle` + 1 px
`danger-border`), warning, info, success (rare). At most two stacked; more
collapse into *Další upozornění (2)*. Safety callouts (double dose) are a
single tappable block with *Vyřešit ›* in the title row and **no dismiss**.
`role="alert"` only for the double-dose card when it first appears; others are
static.

## Toast

Inverse surface (`bg-inverse`), `radius-md`, min 56, 12 from the edges, above
the tab/navigation bar. One at a time; a new toast replaces the old one.
Undo toasts show a 3 px timer bar and stay 5 s (paused while touched or while
a screen reader is focused on it); info toasts 3 s. Announced in a polite live
region; focus never moves [S20]. Swipe down to dismiss. Reduced motion: fade
150 ms instead of slide-up 200 ms.

## Tooltip

Native: none (tooltips do not exist on touch). Relative dates (*včera*) show
the absolute date on long press as a small popover, and the absolute date is in
the accessible label. Web: on hover and focus of a relative date, the native
`title` plus a styled tooltip after 500 ms; Escape closes.

## Dialog, sheet and bottom sheet

- **Alert dialog** (system `Alert.alert`): destructive confirmations only —
  *Odebrat dítě z tábora?*, *Zahodit rozepsaný záznam?*, *Smazat účet?*.
  Destructive button labelled with the verb, never *OK*.
- **Sheet** (iOS form sheet / Android bottom sheet): short scoped tasks; detents
  medium + large; grabber/drag handle; header *Zrušit* · title (iOS) or `×` +
  title (Android); sticky primary button at the bottom; never stacked [S39];
  back/swipe-down closes when clean.
- **Full-screen dialog** (Android) / large sheet (iOS): long forms.
- **Web modal** (birth-date gate is a page, not a modal; the landing menu is a
  modal): APG dialog — focus into the dialog, trapped, Escape closes, focus
  returns [S19]; on phones it is a full-height sheet.
Motion: native presentations; JS fallback uses `ease-emphasized` 300 ms in,
`ease-in` 200 ms out; scrim `--zd-scrim`.

## Command palette

Not applicable: there is no desktop app, and the four web pages are linear.
The phone equivalent is **search on Děti** (header search, diacritic-insensitive)
and the *Zapsat* composer, which starts with a child search. Recorded so a
reviewer does not read the absence as an oversight.

## Empty state

Icon 32 (`accent-text`) · title (title-3) · one or two sentences that teach ·
one action. Left-aligned in the content column, starting 96 below the header
(not vertically centred). Copy for every empty state is in
[`04-screens.md`](04-screens.md); rendered examples on the states board.

## Skeleton

Only for the **first sync** after joining or opening the demo, when the local
DB has no camp yet (2–5 s) [S40]. Shapes mirror the final layout (ring, round
header, three dose rows). Static `bg-control` blocks — no shimmer (no looping
motion). After 10 s without progress the skeleton is replaced by the
*Tábor se ještě nestáhl* state with *Zkusit znovu*. Local reads never show a
skeleton.

## Error states

| Level | Pattern | Example |
|---|---|---|
| Field | Inline error under the field | *Napište dávku, např. 10 mg nebo 1 tableta.* |
| Action (online-only) | Toast with retry, the input kept | *Odkaz se nepodařilo vytvořit, telefon je offline. [Zkusit znovu]* |
| Sync item | Entry in *Problémy se synchronizací* with what happened and what to do | *Úprava léku Zyrtec se nedala uložit — mezitím ho změnila Tereza. Vaše verze je uložená tady. [Použít znovu] [Zahodit]* |
| Screen, recoverable | Empty-state layout with *Zkusit znovu* | *Zprávu se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu.* |
| Screen, unrecoverable | Same layout, the way out instead of retry; the icon is `text-secondary` (as in A17) — `accent-text` stays for empty states, where the icon invites an action | *Tento tábor už neexistuje. Data se po 6 měsících podle zákona smazala.* |
Never *Něco se pokazilo* alone; always the cause in plain words and the next
step [S46].

## Avatar

Children have **no avatars** (no photos of children; initials add noise to
lists of 46). Staff (*Tábor → Tým*) get 32 initials avatars on `bg-control`
with `text-primary` 600 — two letters, hue-free. In timelines the author is a
name, not an avatar.

## Badge (restricted use)

Only: tab badges (critical counts, `danger-solid`, max *99+*), counts inside
segments and section headers as plain text (*Chybí 6*). No status pills in
rows — status is icon + word in the text colour. Re-reminder chip
(*znovu v 8:41*) is the one inline chip because it is a scheduled event, not a
status.

## Navigation

See [`05-native-platforms.md § 2`](05-native-platforms.md#2-navigation-per-platform).
Tab roots: large title + date subtitle + sync pill. Leaders see three tabs
(no Došlé). Web pages have a minimal header (wordmark + context) and no nav
except the landing.

## Floating action button (*Zapsat*)

iOS: 56 round, `accent-solid`, `plus` 26, `shadow-2`, 16 above the tab bar,
21 from the trailing edge. Android: extended FAB *Zapsat* (16 dp corners),
collapses to 56 icon FAB when scrolling down (200 ms `ease-in-out`), expands on
scroll up. Opens the composer kind chooser (*Úraz · Nemoc · Klíště · Lék podle
potřeby · Poznámka · Kontakt s rodičem*) as a sheet; on the child card the
child is preselected. Hidden while a sheet is open and while the keyboard is up.

## Pagination / infinite loading

Child timeline: keyset pages of 50 (ADR-0008); when the user is 5 rows from the
end, load the next page; footer *Načítám starší záznamy…* (spinner 16), or
*Začátek tábora · ne 12. 7.* at the end. Inbox: all items of the camp (< 200),
no paging. No numbered pagination anywhere.

## File capture / upload

- **Native (medic):** *Dokumenty → Vyfotit* opens `expo-camera` full screen
  with a document frame guide, shutter 72, flash toggle; after the shot a
  review screen (*Použít* / *Znovu*) and a kind select (*Posudek o zdravotní
  způsobilosti · Kartička pojištěnce · Recept · Jiné*). The item appears at
  once with *čeká na nahrání* and a clock; upload progress as a thin bar on the
  thumbnail when online; failure → *Nahrání se nepovedlo. Zkusíme to znovu
  automaticky.*
- **Web (parent):** a large target *Vyfotit nebo vybrat posudek* (`input
  type=file accept="image/*,application/pdf" capture="environment"`); after
  choosing: thumbnail, *Zmenšuji…* then *Nahrávám… 62 %* (determinate, from
  the compressed size), *Nahráno* with a check; errors: too big (*Soubor má
  14 MB, víc než 8 MB. Vyfoťte ho znovu, nebo vyberte menší.*), wrong type,
  network (*Spojení spadlo. Zkusíme to znovu, až bude signál — formulář se
  neztratí.*). Drag-and-drop works on desktop with a dashed `border-strong`
  zone that turns `accent-border` on drag-over.
- **Viewer:** full screen, pinch-zoom, `FLAG_SECURE` on Android; no share
  button for documents (privacy).

## Date, time and number display

| Value | Format (`cs-CZ`) | Example |
|---|---|---|
| Time in lists | `HH:mm`, tabular | `07:30` |
| Time in sentences | `H:mm` | `v 7:30` |
| Today / yesterday | relative word + absolute on long press | `dnes 7:44`, `včera 19:32` |
| Date this week | weekday abbrev + date | `pá 17. 7.` |
| Date range | `12.–25. 7. 2026` | |
| Full date | `neděle 12. 7. 2026` | |
| Dose numbers | decimal comma, unit with no-break space | `0,5 ml`, `50 µg` |
| Counts | ICU plural | `1 dítě`, `3 děti`, `46 dětí` |
| Phone | `+420 777 123 456`, tabular | |
| Big numbers | narrow no-break space | `1 234` |
| Spacing inside dates and times | no-break space (U+00A0) between day, month and year, and between a date and its time, so `11. 7. 2026` never breaks across lines | `v sobotu 11. 7.` |
All times are camp time zone (ADR-0008), labelled only when the device zone
differs (*7:30 (čas tábora)*). Money does not occur.

## Body map

**Anatomy:** front/back segmented · figure (single path, `body-fill` +
1.5 px `body-stroke`, neutral child proportions, no anatomical detail) · side
marks *P* and *L* at waist height (front: *P* on the viewer's left — the
child's right) · pins · region label bubble (inverse) · hint line with *Vybrat
ze seznamu*.

- **Place:** long press 350 ms anywhere on the figure → pin drops with
  `spring-pin` (scale 0.6 → 1, y −12 → 0), haptic *pin drop*, region label
  appears (*levé koleno*). Drag to adjust (pin follows the finger offset 40 pt
  above so it stays visible); region label updates with a selection tick.
  Tap elsewhere on the figure moves the pin there (no second long press).
- **Regions:** looked up by `packages/domain` from normalised x/y and view;
  laterality always from the child's perspective (*levé* = child's left).
  List (for *Vybrat ze seznamu* and screen readers): hlava · za uchem (L/P) ·
  krk · rameno · podpaží · paže · loket · předloktí · zápěstí · ruka · hrudník
  · břicho · třísla · záda (horní/dolní) · hýždě · stehno · koleno · podkolenní
  jamka · bérec · lýtko · kotník · chodidlo (with *levé/pravé* and the view).
- **Existing pins:** ink (`pin`), 11 r with a number on small maps (report,
  child card) that matches the list below the map.
- **States:** empty (hint shown) · placing (halo + accent pin) · placed · read
  only · tablet (map left, form right).
- **A11y:** the figure is an image with a summary (*Zepředu: levé koleno*);
  placing is done through *Vybrat ze seznamu* (sheet with the region list and a
  front/back switch) — the single-pointer and screen-reader path [S16].
- **Reduced motion:** pin appears without drop.

## Signature pad (web)

Canvas 168 high (portrait), full width, `bg-raised`, 1.5 px `border-strong`,
`radius-md`, dashed baseline with ×. `touch-action: none` on the canvas only,
so drawing never scrolls the page [S14, P9]. Pointer events with
pressure-independent 2.6 px stroke, smoothed (quadratic curves). *Smazat*
(ghost) top-right. Landscape: the pad grows to 60 % of the viewport height.
**Export is always black ink on a white PNG** regardless of theme. Validation:
at least 2 strokes and 40 px of path; error *Podpis je moc krátký, podepište se
prosím celým jménem.* **Accessible alternative (approved by the author,
2026-12-08):** the typed name plus the ticked statements are a complete
declaration. Directly under the pad a ghost button *Nemůžu se podepsat prstem*
switches to the alternative: the pad collapses (no animation beyond a 150 ms
fade), a note replaces it — *Podepíšete se jménem výše a zaškrtnutými
prohlášeními.* — and *Podepsat a odeslat* no longer requires strokes; *Zpět
k podpisu prstem* restores the pad. The submission records which method was
used (`signatureMethod: drawn | typed`, a contract field for the engineer).
The button is the next focus stop after the pad, so keyboard and screen-reader
users reach it without touching the canvas. The demo notice sits in the legal
note right above the submit button. Signatures in this project have no legal
force (demo data).

## Stepper (web form)

Five segments 4 high above the title, *Krok 3 z 5 · Léky* label, autosave
status on the right (*Uloženo v telefonu 14:02*, polite live region). Back is a
square secondary button in the sticky footer (label *Zpět na krok 2* for
screen readers) plus browser back works (each step has its own history entry).

## QR invite and scanner

Invite: a sheet with a 240 QR (black on white in both themes, 16 quiet zone),
role chooser (*Vedoucí · Zdravotník*), expiry *Platí do zítra 14:20*, one-use
note, *Zrušit pozvánku*. Brightness is not forced. Scanner: full-screen camera,
a 260 square guide, torch toggle, *Naskenujte kód z telefonu zdravotníka*;
success haptic and *Připojeno k táboru Bobří řeka 2026*.

## Permission primers

Before each system prompt (notifications, exact alarms, camera): a screen with
one illustration-free icon, why it is needed in one sentence, the primary
action that triggers the system prompt, and *Teď ne*. Denied → inline info
callout where the feature lives, with *Otevřít nastavení*.

## App lock and privacy cover

Lock: canvas with the wordmark, *Zdravka je zamčená*, primary *Odemknout*
(triggers Face ID / fingerprint / passcode). Failed: *Nepodařilo se ověřit.
Zkuste to znovu, nebo použijte kód telefonu.* No passcode on the device: a
blocking explanation with *Otevřít nastavení* (ADR-0012). Privacy cover: the
same canvas with the wordmark (iOS blur behind it), shown on `inactive`.

## Demo notice (approved by the author, 2026-12-08)

All data in this project is fictional and nothing in it is legal or medical
advice. One pattern says so everywhere, with one text:

- **Czech (app and web):** *Ukázková data · nejde o právní ani zdravotní radu*
- **English (README, landing EN block):** *Demo data · not legal or medical advice.*
  The engineer inserts this line into the README in M8.

**Anatomy:** `info` icon 16 + one line of footnote text in `info-text` on
`info-subtle`, `radius-sm`, padding 8/12, no close button, never animated.
Wraps to two lines at large text sizes; never truncated.

**Placement:**

| Surface | Where |
|---|---|
| Web pages (`/f` form and declaration, `/r` report) | First element of the content column, under the header, before the H1 |
| Declaration | Also as the last sentence of the legal note above *Podepsat a odeslat* |
| Landing | Under the demo panel's button and in the footer; the English block carries the English line |
| App, demo camp | The last element of every tab root's list (after the content, not sticky); a permanent row at the top of *Tábor*; the subtitle of *Vyzkoušet demo* on the welcome screen. Tap opens a sheet: *Tábor Bobří řeka 2026 je smyšlený. Jména, léky a zdravotní údaje jsou vymyšlené. Aplikace nedává právní ani zdravotní rady. Ukázka zmizí po 7 dnech.* |
| App, own camp | Only the *Tábor* row (*Aplikace nedává právní ani zdravotní rady.*) |

**A11y:** plain text (not a live region); read in order with the content.

**Variant — *Nešifrovaný demo režim*** (Expo Go, unencrypted database;
ADR-0012 § 1a; copy reviewed in M0, 2026-12-08). Expo Go can only hold demo
camps, so this variant replaces the demo notice everywhere it appears, and it
is also the first element of *Diagnostika*. Same anatomy, plus a title line:

- title (footnote, semibold): *Nešifrovaný demo režim*
- text (footnote): *V Expo Go není databáze v telefonu šifrovaná. Ukázka
  používá jen smyšlená data.*

`info-text` on `info-subtle` (5.71 : 1 light, 8.23 : 1 dark), no close button,
never animated, wraps freely at 200 % (footnote cap). One accessibility element
(title + text read together), no live region. It sits at the end of tab-root
lists like the plain notice — never above the round on *Dnes* (P1).

## AI components

None. The MVP has no AI (ADR-0011), so there are no chat, streaming, citation
or "thinking" states to design.
