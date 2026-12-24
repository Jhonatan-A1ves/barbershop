# Design system

**Ideia: a parede da barbearia.** Azulejo menta, piso xadrez, couro vinho e o emblema da casa. Aparece na abertura e na Home do app e no login do painel (`ShopScene`). O emblema é um modelo 3D (`docs/emblema-3d`) que gira com a inclinação do aparelho, o dedo ou o mouse.

- Cores em `packages/shared/src/tokens.ts`: `palettes` muda com o tema; `shop` (cenário e faixa de pontos) é igual nos dois.
- Vinho (#7B1626) só para ação principal, meta e pontos. Preto no botão que fica sobre o azulejo.
- Fonte: Archivo (licença OFL, em `apps/mobile/assets/fonts`). Títulos e números grandes na largura 118%, peso 800.
- A cartela de dez carimbos (`StampCard`) mostra o progresso: um carimbo = um décimo da meta.
- Gráficos: vinho e verde, par validado para daltonismo nos dois temas.
- Cantos: 8 px em botões e campos, 12 px em cartões.
- Sem foto cadastrada, ícone; nunca imagem que pareça foto real.
- Movimento: preenchimento dos carimbos, contagem do saldo e entrada de painéis. Tudo desliga com movimento reduzido.

## Painel

- No tema claro, fundo menta e cartões brancos (`raised`); `lib/theme.ts` inverte os dois tokens.
- `tiles` e `checker` trazem a parede e o piso para o topo do menu e a página Hoje. Não usar em outras telas.
- Aba redonda preta: telas do mesmo assunto. Aba sublinhada: filtros dentro da tela.
