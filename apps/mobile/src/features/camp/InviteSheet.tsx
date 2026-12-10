import type { InviteDto, MemberRole } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { useState } from 'react';
import { View } from 'react-native';
import { staffApi } from '../../api/staff';
import type { LocalCamp } from '../../local-db/camps-repo';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { describeError } from '../../ui/errors';
import { formatInstant } from '../../ui/format';
import { Screen } from '../../ui/Screen';
import { InviteQr } from './InviteQr';

const ROLES = [
  { value: 'leader', label: 'Vedoucí' },
  { value: 'medic', label: 'Zdravotník' },
] as const;

/** 03 § QR invite: role chooser, QR, expiry, one-use note, *Zrušit pozvánku* (US-02, online). */
export function InviteSheet({ camp }: { camp: LocalCamp }) {
  const [role, setRole] = useState<MemberRole>('leader');
  const [invite, setInvite] = useState<InviteDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [revoked, setRevoked] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (error) {
      setFailure(describeError(error));
    } finally {
      setBusy(false);
    }
  }

  const create = () =>
    run(async () => {
      setRevoked(false);
      setInvite(await staffApi.createInvite(camp.id, role));
    });
  const revoke = (current: InviteDto) =>
    run(async () => {
      await staffApi.revokeInvite(camp.id, current.id);
      setInvite(null);
      setRevoked(true);
    });

  return (
    <Screen>
      {invite ? (
        <View style={{ alignItems: 'center', gap: theme.space[4] }}>
          <InviteQr token={invite.token} />
          <View style={{ alignSelf: 'stretch', gap: theme.space[1] }}>
            <AppText weight="semibold">
              {invite.role === 'medic' ? 'Pozvánka pro zdravotníka' : 'Pozvánka pro vedoucího'}
            </AppText>
            <AppText tone="secondary" tabular>
              Platí do {formatInstant(invite.expiresAt, camp.timezone)}. Kód platí pro jedno připojení.
            </AppText>
          </View>
          <View style={{ alignSelf: 'stretch' }}>
            <Button label="Zrušit pozvánku" variant="ghost" busy={busy} onPress={() => void revoke(invite)} />
          </View>
        </View>
      ) : (
        <>
          <ChoiceGroup label="Role" layout="segmented" options={ROLES} value={role} onChange={setRole} />
          <AppText tone="secondary">
            {role === 'medic'
              ? 'Zdravotník spravuje děti, léky, tým a odkazy pro rodiče.'
              : 'Vedoucí zapisuje podané léky a události, ale nevidí doklady ani došlé od rodičů.'}
          </AppText>
          {revoked ? <Callout variant="info" title="Pozvánka je zrušená. Kód už nefunguje." /> : null}
          <Button
            label="Vytvořit pozvánku"
            busyLabel="Vytvářím"
            busy={busy}
            size="lg"
            onPress={() => void create()}
          />
        </>
      )}
      {failure ? (
        <Callout variant="danger" title="Pozvánku se nepodařilo vytvořit">
          {failure}
        </Callout>
      ) : null}
    </Screen>
  );
}
