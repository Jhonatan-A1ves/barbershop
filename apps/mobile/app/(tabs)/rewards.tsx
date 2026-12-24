import { format, radius, rewardCategories, space, type RewardCategory } from '@barbershop/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Gift } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useHome, useRewards } from '~/lib/queries';
import { EmptyState, ErrorState, haptic, Screen, Skeleton, Text, useTheme, useWide } from '~/ui';
import { RewardCard } from '~/ui/loyalty';

export default function Rewards() {
  const router = useRouter();
  const client = useQueryClient();
  const { colors } = useTheme();
  const wide = useWide();
  const [category, setCategory] = useState<RewardCategory | 'all'>('all');
  const rewards = useRewards();
  const home = useHome();
  const available = home.data?.wallet.available ?? 0;
  const list = (rewards.data ?? []).filter((r) => category === 'all' || r.category === category);
  return (
    <Screen
      title="Recompensas"
      tabs
      maxWidth={wide ? 1000 : 560}
      refresh={() => client.invalidateQueries()}
      right={
        <Text weight={700} tone="accent">
          {format.points(available)}
        </Text>
      }
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -20, flexGrow: 0 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
      >
        {(['all', 'service', 'drink', 'product', 'promo'] as const).map((c) => (
          <Pressable
            key={c}
            accessibilityRole="button"
            accessibilityState={{ selected: c === category }}
            onPress={() => (haptic.tap(), setCategory(c))}
            style={{
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: 16,
              borderRadius: radius.full,
              backgroundColor: c === category ? colors.text : colors.surface,
            }}
          >
            <Text variant="small" weight={700} style={{ color: c === category ? colors.background : colors.muted }}>
              {c === 'all' ? 'Todas' : rewardCategories[c]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {rewards.error ? <ErrorState error={rewards.error} retry={() => void rewards.refetch()} /> : null}
      {rewards.isPending ? <Skeleton height={380} /> : null}
      {rewards.data && list.length === 0 ? (
        <EmptyState icon={Gift} title="Nenhuma recompensa aqui" text="A barbearia ainda não publicou opções nesta categoria." />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {list.map((r) => (
          <RewardCard key={r.id} reward={r} available={available} onPress={() => router.push(`/reward/${r.id}`)} />
        ))}
      </View>
    </Screen>
  );
}
