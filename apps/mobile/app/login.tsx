import { digits, isValidCpf, maskCpf, space } from '@barbershop/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { customerAuth, isConfigured, type ApiError } from '~/lib/supabase';
import { Button, Field, Screen, Text } from '~/ui';

export default function Login() {
  const router = useRouter();
  const [cpf, setCpf] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    if (!isValidCpf(cpf)) return setError('Confira o CPF: os números não formam um CPF válido.');
    setLoading(true);
    setError(undefined);
    try {
      const r = await customerAuth<{ challenge_id: string; expires_in: number; message: string }>({
        action: 'request',
        cpf: digits(cpf),
      });
      router.push({
        pathname: '/otp',
        params: { challenge: r.challenge_id, cpf: digits(cpf), until: String(Date.now() + r.expires_in * 1000) },
      });
    } catch (e) {
      const err = e as ApiError;
      setError(
        err.retryAfter
          ? `Aguarde ${err.retryAfter < 90 ? `${err.retryAfter} segundos` : `${Math.ceil(err.retryAfter / 60)} minutos`} para pedir um novo código.`
          : err.message,
      );
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen back>
      <View style={{ gap: space.xs }}>
        <Text variant="title" accessibilityRole="header">
          Qual é o seu CPF?
        </Text>
        <Text tone="muted">Enviamos um código para o WhatsApp do seu cadastro. Não precisa de senha.</Text>
      </View>
      {!isConfigured ? (
        <Text tone="warningText">O aplicativo ainda não está ligado ao servidor. Rode npm run setup no computador.</Text>
      ) : null}
      <Field
        label="CPF"
        value={cpf}
        onChangeText={(v) => (setCpf(maskCpf(v)), setError(undefined))}
        keyboardType="number-pad"
        inputMode="numeric"
        autoFocus
        placeholder="000.000.000-00"
        error={error}
        onSubmitEditing={() => void submit()}
        returnKeyType="done"
      />
      <Button title="Receber código" loading={loading} disabled={digits(cpf).length < 11} onPress={() => void submit()} />
      <Text variant="small" tone="muted">
        Primeira vez aqui?{' '}
        <Text variant="small" weight={700} tone="accent" onPress={() => router.replace('/signup')}>
          Faça seu cadastro
        </Text>
      </Text>
    </Screen>
  );
}
