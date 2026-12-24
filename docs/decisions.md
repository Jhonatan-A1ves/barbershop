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
14. **Assinatura sem cobrança automática**: pagamento online exige serviço pago e autorização. O cliente renova no balcão; renovar antes do fim soma o período.
15. **Serviço coberto por plano não gera pontos**: ele já foi pago no plano. O proprietário pode dar pontos na compra do plano.
16. **Lembrete agendado no próprio aparelho** (`expo-notifications` local), sem push remoto: funciona sem servidor de push e sem custo. Ele só existe no aparelho que abriu o app depois da marcação; o servidor também grava o aviso na lista do app.
17. **Horário inicial suposto**: segunda a sábado, 9h às 19h, pausa das 12h às 13h. O proprietário não informou; ajusta em Configurações.
18. **Trava `for no key update` no plano**: `for update` conflita com a chave estrangeira de `sale_items` e causava deadlock entre dois usos simultâneos.
19. **Emblema 3D em peças renderizadas**, sem motor 3D no aparelho: a cabeça troca entre 17 ângulos, e navalhas e tesoura giram no próprio pino. Os movimentos são uma função do tempo em `packages/shared/src/emblem.ts`, igual no app e no painel. Roda no Expo Go e em celular simples.
20. **Emblema desenhado do zero**, em vez de copiar a arte de referência: ela parece ser de banco de imagens, sem exclusividade para a Corte Fino.
21. **Painel abre no presente, não no relatório**: a página Hoje mostra quem é o próximo cliente, a régua do dia e o caixa; os números do período vêm abaixo.
22. **Menu por assunto**: cada destino reúne telas do mesmo tema em abas. Tela nova entra em um grupo de `nav` (Shell.tsx), não como item solto.
23. **Comemoração pelo acumulado visto no aparelho**: compara `total_earned` com o último valor guardado, então cada crédito é festejado uma vez e resgate cancelado não conta como ganho. No primeiro acesso só registra.
24. **Ilustração pelo nome do item** (`packages/shared/src/items.ts`): cadastro novo já sai com desenho, sem campo extra. Foto cadastrada sempre vence.
