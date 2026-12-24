import { format, space } from '@barbershop/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { BellRing } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useNotifications } from '~/lib/queries';
import { rpc } from '~/lib/supabase';
import { EmptyState, ErrorState, Screen, Skeleton, Text, useTheme } from '~/ui';

const routes: Record<string, Href | undefined> = {
  appointment: '/history',
  reminder: '/history',
  review_request: '/',
  plan_active: '/plans',
  plan_expiring: '/plans',
};

export default function Notifications() {
  const { colors } = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const list = useNotifications();
  const loaded = list.isSuccess;
  // Marca como lidas no servidor; a lista atual mantém o destaque até a próxima abertura.
  useEffect(() => {
    if (loaded)
      rpc('mark_notifications_read').then(
        () => client.invalidateQueries({ queryKey: ['home'] }),
        () => {},
      );
  }, [loaded, client]);
  return (
    <Screen back title="Notificações">
      {list.error ? <ErrorState error={list.error} retry={() => void list.refetch()} /> : null}
      {list.isPending ? <Skeleton height={300} /> : null}
      {list.data?.length === 0 ? (
        <EmptyState icon={BellRing} title="Tudo em dia" text="Avisamos aqui quando seus pontos caírem ou um resgate mudar." />
      ) : null}
      <View>
        {list.data?.map((n) => (
          <Pressable
            key={n.id}
            disabled={!routes[n.kind]}
            accessibilityRole={routes[n.kind] ? 'button' : undefined}
            onPress={() => routes[n.kind] && router.push(routes[n.kind]!)}
            style={{
              flexDirection: 'row',
              gap: space.sm,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <View
              accessibilityLabel={n.read_at ? undefined : 'Nova'}
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                marginTop: 7,
                backgroundColor: n.read_at ? 'transparent' : colors.accent,
              }}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Text weight={700}>{n.title}</Text>
              <Text tone="muted">{n.body}</Text>
              <Text variant="small" tone="muted">
                {format.dayLabel(n.created_at)}, {format.time(n.created_at)}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
