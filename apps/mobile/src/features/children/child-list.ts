import { ageOn, compareCzech, isPlanActiveOn, matchesSearch } from '@zdravka/domain';

export type ListChild = {
  id: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  groupName: string | null;
  allergies: string;
  departedAt: string | null;
  guardianPhone?: string | null;
};

export type ListPlan = {
  childId: string;
  asNeeded: boolean;
  startsOn: string;
  endsOn: string | null;
  discontinuedAt: string | null;
};

export type ChildSort = 'group' | 'name';

export type ChildRowItem = {
  type: 'child';
  id: string;
  name: string;
  allergies: string | null;
  age: number;
  medicinesToday: boolean;
  departed: boolean;
  /** When the child left (*Odjezd …*, A7); null while in the camp. */
  departedAt: string | null;
  /** For *Volat zástupci* in the long-press sheet; null when missing. */
  phone: string | null;
};
export type ChildListItem = { type: 'header'; id: string; title: string } | ChildRowItem;

const NO_GROUP = 'Bez oddílu';

function byName(a: ListChild, b: ListChild): number {
  return compareCzech(a.lastName, b.lastName) || compareCzech(a.firstName, b.firstName);
}

/**
 * The *Děti* list (A7): filtered without diacritics, sorted by Czech
 * collation, in sections by group (or one flat list by surname).
 */
export function childListItems(
  children: readonly ListChild[],
  plans: readonly ListPlan[],
  options: { sort: ChildSort; query: string; today: string },
): ChildListItem[] {
  const withMedicines = new Set(
    plans.filter((plan) => !plan.asNeeded && isPlanActiveOn(plan, options.today)).map((plan) => plan.childId),
  );
  const row = (child: ListChild): ChildRowItem => ({
    type: 'child',
    id: child.id,
    name: `${child.firstName} ${child.lastName}`,
    allergies: child.allergies.trim() === '' ? null : child.allergies.trim(),
    age: ageOn(child.birthDate, options.today),
    medicinesToday: withMedicines.has(child.id),
    departed: child.departedAt !== null,
    departedAt: child.departedAt,
    phone: child.guardianPhone?.trim() ? child.guardianPhone.trim() : null,
  });

  const found = children
    .filter((child) => matchesSearch([child.firstName, child.lastName, child.groupName], options.query))
    .sort(byName);
  if (options.sort === 'name') return found.map(row);

  const groups = new Map<string, ListChild[]>();
  for (const child of found) {
    const group = child.groupName ?? NO_GROUP;
    groups.set(group, [...(groups.get(group) ?? []), child]);
  }
  const names = [...groups.keys()].sort((a, b) =>
    a === NO_GROUP ? 1 : b === NO_GROUP ? -1 : compareCzech(a, b),
  );
  return names.flatMap((name) => [
    { type: 'header' as const, id: `group:${name}`, title: name },
    ...(groups.get(name) ?? []).map(row),
  ]);
}
