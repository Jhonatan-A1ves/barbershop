import { format, radius, space } from '@barbershop/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ReceiptText } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useHome, useTransactions } from '~/lib/queries';
import { Button, EmptyState, ErrorState, Screen, SectionTitle, Skeleton, Text, useTheme } from '~/ui';
import { LoyaltyCard } from '~/ui/card';
import { TransactionRow } from '~/ui/loyalty';

export default function Wallet() {
  const client = useQueryClient();
  const router = useRouter();
  const { colors } = useTheme();
  const [limit, setLimit] = useState(20);
  const home = useHome();
  const list = useTransactions(limit);
  if (home.error)
    return (
      <Screen title="Carteira" tabs>
        <ErrorState error={home.error} retry={() => void home.refetch()} />
      </Screen>
    );
  if (!home.data)
    return (
      <Screen title="Carteira" tabs>
        <Skeleton height={270} round={radius.xl} />
        <Skeleton height={140} />
      </Screen>
    );
  const w = home.data.wallet;
  const facts: [string, number][] = [
    ['Disponível', w.available],
    ['Reservado', w.reserved],
    ['Acumulado', w.total_earned],
    ['Utilizado', w.total_used],
    ['Expirado', w.total_expired],
  ];
  if (w.debt > 0) facts.push(['A compensar', w.debt]);
  return (
    <Screen title="Carteira" tabs refresh={() => client.invalidateQueries()}>
      <LoyaltyCard home={home.data} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md }}>
        {facts.map(([label, value]) => (
          <View key={label} style={{ width: '33.3%' }}>
            <Text variant="small" tone="muted">
              {label}
            </Text>
            <Text variant="heading">{format.integer(value)}</Text>
          </View>
        ))}
      </View>
      {w.debt > 0 ? (
        <Text variant="small" tone="muted">
          Uma venda foi estornada depois que os pontos já tinham sido usados. A diferença é descontada dos próximos créditos.
        </Text>
      ) : null}
      <Text variant="small" tone="muted">
        Seus pontos não têm prazo de validade. Eles não valem dinheiro e não podem ser transferidos.
      </Text>
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md }}>
        <SectionTitle title="Movimentações" action="Ver visitas e resgates" onPress={() => router.push('/history')} />
        {list.isPending ? <Skeleton height={200} /> : null}
        {list.data?.length === 0 ? (
          <EmptyState
            icon={ReceiptText}
            title="Nada por aqui ainda"
            text="Créditos, reservas e resgates ficam registrados nesta lista."
          />
        ) : null}
        {list.data?.map((t, i) => (
          <TransactionRow key={t.id} t={t} last={i === list.data.length - 1} />
        ))}
        {list.data && list.data.length === limit ? (
          <Button kind="ghost" title="Mostrar mais" onPress={() => setLimit(limit + 20)} />
        ) : null}
      </View>
    </Screen>
  );
}
