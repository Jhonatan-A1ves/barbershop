# Decisões

1. **Regras no PostgreSQL**, não no frontend nem nas Edge Functions: venda, estoque, caixa e pontos precisam da mesma transação.
2. **Expo SDK 58**, versão estável atual, com as versões que o próprio SDK indica. TypeScript 6.0 porque o SDK e o typescript-eslint ainda não aceitam o 7.
3. **TanStack Table 8**: a versão 9 é recente; a 8 atende tudo que o painel usa.
4. **Radix UI + componentes próprios** no lugar do shadcn/ui copiado: mesma base acessível, com identidade própria.
5. **Zustand não foi instalado**: não há estado global além de sessão, tema e cache.
6. **Um pacote compartilhado** (`shared`) em vez de quatro: dividir agora só criaria configuração.
7. **Resposta única no login**, sem telefone mascarado, para impedir enumeração de CPFs.
8. **Pendência de pontos** no estorno, em vez de bloquear o estorno ou permitir saldo negativo.
9. **Venda anônima nunca é vinculada depois**: evita crédito indevido de vendas de terceiros.
10. **Estorno pede escolha sobre o estoque**: bebida consumida não volta para a prateleira.
11. **PDF pela impressão do navegador**: sem biblioteca extra, com layout de impressão próprio.
12. **Catálogo inicial em migration**, não no seed: os dados da Corte Fino são reais e valem também em produção. Clientes fictícios continuam só no seed local.
13. **Sem combo de corte + barba**: o proprietário não informou preço de combo. Os dois serviços são lançados juntos na mesma venda e somam 20 pontos.
