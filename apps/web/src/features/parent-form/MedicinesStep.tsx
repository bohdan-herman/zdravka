'use client';

import { useState } from 'react';
import { Button, Checkbox, FieldError, TextField, fieldBorder } from '../../ui/form.tsx';
import { Icon } from '../../ui/icon.tsx';
import {
  DOSE_COUNTER_FROM,
  DOSE_MAX,
  MAX_MEDICINES,
  MAX_TIMES,
  emptyMedicine,
  type FieldErrors,
  type MedicineDraft,
  type QuestionnaireDraft,
} from './questionnaire.ts';
import { newId } from './ids.ts';

type Props = {
  draft: QuestionnaireDraft;
  firstName: string;
  errors: FieldErrors;
  update: (patch: Partial<QuestionnaireDraft>) => void;
};

/** B1 step 3 — *Léky*: up to 10 medicines, 6 times each, or *nebere žádné léky*. */
export function MedicinesStep({ draft, firstName, errors, update }: Props) {
  const setMedicine = (key: string, patch: Partial<MedicineDraft>) =>
    update({ medicines: draft.medicines.map((m) => (m.key === key ? { ...m, ...patch } : m)) });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-fg-secondary">
        Jen léky, které má podávat zdravotník. Léky na alergie a astma sem patří taky.
      </p>
      <Checkbox
        id="no-medicines"
        label={`${firstName} nebere žádné léky`}
        checked={draft.noMedicines}
        onChange={(noMedicines) =>
          update({
            noMedicines,
            medicines: noMedicines || draft.medicines.length > 0 ? draft.medicines : [emptyMedicine(newId())],
          })
        }
      />
      {errors['medicines'] ? <FieldError id="medicines">{errors['medicines']}</FieldError> : null}
      {draft.noMedicines
        ? null
        : draft.medicines.map((medicine, index) => (
            <MedicineCard
              key={medicine.key}
              index={index}
              medicine={medicine}
              errors={errors}
              onChange={(patch) => setMedicine(medicine.key, patch)}
              onRemove={() => update({ medicines: draft.medicines.filter((m) => m.key !== medicine.key) })}
            />
          ))}
      {draft.noMedicines ? null : draft.medicines.length >= MAX_MEDICINES ? (
        <p className="text-footnote text-fg-secondary">
          Víc než {MAX_MEDICINES} léků formulář neumí. Ostatní předejte zdravotníkovi při odjezdu.
        </p>
      ) : (
        <Button
          variant="outline"
          onClick={() => update({ medicines: [...draft.medicines, emptyMedicine(newId())] })}
        >
          + Přidat další lék
        </Button>
      )}
    </div>
  );
}

function MedicineCard({
  index,
  medicine,
  errors,
  onChange,
  onRemove,
}: {
  index: number;
  medicine: MedicineDraft;
  errors: FieldErrors;
  onChange: (patch: Partial<MedicineDraft>) => void;
  onRemove: () => void;
}) {
  const [time, setTime] = useState('');
  const id = (field: string) => `medicine-${medicine.key}-${field}`;
  const addTime = () => {
    if (!/^\d{2}:\d{2}$/.test(time) || medicine.times.includes(time)) return;
    onChange({ times: [...medicine.times, time].sort() });
    setTime('');
  };
  const timesError = errors[id('times')];
  const doseCounter =
    medicine.dose.length >= DOSE_COUNTER_FROM ? `${medicine.dose.length} / ${DOSE_MAX} znaků` : undefined;

  return (
    <fieldset className="flex flex-col gap-4 rounded-md border border-border bg-raised p-4">
      <div className="flex items-center justify-between">
        <legend className="text-title-3 text-fg">Lék {index + 1}</legend>
        <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Odebrat lék ${index + 1}`}>
          Odebrat
        </Button>
      </div>
      <TextField
        id={id('name')}
        label="Název léku"
        value={medicine.name}
        maxLength={100}
        error={errors[id('name')]}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <TextField
        id={id('dose')}
        label="Dávka"
        value={medicine.dose}
        maxLength={DOSE_MAX}
        helper={doseCounter ?? 'Např. 10 mg, 1 tableta'}
        error={errors[id('dose')]}
        onChange={(event) => onChange({ dose: event.target.value })}
      />
      {medicine.asNeeded ? null : (
        <div className="flex flex-col gap-2">
          <p id={id('times')} className="text-body font-semibold text-fg">
            Kdy podávat
          </p>
          <ul className="flex flex-wrap gap-2" aria-label="Časy podání">
            {medicine.times.map((t) => (
              <li key={t}>
                <button
                  type="button"
                  className="inline-flex min-h-12 items-center gap-1 rounded-full bg-accent-subtle px-3 text-body text-accent-fg"
                  aria-label={`Odebrat čas ${t}`}
                  onClick={() => onChange({ times: medicine.times.filter((x) => x !== t) })}
                >
                  {t} <Icon name="x" />
                </button>
              </li>
            ))}
          </ul>
          {medicine.times.length < MAX_TIMES ? (
            <div className="flex items-end gap-2">
              <input
                type="time"
                aria-label={`Nový čas pro lék ${index + 1}`}
                aria-invalid={timesError ? true : undefined}
                aria-describedby={timesError ? `${id('times')}-error` : undefined}
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className={`min-h-12 rounded-md bg-raised px-3 text-body text-fg ${fieldBorder(Boolean(timesError))}`}
              />
              <Button variant="secondary" onClick={addTime}>
                + Přidat čas
              </Button>
            </div>
          ) : null}
          {timesError ? <FieldError id={`${id('times')}-error`}>{timesError}</FieldError> : null}
        </div>
      )}
      <Checkbox
        id={id('as-needed')}
        label="Jen když je potřeba"
        checked={medicine.asNeeded}
        onChange={(asNeeded) => onChange({ asNeeded })}
      />
    </fieldset>
  );
}
