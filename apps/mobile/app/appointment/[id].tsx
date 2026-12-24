import { appointmentStatuses, format, radius, shop, space } from '@barbershop/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarX2 } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useAction, useAppointments } from '~/lib/queries';
import { rpc } from '~/lib/supabase';
import { Button, EmptyState, ErrorState, Row, Screen, Sheet, Skeleton, Text } from '~/ui';

export default function AppointmentDetail() {
  const { id, novo } = useLocalSearchParams<{ id: string; novo?: string }>();
  const router = useRouter();
  const list = useAppointments();
  const [confirming, setConfirming] = useState(false);
  const cancel = useAction(() => rpc('cancel_appointment', { p_appointment: id }));
  const a = list.data?.find((x) => x.id === id);
  if (!a)
    return (
      <Screen back title="Horário">
        {list.error ? (
          <ErrorState error={list.error} retry={() => void list.refetch()} />
        ) : list.isPending || list.isFetching ? (
          <Skeleton height={320} />
        ) : (
          <EmptyState icon={CalendarX2} title="Horário não encontrado" text="Volte ao início e tente novamente." />
        )}
      </Screen>
    );
  const open = a.status === 'scheduled';
  return (
    <Screen back title={open ? (novo ? 'Horário confirmado' : 'Seu horário') : appointmentStatuses[a.status]}>
      <View style={{ backgroundColor: open ? shop.wine : '#5B4D50', borderRadius: radius.lg, padding: 22, gap: 2 }}>
        <Text weight={600} style={{ color: shop.white, fontSize: 17, lineHeight: 24 }}>
          {format.whenLabel(a.starts_at)}
        </Text>
        <Text variant="hero" style={{ color: shop.white, fontSize: 60, lineHeight: 66 }}>
          {format.time(a.starts_at)}
        </Text>
        <Text style={{ color: shop.white }}>
          até {format.time(a.ends_at)}, com {format.firstName(a.staff_name)}
        </Text>
      </View>
      <View>
        {a.services.map((s) => (
          <Row
            key={s.name}
            title={s.name}
            subtitle={`${s.duration_min} min`}
            right={<Text weight={700}>{format.money(s.price_cents)}</Text>}
          />
        ))}
        <Row
          title="Total"
          subtitle="Pague na barbearia"
          right={<Text variant="heading">{format.money(a.total_cents)}</Text>}
          last
        />
      </View>
      {open ? (
        <View style={{ gap: space.sm }}>
          <Text tone="muted">
            {Platform.OS === 'web' ? 'O lembrete aparece no aplicativo' : 'Vamos lembrar você neste aparelho'} às{' '}
            {format.time(a.remind_at)}
            {format.whenLabel(a.remind_at) === format.whenLabel(a.starts_at) ? '' : ` (${format.whenLabel(a.remind_at)})`}.
            {a.can_cancel
              ? ` Dá para cancelar por aqui até ${format.time(a.cancel_until)}.`
              : ' O prazo para cancelar pelo aplicativo terminou. Fale com a barbearia.'}
          </Text>
          {a.can_cancel ? <Button kind="danger" title="Cancelar horário" onPress={() => setConfirming(true)} /> : null}
        </View>
      ) : (
        <Button title="Reservar outro horário" onPress={() => router.replace('/book')} />
      )}
      <Sheet open={confirming} onClose={() => setConfirming(false)} label="Cancelar horário">
        <Text variant="heading" accessibilityRole="header">
          Cancelar {format.whenLabel(a.starts_at)} às {format.time(a.starts_at)}?
        </Text>
        <Text tone="muted">O horário volta para a agenda e pode ser marcado por outra pessoa.</Text>
        {cancel.error ? <Text tone="dangerText">{cancel.error.message}</Text> : null}
        <Button
          kind="danger"
          title="Cancelar horário"
          loading={cancel.isPending}
          onPress={() => cancel.mutate(undefined, { onSuccess: () => setConfirming(false) })}
        />
        <Button kind="ghost" title="Manter horário" onPress={() => setConfirming(false)} />
      </Sheet>
    </Screen>
  );
}
