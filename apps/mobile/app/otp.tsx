import { maskCpf, radius, space } from '@barbershop/shared';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { customerAuth, supabase, type ApiError } from '~/lib/supabase';
import { Button, haptic, Screen, Text, useTheme } from '~/ui';

export default function Otp() {
  const params = useLocalSearchParams<{ challenge: string; cpf: string; until: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [challenge, setChallenge] = useState({ id: params.challenge, until: Number(params.until) });
  const [now, setNow] = useState(() => Date.now());
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null);
  const left = Math.max(0, Math.min(60, Math.ceil((challenge.until - now) / 1000)));

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const verify = async (value: string) => {
    setBusy('verify');
    setError(undefined);
    try {
      const { session } = await customerAuth<{ session: { access_token: string; refresh_token: string } }>({
        action: 'verify',
        challenge_id: challenge.id,
        code: value,
      });
      const { error: sessionError } = await supabase.auth.setSession(session);
      if (sessionError) throw new Error('Não foi possível iniciar a sessão.');
      haptic.success();
      router.replace('/');
    } catch (e) {
      haptic.error();
      setError((e as Error).message);
      setCode('');
      input.current?.focus();
    } finally {
      setBusy(null);
    }
  };
  const resend = async () => {
    setBusy('resend');
    setError(undefined);
    try {
      const r = await customerAuth<{ challenge_id: string; expires_in: number }>({ action: 'request', cpf: params.cpf });
      setChallenge({ id: r.challenge_id, until: Date.now() + r.expires_in * 1000 });
      setCode('');
      input.current?.focus();
    } catch (e) {
      const err = e as ApiError;
      setError(err.code === 'rate_limited' ? 'Muitas tentativas neste CPF. Tente de novo em 15 minutos.' : err.message);
    } finally {
      setBusy(null);
    }
  };

  if (!params.challenge) return <Redirect href="/login" />;
  return (
    <Screen back>
      <View style={{ gap: space.xs }}>
        <Text variant="title" accessibilityRole="header">
          Digite o código
        </Text>
        <Text tone="muted">
          Se o CPF {maskCpf(params.cpf ?? '')} estiver ativo, o código de seis dígitos chega no WhatsApp cadastrado.
        </Text>
      </View>
      <Pressable accessible={false} onPress={() => input.current?.focus()}>
        <View style={{ flexDirection: 'row', gap: 8 }} pointerEvents="none">
          {Array.from({ length: 6 }, (_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 64,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderColor: error ? colors.danger : i === code.length && left > 0 ? colors.accent : colors.border,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="title">{code[i] ?? ''}</Text>
            </View>
          ))}
        </View>
        <TextInput
          ref={input}
          accessibilityLabel="Código de seis dígitos"
          value={code}
          editable={left > 0 && !busy}
          autoFocus
          keyboardType="number-pad"
          inputMode="numeric"
          textContentType="oneTimeCode"
          autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
          maxLength={6}
          caretHidden
          onChangeText={(v) => {
            const next = v.replace(/\D/g, '');
            setCode(next);
            setError(undefined);
            if (next.length === 6) void verify(next);
          }}
          style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.02, color: 'transparent' }}
        />
      </Pressable>
      <View style={{ gap: space.xs }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.elevated, overflow: 'hidden' }}>
          <View
            style={{ height: 4, width: `${(left / 60) * 100}%`, backgroundColor: left > 10 ? colors.accent : colors.warning }}
          />
        </View>
        <Text variant="small" tone={left > 10 ? 'muted' : 'warningText'}>
          {left > 0 ? `O código vale por mais ${left} s` : 'O código expirou.'}
        </Text>
      </View>
      {error ? (
        <Text tone="dangerText" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button
        kind={left > 0 ? 'secondary' : 'primary'}
        title={left > 0 ? `Novo código em ${left} s` : 'Enviar novo código'}
        disabled={left > 0}
        loading={Boolean(busy)}
        onPress={() => void resend()}
      />
    </Screen>
  );
}
