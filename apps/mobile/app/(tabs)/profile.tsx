import { format, space } from '@barbershop/shared';
import { useRouter } from 'expo-router';
import { Bell, ChevronRight, FileText, History, LogOut, Settings, ShieldCheck, TicketCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useAction, useHome } from '~/lib/queries';
import { rpc, supabase } from '~/lib/supabase';
import { Avatar, Button, ErrorState, Field, Row, Screen, Sheet, Skeleton, Text, useTheme } from '~/ui';

export default function Profile() {
  const router = useRouter();
  const { colors } = useTheme();
  const home = useHome();
  const [name, setName] = useState<string | null>(null);
  const save = useAction((n: string) => rpc('update_my_profile', { p_name: n }));
  if (home.error)
    return (
      <Screen title="Perfil" tabs>
        <ErrorState error={home.error} retry={() => void home.refetch()} />
      </Screen>
    );
  if (!home.data)
    return (
      <Screen title="Perfil" tabs>
        <Skeleton height={90} />
        <Skeleton height={260} />
      </Screen>
    );
  const c = home.data.customer;
  const chevron = <ChevronRight size={18} color={colors.muted} />;
  return (
    <Screen title="Perfil" tabs>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <Avatar name={c.full_name} size={64} />
        <View style={{ flex: 1 }}>
          <Text variant="heading">{c.full_name}</Text>
          <Text variant="small" tone="muted">
            Cliente desde {format.date(c.member_since)}
          </Text>
        </View>
        <Button
          kind="secondary"
          title="Editar"
          onPress={() => setName(c.full_name)}
          style={{ minHeight: 44, paddingHorizontal: space.md }}
        />
      </View>
      <View>
        <Row title="CPF" right={<Text tone="muted">{c.cpf_masked}</Text>} />
        <Row
          title="WhatsApp"
          subtitle="Para trocar, procure o balcão com um documento"
          right={<Text tone="muted">{c.phone_masked ?? '—'}</Text>}
          last
        />
      </View>
      <View>
        <Row icon={History} title="Horários, visitas e resgates" right={chevron} onPress={() => router.push('/history')} />
        <Row icon={TicketCheck} title="Pacotes e assinaturas" right={chevron} onPress={() => router.push('/plans')} />
        <Row icon={Bell} title="Notificações" right={chevron} onPress={() => router.push('/notifications')} />
        <Row icon={Settings} title="Configurações e meus dados" right={chevron} onPress={() => router.push('/settings')} />
        <Row icon={ShieldCheck} title="Política de privacidade" right={chevron} onPress={() => router.push('/legal/privacy')} />
        <Row icon={FileText} title="Termos de uso" right={chevron} onPress={() => router.push('/legal/terms')} last />
      </View>
      <Button kind="secondary" icon={LogOut} title="Sair" onPress={() => void supabase.auth.signOut()} />
      <Sheet open={name !== null} onClose={() => setName(null)} label="Editar nome">
        <Text variant="heading" accessibilityRole="header">
          Como quer ser chamado?
        </Text>
        <Field label="Nome completo" value={name ?? ''} onChangeText={setName} autoFocus error={save.error?.message} />
        <Button
          title="Salvar nome"
          loading={save.isPending}
          disabled={(name ?? '').trim().length < 2}
          onPress={() => save.mutate(name ?? '', { onSuccess: () => setName(null) })}
        />
      </Sheet>
    </Screen>
  );
}
