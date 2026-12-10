# Tema de medidas (altura, densidade, raio)

Um só ponto controla a "régua" de todos os controles (`ui-botao`, `ui-campo-texto`, `ui-lista-flutuante`, `ui-segmented`, `ui-badge`, `ui-texto-editavel`).

## Sem JS
```html
<html data-densidade="compacta">   <!-- compacta | padrao | confortavel -->
```
```css
:root { --ui-campo-altura: 38px; --ui-raio-borda: 8px; }
```

## Com JS (L1, `src/core/tema-medidas.ts`)
```ts
import { definirTemaMedidas, limparTemaMedidas } from '@thibezer/ui-components-kit';
definirTemaMedidas({ densidade: 'confortavel', raio: 8 });      // app inteiro
definirTemaMedidas({ altura: 30 }, document.querySelector('#painel')); // só um contêiner
```
Escuta `ui-tema-medidas` (`detail`: densidade, altura, raio). Entradas inválidas são ignoradas.

## Camadas (do mais forte ao mais fraco)
`altura`/`tamanho` do controle > `<ui-linha>` > `altura` do tema > preset `data-densidade` > token global.

| Preset | sm / md / lg | espaço xs/sm/md/lg |
| --- | --- | --- |
| compacta | 22 / 28 / 34 | 3 / 6 / 12 / 18 |
| padrao | 26 / 34 / 42 | 4 / 8 / 16 / 24 |
| confortavel | 32 / 40 / 48 | 6 / 10 / 20 / 30 |

`ui-tabela` segue o preset pelo respiro das células (atributo `densidade` próprio da tabela vence); `ui-ribbon` deriva os botões pequenos de `--ui-altura-sm` (`sm - 2px`; sobrescreva com `--ui-ferr-altura-pequena`).

Fora do contrato por projeto: `ui-camadas` (árvore densa, 22px próprios).
