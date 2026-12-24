import { appointmentStatuses, format, redemptionStatuses, type RedemptionStatus } from '@barbershop/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CalendarDays, Scissors, TicketCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useAppointments, useRedemptions, useVisits } from '~/lib/queries';
import { Badge, EmptyState, ErrorState, Row, Screen, Segmented, Skeleton, Text } from '~/ui';

export const statusTone = (s: RedemptionStatus) =>
  (s === 'completed' ? 'successText' : s === 'reserved' ? 'accent' : 'muted') as 'successText' | 'accent' | 'muted';

export default function History() {
  const router = useRouter();
  const client = useQueryClient();
  const redemptions = useRedemptions();
  const visits = useVisits();
  const [tab, setTab] = useState<'appointments' | 'visits' | 'redemptions'>('appointments');
  const appointments = useAppointments();
  const active = { appointments, visits, redemptions }[tab];
  return (
    <Screen back tabs title="Histórico" refresh={() => client.invalidateQueries()}>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'appointments', label: 'Horários' },
          { value: 'visits', label: 'Visitas' },
          { value: 'redemptions', label: 'Resgates' },
        ]}
      />
      {active.error ? <ErrorState error={active.error} retry={() => void active.refetch()} /> : null}
      {active.isPending ? <Skeleton height={260} /> : null}
      <View>
        {tab === 'appointments'
          ? appointments.data?.map((a, i, all) => (
              <Row
                key={a.id}
                last={i === all.length - 1}
                title={a.services.map((s) => s.name).join(', ')}
                subtitle={`${format.whenLabel(a.starts_at)} às ${format.time(a.starts_at)}`}
                right={
                  <Badge
                    label={appointmentStatuses[a.status]}
                    tone={a.status === 'scheduled' ? 'accent' : a.status === 'completed' ? 'successText' : 'muted'}
                  />
                }
                onPress={() => router.push(`/appointment/${a.id}`)}
              />
            ))
          : tab === 'redemptions'
            ? redemptions.data?.map((r, i, a) => (
                <Row
                  key={r.id}
                  last={i === a.length - 1}
                  title={r.reward_name}
                  subtitle={`${format.dayLabel(r.created_at)} · ${format.points(r.points)}`}
                  right={<Badge label={redemptionStatuses[r.status]} tone={statusTone(r.status)} />}
                  onPress={() => router.push(`/redemption/${r.id}`)}
                />
              ))
            : visits.data?.map((v, i, a) => (
                <Row
                  key={v.id}
                  last={i === a.length - 1}
                  title={v.sale_items.map((x) => (x.quantity > 1 ? `${x.quantity}× ${x.name}` : x.name)).join(', ')}
                  subtitle={`${format.date(v.paid_at)} · ${format.money(v.total_cents)}`}
                  right={
                    v.status === 'refunded' ? (
                      <Badge label="Estornada" />
                    ) : (
                      <Text weight={700} tone={v.points_earned ? 'successText' : 'muted'}>
                        +{v.points_earned + v.points_bonus}
                      </Text>
                    )
                  }
                />
              ))}
      </View>
      {tab === 'appointments' && appointments.data?.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nenhum horário marcado"
          text="Reserve pela aba Reservar. Seus horários ficam guardados aqui."
        />
      ) : null}
      {tab === 'redemptions' && redemptions.data?.length === 0 ? (
        <EmptyState
          icon={TicketCheck}
          title="Nenhum resgate ainda"
          text="Quando trocar pontos por uma recompensa, o código aparece aqui."
        />
      ) : null}
      {tab === 'visits' && visits.data?.length === 0 ? (
        <EmptyState
          icon={Scissors}
          title="Nenhuma visita registrada"
          text="Informe seu CPF no balcão para somar pontos a cada atendimento."
        />
      ) : null}
    </Screen>
  );
}
