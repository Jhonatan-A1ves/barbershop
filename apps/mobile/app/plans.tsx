import { format, planKinds, radius, space, type Plan } from '@barbershop/shared';
import { useRouter } from 'expo-router';
import { Check, Scissors } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useAction, useHome, usePlans } from '~/lib/queries';
import { rpc } from '~/lib/supabase';
import { Badge, Button, EmptyState, ErrorState, haptic, Screen, SectionTitle, Sheet, Skeleton, Text, useTheme } from '~/ui';

export default function Plans() {
  const router = useRouter();
  const { colors } = useTheme();
  const home = useHome();
  const plans = usePlans();
  const [asking, setAsking] = useState<Plan | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const request = useAction((id: string) => rpc('request_plan', { p_plan: id }));
  const mine = home.data?.plans ?? [];
  const error = plans.error ?? home.error;
  return (
    <Screen back title="Pacotes e assinaturas">
      {error ? <ErrorState error={error} retry={() => (void plans.refetch(), void home.refetch())} /> : null}
      {!error && (plans.isPending || home.isPending) ? <Skeleton height={260} /> : null}
      {mine.length ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle title="Seus planos" />
          {mine.map((p) => (
            <View key={p.id} style={{ borderRadius: radius.lg, backgroundColor: colors.elevated, padding: 18, gap: 14 }}>
              <View>
                <Text variant="heading">{p.name}</Text>
                <Text variant="small" tone="muted">
                  Vale de {format.date(p.starts_at)} até {format.date(p.ends_at)}
                </Text>
              </View>
              {p.items.map((i) => (
                <View
                  key={i.service_id}
                  style={{ gap: 6 }}
                  accessible
                  accessibilityLabel={`${i.name}: restam ${i.total - i.used} de ${i.total}`}
                >
                  <Text weight={600}>
                    {i.name}: {i.total - i.used === 1 ? 'resta 1' : `restam ${i.total - i.used}`} de {i.total}
                  </Text>
                  {i.total <= 12 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {Array.from({ length: i.total }, (_, n) => (
                        <View
                          key={n}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 4,
                            borderWidth: 2,
                            borderColor: colors.accent,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: n < i.used ? colors.accent : 'transparent',
                          }}
                        >
                          {n < i.used ? <Check size={15} strokeWidth={3.5} color={colors.onAccent} /> : null}
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}
              <Button title="Reservar horário" onPress={() => router.push('/book')} />
            </View>
          ))}
        </View>
      ) : null}
      {plans.data?.length === 0 ? (
        <EmptyState
          icon={Scissors}
          title="Nenhum plano à venda agora"
          text="Quando a barbearia criar pacotes ou assinaturas, eles aparecem aqui."
        />
      ) : null}
      {plans.data?.map((p) => {
        const saving = p.full_price_cents - p.price_cents;
        return (
          <View
            key={p.id}
            style={{ borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, padding: 18, gap: 12 }}
          >
            <Badge tone="accent" label={planKinds[p.kind]} />
            <View style={{ gap: 2 }}>
              <Text variant="title">{p.name}</Text>
              {p.description ? <Text tone="muted">{p.description}</Text> : null}
            </View>
            <View style={{ gap: 6 }}>
              {p.items.map((i) => (
                <View key={i.service_id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Check size={18} color={colors.accent} strokeWidth={2.6} />
                  <Text weight={600}>
                    {i.quantity}× {i.name}
                  </Text>
                </View>
              ))}
            </View>
            <View>
              <Text variant="title">{format.money(p.price_cents)}</Text>
              <Text variant="small" tone="muted">
                Vale por {p.validity_days} dias{saving > 0 ? `. Avulso sairia ${format.money(p.full_price_cents)}` : ''}
              </Text>
            </View>
            {sent.includes(p.id) ? (
              <Text weight={600} tone="successText" accessibilityLiveRegion="polite">
                Barbearia avisada. Pague no balcão para ativar.
              </Text>
            ) : (
              <Button title="Quero este plano" onPress={() => (request.reset(), setAsking(p))} />
            )}
          </View>
        );
      })}
      <Sheet open={asking !== null} onClose={() => setAsking(null)} label="Contratar plano">
        <Text variant="heading" accessibilityRole="header">
          {asking?.name}
        </Text>
        <Text tone="muted">
          Vamos avisar a barbearia. O plano começa quando você pagar {format.money(asking?.price_cents ?? 0)} no balcão. Nada é
          cobrado pelo aplicativo e não há renovação automática.
        </Text>
        {request.error ? <Text tone="dangerText">{request.error.message}</Text> : null}
        <Button
          title="Avisar a barbearia"
          loading={request.isPending}
          onPress={() =>
            asking &&
            request.mutate(asking.id, { onSuccess: () => (haptic.success(), setSent([...sent, asking.id]), setAsking(null)) })
          }
        />
      </Sheet>
    </Screen>
  );
}
