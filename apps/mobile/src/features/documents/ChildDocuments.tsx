import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { Camera, FileText } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { formatIsoDate } from '../../ui/format';
import { useColors } from '../../ui/theme';
import { DOCUMENT_KIND_LABEL, documentState } from './document-labels';
import { useChildDocuments } from './useChildDocuments';

/** A8 *Dokumenty* segment (medic only): two columns, source, date and where the file is. */
export function ChildDocuments({ childId }: { childId: string }) {
  const colors = useColors();
  const { documents, onDevice } = useChildDocuments(childId);
  return (
    <View style={{ gap: theme.space[3] }}>
      <Button
        label="Vyfotit dokument"
        variant="secondary"
        icon={<Camera size={theme.size.iconMd} color={colors.textPrimary} strokeWidth={theme.iconStroke} />}
        onPress={() => router.push({ pathname: '/children/capture', params: { childId } })}
      />
      {documents.length === 0 ? (
        <AppText tone="secondary">Zatím žádné dokumenty. Rodiče je mohou poslat ve formuláři.</AppText>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[3] }}>
        {documents.map((doc) => {
          const state = documentState(doc, onDevice.has(doc.id));
          const label = DOCUMENT_KIND_LABEL[doc.kind] ?? 'Dokument';
          const source = doc.fromParent ? 'od rodiče' : 'vyfoceno';
          return (
            <Pressable
              key={doc.id}
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${source}, ${formatIsoDate(doc.createdAt.slice(0, 10))}, ${state}`}
              disabled={doc.status !== 'stored' && !onDevice.has(doc.id)}
              onPress={() => router.push({ pathname: '/children/document', params: { documentId: doc.id } })}
              style={({ pressed }) => ({
                width: '47%',
                minHeight: 120,
                padding: theme.space[3],
                gap: theme.space[1],
                borderRadius: theme.radius.md,
                borderWidth: theme.borderWidth.container,
                borderColor: colors.borderSubtle,
                backgroundColor: pressed ? colors.bgControl : colors.bgRaised,
              })}
            >
              <FileText
                size={theme.size.iconLg}
                color={colors.textSecondary}
                strokeWidth={theme.iconStroke}
              />
              <AppText weight="semibold" numberOfLines={2}>
                {label}
              </AppText>
              <AppText variant="footnote" tone="secondary">
                {`${source} · ${formatIsoDate(doc.createdAt.slice(0, 10))}`}
              </AppText>
              <AppText
                variant="footnote"
                tone={doc.status === 'rejected' || doc.status === 'over_limit' ? 'danger' : 'secondary'}
              >
                {state}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
