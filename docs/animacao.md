# Sistema de animação

Três camadas que usam os mesmos tokens: **CSS puro** (`data-ui-anim`), **núcleo por código** (`animar()`) e **componente** (`<ui-animar>`). Os componentes do kit também usam os tokens em todos os seus `transition`/`animation`.

## Tokens (`src/tokens/motion.css`)

| Token | Padrão | Uso |
| :--- | :--- | :--- |
| `--ui-mov-duracao-rapida` | 150ms | hover, foco, cor |
| `--ui-mov-duracao-normal` | 200ms | entradas, painéis |
| `--ui-mov-duracao-lenta` | 350ms | destaque, toast |
| `--ui-mov-duracao-enfase` | 500ms | ênfase |
| `--ui-mov-easing-padrao` | `cubic-bezier(0.4, 0, 0.2, 1)` | mudança de estado |
| `--ui-mov-easing-entrada` / `-saida` | `(0, 0, 0.2, 1)` / `(0.4, 0, 1, 1)` | elemento que entra / sai |
| `--ui-mov-easing-expressivo` | `(0.16, 1, 0.3, 1)` | painéis e overlays |
| `--ui-mov-easing-elastico` | `(0.34, 1.56, 0.64, 1)` | retorno com "mola" |
| `--ui-mov-distancia-pequena` / `-media` / `-grande` | 8 / 16 / 32px | deslocamento dos `slide-*` |
| `--ui-mov-intervalo-escalonado` | 40ms | cascata |

Mudar o ritmo do app inteiro é sobrescrever no `:root`:

```css
:root { --ui-mov-duracao-rapida: 100ms; --ui-mov-duracao-normal: 160ms; }
```

### Movimento reduzido

- `prefers-reduced-motion: reduce` zera as durações (0.01ms, então os eventos de fim ainda disparam).
- `data-ui-movimento="reduzido"` força o modo num trecho; `data-ui-movimento="pleno"` ignora a preferência do sistema. O mais próximo do elemento vence.

## CSS puro: `data-ui-anim`

```html
<div data-ui-anim="slide-cima" data-ui-anim-duracao="lenta">...</div>

<ul data-ui-anim-escalonar>            <!-- cascata nos filhos (até 12) -->
  <li data-ui-anim="slide-cima">A</li>
  <li data-ui-anim="slide-cima">B</li>
</ul>
```

Presets: `fade`, `slide-cima|baixo|esquerda|direita`, `escala`, `tremer`, `pulsar`, `fade-sair`, `escala-sair`, `slide-cima-sair`. Ajustes: `data-ui-anim-duracao` (`rapida|normal|lenta|enfase`), `data-ui-anim-easing` (`padrao|entrada|saida|expressivo|elastico|linear`), `data-ui-anim-distancia` (`pequena|media|grande`). Valores livres: `--ui-anim-duracao`, `--ui-anim-easing`, `--ui-anim-atraso`, `--ui-anim-distancia`, `--ui-anim-iteracoes`.

`colapsar` e `expandir` precisam medir a altura e só existem no núcleo por código.

## Núcleo por código (`@thibezer/ui-components-kit/animacao`)

Web Animations API (compositor: `transform`/`opacity`). Seguro para SSR; nunca lança.

```ts
import { animar, escalonar, sequencia, paralelo, registrarPreset } from '@thibezer/ui-components-kit/animacao';

const a = animar(el, 'slide-cima', { duracao: 'lenta', easing: 'expressivo', distancia: 24 });
await a.terminada;          // true = completou, false = cancelada/ignorada (nunca rejeita)
a.cancelar();

escalonar(lista.children, 'fade', { intervalo: 50 });
await sequencia([() => animar(el, 'fade'), () => animar(el, 'tremer')]).terminada;

registrarPreset('entrar-girando', { quadros: () => [{ opacity: 0, transform: 'rotate(-8deg)' }, { opacity: 1, transform: 'none' }] });
```

- Opções: `duracao` (ms, token ou `'0.3s'`), `easing`, `atraso`, `distancia`, `iteracoes`, `manter`, `substituir` (padrão: cancela a animação anterior do mesmo elemento), `ignorarMovimentoReduzido`.
- Presets de saída (`*-sair`) e `colapsar` mantêm o estado final por padrão.
- Sem `Element.animate` (SSR, ambientes antigos) a promessa resolve `false`, sem efeito.

## `<ui-animar>`

```html
<ui-animar preset="escala" duracao="lenta">...</ui-animar>
<ui-animar gatilho="visivel" escalonar intervalo="80" preset="slide-cima">...filhos...</ui-animar>
<ui-animar id="x" gatilho="manual" preset="tremer"></ui-animar>
```

| Atributo | Valores |
| :--- | :--- |
| `preset`, `duracao`, `easing`, `atraso`, `distancia`, `iteracoes`, `manter` | como no núcleo |
| `gatilho` | `carga` (padrão), `visivel` (ao entrar na tela; invisível até lá), `manual` |
| `sempre` | com `visivel`, repete a cada entrada |
| `escalonar`, `intervalo` | anima os filhos em cascata |

Métodos: `reproduzir(): Promise<boolean>`, `cancelar()`, `reiniciar()`. Evento: `ui-animar-fim` com `detail: { preset, completa }`. Sem `IntersectionObserver` o gatilho `visivel` toca na hora.

## O que não foi migrado para os tokens

Laços decorativos (spinners, shimmer do skeleton, `pulseDanger`), o destaque de 0,6s de erro em `ui-tabela-propriedades`, a barra de progresso do toast (duração calculada em JS) e as classes utilitárias `duration-150` dos marcadores HTML do mapa. O movimento reduzido já os trata nos próprios componentes.

## Guarda e playground

`tests/movimento-tokens.test.ts` falha se um componente voltar a usar duração ou easing fixo. Playground: `animacao.html` (`npm run dev`).
