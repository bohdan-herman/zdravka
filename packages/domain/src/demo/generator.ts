import { regionCentre, type BodyView } from '../body/regions.ts';
import { addDays, zonedInstant } from '../rounds/zoned.ts';
import { between, pick, seededRandom } from './random.ts';
import { BOY_NAMES, GIRL_NAMES, GROUPS, GUARDIAN_FIRST, INSURERS, SURNAMES } from './names.ts';

/** US-23: the fictional camp every demo starts from. */
export const DEMO_CAMP_NAME = 'Bobří řeka 2026';
export const DEMO_CHILDREN = 46;
/** Today is day 6 of a 14-day camp: five days of history. */
export const DEMO_DAY = 6;
export const DEMO_LENGTH_DAYS = 14;
export const DEMO_MEDIC_NAME = 'Jana (zdravotnice)';

export type DemoChild = {
  id: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  groupName: string;
  guardianName: string;
  guardianPhone: string;
  insurerCode: string;
  allergies: string;
  chronicConditions: string;
  notes: string;
};

export type DemoPlan = {
  id: string;
  childId: string;
  drugName: string;
  doseText: string;
  route: 'oral' | 'inhaled' | 'topical' | 'nasal';
  scheduleTimes: string[];
  asNeeded: boolean;
  startsOn: string;
  endsOn: string | null;
  instructions: string | null;
};

export type DemoDose = {
  id: string;
  childId: string;
  planId: string;
  slotAt: string;
  status: 'given' | 'refused';
  note: string | null;
  recordedAt: string;
};

export type DemoEntry = {
  id: string;
  childId: string;
  kind: 'tick' | 'injury' | 'illness' | 'prn_medication' | 'follow_up' | 'observation' | 'parent_contact';
  occurredAt: string;
  summary: string;
  details: string | null;
  body: { view: BodyView; x: number; y: number; region: string } | null;
  data: Record<string, unknown>;
  followUpOfId: string | null;
  recordedAt: string;
};

export type DemoCamp = {
  camp: { name: string; startsOn: string; endsOn: string; timezone: string };
  deviceId: string;
  medicName: string;
  children: DemoChild[];
  plans: DemoPlan[];
  doses: DemoDose[];
  entries: DemoEntry[];
};

export type DemoInput = {
  /** Camp-local date of "today" (day 6). */
  today: string;
  timeZone: string;
  seed: number;
  /**
   * Which camp day today is: 6 for the app demo (five days of history), 0 for
   * the web demo (the camp starts tomorrow, so parents can sign). Default 6.
   */
  day?: number;
  /** UUIDv7 source; the server passes a real one, tests a counter. */
  newId: () => string;
};

const minutes = (instant: Date, delta: number) => new Date(instant.getTime() + delta * 60_000).toISOString();

function body(view: BodyView, region: string): DemoEntry['body'] {
  const centre = regionCentre(view, region);
  if (!centre) throw new RangeError(`unknown demo region ${view}/${region}`);
  return { view, region, ...centre };
}

/** The named children of the demo script come first (Tomáš, Anička, then the 07:30 round). */
const SCRIPTED: readonly { firstName: string; lastName: string; girl: boolean }[] = [
  { firstName: 'Tomáš', lastName: 'Novák', girl: false },
  { firstName: 'Anička', lastName: 'Svobodová', girl: true },
  { firstName: 'Eliška', lastName: 'Dvořáková', girl: true },
  { firstName: 'Jakub', lastName: 'Černý', girl: false },
];

function makeChildren(input: DemoInput, random: () => number, startsOn: string): DemoChild[] {
  const startYear = Number(startsOn.slice(0, 4));
  return Array.from({ length: DEMO_CHILDREN }, (_, index) => {
    const scripted = SCRIPTED[index];
    const girl = scripted ? scripted.girl : random() < 0.5;
    const surname = pick(random, SURNAMES);
    const firstName = scripted?.firstName ?? pick(random, girl ? GIRL_NAMES : BOY_NAMES);
    const lastName = scripted?.lastName ?? (girl ? surname[1] : surname[0]);
    const age = between(random, 7, 15);
    const month = String(between(random, 1, 12)).padStart(2, '0');
    const day = String(between(random, 1, 28)).padStart(2, '0');
    const guardianFirst = pick(random, GUARDIAN_FIRST);
    const guardianFemale = guardianFirst.endsWith('a');
    return {
      id: input.newId(),
      firstName,
      lastName,
      birthDate: `${startYear - age}-${month}-${day}`,
      groupName: GROUPS[index % GROUPS.length] ?? 'Bobři',
      guardianName: `${guardianFirst} ${guardianFemale ? surname[1] : surname[0]}`,
      // 7xx 0xx xxx: a mobile prefix block not assigned to a real subscriber in the demo.
      guardianPhone: `+420 7${between(random, 10, 99)} 0${between(random, 10, 99)} ${between(random, 100, 999)}`,
      insurerCode: pick(random, INSURERS),
      allergies:
        index === 1
          ? 'pyl, roztoči'
          : index === 5
            ? 'arašídy (EpiPen u zdravotníka)'
            : random() < 0.1
              ? 'penicilin'
              : '',
      chronicConditions: index === 1 ? 'astma' : index === 2 ? 'hypotyreóza' : index === 3 ? 'ADHD' : '',
      notes: index === 0 ? 'Večer špatně usíná, pomáhá čtení.' : '',
    };
  });
}

function makePlans(input: DemoInput, kids: readonly DemoChild[], startsOn: string): DemoPlan[] {
  const child = (index: number) => {
    const found = kids[index];
    if (!found) throw new RangeError('demo child missing');
    return found.id;
  };
  const plan = (
    childIndex: number,
    rest: Omit<DemoPlan, 'id' | 'childId' | 'startsOn' | 'endsOn' | 'instructions'> & Partial<DemoPlan>,
  ): DemoPlan => ({
    id: input.newId(),
    childId: child(childIndex),
    startsOn,
    endsOn: null,
    instructions: null,
    ...rest,
  });
  return [
    // The 07:30 round of the demo script: three children.
    plan(0, {
      drugName: 'Zyrtec 10 mg',
      doseText: '1 tableta',
      route: 'oral',
      scheduleTimes: ['07:30'],
      asNeeded: false,
    }),
    plan(2, {
      drugName: 'Euthyrox 50 µg',
      doseText: '1 tableta nalačno',
      route: 'oral',
      scheduleTimes: ['07:30'],
      asNeeded: false,
    }),
    plan(3, {
      drugName: 'Concerta 18 mg',
      doseText: '1 tableta',
      route: 'oral',
      scheduleTimes: ['07:30'],
      asNeeded: false,
      instructions: 'Po snídani.',
    }),
    plan(1, {
      drugName: 'Ventolin',
      doseText: '2 vdechy',
      route: 'inhaled',
      scheduleTimes: [],
      asNeeded: true,
      instructions: 'Při dušnosti, nejvýš 4× denně.',
    }),
    plan(1, {
      drugName: 'Flixotide 125',
      doseText: '1 vdech',
      route: 'inhaled',
      scheduleTimes: ['08:00', '20:00'],
      asNeeded: false,
    }),
    plan(7, {
      drugName: 'Nasonex',
      doseText: '1 dávka do každé nosní dírky',
      route: 'nasal',
      scheduleTimes: ['19:30'],
      asNeeded: false,
    }),
    // A short course that started on day 3.
    plan(11, {
      drugName: 'Ospen 1000',
      doseText: '1 tableta',
      route: 'oral',
      scheduleTimes: ['08:00', '20:00'],
      asNeeded: false,
      startsOn: addDays(startsOn, 2),
      endsOn: addDays(startsOn, 8),
    }),
  ];
}

function makeDoses(input: DemoInput, random: () => number, plans: readonly DemoPlan[]): DemoDose[] {
  const doses: DemoDose[] = [];
  for (const plan of plans) {
    if (plan.asNeeded) continue;
    for (let day = plan.startsOn; day < input.today; day = addDays(day, 1)) {
      for (const time of plan.scheduleTimes) {
        const slot = zonedInstant(day, time, input.timeZone);
        // Tomáš refused his tablet once (B3 edge: *13 z 14 · 1 odmítnuto*).
        const refused = plan === plans[0] && day === addDays(plan.startsOn, 2);
        doses.push({
          id: input.newId(),
          childId: plan.childId,
          planId: plan.id,
          slotAt: slot.toISOString(),
          status: refused ? 'refused' : 'given',
          note: refused ? 'Odmítl, prý mu je špatně od žaludku.' : null,
          recordedAt: minutes(slot, between(random, 0, 25)),
        });
      }
    }
  }
  return doses;
}

const TICK_PLACES: readonly [BodyView, string][] = [
  ['back', 'popliteal_l'],
  ['front', 'groin_r'],
  ['back', 'behind_ear_l'],
  ['front', 'armpit_l'],
  ['back', 'back_lower'],
  ['front', 'thigh_r'],
  ['back', 'calf_l'],
  ['front', 'abdomen'],
  ['back', 'neck'],
  ['front', 'knee_l'],
  ['back', 'buttock_r'],
  ['front', 'shin_r'],
];

const INJURIES: readonly {
  summary: string;
  details: string | null;
  treatment: string;
  place: [BodyView, string];
}[] = [
  {
    summary: 'Odřené koleno při fotbale',
    details: 'Povrchová oděrka 3 × 2 cm.',
    treatment: 'Vyčištěno, Betadine, náplast.',
    place: ['front', 'knee_r'],
  },
  {
    summary: 'Říznutí do prstu nožem při krájení',
    details: 'Mělká ranka na ukazováčku.',
    treatment: 'Vyčištěno, steri-strip.',
    place: ['front', 'hand_l'],
  },
  {
    summary: 'Vyvrtnutý kotník na stezce',
    details: 'Mírný otok, chodí.',
    treatment: 'Chlazení, elastické obinadlo, klid.',
    place: ['front', 'ankle_r'],
  },
  { summary: 'Puchýř na patě', details: null, treatment: 'Náplast na puchýře.', place: ['back', 'foot_l'] },
  {
    summary: 'Bodnutí vosou do předloktí',
    details: 'Bez celkové reakce, sledováno 30 min.',
    treatment: 'Chlazení, Fenistil gel.',
    place: ['front', 'forearm_r'],
  },
  {
    summary: 'Naražená hlava o palandu',
    details: 'Bez bezvědomí, bez zvracení, sledován do večera.',
    treatment: 'Chlazení.',
    place: ['front', 'head'],
  },
];

function makeEntries(
  input: DemoInput,
  random: () => number,
  kids: readonly DemoChild[],
  plans: readonly DemoPlan[],
  startsOn: string,
): DemoEntry[] {
  const entries: DemoEntry[] = [];
  const at = (dayIndex: number, time: string) =>
    zonedInstant(addDays(startsOn, dayIndex), time, input.timeZone);
  const childAt = (index: number) => {
    const found = kids[index % kids.length];
    if (!found) throw new RangeError('demo child missing');
    return found.id;
  };
  const todayStart = zonedInstant(input.today, '00:00', input.timeZone).toISOString();
  const push = (
    entry: Omit<DemoEntry, 'id' | 'recordedAt' | 'followUpOfId' | 'occurredAt'> & { followUpOfId?: string },
    occurred: Date,
  ) => {
    const id = input.newId();
    // Nothing is recorded in the future (the web demo starts tomorrow).
    if (occurred.toISOString() >= todayStart) return id;
    entries.push({
      id,
      followUpOfId: null,
      ...entry,
      occurredAt: occurred.toISOString(),
      recordedAt: minutes(occurred, between(random, 2, 15)),
    });
    return id;
  };

  // Ticks on days 1–5; day 3 checks are written for those already due.
  TICK_PLACES.forEach(([view, region], index) => {
    const dayIndex = index % 5;
    const found = at(
      dayIndex,
      `${String(between(random, 7, 20)).padStart(2, '0')}:${pick(random, ['05', '20', '35', '50'])}`,
    );
    const childIndex = index === 9 ? 0 : 4 + index * 3;
    const tickId = push(
      {
        childId: childAt(childIndex),
        kind: 'tick',
        summary: 'Klíště odstraněno celé',
        details: null,
        body: body(view, region),
        data: { removedWhole: true, removedAt: found.toISOString() },
      },
      found,
    );
    const checkDay = dayIndex + 3;
    if (addDays(startsOn, checkDay) < input.today) {
      push(
        {
          childId: childAt(childIndex),
          kind: 'follow_up',
          summary: 'Kontrola po klíštěti · den 3: bez zarudnutí',
          details: null,
          body: null,
          data: { check: 'day3', finding: 'ok' },
          followUpOfId: tickId,
        },
        at(checkDay, '09:10'),
      );
    }
  });

  INJURIES.forEach((injury, index) => {
    push(
      {
        childId: childAt(6 + index * 5),
        kind: 'injury',
        summary: injury.summary,
        details: injury.details,
        body: body(...injury.place),
        data: { treatment: injury.treatment },
      },
      at(index % 5, `${String(10 + index).padStart(2, '0')}:20`),
    );
  });

  push(
    {
      childId: childAt(9),
      kind: 'illness',
      summary: 'Rýma a škrábání v krku',
      details: 'Čaj s medem, víc spánku.',
      body: null,
      data: { temperatureC: 37.2 },
    },
    at(1, '19:40'),
  );
  push(
    {
      childId: childAt(14),
      kind: 'illness',
      summary: 'Bolest břicha po obědě',
      details: 'Po hodině odpočinku v pořádku.',
      body: null,
      data: { temperatureC: null },
    },
    at(3, '13:30'),
  );
  push(
    {
      childId: childAt(21),
      kind: 'illness',
      summary: 'Teplota večer',
      details: 'Paralen 500 mg ½ tablety ve 21:10.',
      body: null,
      data: { temperatureC: 38.1 },
    },
    at(4, '21:00'),
  );

  const ventolin = plans.find((plan) => plan.asNeeded);
  if (ventolin) {
    push(
      {
        childId: ventolin.childId,
        kind: 'prn_medication',
        summary: 'Ventolin 2 vdechy po běhu',
        details: 'Dušnost do 10 minut odezněla.',
        body: null,
        data: { planId: ventolin.id, dose: '2 vdechy' },
      },
      at(2, '16:15'),
    );
  }
  push(
    {
      childId: childAt(0),
      kind: 'observation',
      summary: 'Stýská se mu po domově, večer plakal',
      details: 'Promluvili jsme si, ráno v pořádku.',
      body: null,
      data: {},
    },
    at(1, '21:30'),
  );
  push(
    {
      childId: childAt(0),
      kind: 'parent_contact',
      summary: 'Telefonát s maminkou kvůli stesku',
      details: 'Domluveno, že zavolá zase ve čtvrtek.',
      body: null,
      data: { contactName: kids[0]?.guardianName ?? null, channel: 'phone' },
    },
    at(2, '18:00'),
  );

  return entries.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}

/**
 * M7.1 / US-23: a believable, fully fictional camp on day 6 with five days of
 * history. Deterministic for a seed and an id source, so tests pin it down.
 */
export function generateDemoCamp(input: DemoInput): DemoCamp {
  const random = seededRandom(input.seed);
  const startsOn = addDays(input.today, -((input.day ?? DEMO_DAY) - 1));
  const endsOn = addDays(startsOn, DEMO_LENGTH_DAYS - 1);
  const children = makeChildren(input, random, startsOn);
  const plans = makePlans(input, children, startsOn);
  return {
    camp: { name: DEMO_CAMP_NAME, startsOn, endsOn, timezone: input.timeZone },
    deviceId: input.newId(),
    medicName: DEMO_MEDIC_NAME,
    children,
    plans,
    doses: makeDoses(input, random, plans),
    entries: makeEntries(input, random, children, plans, startsOn),
  };
}
