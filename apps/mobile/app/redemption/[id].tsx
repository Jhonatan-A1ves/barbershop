import { format, QR_PREFIX, radius, redemptionStatuses, space } from '@barbershop/shared';
import { useLocalSearchParams } from 'expo-router';
import { CircleCheck, CircleSlash, TicketCheck } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useAction, useRedemptions } from '~/lib/queries';
import { rpc } from '~/lib/supabase';
import { Button, EmptyState, haptic, Screen, Sheet, Skeleton, Text } from '~/ui';

export default function RedemptionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const list = useRedemptions();
  const reduced = useReducedMotion();
  const [confirming, setConfirming] = useState(false);
  const cancel = useAction(() => rpc('cancel_redemption', { p_redemption: id }));
  const r = list.data?.find((x) => x.id === id);
  const previous = useRef(r?.status);
  useEffect(() => {
    if (previous.current === 'reserved' && r?.status === 'completed') haptic.success();
    previous.current = r?.status;
  }, [r?.status]);

  if (!r)
    return (
      <Screen back title="Resgate">
        {list.isPending ? (
          <Skeleton height={380} />
        ) : (
          <EmptyState icon={TicketCheck} title="Resgate não encontrado" text="Volte ao histórico e tente novamente." />
        )}
      </Screen>
    );
  if (r.status !== 'reserved')
    return (
      <Screen back title="Resgate">
        <Animated.View entering={reduced ? undefined : ZoomIn.duration(240)}>
          <EmptyState
            icon={r.status === 'completed' ? CircleCheck : CircleSlash}
            title={r.status === 'completed' ? `${r.reward_name} entregue` : redemptionStatuses[r.status]}
            text={
              r.status === 'completed'
                ? `Confirmado em ${format.dateTime(r.completed_at ?? r.created_at)}. ${format.points(r.points)} utilizados.`
                : `Os ${format.points(r.points)} de ${r.reward_name} voltaram para a sua carteira.`
            }
          />
        </Animated.View>
      </Screen>
    );
  return (
    <Screen back title="Mostre no balcão">
      <View
        style={{ backgroundColor: '#FFFFFF', borderRadius: radius.xl, padding: space.lg, alignItems: 'center', gap: space.md }}
      >
        <View accessible accessibilityLabel="QR Code do resgate">
          <QRCode value={QR_PREFIX + r.code} size={228} color="#101114" backgroundColor="#FFFFFF" ecl="M" />
        </View>
        <Text variant="title" style={{ color: '#101114', letterSpacing: 4 }}>
          {r.code.slice(0, 4)} {r.code.slice(4)}
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <Text variant="heading">{r.reward_name}</Text>
        <Text tone="muted">
          {format.points(r.points)} em reserva. Retire até {format.dateTime(r.expires_at)}.
        </Text>
        {r.age_restricted ? (
          <Text variant="small" tone="warningText">
            Leve um documento: a equipe confirma se você tem 18 anos ou mais.
          </Text>
        ) : null}
      </View>
      <Button kind="danger" title="Cancelar resgate" onPress={() => setConfirming(true)} />
      <Sheet open={confirming} onClose={() => setConfirming(false)} label="Cancelar resgate">
        <Text variant="heading" accessibilityRole="header">
          Cancelar este resgate?
        </Text>
        <Text tone="muted">O código deixa de valer e {format.points(r.points)} voltam para a carteira.</Text>
        {cancel.error ? <Text tone="dangerText">{cancel.error.message}</Text> : null}
        <Button
          kind="danger"
          title="Cancelar resgate"
          loading={cancel.isPending}
          onPress={() => cancel.mutate(undefined, { onSuccess: () => setConfirming(false) })}
        />
        <Button title="Manter resgate" onPress={() => setConfirming(false)} />
      </Sheet>
    </Screen>
  );
}
