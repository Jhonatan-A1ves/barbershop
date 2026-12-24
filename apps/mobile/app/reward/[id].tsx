import { format, radius, rewardCategories, space } from '@barbershop/shared';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useAction, useHome, useRewards } from '~/lib/queries';
import { rpc } from '~/lib/supabase';
import { Badge, Button, EmptyState, haptic, Screen, Sheet, Skeleton, Text } from '~/ui';
import { RewardArt } from '~/ui/loyalty';
import { Gift } from 'lucide-react-native';

export default function RewardDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const rewards = useRewards();
  const home = useHome();
  const [requestKey, setRequestKey] = useState<string | null>(null);
  // A mesma chave acompanha as novas tentativas: repetir o envio nunca cria dois resgates.
  const redeem = useAction((key: string) => rpc<{ id: string }>('request_redemption', { p_reward: id, p_key: key }));
  const reward = rewards.data?.find((r) => r.id === id);
  if (!reward)
    return (
      <Screen back>
        {rewards.isPending ? (
          <Skeleton height={320} />
        ) : (
          <EmptyState icon={Gift} title="Recompensa indisponível" text="Ela pode ter sido retirada do catálogo." />
        )}
      </Screen>
    );
  const available = home.data?.wallet.available ?? 0;
  const missing = reward.points_cost - available;
  const label = !reward.available ? 'Indisponível agora' : missing > 0 ? `Faltam ${format.points(missing)}` : 'Resgatar';
  return (
    <Screen
      back
      footer={<Button title={label} disabled={!reward.available || missing > 0} onPress={() => setRequestKey(randomUUID())} />}
    >
      <View style={{ borderRadius: radius.xl, overflow: 'hidden' }}>
        <RewardArt reward={reward} height={220} iconSize={72} />
      </View>
      <View style={{ gap: space.sm }}>
        <Badge label={rewardCategories[reward.category]} />
        <Text variant="title" accessibilityRole="header">
          {reward.name}
        </Text>
        <Text variant="heading" tone="accent">
          {format.points(reward.points_cost)}
        </Text>
        {reward.description ? <Text tone="muted">{reward.description}</Text> : null}
        {reward.age_restricted ? (
          <Text variant="small" tone="warningText">
            Entrega somente para maiores de 18 anos, com documento.
          </Text>
        ) : null}
      </View>
      <Sheet
        open={requestKey !== null}
        onClose={() => !redeem.isPending && (setRequestKey(null), redeem.reset())}
        label="Confirmar resgate"
      >
        <Text variant="heading" accessibilityRole="header">
          Resgatar {reward.name}?
        </Text>
        <View style={{ gap: 6 }}>
          <Line label="Saldo atual" value={format.points(available)} />
          <Line label="Este resgate" value={`−${format.integer(reward.points_cost)}`} />
          <Line label="Saldo depois" value={format.points(available - reward.points_cost)} strong />
        </View>
        <Text variant="small" tone="muted">
          Os pontos ficam reservados até você retirar no balcão. Se desistir ou o prazo acabar, eles voltam.
        </Text>
        {redeem.error ? (
          <Text tone="dangerText" accessibilityRole="alert">
            {redeem.error.message}
          </Text>
        ) : null}
        <Button
          title="Confirmar resgate"
          loading={redeem.isPending}
          onPress={() =>
            redeem.mutate(requestKey!, {
              onSuccess: (r) => (haptic.success(), setRequestKey(null), router.replace(`/redemption/${r.id}`)),
              onError: haptic.error,
            })
          }
        />
      </Sheet>
    </Screen>
  );
}
const Line = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
    <Text tone="muted">{label}</Text>
    <Text weight={strong ? 800 : 600}>{value}</Text>
  </View>
);
