# Design system

**Assinatura: o pente.** Dez dentes, dez cortes. Aparece no cartão de fidelidade, no login do painel, no símbolo e no ícone.

- Tokens: `packages/shared/src/tokens.ts`. O app os lê direto; o painel os aplica como variáveis CSS.
- Fonte: Manrope, com números de largura fixa.
- Tema claro usa um dourado mais escuro (#86621F) para manter contraste de texto; o cartão de fidelidade é escuro nos dois temas.
- Contraste AA é verificado em teste para todos os textos sobre as três superfícies.
- Gráficos: dourado e azul, par validado para daltonismo. Uma série só, sem legenda.
- Componentes: `apps/mobile/src/ui` e `apps/admin/src/ui`. Não são compartilhados porque React Native e web têm bases diferentes.
- Movimento: preenchimento do pente, contagem do saldo e entrada de painéis. Tudo desliga com movimento reduzido.
