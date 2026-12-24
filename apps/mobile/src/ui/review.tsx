import { radius, space, type MyHome } from '@barbershop/shared';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useAction } from '~/lib/queries';
import { rpc } from '~/lib/supabase';
import { Button, Field, haptic, Sheet, Text, useTheme } from '.';

const labels = ['', 'Ruim', 'Podia ser melhor', 'Bom', 'Muito bom', 'Excelente'];

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Nota do atendimento"
      style={{ flexDirection: 'row', justifyContent: 'space-between', maxWidth: 300 }}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          accessibilityRole="radio"
          accessibilityState={{ checked: n === value }}
          accessibilityLabel={`${n} de 5, ${labels[n]}`}
          onPress={() => (haptic.tap(), onChange(n))}
          style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}
        >
          <Star size={34} color={colors.accent} fill={n <= value ? colors.accent : 'transparent'} strokeWidth={1.8} />
        </Pressable>
      ))}
    </View>
  );
}

/** Pesquisa de satisfação: um toque na nota abre o comentário opcional. */
export function ReviewCard({ sale }: { sale: NonNullable<MyHome['pending_review']> }) {
  const { colors } = useTheme();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const send = useAction(() => rpc('submit_review', { p_sale: sale.sale_id, p_rating: rating, p_comment: comment }));
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.accent, padding: 18, gap: space.xs }}>
      <Text variant="heading" accessibilityRole="header">
        Como foi o atendimento?
      </Text>
      <Text tone="muted">{sale.services.join(' e ')}. Toque na sua nota.</Text>
      <Stars value={rating} onChange={setRating} />
      <Sheet open={rating > 0} onClose={() => setRating(0)} label="Avaliar atendimento">
        <Text variant="title" accessibilityRole="header">
          {labels[rating] || 'Sua nota'}
        </Text>
        <Stars value={rating} onChange={setRating} />
        <Field
          label={rating <= 3 ? 'O que podemos melhorar? (opcional)' : 'Quer contar mais? (opcional)'}
          value={comment}
          onChangeText={setComment}
          multiline
          maxLength={500}
          style={{ minHeight: 96, paddingTop: 14, textAlignVertical: 'top' }}
          error={send.error?.message}
        />
        <Button
          title="Enviar avaliação"
          loading={send.isPending}
          onPress={() => send.mutate(undefined, { onSuccess: () => haptic.success() })}
        />
      </Sheet>
    </View>
  );
}
