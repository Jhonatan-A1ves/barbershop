import { format, radius, shop, space } from '@barbershop/shared';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarX2, Check, Plus } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAction, useBookingOptions, useSlots } from '~/lib/queries';
import { allowReminders } from '~/lib/reminders';
import { rpc } from '~/lib/supabase';
import { Button, EmptyState, ErrorState, haptic, Screen, SectionTitle, Skeleton, Text, useTheme } from '~/ui';
import { ItemPicture } from '~/ui/art';

export default function Book() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { servico } = useLocalSearchParams<{ servico?: string }>();
  const options = useBookingOptions();
  const [picked, setPicked] = useState<string[] | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [staff, setStaff] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [seen, setSeen] = useState(servico);
  // Vindo da Home com um serviço, ele já entra marcado.
  if (servico !== seen) {
    setSeen(servico);
    if (servico) setPicked([servico]);
    setSlot(null);
  }
  const chosen = useMemo(() => picked ?? (servico ? [servico] : []), [picked, servico]);
  const days = useMemo(() => {
    const open = options.data?.open_weekdays ?? [];
    return format.nextDays(options.data?.max_days ?? 0).filter((d) => open.includes(d.weekday));
  }, [options.data]);
  const current = day ?? days[0]?.day ?? null;
  const slots = useSlots(chosen, current, staff);
  const selected = slots.data?.find((s) => s.starts_at === slot);
  // Mesma tentativa, mesma chave: tocar duas vezes não marca dois horários.
  const key = useRef(randomUUID());
  const book = useAction((s: { starts_at: string; staff_id: string }) =>
    rpc<{ id: string }>('book_appointment', {
      p_services: chosen,
      p_starts: s.starts_at,
      p_staff: s.staff_id,
      p_key: key.current,
    }),
  );

  if (options.error)
    return (
      <Screen title="Reservar" tabs>
        <ErrorState error={options.error} retry={() => void options.refetch()} />
      </Screen>
    );
  if (!options.data)
    return (
      <Screen title="Reservar" tabs>
        <Skeleton height={90} />
        <Skeleton height={240} />
      </Screen>
    );
  const services = options.data.services.filter((s) => chosen.includes(s.id));
  const total = services.reduce((n, s) => n + s.price_cents, 0);
  const minutes = services.reduce((n, s) => n + s.duration_min, 0);
  const toggle = (id: string) => {
    haptic.tap();
    book.reset();
    setSlot(null);
    setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  };
  const confirm = () =>
    selected &&
    book.mutate(selected, {
      onSuccess: async (a) => {
        haptic.success();
        key.current = randomUUID();
        setPicked([]);
        setSlot(null);
        router.push(`/appointment/${a.id}?novo=1`);
        await allowReminders().catch(() => false);
      },
      onError: () => {
        haptic.error();
        setSlot(null);
        void slots.refetch();
      },
    });
  const groups = [
    { label: 'Manhã', list: slots.data?.filter((s) => Number(format.time(s.starts_at).slice(0, 2)) < 12) ?? [] },
    { label: 'Tarde', list: slots.data?.filter((s) => Number(format.time(s.starts_at).slice(0, 2)) >= 12) ?? [] },
  ].filter((g) => g.list.length);

  return (
    <Screen
      tabs
      hero={
        <View style={{ backgroundColor: shop.mint, paddingTop: insets.top + 14, paddingBottom: 18 }}>
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14 }}>
            <Text variant="title" accessibilityRole="header" style={{ color: shop.ink, paddingHorizontal: 20 }}>
              Reservar
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
            >
              {days.map((d) => {
                const on = d.day === current;
                return (
                  <Pressable
                    key={d.day}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${format.weekdayShort(d.weekday)}, dia ${Number(d.day.slice(8))}`}
                    onPress={() => (haptic.tap(), setDay(d.day), setSlot(null))}
                    style={{
                      width: 56,
                      height: 66,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: on ? shop.wine : shop.white,
                    }}
                  >
                    <Text variant="small" weight={600} style={{ color: on ? shop.white : '#5B4D50' }}>
                      {format.weekdayShort(d.weekday)}
                    </Text>
                    <Text weight={800} style={{ color: on ? shop.white : shop.ink, fontSize: 20, lineHeight: 26 }}>
                      {Number(d.day.slice(8))}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      }
      footer={
        services.length ? (
          <View style={{ gap: 10 }}>
            {book.error ? (
              <Text tone="dangerText" accessibilityLiveRegion="polite">
                {book.error.message}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Text variant="heading">{format.money(total)}</Text>
                <Text variant="small" tone="muted">
                  {selected
                    ? `${format.whenLabel(selected.starts_at)} às ${format.time(selected.starts_at)}`
                    : `${minutes} min, pague na barbearia`}
                </Text>
              </View>
              <Button
                title={selected ? 'Confirmar horário' : 'Escolha a hora'}
                disabled={!selected}
                loading={book.isPending}
                onPress={confirm}
              />
            </View>
          </View>
        ) : undefined
      }
    >
      <View>
        <SectionTitle title="O que vai fazer?" />
        {options.data.services.map((s) => {
          const on = chosen.includes(s.id);
          return (
            <Pressable
              key={s.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${s.name}, ${format.money(s.price_cents)}, ${s.duration_min} minutos`}
              onPress={() => toggle(s.id)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.sm,
                minHeight: 84,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}
            >
              <ItemPicture name={s.name} kind="service" size={68} />
              <View style={{ flex: 1 }}>
                <Text weight={700} style={{ fontSize: 17 }}>
                  {s.name}
                </Text>
                <Text variant="small" tone="muted">
                  {format.money(s.price_cents)}, {s.duration_min} min
                </Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  minHeight: 40,
                  paddingHorizontal: 14,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderColor: on ? colors.accent : colors.borderStrong,
                  backgroundColor: on ? colors.accent : 'transparent',
                }}
              >
                {on ? <Check size={16} color={colors.onAccent} strokeWidth={3} /> : <Plus size={16} color={colors.text} />}
                <Text variant="small" weight={700} tone={on ? 'onAccent' : 'text'}>
                  {on ? 'Incluído' : 'Incluir'}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {options.data.staff.length > 1 ? (
        <View style={{ gap: space.xs }}>
          <SectionTitle title="Com quem?" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[{ id: null, name: 'Tanto faz' }, ...options.data.staff].map((m) => (
              <Chip key={m.id ?? 'any'} label={m.name} on={staff === m.id} onPress={() => (setStaff(m.id), setSlot(null))} />
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ gap: space.sm }}>
        <SectionTitle title="Que horas?" />
        {!chosen.length ? <Text tone="muted">Escolha um serviço para ver os horários livres.</Text> : null}
        {chosen.length && slots.isPending ? <Skeleton height={160} /> : null}
        {slots.error ? <ErrorState error={slots.error} retry={() => void slots.refetch()} /> : null}
        {chosen.length && slots.data?.length === 0 ? (
          <EmptyState icon={CalendarX2} title="Sem horário neste dia" text="Escolha outro dia na faixa acima." />
        ) : null}
        {chosen.length
          ? groups.map((g) => (
              <View key={g.label} style={{ gap: 8 }}>
                <Text weight={600} tone="muted">
                  {g.label}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {g.list.map((s) => (
                    <Chip
                      key={s.starts_at}
                      label={format.time(s.starts_at)}
                      on={slot === s.starts_at}
                      onPress={() => (book.reset(), setSlot(s.starts_at))}
                    />
                  ))}
                </View>
              </View>
            ))
          : null}
      </View>
    </Screen>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => (haptic.tap(), onPress())}
      style={{
        minHeight: 46,
        minWidth: 74,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: on ? colors.accent : colors.border,
        backgroundColor: on ? colors.accent : colors.background,
      }}
    >
      <Text weight={700} tone={on ? 'onAccent' : 'text'}>
        {label}
      </Text>
    </Pressable>
  );
}
