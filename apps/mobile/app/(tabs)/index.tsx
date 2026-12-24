import { format, radius, shop, space, type BookingService } from '@barbershop/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell, CalendarDays, ChevronRight, QrCode, TicketCheck } from 'lucide-react-native';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBookingOptions, useHome, useRewards } from '~/lib/queries';
import { supabase } from '~/lib/supabase';
import { Button, ErrorState, Screen, SectionTitle, Skeleton, Text, useTheme, useWide } from '~/ui';
import { ItemPicture } from '~/ui/art';
import { PointsBand, RewardCard } from '~/ui/loyalty';
import { ReviewCard } from '~/ui/review';
import { ShopScene } from '~/ui/shop';

export default function Home() {
  const router = useRouter();
  const client = useQueryClient();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const home = useHome();
  const rewards = useRewards();
  const booking = useBookingOptions();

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
        <Skeleton height={360} />
        <Skeleton height={130} />
        <Skeleton height={170} />
      </Screen>
    );

  const { customer, wallet, open_redemptions, unread, next_appointment: next, pending_review, plans } = home.data;
  const name = format.firstName(customer.full_name);
  const featured = (rewards.data ?? []).filter((r) => r.is_featured);
  const height = Math.min(560, width * 0.92 + 112) + insets.top;
  const column = { width: '100%', maxWidth: wide ? 1000 : 560, alignSelf: 'center' } as const;
  return (
    <Screen
      tabs
      maxWidth={wide ? 1000 : 560}
      refresh={() => client.invalidateQueries()}
      hero={
        <>
          <View style={{ height }}>
            <ShopScene width={width} height={height} top={insets.top + 52} />
            <View pointerEvents="box-none" style={[column, { flex: 1, paddingTop: insets.top + 10, paddingHorizontal: 20 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text variant="heading" accessibilityRole="header" numberOfLines={1} style={{ color: shop.ink, flex: 1 }}>
                  Olá, {name}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={unread ? `Notificações, ${unread} novas` : 'Notificações'}
                  onPress={() => router.push('/notifications')}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: radius.md,
                    backgroundColor: shop.white,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Bell size={20} color={shop.ink} />
                  {unread > 0 ? (
                    <View
                      style={{
                        position: 'absolute',
                        top: 9,
                        right: 10,
                        width: 10,
                        height: 10,
                        borderRadius: 5,
                        backgroundColor: shop.wine,
                        borderWidth: 1.5,
                        borderColor: shop.white,
                      }}
                    />
                  ) : null}
                </Pressable>
              </View>
            </View>
          </View>
          <View style={{ backgroundColor: shop.wine }}>
            <View style={column}>
              <PointsBand home={home.data} />
            </View>
          </View>
        </>
      }
    >
      {next ? (
        <Notice
          icon={CalendarDays}
          text={`Seu horário: ${format.whenLabel(next.starts_at)} às ${format.time(next.starts_at)}`}
          onPress={() => router.push(`/appointment/${next.id}`)}
        />
      ) : null}
      {pending_review ? <ReviewCard key={pending_review.sale_id} sale={pending_review} /> : null}
      {open_redemptions > 0 ? (
        <Notice
          icon={QrCode}
          text={open_redemptions === 1 ? 'Um resgate esperando retirada' : `${open_redemptions} resgates esperando retirada`}
          onPress={() => router.push('/history')}
        />
      ) : null}
      {plans.map((p) => (
        <Notice
          key={p.id}
          icon={TicketCheck}
          text={`${p.name}: ${p.items.map((i) => `${i.total - i.used} de ${i.total} ${i.name.toLowerCase()}`).join(', ')}`}
          onPress={() => router.push('/plans')}
        />
      ))}

      <View>
        <SectionTitle title="Serviços" />
        {booking.isPending ? <Skeleton height={190} /> : null}
        {booking.data?.services.map((s, i, a) => (
          <ServiceLine key={s.id} service={s} last={i === a.length - 1} onPress={() => router.push(`/book?servico=${s.id}`)} />
        ))}
      </View>

      <View style={{ gap: space.xs }}>
        <SectionTitle title="Troque seus pontos" action="Ver todas" onPress={() => router.push('/rewards')} />
        {rewards.isPending ? (
          <Skeleton height={180} />
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -20 }}
            contentContainerStyle={{ gap: space.sm, paddingHorizontal: 20 }}
          >
            {featured.map((r) => (
              <RewardCard
                key={r.id}
                width={164}
                reward={r}
                available={wallet.available}
                onPress={() => router.push(`/reward/${r.id}`)}
              />
            ))}
          </ScrollView>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/plans')}
        style={({ pressed }) => ({
          backgroundColor: colors.elevated,
          borderRadius: radius.lg,
          padding: 20,
          gap: 4,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text variant="heading">Pacotes e assinaturas</Text>
        <Text tone="muted">Deixe os próximos cortes pagos e só escolha o horário.</Text>
        <Text weight={700} tone="accent" style={{ marginTop: 6 }}>
          Ver planos
        </Text>
      </Pressable>
    </Screen>
  );
}

function Notice({ icon: Icon, text, onPress }: { icon: typeof QrCode; text: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 56,
        borderRadius: radius.lg,
        backgroundColor: colors.accentSoft,
        paddingHorizontal: space.md,
        paddingVertical: 10,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Icon size={20} color={colors.accent} />
      <Text weight={600} style={{ flex: 1 }}>
        {text}
      </Text>
      <ChevronRight size={18} color={colors.muted} />
    </Pressable>
  );
}

function ServiceLine({ service: s, last, onPress }: { service: BookingService; last: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Reservar ${s.name}, ${format.money(s.price_cents)}`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 88,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <ItemPicture name={s.name} kind="service" size={76} />
      <View style={{ flex: 1 }}>
        <Text weight={700} style={{ fontSize: 17 }}>
          {s.name}
        </Text>
        <Text variant="small" tone="muted">
          {s.duration_min} min, ganha {format.points(s.points_earned)}
        </Text>
      </View>
      <Text variant="heading">{format.money(s.price_cents)}</Text>
      <ChevronRight size={18} color={colors.muted} />
    </Pressable>
  );
}
