import type { MemberDto } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, View } from 'react-native';
import { staffApi } from '../../api/staff';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { describeError } from '../../ui/errors';
import { ListRow } from '../../ui/ListRow';
import { Screen } from '../../ui/Screen';
import { memberActions, memberErrorText, ROLE_LABEL, type MemberAction } from './member-actions';
import { useCurrentCamp } from './useCurrentCamp';

type State =
  { status: 'loading' } | { status: 'failed'; message: string } | { status: 'ready'; members: MemberDto[] };

/** *Tábor → Tým* (US-02): members and roles; medics change roles and revoke. Online only. */
export function TeamScreen() {
  const { camp } = useCurrentCamp();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [actionError, setActionError] = useState<string | null>(null);
  const campId = camp?.id;

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!campId) return;
    let active = true;
    staffApi.listMembers(campId).then(
      ({ members }) => active && setState({ status: 'ready', members }),
      (error: unknown) => active && setState({ status: 'failed', message: describeError(error) }),
    );
    return () => {
      active = false;
    };
  }, [campId, attempt]);

  const load = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  if (!camp) return null;
  const viewerIsMedic = camp.role === 'medic';

  async function run(member: MemberDto, action: MemberAction) {
    if (!campId) return;
    setActionError(null);
    try {
      await staffApi.updateMember(
        campId,
        member.id,
        action.kind === 'role' ? { role: action.role } : { revoked: true },
      );
      load();
    } catch (error) {
      setActionError(memberErrorText(error));
    }
  }

  function confirmRevoke(member: MemberDto, action: MemberAction) {
    Alert.alert(
      `Odebrat ${member.displayName} z tábora?`,
      'Telefon tohoto člena při příští synchronizaci smaže data tábora. Jeho dosavadní záznamy zůstanou.',
      [
        { text: 'Zrušit', style: 'cancel' },
        { text: 'Odebrat', style: 'destructive', onPress: () => void run(member, action) },
      ],
    );
  }

  function choose(member: MemberDto) {
    const actions = memberActions(member, viewerIsMedic);
    const pick = (action: MemberAction) =>
      action.kind === 'revoke' ? confirmRevoke(member, action) : void run(member, action);
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: member.displayName,
          options: [...actions.map((a) => a.label), 'Zrušit'],
          cancelButtonIndex: actions.length,
          destructiveButtonIndex: actions.findIndex((a) => a.kind === 'revoke'),
        },
        (index) => {
          const action = actions[index];
          if (action) pick(action);
        },
      );
      return;
    }
    Alert.alert(member.displayName, undefined, [
      ...actions.map((action) => ({
        text: action.label,
        style: action.kind === 'revoke' ? ('destructive' as const) : ('default' as const),
        onPress: () => pick(action),
      })),
      { text: 'Zrušit', style: 'cancel' as const },
    ]);
  }

  return (
    <Screen>
      {state.status === 'loading' ? (
        <View accessible style={{ flexDirection: 'row', gap: theme.space[2], alignItems: 'center' }}>
          <ActivityIndicator />
          <AppText tone="secondary">Načítám tým…</AppText>
        </View>
      ) : null}
      {state.status === 'failed' ? (
        <Callout
          variant="warning"
          title="Tým se nepodařilo načíst"
          action={<Button label="Zkusit znovu" variant="secondary" onPress={load} />}
        >
          {state.message}
        </Callout>
      ) : null}
      {state.status === 'ready' ? (
        <View>
          {state.members.map((member) => (
            <ListRow
              key={member.id}
              title={member.isMe ? `${member.displayName} (vy)` : member.displayName}
              meta={ROLE_LABEL[member.role]}
              {...(viewerIsMedic
                ? { onPress: () => choose(member), accessibilityHint: 'Změnit roli nebo odebrat' }
                : {})}
            />
          ))}
        </View>
      ) : null}
      {actionError ? (
        <Callout variant="danger" title="Změna se neuložila">
          {actionError}
        </Callout>
      ) : null}
      {viewerIsMedic ? (
        <Button label="Pozvat do týmu" size="lg" onPress={() => router.push('/camp/invite')} />
      ) : (
        <AppText tone="secondary">Členy zve a spravuje zdravotník tábora.</AppText>
      )}
    </Screen>
  );
}
