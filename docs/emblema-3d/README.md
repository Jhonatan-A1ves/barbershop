# Emblema 3D

Desenho próprio da Corte Fino: barbudo em alto contraste, duas navalhas, tesoura e faixa com o nome. `rosto.svg` é o vetor do rosto; `rosto.json` são os mesmos traços lidos por `emblema.html`, que monta o modelo com three.js.

Para gerar de novo, copie `apps/mobile/assets/fonts/ArchivoExpanded-ExtraBold.ttf` para esta pasta como `font.ttf`, rode `npm i three@0.180 --no-save` e sirva os arquivos (`npx serve .`). No console da página:

- `turn(yaw, sombra)`: cabeça e faixa. Os 17 arquivos numerados de `packages/shared/assets/emblem` vão de -22° a +22°, de 2,75° em 2,75°.
- `show(['blade' | 'handle' | 'scissor'], { x, y }); frame(0, 0, 0)`: cada ferramenta, com o pino em `x, y`. A sombra delas é a própria silhueta desfocada.
- `icon()`: só o rosto, usado nos ícones.

Tamanhos, pinos e movimentos ficam em `packages/shared/src/emblem.ts`.

## Ilustrações dos itens

`itens.html` desenha serviços, bebidas e produtos com os mesmos materiais: `item(nome, sombra)`, com `cut`, `beard`, `brow`, `beer`, `soda`, `bottle`, `product` ou `gift`. Saem em `packages/shared/assets/items`; `packages/shared/src/items.ts` escolhe qual usar.
