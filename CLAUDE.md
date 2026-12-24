# BARBERSHOP: instruções permanentes

Idioma da interface, dos commits e da documentação: português do Brasil. Moeda BRL. Fuso padrão America/Cuiaba.

## Estrutura
- `apps/mobile`: Expo SDK 58 + Expo Router (Android, iOS, web). `apps/admin`: React + Vite + Tailwind.
- `packages/shared`: tokens visuais, tipos, validação, formatação e regras puras. Não coloque componentes aqui.
- `supabase/migrations`: schema, funções, RLS. `supabase/functions/_shared`: lógica das Edge Functions, sem APIs do Deno, para poder ser testada no Node.
- `supabase/tests`: testes de banco e funções.

## Regras de negócio
- Cliente do projeto: barbearia **Corte Fino** (BARBERSHOP é o nome técnico). Hoje só o proprietário trabalha lá.
- Corte = R$ 40 e 10 pontos; barba = R$ 40 e 10; sobrancelha = R$ 20 e 5. Corte gratuito = 100 pontos. Valores são dados, nunca código.
- Pontos só depois do pagamento. Venda pendente não move estoque, caixa nem pontos.
- Resgate: reserva → entrega confirmada pela equipe. Cancelar ou expirar devolve pontos e estoque.
- Estorno retira os pontos disponíveis; o que faltar vira `debt`, quitado nos próximos créditos. Saldo nunca é negativo.
- Venda sem cliente não gera pontos e não pode ser vinculada depois.
- Agenda: `book_appointment` decide; a restrição `appointments_no_overlap` impede dois clientes no mesmo horário. Cobrar o agendamento o conclui.
- Planos são pagos no balcão, sem cobrança automática. Serviço coberto sai a R$ 0 e não gera pontos. Plano já usado não é estornado.
- Uma avaliação por atendimento pago, até 15 dias depois.
- `rewards` é a única fonte do custo em pontos. Só uma recompensa é a meta (`is_goal`).

## Segurança (não negociável)
- Escrita sensível só por função SQL `security definer` com `private.require_permission(...)`, `search_path = ''` e nomes qualificados.
- Saldos mudam apenas em `private.wallet_apply` e `private.stock_apply`. Ledgers, caixa e auditoria são só inserção.
- Toda função nova: conceda `execute` explicitamente em uma migration. Toda tabela nova: RLS + política + teste.
- Ordem de travas: planos do cliente, produtos por id, depois carteira.
- Toda operação que pode ser repetida recebe chave de idempotência; o frontend troca a chave só depois do sucesso.
- Nada de `service_role`/`sb_secret_` em `apps/`. CPF, telefone e OTP nunca vão para logs.
- Mock OTP só em local (três travas, ver docs/authentication.md). Nunca crie código fixo nem atalho de login.
- Nunca rode `supabase db reset --remote`/`--linked` nem `--include-seed` fora do local.

## Interface
- Cores só pelos tokens de `packages/shared/src/tokens.ts`: `palettes` (temas) e `shop` (azulejo menta, vinho, xadrez). Vinho para ação principal, meta e pontos; nada mais.
- A assinatura é o emblema 3D da Corte Fino na parede de azulejo (`ShopScene`, `Emblem3D`) e a cartela de dez carimbos (`StampCard`): um carimbo = um décimo da meta. Tema claro é o padrão.
- O topo da Home apresenta a barbearia: nada de chamada de reserva ali.
- Títulos em Archivo larga (`ArchivoExpanded-ExtraBold` no app, `font-display` no painel).
- Botão diz o que faz. Erro diz o que aconteceu e o que fazer. Sem foto cadastrada, use ilustração, nunca foto que pareça real.
- Toda tela tem carregamento, vazio e erro. Toque mínimo 44 px. Respeite movimento reduzido.

## Antes de concluir
`npm run lint && npm run typecheck && npm test && npm run build`. Atualize `CHANGELOG.md`, `docs/decisions.md` e `docs/roadmap.md`.
Migrations já aplicadas em produção não são editadas: crie outra.
