import { space } from '@barbershop/shared';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Screen, Text } from '~/ui';

// MINUTAS: revisão jurídica obrigatória antes da publicação.
const docs = {
  privacy: {
    title: 'Política de privacidade',
    sections: [
      [
        'Quem trata seus dados',
        'A barbearia é a controladora. Razão social, CNPJ e contato do encarregado serão informados antes da publicação.',
      ],
      [
        'O que coletamos',
        'Nome, CPF, celular, data de nascimento (opcional), compras, pontos e resgates. Não coletamos localização nem contatos.',
      ],
      [
        'Para que usamos',
        'Identificar você no balcão e no aplicativo, creditar pontos, entregar recompensas, enviar o código de acesso e cumprir obrigações legais.',
      ],
      [
        'Como protegemos',
        'CPF e telefone são guardados cifrados. A equipe vê os números mascarados, e cada consulta ao CPF completo fica registrada.',
      ],
      [
        'Com quem compartilhamos',
        'Com o provedor de hospedagem e, quando definido, com o provedor de mensagens que entrega o código. Não vendemos dados.',
      ],
      [
        'Por quanto tempo',
        'Enquanto o cadastro estiver ativo. Depois de um pedido de exclusão, removemos sua identificação e mantemos só os registros exigidos por lei.',
      ],
      ['Seus direitos', 'Em Configurações você pede cópia, correção ou exclusão dos seus dados.'],
    ],
  },
  terms: {
    title: 'Termos de uso',
    sections: [
      [
        'O programa',
        'Serviços e produtos participantes geram pontos depois do pagamento confirmado. A quantidade de cada item é definida pela barbearia e pode mudar; mudanças não alteram pontos já creditados.',
      ],
      ['O que os pontos são', 'Um benefício de fidelidade. Não são dinheiro, não podem ser sacados, vendidos ou transferidos.'],
      [
        'Resgates',
        'O código é único, tem prazo e só vale depois da confirmação da equipe. Se expirar ou for cancelado, os pontos voltam.',
      ],
      [
        'Estornos',
        'Se uma venda for cancelada, os pontos dela são retirados. Se já tiverem sido usados, a diferença é descontada dos próximos créditos.',
      ],
      ['Validade', 'Hoje os pontos não expiram. Qualquer prazo futuro será avisado com antecedência.'],
      ['Bebidas alcoólicas', 'Entrega proibida para menores de 18 anos, com conferência presencial.'],
    ],
  },
} as const;

export default function Legal() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const content = doc === 'terms' ? docs.terms : docs.privacy;
  return (
    <Screen back title={content.title}>
      <Text variant="small" tone="warningText">
        Minuta para revisão jurídica.
      </Text>
      {content.sections.map(([title, text]) => (
        <View key={title} style={{ gap: space.xxs }}>
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          <Text tone="muted">{text}</Text>
        </View>
      ))}
    </Screen>
  );
}
