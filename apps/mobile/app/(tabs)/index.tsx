import { format, radius, space } from '@barbershop/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell, ChevronRight, QrCode, Sparkles } from 'lucide-react-native';
import { Pressable, ScrollView, View } from 'react-native';
import { useHome, useRewards, useTransactions } from '~/lib/queries';
import { supabase } from '~/lib/supabase';
import { Avatar, Button, EmptyState, ErrorState, IconButton, Screen, Skeleton, Text, useTheme, useWide } from '~/ui';
import { LoyaltyCard, RewardCard, TransactionRow } from '~/ui/loyalty';

export default function Home() {
  const router = useRouter();
  const client = useQueryClient();
  const { colors } = useTheme();
  const wide = useWide();
  const home = useHome();
  const rewards = useRewards();
  const recent = useTransactions(4);

  if (home.error)
    return (
      <Screen tabs>
        <ErrorState error={home.error} retry={() => void home.refetch()} />
        <Button kind="ghost" title="Sair" onPress={() => void supabase.auth.signOut()} />
      </Screen>
    );
  if (!home.data)
    return (
      <Screen tabs>
        <Skeleton height={44} width="55%" />
        <Skeleton height={270} round={radius.xl} />
        <Skeleton height={170} />
      </Screen>
    );

  const { customer, wallet, open_redemptions, unread } = home.data;
  const featured = (rewards.data ?? []).filter((r) => r.is_featured);
  return (
    <Screen tabs maxWidth={wide ? 1000 : 560} refresh={() => client.invalidateQueries()}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Avatar name={customer.full_name} />
        <Text variant="title" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontSize: 22 }}>
          Olá, {format.firstName(customer.full_name)}!
        </Text>
        <IconButton
          icon={Bell}
          label={unread ? `Notificações, ${unread} novas` : 'Notificações'}
          badge={unread > 0}
          onPress={() => router.push('/notifications')}
        />
      </View>
      <View
        style={{
          flexDirection: wide ? 'row' : 'column',
          gap: wide ? space.xl : space.lg,
          alignItems: wide ? 'flex-start' : 'stretch',
        }}
      >
        <View style={{ flex: wide ? 1 : undefined, gap: space.sm }}>
          <LoyaltyCard home={home.data} />
          {open_redemptions > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/history')}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.sm,
                minHeight: 56,
                borderRadius: radius.lg,
                backgroundColor: colors.goldSoft,
                paddingHorizontal: space.md,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <QrCode size={20} color={colors.gold} />
              <Text weight={600} style={{ flex: 1 }}>
                {open_redemptions === 1 ? 'Um resgate esperando retirada' : `${open_redemptions} resgates esperando retirada`}
              </Text>
              <ChevronRight size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ flex: wide ? 1 : undefined, gap: space.lg, minWidth: 0 }}>
          <View style={{ gap: space.sm }}>
            <SectionTitle title="Recompensas em destaque" action="Ver todas" onPress={() => router.push('/rewards')} />
            {rewards.isPending ? (
              <Skeleton height={180} />
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: wide ? 0 : -20 }}
                contentContainerStyle={{ gap: space.sm, paddingHorizontal: wide ? 0 : 20 }}
              >
                {featured.map((r) => (
                  <RewardCard
                    key={r.id}
                    width={156}
                    reward={r}
                    available={wallet.available}
                    onPress={() => router.push(`/reward/${r.id}`)}
                  />
                ))}
              </ScrollView>
            )}
          </View>
          <View>
            <SectionTitle title="Últimas movimentações" action="Ver carteira" onPress={() => router.push('/wallet')} />
            {recent.data?.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="Seu primeiro corte já conta"
                text="Informe seu CPF no balcão e os pontos aparecem aqui."
              />
            ) : (
              recent.data?.map((t, i) => <TransactionRow key={t.id} t={t} last={i === recent.data.length - 1} />)
            )}
          </View>
        </View>
      </View>
    </Screen>
  );
}

function SectionTitle({ title, action, onPress }: { title: string; action: string; onPress: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text variant="small" weight={700} tone="gold">
          {action}
        </Text>
      </Pressable>
    </View>
  );
}
