import { digits, maskCpf, maskDate, maskPhone, parseBirthDate, signupSchema, space, type SignupForm } from '@barbershop/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { CircleCheck, Square, SquareCheckBig } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, View } from 'react-native';
import { customerAuth } from '~/lib/supabase';
import { Button, EmptyState, Field, Screen, Text, useTheme } from '~/ui';

export default function Signup() {
  const router = useRouter();
  const { colors } = useTheme();
  const [done, setDone] = useState(false);
  const { control, handleSubmit, setError, formState } = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', cpf: '', phone: '', birth: '', terms: false },
  });
  const submit = handleSubmit(async (v) => {
    try {
      await customerAuth({
        action: 'signup',
        name: v.name,
        cpf: digits(v.cpf),
        phone: digits(v.phone),
        birth_date: v.birth ? parseBirthDate(v.birth) : null,
      });
      setDone(true);
    } catch (e) {
      setError('root', { message: (e as Error).message });
    }
  });
  if (done)
    return (
      <Screen back>
        <EmptyState
          icon={CircleCheck}
          title="Cadastro recebido"
          text="Na próxima visita, mostre um documento com foto no balcão. A equipe confirma seu telefone e o acesso é liberado na hora."
          action={<Button title="Voltar ao início" onPress={() => router.replace('/welcome')} />}
        />
      </Screen>
    );
  const field = (name: 'name' | 'cpf' | 'phone' | 'birth', label: string, extra: object, mask?: (v: string) => string) => (
    <Controller
      control={control}
      name={name}
      render={({ field: f, fieldState }) => (
        <Field
          label={label}
          value={f.value}
          onBlur={f.onBlur}
          onChangeText={(v) => f.onChange(mask ? mask(v) : v)}
          error={fieldState.error?.message}
          {...extra}
        />
      )}
    />
  );
  return (
    <Screen back>
      <View style={{ gap: space.xs }}>
        <Text variant="title" accessibilityRole="header">
          Seu cadastro
        </Text>
        <Text tone="muted">A confirmação é presencial. Assim ninguém cadastra um telefone no seu CPF.</Text>
      </View>
      <View style={{ gap: space.md }}>
        {field('name', 'Nome completo', { autoComplete: 'name', autoCapitalize: 'words' })}
        {field('cpf', 'CPF', { keyboardType: 'number-pad', inputMode: 'numeric', placeholder: '000.000.000-00' }, maskCpf)}
        {field(
          'phone',
          'Celular com WhatsApp',
          { keyboardType: 'phone-pad', inputMode: 'tel', placeholder: '(65) 90000-0000' },
          maskPhone,
        )}
        {field(
          'birth',
          'Nascimento (opcional)',
          {
            keyboardType: 'number-pad',
            inputMode: 'numeric',
            placeholder: 'dd/mm/aaaa',
            hint: 'Usado para liberar bebidas alcoólicas.',
          },
          maskDate,
        )}
        <Controller
          control={control}
          name="terms"
          render={({ field: f, fieldState }) => (
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="Aceito os termos de uso e a política de privacidade"
                  accessibilityState={{ checked: f.value }}
                  onPress={() => f.onChange(!f.value)}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 }}
                >
                  {f.value ? <SquareCheckBig size={22} color={colors.accent} /> : <Square size={22} color={colors.muted} />}
                </Pressable>
                <Text variant="small" tone="muted" style={{ flex: 1 }}>
                  Li e aceito os{' '}
                  <Text variant="small" weight={700} tone="accent" onPress={() => router.push('/legal/terms')}>
                    termos de uso
                  </Text>{' '}
                  e a{' '}
                  <Text variant="small" weight={700} tone="accent" onPress={() => router.push('/legal/privacy')}>
                    política de privacidade
                  </Text>
                  .
                </Text>
              </View>
              {fieldState.error ? (
                <Text variant="small" tone="dangerText">
                  {fieldState.error.message}
                </Text>
              ) : null}
            </View>
          )}
        />
      </View>
      {formState.errors.root ? (
        <Text tone="dangerText" accessibilityRole="alert">
          {formState.errors.root.message}
        </Text>
      ) : null}
      <Button title="Enviar cadastro" loading={formState.isSubmitting} onPress={() => void submit()} />
    </Screen>
  );
}
