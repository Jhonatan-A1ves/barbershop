import { space } from '@barbershop/shared';
import { Download, PencilLine, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useAction } from '~/lib/queries';
import { rpc } from '~/lib/supabase';
import { Button, Field, Row, Screen, Segmented, Sheet, Text, useTheme } from '~/ui';

const requests = {
  access: {
    title: 'Receber uma cópia dos meus dados',
    text: 'A barbearia prepara um arquivo com seu cadastro, pontos e compras.',
    icon: Download,
  },
  correction: {
    title: 'Corrigir meus dados',
    text: 'Diga o que está errado. Mudanças de CPF ou telefone são confirmadas no balcão.',
    icon: PencilLine,
  },
  deletion: {
    title: 'Excluir minha conta',
    text: 'Seu cadastro é anonimizado e os pontos são perdidos. Registros de venda exigidos por lei ficam sem o seu nome.',
    icon: Trash2,
  },
} as const;
type Kind = keyof typeof requests;

export default function Settings() {
  const { preference, setPreference } = useTheme();
  const [kind, setKind] = useState<Kind | null>(null);
  const [details, setDetails] = useState('');
  const send = useAction(() => rpc('request_my_data', { p_kind: kind, p_details: details }));
  const close = () => (setKind(null), setDetails(''), send.reset());
  return (
    <Screen back title="Configurações">
      <View style={{ gap: space.sm }}>
        <Text variant="heading" accessibilityRole="header">
          Aparência
        </Text>
        <Segmented
          value={preference}
          onChange={setPreference}
          options={[
            { value: 'dark', label: 'Escuro' },
            { value: 'light', label: 'Claro' },
            { value: 'system', label: 'Do aparelho' },
          ]}
        />
      </View>
      <View>
        <Text variant="heading" accessibilityRole="header">
          Meus dados
        </Text>
        {(Object.keys(requests) as Kind[]).map((k, i) => (
          <Row key={k} icon={requests[k].icon} title={requests[k].title} onPress={() => setKind(k)} last={i === 2} />
        ))}
      </View>
      <Sheet open={kind !== null} onClose={close} label="Solicitação sobre meus dados">
        {kind ? (
          send.isSuccess ? (
            <>
              <Text variant="heading">Solicitação enviada</Text>
              <Text tone="muted">A equipe responde pelo WhatsApp do seu cadastro.</Text>
              <Button title="Fechar" onPress={close} />
            </>
          ) : (
            <>
              <Text variant="heading" accessibilityRole="header">
                {requests[kind].title}
              </Text>
              <Text tone="muted">{requests[kind].text}</Text>
              {kind === 'correction' ? (
                <Field
                  label="O que precisa mudar"
                  value={details}
                  onChangeText={setDetails}
                  multiline
                  maxLength={1000}
                  style={{ minHeight: 100, paddingTop: 14, textAlignVertical: 'top' }}
                />
              ) : null}
              {send.error ? <Text tone="dangerText">{send.error.message}</Text> : null}
              <Button
                kind={kind === 'deletion' ? 'danger' : 'primary'}
                title={kind === 'deletion' ? 'Pedir exclusão' : 'Enviar solicitação'}
                loading={send.isPending}
                disabled={kind === 'correction' && details.trim().length < 5}
                onPress={() => send.mutate(undefined)}
              />
            </>
          )
        ) : null}
      </Sheet>
    </Screen>
  );
}
