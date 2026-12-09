/**
 * Fictional people only (CLAUDE.md): common Czech first names and surnames,
 * combined at random. Any match with a real child is coincidence.
 */
export const BOY_NAMES = [
  'Jakub',
  'Jan',
  'Tomáš',
  'Matyáš',
  'Adam',
  'Filip',
  'Vojtěch',
  'Lukáš',
  'Ondřej',
  'David',
  'Matěj',
  'Daniel',
  'Šimon',
  'Petr',
  'Martin',
  'Antonín',
  'Kryštof',
  'Josef',
  'Václav',
  'Michal',
  'Dominik',
  'Marek',
  'Tobiáš',
] as const;

export const GIRL_NAMES = [
  'Eliška',
  'Tereza',
  'Anna',
  'Adéla',
  'Natálie',
  'Sofie',
  'Karolína',
  'Kristýna',
  'Barbora',
  'Viktorie',
  'Klára',
  'Julie',
  'Veronika',
  'Lucie',
  'Kateřina',
  'Ema',
  'Nela',
  'Zuzana',
  'Amálie',
  'Markéta',
  'Rozálie',
  'Magdaléna',
  'Anička',
] as const;

/** Masculine and feminine forms of the same surname. */
export const SURNAMES: readonly (readonly [string, string])[] = [
  ['Novák', 'Nováková'],
  ['Svoboda', 'Svobodová'],
  ['Novotný', 'Novotná'],
  ['Dvořák', 'Dvořáková'],
  ['Černý', 'Černá'],
  ['Procházka', 'Procházková'],
  ['Kučera', 'Kučerová'],
  ['Veselý', 'Veselá'],
  ['Horák', 'Horáková'],
  ['Němec', 'Němcová'],
  ['Pokorný', 'Pokorná'],
  ['Marek', 'Marková'],
  ['Pospíšil', 'Pospíšilová'],
  ['Hájek', 'Hájková'],
  ['Jelínek', 'Jelínková'],
  ['Král', 'Králová'],
  ['Růžička', 'Růžičková'],
  ['Beneš', 'Benešová'],
  ['Fiala', 'Fialová'],
  ['Sedláček', 'Sedláčková'],
];

export const GUARDIAN_FIRST = [
  'Petra',
  'Jana',
  'Lenka',
  'Martina',
  'Pavel',
  'Jiří',
  'Tomáš',
  'Hana',
  'Michaela',
  'Roman',
];

export const GROUPS = ['Bobři', 'Vydry', 'Lišky', 'Sovy'] as const;

/** Czech health insurers' codes (public); no insurance number is stored. */
export const INSURERS = ['111', '111', '111', '201', '205', '207', '209', '211', '213'] as const;
