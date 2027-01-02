# Changelog

## 3.1.0 — 2027-01-02 — customização completa das abas do `<ui-ribbon>`

> No app: `npm install @thibezer/ui-components-kit@3.1.0`. Retrocompatível; o visual padrão não muda.

### `<ui-ribbon>`

- **Altura e visual das abas totalmente customizáveis:** removidas as alturas fixas rígidas (`30px` / `28px` / `38px` em toque) e a altura mínima fixa do host (`122px` / `31px`). A barra de abas e as abas agora respondem a `--ui-ribbon-cabecalho-altura` (também `--ui-ribbon-abas-altura`), `--ui-ribbon-aba-altura`, `--ui-ribbon-aba-ativa-altura`, `--ui-ribbon-min-altura` e `--ui-ribbon-recolhido-min-altura` (incluindo `auto`).
- **Tokens completos de estilo:** adicionados tokens `--ui-ribbon-cabecalho-*`, `--ui-ribbon-abas-*`, `--ui-ribbon-aba-*`, `--ui-ribbon-aba-ativa-*` e `--ui-ribbon-aba-contextual-*` para cores, fundos, bordas, sombras, fontes, espaçamentos, alinhamento, raio e indicador.
- **Parts expostos:** botões de aba agora expõem `part="aba"` (além de `aba-ativa` e `aba-contextual`).

## 3.0.1 — 2027-01-02 — precisão geodésica, calibração unificada e SRP

> No app: `npm install @thibezer/ui-components-kit@3.0.1`.

### Precisão matemática e alinhamento

- **Offset SGL padrão real:** `offsetParalelo`, `ladoEDistancia` e `ControleOffset` agora usam o Sistema Geodésico Local (SGL GRS80) por padrão quando nenhum espaço plano é informado, respeitando `altitudeM` e `referenciasAltitude` mesmo sem `modo: 'elipsoide'` explícito.
- **UTM e datum:** `utm.ts` normaliza Δλ no antimeridiano (evita explosão numérica com `fusoForcado`), `fusoUtmNatural(NaN)` retorna `NaN` e `utmParaLatLon` valida domínio de saída. `datum.ts` unifica `geodesicoParaEcef`/`ecefParaGeodesico`, adiciona suporte à realização `SAD69-classico` (IBGE R.PR 1/2005) e `converterDatum`.
- **Leitura de coordenadas e WKT:** `dms.ts` aceita `º`, aspas curvas e hemisfério inicial, rejeita contradição sinal/hemisfério e eixo trocado, respeita grau+segundo sem minuto e protege `ddParaDms` contra `NaN`/`casas < 0`. `wkt.ts` ignora coordenadas `Z/M`, suporta notação científica e remove fechamento duplicado. `formatUTM` trata `Infinity`.
- **Métricas, círculos, cotas e DXF:** `feature_metricas.ts` suporta `altitudeM` (`(R+h)/R`), desdobra antimeridiano em áreas, protege Vincenty em pares antipodais, trata raio negativo de círculo e alinha `extremosDoCirculoGeografico`/`pontoDeMedidaDoRaio`/`fatorEixo` ao elipsoide GRS80 (eliminando o desvio de 15 px no R-tree em zoom alto e a explosão em ±90°). `gerarBuffer` negativo rejeita inversão e `juntarPoligonos` rejeita polígono contido. DXF `local` e `CIRCLE` geográfico usam escala elipsoidal GRS80; `SAD69-classico` suportado. Cotas têm `medidaLinear` horizontal simétrica, `medidaAngularTerreno` real no plano local GRS80 e `emPixels` contínuo em zoom baixo.
- **Renderizadores e interação:** `grid_renderer.ts` virou grade UTM real (acompanha fuso, passo e convergência meridiana, corrigindo `update()` ao religar visibilidade). `cad-hud-coordenadas-dom.ts`, `cad-feicoes-ponteiro.ts` e `canvas_selecao_box.ts` corrigem *stale rAF* e escala CSS. `feature_snap.ts` inclui furos de polígonos; `feicoes_canvas_renderer.ts` aplica `TOLERANCIA_CLIQUE_PX`; `vector_points_renderer.ts`/`vector_lines_builder.ts` não descartam pontos no Equador/Meridiano 0.

### Calibração unificada (`<ui-canvas-cad>` e `<ui-canvas-prancha>`)

- **Mapa CAD:** contrato `CalibracaoEspacial` (`definirCalibracaoEspacial`, `obterCalibracaoEspacial`, `resetarCalibracaoEspacial`, `fusoUtmEfetivo`, evento `cad-calibracao-alterada`), reset limpo de `zona-projecao`/`fuso` para `'auto'`, novos atributos (`datum`, `convencao-angulo`, `formato-hud`, `tolerancia-snap`, `tolerancia-hit`, `grade-utm-passo`), propagação imediata para HUD (inclusive DMS/SAD69), offset, cotas, grade UTM, linha de comando (azimute, UTM e DMS) e `exportarDxf()`. `scale-mode` agora propaga para todas as camadas. `src/canvas.ts` re-exporta `espaco/` (`datum`, `calibracao`, `mercator`, `coordenadas`).
- **Prancha:** `CalibracaoPrancha` (`definirCalibracao`, `obterCalibracao`, evento `prancha-calibracao`, atributos `dpi-tela`, `escala-cartografica`, `origem-regua`, `tolerancia-snap`). `unidade` propagada para o painel de propriedades e evento `prancha-ponteiro`. `exportarSvg()`/`desenharEm()` incluem `camadas` por padrão e `exportar_svg.ts` respeita `texto.preencher=false` e `texto.traco`. Corrigido `rotacaoEmGraus` em espelhamento (`0°`), redimensionamento sem cisalhamento em elemento rotacionado, réguas HiDPI com rotação vertical e grade recortada ao viewport.

### Arquitetura SRP e Fonte Única de Verdade

- Novos módulos puros compartilhados: `src/core/texto-seguro.ts` (`escaparHtml`, `corSegura`), `src/gerencigeo-canvas/espaco/mercator.ts`, `src/gerencigeo-canvas/espaco/coordenadas.ts`, `src/gerencigeo-canvas/espaco/calibracao.ts`, `src/gerencigeo-canvas/wkt.ts`, `src/gerencigeo-canvas/popup-acoes-dom.ts`, `src/components/ui-canvas-cad/cad-calibracao.ts`, `src/components/ui-canvas-cad/cad-hud-coordenadas-dom.ts` e `src/components/ui-canvas-prancha/prancha-calibracao.ts`.

### Revisão de precisão e fechamento de lacunas (2027-01-02)

- **Núcleo e mapa CAD:** `offsetParalelo`, `ladoEDistancia` e `previaOffset` usam SGL GRS80 como padrão efetivo sem 4º argumento (mantendo `ESPACO_PLANO` explícito); limiar de canto em `feature_offset_curva.ts` elevado para 1° com fusão de nó suave (evita multiplicação de nós em Bézier SGL); `GridLayerRenderer` respeita `datum` (`SAD69`/`SAD69-classico`/`SIRGAS2000`) e `altitudeReferenciaM`; altitude propagada para `areaDaGeometria`, `extensaoDaGeometria`, `textoRotulo`, `ControleDesenho`, `cad-comando.ts` e `ui-canvas-cad.ts`; `cad-dxf.ts` usa `partesDaLinha` e `fusoUtmNatural`; `zonaProjecao` é limpa ao voltar `fusoUtm` para `'auto'`.
- **Prancha plana:** `definirZoom` e `ajustarElementos` respeitam `vista.pxPorMm100` (`dpiTela`); cache da base em `RenderizadorPrancha` inclui `origemMm()`; `moverGesto` respeita `toleranciaGuiasPx`; redimensionamento local exato (sem cisalhamento) para elemento único rotacionado; painel de propriedades sincronizado com `origemMm`, `escalaCartografica` e dimensões locais reais.
- **Documentação e testes:** novo diário técnico em `docs/diario-canvas.md` e regressões adicionais em `tests/coordenadas-calibracao-auditoria.test.ts`.

## 3.0.0 — 2027-01-01 — sistema de animação

> No app: `npm install @thibezer/ui-components-kit@3.0.0`. Muda o ritmo das transições dos componentes; nenhuma API foi removida.

### Tokens e núcleo de movimento

- Tokens `--ui-mov-*` (`src/tokens/motion.css`): durações (`rapida`, `normal`, `lenta`, `enfase`), easings, distâncias e intervalo de cascata. `prefers-reduced-motion` zera as durações; `data-ui-movimento="reduzido|pleno"` força o modo num trecho.
- Núcleo `core/animacao` (Web Animations API, seguro para SSR) e entrypoint `@thibezer/ui-components-kit/animacao`: `animar(el, preset, opts)`, `escalonar`, `sequencia`, `paralelo`, `cancelarAnimacao`, `registrarPreset`. Presets: `fade`, `slide-*`, `escala`, `colapsar`, `expandir`, `tremer`, `pulsar` e variantes `-sair`.
- CSS puro (`src/tokens/motion-anim.css`): `data-ui-anim="fade|slide-*|escala|tremer|pulsar|*-sair"`, ajustes `data-ui-anim-duracao|easing|distancia` e cascata com `data-ui-anim-escalonar` no pai.
- `<ui-animar>` (L3): `preset`, `duracao`, `easing`, `atraso`, `distancia`, `gatilho` (`carga|visivel|manual`), `escalonar`; métodos `reproduzir()`, `cancelar()`, `reiniciar()`; evento `ui-animar-fim`.
- Migração: todos os `transition`/`animation` finitos dos componentes (29 CSS + o toast) usam `--ui-mov-*` com o valor antigo como fallback. Durações viraram `rapida` (150ms), `normal` (200ms), `lenta` (350ms) e `enfase` (500ms); easings viraram `padrao`, `entrada`, `saida`, `expressivo` (o `cubic-bezier(0.16, 1, 0.3, 1)` dos painéis), `elastico`. Laços (spinners, shimmer) ficam como estavam.
- Mudança visível (motivo da 3.0.0): `ease` passou a `cubic-bezier(0.4, 0, 0.2, 1)` e durações de 0.1–0.25s foram agrupadas em 150/200ms. `--camada-transicao` do `ui-camadas` agora vem dos tokens.
- Docs: `docs/animacao.md`. Playground: `animacao.html` (presets, sequência, cascata, CSS puro, `<ui-animar>`, ritmo global e movimento reduzido).
- Guarda: `tests/movimento-tokens.test.ts` falha se um componente voltar a usar duração/easing fixo.

## 2.72.0 — 2026-12-29

> No app: `npm install @thibezer/ui-components-kit@2.72.0` (ou `npm run update:kit`). Inclui também o que estava em 2.68.1 a 2.71.0 e ainda não tinha ido para o npm.

### Modal que não desorienta quando o conteúdo muda de tamanho (minor, tudo opcional)

- **`<ui-modal ajuste="…">`:** topo ancorado em `topo`, `fixo` (`--ui-modal-altura`), `animado` ou `crescer`. Sem o atributo, nada muda.
- **`<ui-paineis ativo="…">`** (novo): painéis de abas empilhados, sempre no tamanho do maior.
- **`<ui-modal>`:** a trava de Tab ignora controles dentro de áreas `inert`.
- **Playground:** exemplo de modal com abas na seção de overlays.

### Listas do kit e acabamento visual (patch)

- **Degradê:** o contorno dos componentes repetia a cor do lado oposto (linha clara em cima, escura embaixo); o fundo agora cobre também a borda (`background-origin: border-box`).
- **`<ui-paleta-ferramentas>`:** a setinha de grupo escapava do botão com cantos muito arredondados; o recuo agora acompanha o raio.
- **Rótulo (tooltip) da paleta e do ribbon:** ficava preso se o mouse saía antes de ele aparecer, ou quando o foco voltava ao botão sem teclado.
- **Vidro fosco:** nova variável `--ui-ferr-desfoque` (ex.: `blur(16px)`) para a paleta, o menu e o rótulo.
- **Listas suspensas dos componentes:** calendário, rodapé das camadas, editor de bloco e tabela de propriedades usam `ui-lista-flutuante` no lugar do `<select>` nativo (a lista aberta seguia o tema do Windows). No calendário, `::part(select)` passa a ser a própria lista.
- **`<ui-lista-flutuante>`:** `focus()` foca o gatilho, item `oculto` só rotula o valor atual e o foco nela conta como campo para os atalhos.

## 2.71.0 — 2026-12-28

> No app: `npm install @thibezer/ui-components-kit@2.71.0` (ou `npm run update:kit`).

### Editor de prancha e barra de desenho (minor)

- **`<ui-editor-prancha>`:** atributos `sem-paleta`, `sem-camadas`, `sem-propriedades`, `sem-barra` e `sem-acoes`; `::part()` `paleta`, `camadas`, `propriedades`, `cancelar` e `concluir`.
- **`ferramentas="selecao retangulo texto"`** (editor e prancha): limita a paleta, os atalhos de teclado e o duplo clique. A API (`definirFerramenta`) continua livre.
- **`<ui-canvas-cad>`:** propriedade `rotulosFerramentas` (texto e ícone SVG por botão da barra de desenho).
- **Atenção:** a barra de desenho agora segue a ordem escrita em `ferramentas`, inclusive o `editar`. Quem escrevia fora da ordem antiga vai ver os botões em outra posição; `todas` não muda.
- **Correção:** o painel de camadas abre ao lado da barra de desenho, não mais por baixo dela.

## 2.70.0 — 2026-12-28

### Cores e tema do `<ui-canvas-cad>` (minor)

- **O tema claro agora vale no CAD:** painéis, barras, coordenadas, barras de edição e popups seguem os tokens `--ui-cor-*`. Sem os tokens carregados, a aparência é a de antes. Com os tokens no tema escuro, o fundo e os painéis passam do esverdeado para o cinza do tema.
- **Variáveis da interface:** `--ui-cad-texto`, `--ui-cad-superficie`, `--ui-cad-borda` e `--ui-cad-destaque`.
- **Variáveis do que é desenhado no mapa:** `--ui-cad-selecao`, `--ui-cad-snap`, `--ui-cad-vertice`, `--ui-cad-desenho`, `--ui-cad-offset`, `--ui-cad-offset-previa`, `--ui-cad-mover`, `--ui-cad-selecao-janela`, `--ui-cad-selecao-cruzamento` e `--ui-cad-selecao-subtrair` (as três últimas também com `-fundo`). Os padrões são as cores de antes.

## 2.69.0 — 2026-12-28

### Mostrar e ocultar no `<ui-canvas-cad>` (minor)

- **`::part()` novos:** `barra-rapida`, `botao-camadas`, `botao-enquadrar`, `botao-snap`, `botao-limpar-selecao`, `barra-desenho`, `botao-ferramenta` (e `botao-ferramenta-<nome>`), `botao-editar`, `hud-coordenadas`, `hud-fuso`, `hud-utm`, `hud-geo`, `hud-zoom` e `aviso`. Ex.: `ui-canvas-cad::part(hud-geo) { display: none; }`.
- **`sem-escala` e `sem-creditos`:** escondem a barra de escala e os créditos do mapa. Os créditos continuam visíveis por padrão (os provedores exigem atribuição).
- **`centro="lat,lon"` e `zoom`:** vista inicial do mapa; mudar depois move o mapa. Valor inválido mantém a vista atual.

## 2.68.1 — 2026-12-28

### Correções nos canvas (patch)

- **`<ui-canvas-cad>`:** `sem-barra-rapida` deixou de esconder também a barra de desenho (atributo `ferramentas`).
- **`<ui-canvas-cad>`:** a pré-carga de imagens do `fitBounds` usa a camada `satelite` (URL e subdomínios dela) e não faz requisição quando ela está oculta ou não existe (`sem-camadas-padrao`). Antes ia sempre ao Google.
- **`UIBus`:** trocar `data-tema`, `data-theme` ou a classe do `<html>` direto também emite `tema:alterado`; a `<ui-canvas-prancha>` repinta com as cores novas.

## 2.68.0 — 2026-12-28

> No app: `npm install @thibezer/ui-components-kit@2.68.0` (ou `npm run update:kit`).

### Concordância e chanfro (minor)

- **`<ui-canvas-cad>`:** novos `concordarFeicoes(a, b, raio)` e `chanfrarFeicoes(a, b, d1, d2?)`, entre duas linhas ou dois lados vizinhos da mesma linha/polígono, com um patch `inverso`.
- **Ferramentas de mouse** `concordar` e `chanfrar` (barra e linha de comando: `f 5`, `cha 2;3`), com campo de raio/distâncias na instrução da tela; `definirRaioConcordancia` e `definirDistanciasChanfro`.
- O arco é uma curva Bézier editável; as curvas já existentes na feição são mantidas.
- **Núcleo puro:** `fazerCanto`.

### Matriz e hachura (minor)

- **Matriz:** `matrizFeicoes(refs, definicao)`, grade ou polar; ferramentas `matriz`/`matriz-polar` com prévia (comandos `ar 2;3;10;10`, `arp 6;360`). Núcleo puro `copiasEmMatriz`.
- **Hachura:** `estilo.hachura` na feição e na camada (`angulo`, `espacamentoMetros` que acompanha o zoom ou `espacamento` em px, `espessura`, `cor`, `cruzada`), `hachurarFeicoes(refs, hachura | null)` e a ferramenta `hachura` (comando `h 45;2;0`, em metros).

### Girar, espelhar, escalar, aparar e estender (minor)

- **`<ui-canvas-cad>`:** novos `girarFeicoes`, `escalarFeicoes`, `espelharFeicoes`, `apararFeicao` e `estenderFeicao`, com o evento `cad-feicao-transformada` (patch `inverso` para `desfazerBloco`).
- **Ferramentas de mouse:** `definirFerramenta('girar' | 'escalar' | 'espelhar' | 'aparar' | 'estender')`, também na barra de ferramentas.
- **Instrução na tela** a cada passo dessas ferramentas e do `mover` (evento `cad-mover-gesto-passo`; some com `definirHuds({ desenho: 'nenhum' })`).
- **Trava de direção** no desenho: orto (F8) e polar (F10), Shift trava em 45° enquanto pressionado; `definirTravaAngular(passo)`, evento `cad-trava-angular`. O snap tem prioridade.
- **Linha de comando** (atributo `linha-comando` ou `digitarComando(texto)`, evento `cad-comando`): atalhos de ferramentas, `x;y`, `@dx;dy`, `dist<ang`, distância direta, `orto`, `polar 30`.
- **Cotas** no padrão CAD: alinhada, horizontal/vertical e angular (ferramentas `cota`, `cota-linear`, `cota-angular`; comandos `dal`, `dli`, `dan`), com estilo configurável (`definirEstiloCota`), API `definirCotas`/`obterCotas` e evento `cad-cotas-alteradas`. A cota é associativa (acompanha os vértices da feição) e se desfaz com `desfazerCotas(inverso)`.
- **Núcleo puro:** `transformarGeometria`, `apararTraco`, `estenderTraco` e `tracosDeCorte`.

### Importar e exportar DXF (minor)

- **`<ui-canvas-cad>`:** novos métodos `importarDxf(texto, { sistema })` (camadas `dxf:<nome>`) e `exportarDxf(opcoes)` (DXF R12, padrão UTM SIRGAS 2000).
- Também `importarDxfAsync`, UTM em SAD69 (`datum`), aviso de DWG e de coordenadas fora do sistema, camadas desligadas e altura (Z).
- **Núcleo puro:** `importarDxf`, `exportarDxf`, `decodificarDxf`, `aciParaHex` e `hexParaAci` no entrypoint `./canvas`. Detalhes e limitações em `docs/dxf.md`. DWG não é suportado.

## 2.67.0 — 2026-12-15

> No app: `npm install @thibezer/ui-components-kit@2.67.0` (ou `npm run update:kit`).

### Offset elipsoide (SGL) com altitude por vértice de referência (minor)

- **`<ui-canvas-cad>`:** nova propriedade `referenciasAltitudeOffset` (lista de `[lat, lon, altitudeM]` dos vértices de referência). No modo `'elipsoide'`, o SGL passa a usar a altitude de cada vértice da feição que coincide com uma referência (tolerância ~1 mm), como pede o Manual Técnico do INCRA/SIGEF (itens 3.3 e 3.8.1); vértices sem coincidência usam a média das referências e, sem referências, `altitudeOffset`. Vale na prévia interativa e em `offsetFeicao`.
- **Núcleo puro:** `OpcoesCalculoOffset` e `OpcoesOffsetElipsoide` ganham `referenciasAltitude`; `criarPlanoSgl(pontos, altitudeM, referenciasAltitude?)` aceita o terceiro argumento opcional (retrocompatível).

## 2.66.0 — 2026-12-15

> No app: `npm install @thibezer/ui-components-kit@2.66.0` (ou `npm run update:kit`).

### Offset paralelo separado em modos Elipsoide (SGL SIGEF) e Plano (UTM / 2D) (minor)

- **Separação arquitetural do offset:** novos módulos puros `feature_offset_plano.ts` (cartesiano 2D / projeção plana UTM SIRGAS 2000), `feature_offset_elipsoide.ts` (Sistema Geodésico Local — SGL 3D no elipsoide GRS80 centrado na média dos vértices, padrão oficial INCRA/SIGEF com suporte a altitude média) e `espaco/utm.ts` (conversão direta e inversa UTM sem arredondamento prematuro).
- **Seleção pelo app consumidor no `<ui-canvas-cad>`:** novos atributos/propriedades `modo-offset` (`'elipsoide' | 'plano'`) e `altitude-offset`, refletidos tanto na prévia interativa (`ControleOffset` / `cad-offset-estado`) quanto em `offsetFeicao`.
- **Correções geométricas:** corrigido o deslocamento externo em curvas mistas com canto vivo (preservando as alças de Bézier sem distorção) e adicionada detecção de auto-interseção para rejeitar polígonos côncavos que formariam laços cruzados.

## 2.65.0 — 2026-12-12

> No app: `npm install @thibezer/ui-components-kit@2.65.0` (ou `npm run update:kit`).

### Lote final da revisão completa (`ui-kit-autor`) (minor)

- **`<ui-tabela-propriedades>` (`<ui-painel-propriedades>`, `<ui-propriedades>`):** JSDoc completo para o Custom Elements Manifest (`@element`, `@fires`, `@csspart`), proteção contra valores não-string nos setters `termoBusca` e `storageKey` e novos testes de regressão.
- **`<ui-canvas-cad>`:** tolerância a entradas hostis na API pública (listas, refs, visuais, snap e clique) com nova suíte de regressão.
- **`<ui-tabela>`:** correção do botão "Tentar novamente" após reconexão no DOM, tolerância a `Date` inválida/termos não-texto no filtro e comparador seguro contra exceções/`NaN`.
- **`<ui-editor-bloco>`:** descarte seguro de itens não-objeto ao carregar listas mantendo índice alinhado, reabilitação de "Aplicar JSON" em somente-leitura, agrupamento de `digitar+change` em 1 passo de desfazer e validação de entrada numérica vazia.
- **`<ui-linha>`:** suporte a propriedades inline e densidade com testes de regressão.
- **`<ui-paleta-ferramentas>`:** higienização de itens `null` e filhos malformados sem lançar exceções.
- **`<ui-area-texto>` (`<ui-textarea>`):** JSDoc unificado para o manifesto (`variante`, `@element`, `@fires`, `@csspart`).
- **Demais componentes revisados no lote:** `<ui-canvas-prancha>`, `<ui-mapa>`, `<ui-mapa-linha>`, `<ui-campo-texto>`, `<ui-botao>`, `<ui-seletor-cor>`, `<ui-controle-cores>`, `<ui-alerta>`, `<ui-ribbon>`, `<ui-icone>`, `<ui-camadas>` e `<ui-toast>`, com reforços de robustez, acessibilidade e testes de regressão.

## 2.64.0 — 2026-12-12

> No app: `npm install @thibezer/ui-components-kit@2.64.0` (ou `npm run update:kit`).

### `<ui-seletor-mapa-base>` / `<ui-mapa-base>`: Shadow DOM leve, renderização segura e acessibilidade (minor)

- **Shadow DOM leve e isolamento:** CSS compartilhado via `CSSStyleSheet` (`adoptedStyleSheets` com fallback `<style>`), `<template>` estático cacheado, `contain: style;` no `:host` e área de toque `>= 44px` em dispositivos táteis (`@media (pointer: coarse)`).
- **Renderização segura e suporte a `icone`:** extração do micro-módulo `seletor-mapa-base-render.ts` sem `innerHTML` dinâmico, higienização de `item.icone` via `higienizarSvg` contra XSS e normalização contra entradas hostis em `definirMapasBase`, `selecionar` e setters.
- **Acessibilidade e ciclo de vida:** `role="listbox"` no `#basemap-list`, `aria-controls` no gatilho, *roving tabindex*, abertura por `ArrowDown`/`ArrowUp`, novos `::part()` (`miniatura`, `rotulo`, `cabecalho`, `item`, `item-ativo`) e reconexão DOM idempotente.

### `<ui-lista-flutuante>`, `<ui-avatar>` e `<ui-card>`: melhorias do lote (minor)

- **`<ui-lista-flutuante>` (`<ui-select>`):** revisão de arquitetura, acessibilidade e testes (`ui-kit-autor`).
- **`<ui-avatar>`:** revisão de Shadow DOM, tokens, `::part()` e testes (`ui-kit-autor`).
- **`<ui-card>`:** revisão de Shadow DOM, tokens, slots e testes (`ui-kit-autor`).

## 2.63.0 — 2026-12-12

> No app: `npm install @thibezer/ui-components-kit@2.63.0` (ou `npm run update:kit`).

### `<ui-switch>` / `<ui-toggle>`: Shadow DOM leve, robustez FACE e tokens (minor)

- **Shadow DOM leve e isolamento:** CSS compartilhado via `CSSStyleSheet` (`adoptedStyleSheets` com fallback `<style>`), `<template>` estático cacheado, `contain: layout style;` no `:host`, token `--ui-switch-indicador-fundo` no indicador e área de toque `>= 44px` em telas móveis (`<= 640px`).
- **Robustez e formulários (W3C FACE):** proteção quando `internals.setFormValue` não está disponível, envio de `null` quando `disabled`, preservação do estado inicial de `formResetCallback` após reconexão no DOM, limpeza de `_formDisabled` ao remover `disabled` fora de `fieldset[disabled]` e tratamento seguro de `null`/`undefined` nos setters `value` e `name`.
- **Documentação e testes:** JSDoc completo para Custom Elements Manifest (`@tag`, `@attr`, `@prop`, `@event`, `@csspart`, `@cssprop`) e nova suíte de regressão em `ui-switch.regressao.test.ts`.

### `<ui-modal>`, `<ui-badge>`, `<ui-stat>`, `<ui-skeleton>`, `<ui-tooltip>`, `<ui-radio>` e `<ui-texto>`: melhorias do lote (minor)

- **`<ui-modal>`:** template cacheado, correção de tokens/CSS e testes de regressão.
- **`<ui-badge>`:** otimização de Shadow DOM, propriedades tipadas, acessibilidade e tokens.
- **`<ui-stat>`:** adoção de `adoptedStyleSheets`, tokens de tema, novos `::part()` e robustez de setters.
- **`<ui-skeleton>`:** adoção de `adoptedStyleSheets`, tokens, acessibilidade e robustez.
- **`<ui-tooltip>`:** template cacheado, `adoptedStyleSheets`, eventos `ui-abrir`/`ui-fechar`, tokens e propriedades JS.
- **`<ui-radio>`:** acessibilidade por teclado, robustez FACE e testes de regressão.
- **`<ui-texto>`:** adoção de `adoptedStyleSheets`, template cacheado, `contain` e propriedades JS tipadas.

## 2.62.0 — 2026-12-12

> No app: `npm install @thibezer/ui-components-kit@2.62.0` (ou `npm run update:kit`).

### `<ui-checkbox>`: Shadow DOM leve, atualização cirúrgica e robustez FACE (minor)

- **Shadow DOM leve e isolamento:** CSS compartilhado via `CSSStyleSheet` (`adoptedStyleSheets` com fallback `<style>`), `<template>` estático cacheado, `contain: layout style;` no `:host` e área de toque `>= 44px` em telas móveis (`<= 640px`).
- **Atualização cirúrgica da marca:** construção segura do SVG (`createElementNS`, `aria-hidden="true"`) sem `innerHTML` dinâmico e sem recriar o nó quando apenas outros atributos mudam.
- **Robustez e formulários (W3C FACE):** proteção quando `internals.setFormValue` não está disponível, envio de `null` quando `disabled`, preservação do estado inicial de `formResetCallback` após reconexão no DOM e tratamento seguro de `null`/`undefined` nos setters `value` e `name`.

### `<ui-segmented>`, `<ui-calendario>` e `<ui-editor-prancha>`: melhorias do lote (minor)

- **`<ui-segmented>`:** correção de foco, `disabled` por opção, slots e adoção de `adoptedStyleSheets`.
- **`<ui-calendario>`:** Shadow DOM leve, renderização cirúrgica e `slot` `rodape`.
- **`<ui-editor-prancha>`:** foco da gaveta, menu Formas, modo somente-leitura e repasse de atributos.

## 2.61.0 — 2026-12-12

> No app: `npm install @thibezer/ui-components-kit@2.61.0` (ou `npm run update:kit`).

### `<ui-mapa-marcador>` e `<ui-mapa>`: propriedades JS, métodos imperativos e acessibilidade (minor)

- **Propriedades JS refletidas (`UIMapaMarcador`):** adicionados getters/setters tipados para `lat`, `lng`, `titulo`, `cor` e `formato` refletindo nos atributos HTML.
- **Métodos imperativos:** adicionados `abrirPopup()`, `fecharPopup()` e `getMarker()` em `<ui-mapa-marcador>`.
- **Acessibilidade e ciclo de vida:** suporte à tecla `Space` no ícone do marcador via `ListenerBag` (sem vazamentos ao trocar ícone ou desconectar) e limpeza garantida de timer pendente em `VinculoMapaPai`.

### `<ui-drawer>` e `<ui-texto-editavel>`: melhorias do lote (minor)

- **`<ui-drawer>`:** acessibilidade, ciclo de abertura, Shadow DOM leve e aliases (`ui-sheet`, `ui-painel-lateral`, `ui-gaveta`).
- **`<ui-texto-editavel>`:** aprimoramentos de FACE, acessibilidade e performance de Shadow DOM.

## 2.60.1 — 2026-12-12

> No app: `npm install @thibezer/ui-components-kit@2.60.1` (ou `npm run update:kit`).

### `<ui-camadas>` / `<ui-painel-camadas>`: performance e segurança (patch)

- **Shadow DOM leve e isolamento:** CSS compartilhado via `CSSStyleSheet` (`adoptedStyleSheets` com fallback `<style>`), esqueleto inicial clonado de `<template>` estático e `contain: layout style;` no `:host`.
- **Menos trabalho no boot e em árvores grandes:** atributos declarados antes de conectar ao DOM não disparam renders extras; cliques de feições e blocos passaram para delegação única no container do corpo.
- **Sanitização de miniaturas:** validação de URL (`sanitizarUrlImagem`) bloqueando esquemas inseguros em `thumbnailUrl` de mapas base.

## 2.60.0 — 2026-12-12

> No app: `npm install @thibezer/ui-components-kit@2.60.0` (ou `npm run update:kit`).

### `<ui-camadas>` / `<ui-painel-camadas>`: revisão `/ui-kit-autor` (minor)

- **Customização e Composição (`::part()` e `<slot>`):** expostos `part` granulares (`titulo`, `contador`, `campo-busca`, `barra-cor`, `estado-vazio`, `rodape-acoes`, `mapa-base-card`) e 5 slots declarativos (`topo`, `cabecalho-acoes`, `vazio`, `rodape-acoes`, `rodape-extra`).
- **Tokens, Mobile e `UIBus`:** integração com `UIBus` (`densidade:alterada`), adoção de tokens `--ui-*` (`--ui-fonte-base`, `--ui-tamanho-caption`, `--ui-espaco-sm`, `--ui-espaco-md`), `safe-area-inset-*` no modo flutuante e área de toque `>= 44px` em `@media (pointer: coarse)`.
- **Higiene Interna:** removidas URLs externas hardcoded de `MAPAS_BASE_PADRAO` (preview vetorial offline por padrão) e extraído o micro-módulo `camadas-viewport.ts`.

### `<ui-canvas-cad>`: rótulos estilo AutoCAD/QGIS (minor)

- **Rótulos no canvas (renderizador `canvas`):** `estilo.mostrarRotulo` deixou de ser um tooltip do Leaflet (caixa branca no centro do envelope). Agora é texto com contorno (halo) pintado num canvas de rótulos por mapa: **linha** leva o texto ao longo do traço, girado no sentido dele e nunca de cabeça para baixo (só onde o trecho comporta o texto); **área** recebe o texto no ponto mais interior do polígono (funciona em "L", "U" e com furos) e só se ele cabe; **ponto** fica ao lado do símbolo (direita, esquerda, acima, abaixo e diagonais). Rótulos que se sobrepõem são omitidos, com disputa por `prioridadeRotulo` (também entre camadas; a camada de cima escolhe primeiro).
- **Novos campos de `EstiloFeicao`:** `tamanhoRotulo`, `corRotulo`, `corHaloRotulo`, `larguraHaloRotulo`, `posicaoRotulo`, `prioridadeRotulo`, `zoomMinRotulo`, `alinharRotuloALinha`. Valores inválidos caem no padrão.
- **Módulo puro `gerencigeo-canvas/rotulos`** (exportado): `posicionarRotulos`, `ancorasLinha`, `ancoraArea`, `poloDaArea`, `ancorasPonto`, `IndiceColisao` (SAT com grade), `estiloRotuloDe`, `pintarRotulos`.
- O renderizador Leaflet de reserva mantém o tooltip, agora sem a caixa branca (texto com halo por CSS).

## 2.59.0 — 2026-12-11

> No app: `npm install @thibezer/ui-components-kit@2.59.0` (ou `npm run update:kit`).

### `<ui-canvas-cad>`: atributo `sem-rotulos` (minor)

- **`sem-rotulos` / `rotulosVisiveis`:** oculta todos os rótulos das feições de uma vez (canvas e Leaflet), sem alterar a flag `mostrarRotulo` de cada feição; ao religar, voltam os que estavam ligados. `MotorFormas.definirRotulosVisiveis(boolean)` é o gancho de baixo nível e `CanvasRenderContext.rotulosVisiveis` leva o estado aos renderers. Sem o atributo, nada muda.
- **Zoom máximo do mapa 28** (`ZOOM_MAXIMO_MAPA`), já na `main` desde a 2.58.0 e agora publicado.

## 2.58.0 — 2026-12-11

> No app: `npm install @thibezer/ui-components-kit@2.58.0` (ou `npm run update:kit`).

### Rede de corredores: raio que acompanha outro papel (minor)

- **`PapelRede.acompanha`:** o raio do papel é derivado do raio aplicado do papel indicado menos a largura entre as bordas em cada esquina (ex.: calçada acompanha pista). Arcos concêntricos: o passeio não afina nem engrossa na curva ao mudar o raio do meio-fio, em qualquer ângulo ou com larguras diferentes. `raio` passa a ser acréscimo; ajuste de esquina continua vencendo. Sem o campo, nada muda.

## 2.57.0 — 2026-12-10

> No app: `npm install @thibezer/ui-components-kit@2.57.0` (ou `npm run update:kit`).

### `<ui-canvas-cad>`: tracejado em metros do mundo (minor)

- **`estilo.dashMetros` / `LayerStyleDef.dashMetros`:** tracejado em metros ("3 2" = traço de 3 m, vão de 2 m; traço e vão independentes). O pintor Canvas converte em px a cada zoom, então o tracejado acompanha a rua como uma sinalização real. Vence `dashArray` e `tipoLinha` da feição; sem o campo, nada muda (`dashArray` segue em px de tela). Longe demais (ciclo abaixo de 2 px) a linha fica contínua. O Leaflet de reserva não aplica.
- **`estilo.espessuraMetros`:** espessura do traço em metros do mundo (mínimo de 0,5 px); cresce e encolhe com o zoom junto com o tracejado. Vence `espessuraTraco`; selecionada, +2 px. Só no Canvas.
- **`estilo.setasSentido`:** chevrons de sentido ao longo de uma linha, em px de tela (`true` = 90 px entre setas, 5 px de tamanho; ou `{ intervaloPx, tamanhoPx }`). Só linhas, só no Canvas.
- **Fix: Leaflet não simplifica mais polígonos e linhas** (`smoothFactor` 0 até 5000 vértices). O padrão do Leaflet descartava vértices a menos de 1 px um do outro e destruía geometria fina (a ponte de 1 cm da faixa de pedestres virava barras tortas) e facetava bordas. Acima de 5000 vértices a simplificação continua.

### Rede de corredores: fim da esquina por braço e recorte de eixo (minor)

- **`RamoNo.recuos`:** cada braço de um nó traz, por papel, onde a esquina acaba (`distancia` do nó, `posicao` no eixo, `ponto`, `direcao` e os `limites` da faixa na normal esquerda). É o lugar de faixas de pedestres, retenções e do início de ciclofaixas. Opção nova `recuoMaximo` (padrão 60 m).
- **`trechoDaLinha(pontos, de, ate)`:** recorta o trecho de uma linha entre duas distâncias do início. Também saem `limitesDoPapel` e `recuoDoRamo`.

## 2.56.0 — 2026-12-10

> No app: `npm install @thibezer/ui-components-kit@2.56.0` (ou `npm run update:kit`).

### `<ui-canvas-cad>`: ponto com teto em metros (minor)

- **`estilo.tamanhoIconeMaxM`:** ponto sem ícone ganha um teto do diâmetro em metros. De perto vale `tamanhoIcone` (px); de longe, quando esses metros ocupam menos px, o ponto encolhe junto com o desenho em vez de cobrir o que está em volta (ex.: o tronco no centro de uma copa). Vale nos caminhos `canvas` (raio por zoom no cache do motor) e `leaflet` (o raio é refeito ao mudar o zoom). Sem o campo, ou com valor inválido, nada muda.

## 2.55.0 — 2026-12-10

> No app: `npm install @thibezer/ui-components-kit@2.55.0` (ou `npm run update:kit`).

### Blocos paramétricos (`@thibezer/ui-components-kit/blocos`) e `<ui-editor-bloco>` (minor)

- **Ângulo relativo em `dividir` (`@angulo`):** nova variável da guia `poligono` em `VARIAVEIS_DA_GUIA` (`@angulo`, em graus, anti-horário do leste — calculada pela mesma função `direcaoMaiorLado` usada quando `angulo` é omitido). Permite fórmulas como `angulo: "@angulo + 90"` para dividir perpendicularmente ao maior lado em qualquer rotação. Citar `@angulo` em guia `linha` ou `ponto` é erro de definição.
- **Índice sequencial `{n}` nos textos:** novo marcador `{n}` com a posição `1..N` do membro dentro do mesmo elemento, na ordem de geração (estável entre regerações). Suporta zeros à esquerda (`{n:3}`) e deslocamento opcional por parâmetro numérico ou inteiro (`{n+inicio}`, `{n+10}`, `{n-1}`, `{n+inicio:3}`). Deslocamento desconhecido ou não numérico é erro de definição.
- **Teto de peças em `dividir` (`maximo`):** novo campo opcional `maximo` (`Expr`) em `AcaoDividir`. Quando a ação gera mais que `maximo` peças (somando todas as fontes), mantém apenas as primeiras `maximo` na ordem de geração. Valor inválido (`< 1` ou não finito) gera aviso e é ignorado.
- **`<ui-editor-bloco>`:** campo `maximo` ("Máximo de peças") adicionado ao formulário da ação `dividir`, e dicas atualizadas com `@angulo + 90`, `{n}`, `{n:3}` e `{n+inicio}`.
- **Retrocompatibilidade:** definições existentes preservam exatamente os mesmos membros e assinatura (`grupo_sig`).

### Rede de corredores (`@thibezer/ui-components-kit/blocos`) (minor)

- **`montarRedeCorredores(eixos, opcoes)`:** novo módulo L2 puro (`gerencigeo-canvas/rede-corredores`). Une as faixas de vários eixos por papel, cola pontas no eixo vizinho (T e cruzamentos), concorda as esquinas (arco, chanfro ou vivo, com ajuste por esquina) e devolve as superfícies, as esquinas e os nós (cruzamentos com seus braços). Ver `docs/rede-corredores.md`.
- Peças soltas exportadas: `concordarAnel`, `limparAnel`, `colarPontas`, `limparEixo`, `nosDaRede`.

## 2.54.0 — 2026-12-10

> No app: `npm install @thibezer/ui-components-kit@2.54.0` (ou `npm run update:kit`).

### `<ui-canvas-cad>`: ferramenta `mover` para feições comuns

Antes só existiam `moverBlocoPorMouse` (blocos) e o deslocamento numérico (`duplicarFeicao`). Agora a seleção se move com o mouse.

- **`definirFerramenta('mover')`** (ou `moverFeicoesPorMouse(refs?)`): clique na referência, clique no destino, com prévia ao vivo e linha elástica. Vale para uma ou várias feições, de várias camadas desbloqueadas. **Snap** vale nos dois cliques e **Shift** trava a direção em múltiplos de 45°. **Esc** ou botão direito cancela sem gravar. `mover` entra em `FERRAMENTAS` (a barra com `ferramentas="todas"` passa a mostrar o botão **Mover**; são 17 nomes).
- **Um passo de desfazer:** a gravação é uma transação, com **um** evento `cad-feicao-movida` (`camadaId` — `null` com várias camadas —, `ids`, `refs`, `lesteM`, `norteM`, `feicoes`, `recusadas`, `inverso`). `desfazerBloco(inverso)` desfaz todas as feições de uma vez e devolve o patch que refaz.
- **`moverFeicoes(refs, lesteM, norteM)`:** o mesmo movimento sem mouse, em metros (curvas e alças acompanham, via `deslocarGeometria`). Nunca lança; `NaN`, `Infinity` e refs malformadas são recusados.
- **Recusas:** camada bloqueada, feição bloqueada, feição de bloco e feição inexistente são puladas e reportadas (`cad-movimento-recusado` com `camadaId`, `motivo` e `ids`); o resto do pedido se move. Se nada puder se mover, a ferramenta não liga (`{ ok: false, motivo }`).
- **Com bloco selecionado** a ferramenta usa o gesto de blocos que já existia (`moverBlocoPorMouse`).
- Novos: `cancelarMoverFeicoes()`, `moverFeicoesAtivo`, eventos `cad-mover-gesto-iniciado`/`-encerrado`, comandos do `ui-bus` `moverFeicoes`, `moverFeicoesPorMouse`, `cancelarMoverFeicoes`. `ResultadoFerramenta.motivo` ganha `sem-selecao`, `feicao-bloqueada`, `bloco`, `inexistente` e `ocupado`.
- Atalho: o canvas não registra tecla; o item da paleta/ribbon (`icone: 'mover'`) leva `atalho: 'M'`. Ver `docs/canvas-cad-eventos.md`.
- Código: `cad-mover-gesto.ts` (gesto, modelado em `cad-bloco-gesto.ts`) e `OperacoesFeicoes.moverFeicoes`. Testes: `tests/mover-feicoes-canvas.test.ts` (uma, várias, camada bloqueada, desfazer em um passo, Esc, snap, Shift, bloco).

## 2.53.0 — 2026-12-10

> Revisão profunda de `<ui-campo-texto>` e `<ui-area-texto>`. Os dois agora compartilham uma base (`src/core/campo-texto-base.ts`), então cada correção vale para ambos.

### `<ui-campo-texto>` e `<ui-area-texto>`

- **Mudança de comportamento: `value` (propriedade) não reescreve mais o atributo `value`.** O atributo é o valor inicial e a propriedade é o valor atual, como num `<input>`. `form.reset()` volta ao atributo (inclusive se ele mudou depois da conexão), mesmo que o valor tenha sido atribuído por código. Antes, `el.value = 'x'` virava o novo "inicial" e o `reset` restaurava um valor velho. Novo `defaultValue`.
- **Validação de `number` não usa mais o atributo `value` defasado:** com `value="abc"` no HTML, digitar `5` deixava o campo inválido para sempre.
- **Sem `ElementInternals` o campo não lança:** `syncState` chamava `internals.setFormValue` sem proteção.
- **Atributos nativos repassados ao controle interno:** `autocomplete`, `inputmode`, `enterkeyhint`, `spellcheck`, `autocapitalize` e `name` (ajudam o preenchimento automático e o teclado do celular).
- **API como a do `<input>`/`<textarea>`:** `placeholder`, `readOnly`, `defaultValue`, `autocomplete`, `labels`, `select()`, `setSelectionRange`, `selectionStart`/`selectionEnd` (nunca lançam). `<ui-campo-texto>` ganha `type` gravável (antes, `el.type = 'email'` lançava `TypeError`), `valueAsNumber` e `pattern`.
- **Erro acessível:** o `⚠️` é decorativo (`aria-hidden`) e o erro é anunciado por uma região viva dedicada (`role="status"`), sempre presente. Antes o anúncio dependia de uma região que alternava `display: none`, que muitos leitores de tela ignoram. A ajuda deixou de ser `aria-live`.
- **Novo `mostrar-validacao`:** mostra a mensagem de validação nativa (`Preencha este campo.` etc.) depois que o usuário sai do campo ou que o envio do formulário falha. `mensagem-erro` continua tendo prioridade. Sem o atributo nada muda.
- **Evento `input` reemitido como `InputEvent`** (com `data` e `inputType`) quando o original é um.
- **CSS:** anel de foco e de erro com contraste (borda sólida de 1px + halo), suporte a `forced-colors` (alto contraste do Windows), sem `!important` em erro/foco/tamanho de fonte no celular, tamanho da fonte do campo via `--ui-campo-texto-fonte`.

### `<ui-campo-texto>`

- **Senha:** `type="password"` (sem o atributo `tipo`) agora tem o botão de mostrar/ocultar; `alternar-senha` em campo que não é senha deixou de criar um botão que não fazia nada; o `aria-label` do botão ("Exibir/Ocultar senha") acompanha o estado; sem ícone no slot, aparece um olho em SVG (os emojis 👁️/🙈 continuam funcionando); o alvo do botão tem no mínimo 24×24px; deixar de ser senha com o texto visível volta ao normal.
- **Preenchimento automático sem temporizador:** o `setTimeout(100ms)` do `connectedCallback` foi trocado por `animationstart` do `:autofill`, que dispara quando o navegador preenche o campo.
- **Rótulo flutuante:** o recorte do rótulo acompanha o fundo do campo focado (antes aparecia um degrau de cor).
- **`mensagem-erro` e `helper-text` com o mesmo texto** não recriam o DOM a cada tecla.

### Núcleo e ferramentas

- Novos `core/campo-texto-base.ts` (`CampoTextoBase`, `ATRIBUTOS_OBSERVADOS_CAMPO_BASE`) e `core/campo-feedback.ts` (`sincronizarFeedbackErro`, ainda reexportado por `campo-texto-estados`). `campo-texto-senha.ts` isola o ícone de senha.
- `custom-elements-manifest.config.mjs`: `observedAttributes` com spread de constante de outro módulo (`...OUTRA_CONSTANTE`) é resolvido, então os tipos React/Vue continuam completos.
- Testes: `ui-campo-texto.revisao.test.ts` e `ui-area-texto.revisao.test.ts` (cada um falhava antes da correção).

## 2.52.2 — 2026-12-10

> No app: `npm install @thibezer/ui-components-kit@2.52.2` (ou `npm run update:kit`).

### Desempenho: `definirCamadas` repetida e edição de 1 feição no canvas (patch)

- **`ui-camadas`:** `definirCamadas(camadas, feicoes)` com as mesmas camadas e as mesmas feições (ids, ordem e campos exibidos) sai cedo, sem copiar a lista nem renderizar: ~0,4–2 ms com 20 mil feições (antes ~20 ms). Se só as feições mudaram, usa a atualização por diferença (só as linhas alteradas). Camada mudada ou estado do painel mexido por dentro: caminho completo, como antes. Testes: `ui-camadas.regressao.test.ts`, `tests/feicoes-desempenho.test.ts`.
- **`gerencigeo-canvas`:** editar até 16 feições (`atualizarFeicao`, `aplicarLote`) repinta só a região delas no canvas (`CanvasFormas.repintarRegioes`), não a vista inteira (custo fixo de ~85–121 ms com 20 mil feições). Mudança grande, de estilo da camada ou de posição de ponto (cluster) segue repintando tudo. Testes: `tests/feicoes-canvas-renderer.test.ts`.

## 2.52.1 — 2026-12-10

> No app: `npm install @thibezer/ui-components-kit@2.52.1` (ou `npm run update:kit`).

### Usabilidade (`ui-camadas`)

- Fontes mínimas de 10px (antes 8,5–9,5px) e texto de camada vazia maior, que orienta: "Camada vazia — desenhe ou arraste feições".

### `ui-popover`/`ui-tooltip`: acessibilidade do popover rico (patch)

- Com `gatilho="clique"` e conteúdo no `slot="conteudo"`, o balão vira `role="dialog"` (com `aria-label` do atributo `texto` ou do texto do gatilho) em vez de `tooltip`, e o gatilho expõe `aria-expanded`. O texto dos campos do conteúdo deixa de ser copiado para o `aria-description` do gatilho (só o atributo `texto` descreve). O tooltip simples não muda. O `slotchange` ressincroniza o estado. Testes: `ui-tooltip.test.ts`.

## 2.52.0 — 2026-12-09

> No app: `npm install @thibezer/ui-components-kit@2.52.0` (ou `npm run update:kit`).

### `ui-modal`: atributo `nao-modal` (janela flutuante) (minor)

- **`nao-modal`:** o painel convive com a página: sem fundo escuro, sem `inert`, sem bloqueio de rolagem e sem trava de foco (`aria-modal="false"`). Esc fecha só com o foco dentro da janela. O cabeçalho arrasta o painel (o `!important` inline vence o `::part(painel)` do consumidor) e fechar devolve a posição original. Propriedade `naoModal`. Módulo `modal-arrastar.ts`. Testes: `ui-modal.nao-modal.test.ts`.

## 2.51.1 — 2026-12-09

> No app: `npm install @thibezer/ui-components-kit@2.51.1` (ou `npm run update:kit`).

### `ui-popover`/`ui-tooltip`: clicar no conteúdo rico não fecha mais o balão (patch)

- Com `gatilho="clique"`, qualquer clique dentro do host alternava o balão, inclusive nos campos e botões do `slot="conteudo"`: o popover fechava ao clicar num campo. Agora cliques dentro do conteúdo são do consumidor e não alternam; o gatilho, clicar fora e Esc seguem iguais. Teste: `ui-tooltip.test.ts`.

## 2.51.0 — 2026-12-09

> No app: `npm install @thibezer/ui-components-kit@2.51.0` (ou `npm run update:kit`).

### `solicitarTexto`: o `window.prompt()` acessível (minor)

- **`solicitarTexto(opcoes): Promise<string | null>`** (`ui-modal`, ao lado de `confirmarAcao`) e `OpcoesSolicitarTexto`: modal com `ui-campo-texto` rotulado, foco no campo com o texto inicial selecionado, Enter confirma, Esc/fundo/✕ cancelam (`null`), `validar` ao digitar e ao confirmar com erro em `role="alert"` + `aria-invalid`, `permitirVazio`, `maxLength`. Sem `document` resolve `null`; nunca rejeita. Guia: `docs/formularios-seguros.md`. Testes: `modal-solicitar-texto.test.ts`, `tests/solicitar-texto-ssr.test.ts`.
- **Correção em `ui-botao`:** remover o atributo `disabled` agora reabilita o botão (o callback de formulário disparado pelo próprio atributo deixava `_formDisabled` preso). Teste: `ui-botao.regressao.test.ts`.

### `ui-select`: `<optgroup>` e valor inicial como o `<select>` nativo (minor)

- **`<optgroup label>`:** cabeçalho não selecionável por grupo (`role="group"`, `::part(grupo)`/`grupo-rotulo`), ordem preservada, teclado pula cabeçalhos, `optgroup[disabled]`/`option[disabled]` desabilitam itens. `ItemLista` ganhou `grupo`, `grupoId`, `desabilitado`. Sem optgroup, a saída é a mesma de antes.
- **Valor inicial:** sem `selected`, `value` e `texto-padrao`/`placeholder`, vale a 1ª opção habilitada (sem disparar `input`/`change`); `form.reset()` volta a ela. Com `texto-padrao` o valor segue `''`. Atenção: `ui-select obrigatorio` sem `texto-padrao` agora nasce válido.
- Guia: `docs/ui-select.md`. Testes: `ui-lista-flutuante.optgroup.test.ts`.

## 2.50.0 — 2026-12-09

> No app: `npm install @thibezer/ui-components-kit@2.50.0` (ou `npm run update:kit`). Nada muda para quem não usar `data-densidade` nem `definirTemaMedidas`.

### Tema de medidas (densidade, altura e raio em um só ponto)

- **`definirTemaMedidas({ densidade, altura, raio }, alvo?)`**, `lerTemaMedidas`, `limparTemaMedidas`, `normalizarDensidade` (L1, `core/tema-medidas.ts`) e o evento `ui-tema-medidas`. Presets CSS `data-densidade="compacta|padrao|confortavel"` ajustam alturas sm/md/lg e a escala de espaço, sem JS. `ui-texto-editavel` passou a seguir `--ui-altura-sm/lg`. `ui-tabela` (respiro das células) e `ui-ribbon` (botões pequenos, abas auxiliares e split: `sm - 2px`, 24px no padrão) também seguem `data-densidade`; o ribbon aceita `--ui-ferr-altura-pequena`. Guia: `docs/tema-medidas.md`.

## 2.49.0 — 2026-12-09

> No app: `npm install @thibezer/ui-components-kit@2.49.0` (ou `npm run update:kit`).

### Blocos: lote D (editor visual `<ui-editor-bloco>`)

- **`<ui-editor-bloco>`** (`@thibezer/ui-components-kit/editor-bloco`, sem Leaflet): edita o MESMO JSON de definição do motor. Estrutura (Geral, Parâmetros, Elementos, Ações), formulário por tipo, prévia ao vivo em SVG com valores de teste dos parâmetros, painel de erros da validação, desfazer/refazer (digitar no mesmo campo vira um passo) e aba JSON.
- API: propriedade/atributo `definicao`, `somente-leitura`, `validar()`, `definicaoValida`, `adicionar`, `remover`, `mover`, `duplicar`, `renomear` (corrige as referências nas ações), `definirCampo`, `desfazer`, `refazer`, `salvar`, `aplicarJson`. Eventos: `ui-bloco-alterado`, `ui-bloco-salvar` (só com definição válida), `ui-bloco-json-invalido`. Partes: `editor`, `barra`, `lista`, `formulario`, `previa`, `teste`, `erros`, `json`.
- Módulos puros exportados: `ModeloEditorBloco`, `gerarPrevia`, `camposDe`/`converterCampo`. Tudo entra por `textContent`/`createElementNS` (nada da definição vira marcação).
- Testes: `ui-editor-bloco.test.ts`, `ui-editor-bloco.regressao.test.ts`, `editor-bloco-modelo.test.ts` e SSR. No app: `npm run update:kit` depois da publicação.

### Blocos: lote A (definir da seleção, redefinir, Parameter Sets, Fix)

- **`definirBlocoDeSelecao(feicoes, { nome, pontoBase, originais })`:** o BLOCK do CAD. Gera a definição JSON (um elemento por feição, em metros relativos ao ponto base) e, conforme `originais`, mantém (`manter`), troca por uma instância (`converter`) ou apaga (`apagar`) as feições originais, devolvendo o patch (`remover`, `inserir`). Feições que já são de bloco são ignoradas.
- **`redefinirBloco(registro, definicao, { instancias, migrar })`:** substitui a definição registrada (`versao` maior; sem `versao`, a anterior + 1) e regera as instâncias, migrando os valores gravados (parâmetro removido some, novo ganha o padrão, `migrar` renomeia/converte). Definição inválida não altera o registro; instância que falha é reportada e fica como estava.
- **Parameter Sets:** `conjuntoDeParametros` e `aplicarConjuntos` criam parâmetro + ação de uma vez (`linear-mover`, `linear-escalar`, `rotacao`, `inverter`, `matriz-retangular`), sem motor novo; o resultado passa por `validarDefinicao`.
- **Fix:** `fixo: true` no elemento faz `mover`, `escalar`, `girar` e `inverter` o ignorarem (a instância ainda o posiciona).
- Testes: `tests/blocos-lote-a.test.ts`. No app: `npm run update:kit` depois da publicação.

### Blocos: lote B (gesto de mouse)

- **Inserir pelo mouse:** `inserirBlocoPorMouse(nome, { camadaId, repetir? })`. Guia de ponto: um clique; linha e polígono: um clique por vértice, duplo clique ou Enter conclui, botão direito desfaz o último vértice. Esc ou botão direito (sem vértices) cancela.
- **Mover, girar e escalar a instância:** `moverBlocoPorMouse`, `girarBlocoPorMouse`, `escalarBlocoPorMouse` (sem `grupoId`, usam o bloco selecionado). Clique de referência, prévia ao vivo (mestre e membros) e clique de confirmação; Shift trava o giro em 15°. Girar e escalar só valem para guia de ponto (`sem-transformacao`). A gravação é uma transação (`cad-bloco-regerado`, com patch inverso).
- **Eventos:** `cad-bloco-gesto-iniciado` e `cad-bloco-gesto-encerrado` (`motivo`: `concluido`, `cancelado`, `substituido`, `desconectado`, `erro`). Com o gesto ativo, o clique em feição não seleciona; ferramenta de desenho ou edição de vértices em andamento recusam (`ocupado`) e ativar uma ferramenta cancela o gesto.
- **Comandos (`cad:comando`):** `inserirBlocoPorMouse`, `moverBlocoPorMouse`, `girarBlocoPorMouse`, `escalarBlocoPorMouse`, `cancelarGestoBloco`. API: `cancelarGestoBloco()`, `gestoBlocoAtivo`.
- **L2:** `efeitoDoGesto`, `deslocamentoDoGesto`, `anguloDoGesto`, `fatorDoGesto`, `origemDaGuia` (`./blocos`), a conta pura do gesto. Testes: `tests/blocos-gesto.test.ts`, `tests/blocos-gesto-canvas.test.ts`.

### Blocos: lote C (unidade, Point/Polar/XY, Stretch)

- **Unidade do bloco:** `unidade: 'm' | 'cm' | 'mm' | 'km' | 'ft' | 'in'`. A definição inteira (coordenadas, distâncias, fórmulas, `@comprimento`/`@area`) fica na unidade escolhida; só os membros gerados saem em metros. `definirBlocoDeSelecao` aceita `unidade` e converte.
- **Parâmetros Point, XY e Polar:** `{ tipo: 'xy' | 'ponto', padrao: [x, y] }` vira `<id>_x` e `<id>_y`; `{ tipo: 'polar', padrao: { distancia, angulo } }` vira `<id>_dist` e `<id>_ang`. São escalares comuns (tabela, fórmulas, inspetor e assinatura funcionam sem mudança) mais um **ponto de controle** em `definicao.controles`. `controlesDoBloco` dá a posição do grip no mapa (acompanha rotação, escala e unidade) e `valoresDoControle` traduz o arraste em valores. No canvas: `controlesDoBloco(grupoId)` e `moverControleBloco(grupoId, controleId, coordenada)` (uma transação, `cad-bloco-regerado`, também por `cad:comando`). O desenho visual do grip fica com o app.
- **Stretch e Polar Stretch:** ações `esticar` (`janela`, `dx`, `dy`) e `esticar-polar` (`janela`, `base`, `distancia`, `angulo`) movem só os vértices dentro da janela, no referencial do bloco (valem com a instância girada/escalada). Elemento `fixo` é ignorado.
- Testes: `tests/blocos-lote-c.test.ts` e o bloco "controles" de `tests/blocos-gesto-canvas.test.ts`.

## 2.48.0 — 2026-12-09

> No app: `npm install @thibezer/ui-components-kit@2.48.0` (ou `npm run update:kit`). Nada muda para quem não passar `hud`/`definirHuds`/`definirVisuais`.

### HUDs opcionais e substituíveis (edição de vértices, desenho e offset)

- **`hud: 'padrao' | 'nenhum' | (controle) => HTMLElement`** em `DependenciasEditor`, `DependenciasDesenho` e `DependenciasOffset`; no `<ui-canvas-cad>`: `definirHuds({ edicao, desenho, offset })` e `obterHuds()`. Omitido = a barra de sempre (nada muda para quem não passa nada). Função que lança cai na barra padrão; elemento próprio é acoplado ao mapa e removido ao encerrar.
- **Estado para UI externa:** `aoEstado` / getter `estado` (`EstadoEditorVertices`: nós, medida, área, extensão, raio, snap, nó selecionado, `detalheNo`, `podeDesfazer`/`podeRefazer`; `EstadoDesenho`; `EstadoOffset`) e `aoAviso`; o canvas os emite como `cad-edicao-estado`, `cad-desenho-estado`, `cad-offset-estado` e `cad-*-aviso`. `avisar` virou público; novo `editor.detalheDoNoSelecionado`.
- **Visuais do canvas opcionais (`definirVisuais`):** alças da edição de vértices (`alcasEdicao`), rótulo do offset (`rotuloOffset`), alça de escala (`alcaEscala`), cursores remotos (`cursoresRemotos`) e caixa de seleção (`caixaSelecao`), cada um `'padrao' | 'nenhum' | (info) => HTMLElement` (`null`/erro = padrão do item). Com `'nenhum'` o app lê o estado: `estado.vertices`/`alcasBezier` (edição), `estado.rotulo` (offset), `escalaveis` + `escalarPara()` (escala), `cad-cursor-remoto` + `listarCursoresRemotos()`, `cad-caixa-selecao`. L2: `feature_visuais.ts` (`OpcaoVisual`, `resolverVisual`).
- **L2:** `OpcaoHud`, `acoplarHud`, `chamarSeguro` em `feature_hud.ts`. Testes: `tests/feicoes-hud-opcional.test.ts`. Guia: `docs/guia-migracao-mapengine.md` (Barra própria).

## 2.47.0 — 2026-12-09

> No app: `npm install @thibezer/ui-components-kit@2.47.0` (ou `npm run update:kit`) e passar `painel.tiposBloco = [...nomes das definições registradas]`. Inclui tudo o que estava anotado como 2.46.0 abaixo (essa versão não chegou a ser publicada).

### `<ui-camadas>`: cada bloco paramétrico é UMA linha

- **`tiposBloco`:** com os tipos de bloco registrados, o mestre e os membros da mesma camada viram uma linha de bloco (nome do mestre, ícone da geometria, nº de membros), recolhida; chevron, `→`/`←` e `aria-expanded` expandem os membros (somente leitura, selo "derivado"). Sem `tiposBloco` o painel não muda; tipo não registrado, grupo sem mestre e legado continuam linhas normais.
- **Ações valem para o grupo:** olho (`ui-bloco-visibilidade`) e cadeado (`ui-bloco-bloqueio`) com um evento e `feicoesIds`; seleção por clique/Ctrl/Shift seleciona e desmarca o bloco todo (e `selecionarFeicoes(ids)` do canvas marca a linha); enquadrar leva `feicoesIds`; arrastar o mestre move o bloco inteiro, membros não arrastam sozinhos. Novo `ui-bloco-expandido` e `alternarBloco(grupoId)`.
- **Contagem:** chip da camada e rodapé contam blocos (título "1 bloco · 8 feições"). Membro em outra camada continua na camada dele, marcado como derivado.
- **Lista virtual:** bloco recolhido = 1 linha; expandido = 1 + membros, ambos virtuais. Com blocos na tela as mutações de feição redesenham a árvore.
- **L2:** `agruparPorBlocos` (`./blocos`), mapeador puro camada → itens (feição ou bloco com membros). Testes: `tests/blocos-arvore.test.ts`, `ui-camadas.blocos.test.ts`, `camadas-blocos.test.ts`, SSR.

## 2.46.0 — 2026-12-09 (não publicada; saiu junto com a 2.47.0)

### Blocos: o que faltava para o app montar blocos de domínio (nada de domínio no kit)

- **Parâmetro `texto`** e **`{marcadores}`** em `nome`, nas `propriedades` (aninhadas) e no `texto` de elementos `Text`: `{id}`, `{id:2}`, `{chave}`, `{@area:1}`. Nome da rua, código da quadra, prefixo do lote, detalhe da placa. O texto é saneado (sem controle, com limite) e nunca vira HTML.
- **Ação `corredor`:** polígono a partir de uma linha (faixa com `largura`, `deslocamento` lateral, quinas em mitra com `limiteMitra`). Uma ação por faixa (pista, calçadas).
- **Elemento `auxiliar: true`:** serve de fonte às ações e não vira membro.
- **Variáveis da guia e condição nas fórmulas:** `@area`, `@perimetro`, `@frente`, `@profundidade`, `@comprimento`, `@vertices` e `se(cond; a; b)` com `<`, `<=`, `>`, `>=`, `==`, `!=`, `&&`, `||`. `visibilidade` e `consulta` entram nas contas pela posição escolhida. Usar uma variável que a guia não tem, ou um `{marcador}` desconhecido, é erro de definição.
- **Assinatura do bloco:** os parâmetros calculados por fórmula deixaram de entrar nela (derivam do resto). Blocos já gravados com fórmula são regerados uma vez, sem perder edições do usuário.
- Novas exportações em `./blocos`: `faixaDeLinha`, `variaveisDaGuia`, `VARIAVEIS_DA_GUIA`, `interpolarTexto`, `marcadoresDoTexto`. O inspetor devolve `tipo: 'texto'` para o parâmetro de texto.

## 2.45.0 — 2026-12-09

> No app: `npm install @thibezer/ui-components-kit@2.45.0` (ou `npm run update:kit`).

### Blocos paramétricos (novo entrypoint `@thibezer/ui-components-kit/blocos` e `<ui-canvas-cad>`)

O kit passa a ter as **ferramentas de autoria de blocos**, como o editor de blocos do CAD (definição, parâmetros, ações, inserção, regeração, explodir). **Não traz nenhum bloco pronto**: o app descreve o bloco numa definição JSON. Guia: [docs/blocos-compostos.md](docs/blocos-compostos.md).

- **Definição declarativa (JSON):** guia de ponto, linha ou polígono; parâmetros `linear` (com `formula`), `rotacao`, `inverter`, `visibilidade` e `consulta` (tabela de variantes); ações `mover`, `escalar`, `girar`, `inverter`, `matriz` (retangular ou ao longo da guia), `deslocar-paralelo` e `dividir`. Validação estrita (`validarDefinicao`, `RegistroBlocos`), nunca lança.
- **Núcleo puro (L2, sem DOM):** `avaliarBloco`, `inserirBloco`, `regerarBloco`, `reconciliar` (casa membros por chave estável e faz merge de 3 vias: o que o usuário editou à mão é mantido, o que ele não mexeu acompanha o gerador), grupos (`indexarGrupos`, seleção, exclusão em cascata, bloqueio, explodir) e mapeador do inspetor (`itensDoInspetor`, `parametrosDoInspetor`). Limites: 5000 membros e 2000 ms por bloco (configuráveis).
- **`<ui-canvas-cad>`:** `registrarBloco`, `inserirBloco`, `editarBloco`, `regerarBloco`, `explodirBloco`, `moverBloco`, `girarBloco`, `escalarBloco`, `duplicarBloco`, `obterBloco`, `blocoDaFeicao`, `desfazerBloco`, `previsualizarBloco`. Cada operação é **uma gravação** (várias camadas, um só `aposDados`) e **um evento** (`cad-bloco-inserido`, `cad-bloco-regerado`, `cad-bloco-explodido`, `cad-bloco-removido`, `cad-bloco-erro`, `cad-bloco-desfeito`) com um patch inverso.
- **Comportamento no canvas:** selecionar qualquer feição do bloco seleciona o bloco inteiro; excluir o mestre leva os membros; excluir só um membro é recusado (configurável); editar o mestre (vértices, `atualizarFeicao`) regera os membros; bloquear o mestre bloqueia os membros; a geometria do membro não se edita à mão (`cad-edicao-recusada` com `motivo: 'membro-de-bloco'`).
- **Prévia ao arrastar:** os membros acompanham o vértice do mestre sem gravar (`IRenderizadorFeicoes.previsualizarLote`, nos dois renderizadores).
- **Comandos pelo `ui-bus`:** canal `cad:comando` com lista fechada (`COMANDOS_CAD`); o resto sai em `cad-comando-recusado`.
- **Cópias não herdam o grupo:** `clonarFeicao` (duplicar, offset, dividir, juntar) e o buffer removem as marcas `grupo_*` e `nome_auto`; duplicar o mestre duplica o bloco inteiro.
- **Dados antigos:** `grupo_id`, `grupo_tipo`, `grupo_papel`, `grupo_params` (objeto ou texto JSON), `nome_auto` e `grupo_geo` continuam sendo lidos; a primeira regeração grava o formato novo (`grupo_chave`, `grupo_versao`, `grupo_sig`, `grupo_gerado`, `grupo_xf`).
- **Só é bloco o que tem definição registrada:** feições com `grupo_*` de um tipo não registrado seguem como feições comuns (nada muda para o legado que o app gerencia sozinho).
- **Para o app:** atualizar a versão do kit e registrar as definições ao iniciar. A alça de escala se liga a um parâmetro ouvindo `cad-feicao-escalada` e chamando `editarBloco`.

## 2.44.0 — 2026-12-08

> No app: `npm install @thibezer/ui-components-kit@2.44.0`.

### Canvas CAD (`<ui-canvas-cad>`): alça de escala

- **`estilo.alcaEscala = { centro, raioM, minM?, maxM? }`:** com a feição selecionada, aparece um quadradinho na borda (a `raioM` metros do `centro`). Arrastar mostra um círculo de prévia e, ao soltar, o componente dispara `cad-feicao-escalada` `{ camadaId, id, centro, raioM }` (valor limitado a `minM`/`maxM`). O kit não altera a geometria: o consumidor refaz a feição no tamanho novo. Feições bloqueadas, ocultas ou excluídas não mostram a alça; seleção com mais de 12 alças não mostra nenhuma.

## 2.43.0 — 2026-12-08

> No app: `npm install @thibezer/ui-components-kit@2.43.0`.

### Canvas CAD (`<ui-canvas-cad>`): ícones de vegetação para feições de ponto

- **7 novos símbolos** em `estilo.icone`: `tree_round` (árvore de copa redonda), `tree_conifer`, `palm`, `shrub`, `flower`, `grass` e `hedge` (cerca-viva), além do `tree` já existente. Usam cor, tamanho e rotação da feição.

## 2.42.1 — 2026-12-07

> No app: `npm install @thibezer/ui-components-kit@2.42.1`.

### Painel de Camadas (`<ui-camadas>`): ações em lote e atalhos de teclado

- **Arraste em lote de camadas e feições:** arrastar uma camada ou feição que faz parte da seleção múltipla agora move/reordena todos os itens selecionados juntos, mantendo a ordem relativa (respeitando grupos/descendentes e bloqueios).
- **Atalhos `Esc` e `Delete`:** `Esc` passa a limpar seleções de camadas e feições mesmo quando o foco estiver fora do painel (com guarda para campos de texto e `defaultPrevented`), limpando ambas em um único toque; `Delete` em linha de camada selecionada aciona a confirmação de exclusão no rodapé.
- **Visibilidade e bloqueio em lote:** clicar no olho ou cadeado de uma camada pertencente à seleção múltipla aplica o estado a todas as camadas selecionadas.

## 2.42.0 — 2026-12-07

> No app: `npm install @thibezer/ui-components-kit@2.42.0`.

### Painel de Camadas (`<ui-camadas>`): seleção múltipla e novo drawer de propriedades

- **Seleção múltipla de camadas:** suporte a `Ctrl+Click` e `Shift+Click` com emissão de `ui-camadas-selecionadas`, além de exclusão em lote pelo rodapé com confirmação em 2 passos.
- **Drawer de Propriedades redesenhado:**
  - Barra compacta de **Cor e Opacidade** com swatch de cor, trilha quadriculada e campo numérico digitável em porcentagem (`0–100%`).
  - Seção **Traçado** com prévia SVG fiel (sólido, tracejado, pontilhado, traço-ponto), slider de espessura (`0.5–8px`), campo numérico digitável em `px` ao lado do slider e seletor de estilo via `ui-lista-flutuante`.
  - Rodapé compacto com contagem de feições/subcamadas, botão `+ Subcamada` e botão `Excluir` com confirmação em 2 passos.
  - Fechamento automático ao clicar em outro grupo e ajustes de alinhamento visual e tipográfico nos controles compactos.

### Canvas CAD (`<ui-canvas-cad>`): novos modos de snap

- **Snaps avançados:** suporte a snap de interseção, círculo, perpendicular e tangente com referência, ícone específico por tipo de snap e filtros individuais configuráveis.

## 2.41.0 — 2026-12-06

> No app: `npm install @thibezer/ui-components-kit@2.41.0`.

### Prancha: edição e propriedades completas de Texto + elementos técnicos

- **Texto completo (`<ui-canvas-prancha>`):**
  - Duplo clique em elementos de texto na ferramenta `selecao` abre editor inline (`<textarea>`) posicionado sobre o texto, com evento cancelável `prancha-texto-edicao-solicitada`, confirmação com `Enter` (sem `Shift`) ou `blur` gravando no histórico Undo/Redo e cancelamento com `Escape`.
  - Categoria **Texto** no painel de propriedades expondo `texto.conteudo`, `texto.fonte`, `texto.tamanho`, `texto.alinhamento` e `texto.largura`.
  - Quebra automática de linha (`largura`) unificada entre cálculo de caixa/seleção (`quebrarLinhasTexto`), pintura 2D e suporte a `strokeText` quando há traço no texto.
- **Novos elementos técnicos (`src/gerencigeo-canvas/prancha`):**
  - Adicionados os tipos `imagem`, `viewport`, `norte`, `escala` e `tabela` com construtores (`criarImagem`, `criarViewport`, `criarNorte`, `criarEscala`, `criarTabela`), validação/sanitização SSR-safe (bloqueando `javascript:`/`data:text/html`), pintura em Canvas 2D (com placeholder gracioso) e exportação SVG.
- **Painel e performance da prancha:**
  - `min` de largura/altura alinhado para `0.01` no painel de propriedades; rotação pelo painel respeita `pivoNaFolha`; chave de cache de quadro em `prancha-render.ts` sem `JSON.stringify`; linhas degeneradas de comprimento zero rejeitadas na criação/validação.

### Mapa: curvas Bézier nativas no Canvas 2D e otimizações

- **Curvas Bézier no `PintorCanvas2D`:** `MotorFormas` projeta segmentos cúbicos para pixels de mundo e `PintorCanvas2D` pinta curvas abertas e fechadas via `bezierCurveTo`, eliminando o fallback DOM legado (`L.Polyline`) e evitando repintar a base ao arrastar alças (`previsualizar`).
- **Otimizações e correções:**
  - `ControleDesenho` agrupa atualizações de prévia no `mousemove` via `requestAnimationFrame`.
  - `PonteiroFeicoes.limpar()` cancela `rAF` e `setTimeout` pendentes.
  - `SelecaoPorRegiao.selecionarNaCaixa` aplica pré-filtro AABB antes de projetar vértices.
  - `feature_formas.ts` barra coordenadas `NaN`/`Infinity`; `feicaoNoPonto` verifica também bordas de furos internos em polígonos.

### Correções da revisão adversarial do canvas

- **Segurança:** o painel de camadas do `<ui-canvas-cad>` escapa `nome` e `id` da camada (antes entravam como HTML).
- Id de camada com aspas ou sinais não derruba mais o painel (a busca do item não usa mais seletor CSS).
- `juntarPoligonos` normaliza o sentido dos anéis: com sentidos opostos a área do resultado dava ~0.
- `definirFeicoes` lista em `recusadas` os ids repetidos no mesmo envio (`"id (duplicado)"`); o último continua valendo.

## 2.39.1 — 2026-12-05

> No app: `npm install @thibezer/ui-components-kit@2.39.1`.

### Offset de curvas: bem menos nós

- A tolerância da subdivisão passou de 1% para 5% da distância do offset (diferença invisível na tela). Numa curva suave de 8 nós com recuo pequeno, o offset sai com 8 a 10 nós em vez de 14 ou mais; arcos de círculo continuam com o mesmo número de nós.

## 2.40.0 — 2026-12-05

> No app: `npm install @thibezer/ui-components-kit@2.40.0`.

### Círculo: 4 alças na edição

- Além do centro, o círculo ganha 4 alças na borda (leste, norte, oeste, sul). Qualquer uma define o raio e fica onde foi solta; as outras 3 a acompanham a 90°. Mover o centro leva as 4. `vertices()` do editor passa a devolver 5 pontos para o círculo.

### Valores digitados na criação de formas

- **Dynamic input (CAD):** depois do 1º ponto, linha/polígono/caneta aceitam `comprimento` e `angulo`; retângulo, `largura` e `altura`; círculo, `raio`; polígono regular e estrela, `raio` e `angulo`; elipse, `raioX` e `raioY`. O digitado trava; o resto segue o mouse; clique ou Enter coloca o ponto.
- **1º ponto digitado:** antes de qualquer clique, os campos são `x` e `y` (coordenada); `ponto` e `texto` concluem direto na coordenada digitada.
- **O app decide a interface:** evento cancelável `cad-entrada-valores-solicitada` (com `definir`/`confirmar`/`cancelar`) para abrir modal ou caixa junto do cursor, e `cad-entrada-valores` (com `posicaoPx`) a cada mudança. Sem `preventDefault()`, o HUD mostra campos padrão.
- **API:** `camposEntradaDesenho()`, `definirValoresDesenho()`, `confirmarValoresDesenho()`, `cancelarValoresDesenho()`; núcleo puro em `feature_entrada_valores.ts` e `SessaoDesenho.definirValores/confirmarValores`. Ver `docs/canvas-cad-eventos.md`.

## 2.39.0 — 2026-12-05

> No app: `npm install @thibezer/ui-components-kit@2.39.0`.

### Offset de círculo

- **`offsetParalelo` aceita `Circle`:** devolve um círculo concêntrico (`esquerda` = raio menor, `direita` = maior, como no polígono). Se o raio zera, devolve `null`.
- **Ferramenta de offset (`ui-canvas-cad`):** o círculo agora pode ser escolhido; lado e distância vêm da distância do cursor à circunferência, e a prévia/modo "através" funcionam.
- No app, a feição criada pelo evento `cad-feicao-offset` traz `geometria.raioMetros` novo (e, em linha/polígono de Bézier, `geometria.curva`: guarde-a, senão o offset vira polilinha).

## 2.38.1 — 2026-12-05

> No app: `npm install @thibezer/ui-components-kit@2.38.1`. A 2.38.0 não chegou ao npm: esta versão traz tudo dela (prévia do offset) mais as correções abaixo.

### `<ui-ribbon>`: correções

- **`atualizarItem` que troca o `id` do item** volta a redesenhar o painel com o id novo. Desde a medida por quadro (2.29.0), a aba do item era procurada depois de aplicar o parcial, pelo id antigo, e o painel ficava com o botão velho. Já estava no código publicado desde a 2.35.0; esta linha só registra a correção.
- **Fontes carregadas depois da medida:** quando as fontes da página terminam de carregar (`document.fonts`, evento `loadingdone`), as larguras guardadas de todas as abas são descartadas e a aba ativa é medida de novo no próximo quadro. Antes, uma aba medida com a fonte de reserva podia ficar com o degradê errado até a janela mudar de tamanho. O ouvinte sai no `disconnectedCallback`.

## 2.38.0 — 2026-12-05

> No app: `npm install @thibezer/ui-components-kit@2.38.0`.

### Offset: prévia mais visível e já ao escolher o objeto

- **Prévia (fantasma) em laranja**, traço de 3 px tracejado com contorno branco translúcido por baixo: não se confunde com o objeto escolhido (ciano) e lê bem sobre mapa claro, escuro e satélite.
- **Aparece assim que o objeto é escolhido**, sem mover o mouse (modo Distância: distância digitada, lado direito); ao mover, passa para o lado do cursor.

## 2.37.0 — 2026-12-05

> No app: `npm install @thibezer/ui-components-kit@2.37.0`.

### Editor de nós: visual estilo Illustrator/Affinity e curva que não some ao arrastar a alça

- **Nós e alças redesenhados** no editor de vértices: um só azul de acento; nó = quadrado branco de 8 px com halo (cheio quando selecionado); alça de Bézier = bolinha azul com anel branco e haste fina contínua; alças latentes menores e translúcidas; fantasma de ponto médio = bolinha branca pequena. A área de clique segue confortável (14–16 px).
- **Correção:** ao puxar uma alça de Bézier a linha desaparecia durante o arrasto (a base pulava a feição em prévia e a sobreposição pulava curvas). Agora a prévia de curva segue na camada própria e é atualizada a cada movimento.

## 2.36.0 — 2026-12-05

> No app: `npm install @thibezer/ui-components-kit@2.36.0`.

### Offset: curvas de Bézier, modo Múltiplo e distância digitada

- **Offset de curvas continua curva:** linha ou polígono com `curva` agora gera `curva` (nós com alças) em vez de uma polilinha. Cada segmento é deslocado por Hermite e subdividido até ficar à distância pedida; nós suaves continuam suaves, cantos têm junta em esquadria (limitada a 2,5×) ou chanfro, e cantos internos são aparados na interseção. Se o recuo consome a curva, devolve `null`. Parte pura em `feature_offset_curva.ts` (`offsetCurva`), usada por `offsetParalelo`.
- **Modo Múltiplo** (botão no HUD, `definirMultiplo`/`modoMultiplo`): o offset criado vira o objeto escolhido e cada clique gera o próximo, sem escolher de novo.
- **Digitar a distância:** com o objeto escolhido, digitar um número foca o campo e passa para o modo Distância; **Enter** cria o offset do lado em que o cursor está. Esc no campo só sai dele.

## 2.35.0 — 2026-12-05

> No app: `npm install @thibezer/ui-components-kit@2.35.0`.

### Offset: evento `cad-feicao-offset`

- **Novo evento `cad-feicao-offset`** `{ origem, criada, lado, metros, origemApagada }`, emitido por `offsetFeicao` (e portanto pela ferramenta `offset`) depois de `cad-feicao-criada`. Serve, como `cad-feicao-dividida`, para o consumidor saber **de qual feição** veio o offset e herdar estilo e nome dela.

## 2.34.0 — 2026-12-04

> No app: `npm install @thibezer/ui-components-kit@2.34.0`.

### Ferramenta Offset interativa (estilo CAD)

- **Nova ferramenta `offset`** (`definirFerramenta('offset')`, também na barra com `ferramentas="todas"`): escolha o objeto (linha ou polígono de um anel, desbloqueado), mova o cursor e um **fantasma tracejado** mostra o offset do lado do cursor, com a distância no rótulo; um clique cria a feição. Depois volta a pedir o próximo objeto (como o OFFSET do CAD), até **Esc**, **Enter**, botão direito ou **Sair**. Com **uma feição selecionada** ao ligar, ela já vem escolhida.
- **Dois modos no HUD:** **Distância** (a digitada; o cursor só escolhe o lado) e **Através** (o offset passa pelo ponto clicado). Opção **Apagar origem** (a original só sai depois de a nova existir). Esc solta o objeto; Esc de novo sai.
- **Partes puras:** `aceitaOffset`, `ladoEDistancia`, `previaOffset` (`feature_offset.ts`) e `ControleOffset` (`feature_offset_controle.ts`). `offsetFeicao` ganhou `apagarOrigem` e recusa feição ou camada bloqueada.
- **Visual** no padrão das barras flutuantes (`--cad-hud-*`), com campo de distância e alternadores acessíveis (`aria-pressed`).

## 2.33.1 — 2026-12-04

> No app: `npm install @thibezer/ui-components-kit@2.33.1`.

### Editor de vértices: painel do nó mais organizado

- **Grupos com divisores** (Nó, Lat/Lon, alças, segmento, arco/raio) e botões segmentados para tipo de nó, Reto/Curvo e Arco.
- **Unidades (`m`, `°`) dentro dos campos** e campos mais estreitos; divisores também na barra superior.

## 2.33.0 — 2026-12-04

> No app: `npm install @thibezer/ui-components-kit@2.33.0`.

### Edição de curvas

- **Suavizar nó por trecho:** `alternarSuavidade` (duplo clique, Suavizar) passa a dar a cada alça um terço do trecho que ela serve, na direção anterior→seguinte (antes: um sexto da corda, igual nos dois lados). Vértices irregulares não geram alça gigante. Golden de caracterização regenerado.
- **Excluir nó mantém a forma:** em nó com alças, Delete/botão direito junta os dois segmentos em um e reescalona as alças dos vizinhos (`removerNoPreservandoForma`, `feature_edicao_nos.ts`); inserir e excluir devolve o traçado original. Nó de canto e ponta de linha seguem a exclusão comum.
- **`suavizarTodosNos` / `endireitarTodosNos`** e botões **Suavizar** e **Retas** no HUD do editor (`EditorVertices.suavizarTudo()` / `endireitarTudo()`), num gesto só no histórico.

## 2.32.1 — 2026-12-04

> No app: `npm install @thibezer/ui-components-kit@2.32.1`.

### Offset paralelo sem Leaflet

- **`offsetParalelo` e `LadoOffset` também saem de `@thibezer/ui-components-kit/prancha/nucleo`**, o entry puro (sem Leaflet nem DOM), para uso em serviços e testes Node.

## 2.32.0 — 2026-12-04

> No app: `npm install @thibezer/ui-components-kit@2.32.0`.

### Offset paralelo (estilo OFFSET do CAD)

- **`offsetParalelo(geometria, distancia, lado, espaco?)`** (`feature_algoritmos.ts`, exportado por `./canvas`): linha → linha paralela à esquerda/direita do sentido do traçado; polígono sem furos → anel deslocado (`esquerda` = para dentro, `direita` = para fora, em qualquer sentido do anel). Cada vértice é a interseção dos segmentos deslocados vizinhos, com fallback para o ponto médio em cantos quase paralelos (< 1°) ou agudos. Vértices repetidos e o fecho repetido do anel são descartados; recuo que consome o polígono, coordenada não finita, distância <= 0, ponto, círculo, texto, multilinha e polígono com furos devolvem `null`.
- **`<ui-canvas-cad>.offsetFeicao(camadaId, id, metros, lado, { camadaDestino?, id? })`**: cria a feição paralela (mantém estilo e propriedades) e emite `cad-feicao-criada`. Lógica trazida do GerenciGeo.

## 2.31.4 — 2026-12-04

> No app: `npm install @thibezer/ui-components-kit@2.31.4`.

### Editor de vértices: HUD no padrão das barras flutuantes

- **Barra "Editando" e painel do nó:** superfície escura com borda fina e raio de 6 px, botões fantasmas de 24 px (sem borda até o hover), "Concluir" e tipo de nó ativo na cor de destaque, rótulos e medidas em cinza suave.
- **Cores por custom property** (`--cad-hud-superficie`, `--cad-hud-borda`, `--cad-hud-texto`, `--cad-hud-suave`, `--cad-hud-destaque`, `--cad-hud-campo`), com padrões neutros. Tokens e helpers em `feature_hud.ts`.

## 2.31.3 — 2026-12-04

> No app: `npm install @thibezer/ui-components-kit@2.31.3`.

### Usabilidade

- **`<ui-toast>` em telas estreitas (≤ 640px):** posições `bottom-*` sobem para o topo, para não cobrir o botão principal de modais em formato bottom-sheet.
- **`<ui-camadas>`:** olho, cadeado e micro-botões ganham área de clique de ~24px (WCAG 2.5.8) sem mudar o visual denso.

## 2.31.2 — 2026-12-03

> No app: `npm install @thibezer/ui-components-kit@2.31.2`. Inclui a 2.31.1, que ficou só no GitHub (a publicação parou no teste abaixo).

### Testes

- **Orçamento de tempo do `emLote` do `<ui-camadas>` com folga para a suíte em paralelo:** a meta de produto continua 30 ms (isolado: ~1–17 ms), mas com os 192 arquivos rodando juntos a mesma conta chegava a ~60 ms e travava o `prepublishOnly`. O limite do teste passou a 100 ms, como nos demais testes de desempenho, e ainda reprova a regressão real (150–400 ms antes do diff).

## 2.31.1 — 2026-12-03

> No app: `npm install @thibezer/ui-components-kit@2.31.1`.

### `<ui-seletor-mapa-base>`: miniaturas sem custo na carga da página

- **Miniaturas da lista só na 1ª abertura:** antes, todas as miniaturas eram pedidas ao montar o componente e disputavam a rede com os tiles do mapa (13 de 33 imagens na abertura do ConecteMapas). Até a 1ª abertura cada item mostra um espaço reservado; o gatilho continua com a miniatura do mapa ativo.
- **Centro ou catálogo mudou com o popover fechado:** as imagens só trocam na próxima abertura.
- **OSM padrão com subdomínio** (`{s}.tile.openstreetmap.org`): compatível com CSPs que liberam `*.tile.openstreetmap.org` (antes as miniaturas eram bloqueadas e geravam erro no console).

## 2.31.0 — 2026-12-02

> No app: `npm install @thibezer/ui-components-kit@2.31.0`.

### `<ui-canvas-cad>` (`renderizador="canvas"`): troca de zoom sem travar

- **Zoom pelo bitmap escalado:** ao trocar de zoom, o canvas escala o quadro atual (um `drawImage` sobre si mesmo) e o
  redesenho nítido vem depois, pela agenda. Antes, o `_update` apagava o canvas e pintava tudo no mesmo quadro.
- **Redesenho fatiado e cancelável:** nova `AgendaFatias` (`renderers/agenda_fatias.ts`, `agendaFormas` compartilhada),
  com fatias de 12 ms por quadro. Zooms seguidos cancelam o redesenho anterior, e só o último termina. Lista grande
  (`CanvasFormas.limiteFatiar`, 12 mil itens) é pintada em fatias num buffer fora da tela e troca o bitmap num
  `drawImage`, então a tela nunca mostra meio quadro. Os marcadores DOM também são sincronizados em fatias.
- **Aquecimento dos zooms vizinhos no ocioso:** ±1 e ±o passo da roda (0,5 no kit), via `requestIdleCallback`. Novo
  `MotorFormas.criarAquecimento(camadaId, vista, agora?, { lista? })`, que não troca o zoom atual nem o agrupador.
  O cache passa a guardar 5 zooms e, quando enche, sai o mais distante do zoom atual.
- **Pintura retomável:** novo `PintorCanvas2D.desenharFatiado(lista, vista, opcoes, agora)`, que deixa o mesmo desenho
  de `desenhar`. Agora `desenhar` é a versão fatiada rodada até o fim.
- **Carga (`setLayerData`) mais leve:** índice espacial montado em lote com ordenação por chave pré-calculada, e
  `limitesDaGeometria` sem alocar arrays (o índice caiu de ~136 para ~80 ms em 50 mil formas).
- `RegraVisivel.soPrevias` (opcional): uma regra que só esconde prévias de edição não é chamada em camada sem prévias.
  A `RegraVersoes` do componente já usa.
- Hit-test, seleção, snap e edição de vértices continuam usando a geometria original, mesmo com o redesenho a caminho.
  Números em `docs/desempenho-feicoes.md`.

## 2.30.0 — 2026-12-02

> No app: `npm install @thibezer/ui-components-kit@2.30.0`.

### `<ui-seletor-mapa-base>`: posição automática, catálogo e miniaturas reais

- **`posicao="auto"` (e `inline`, o padrão):** o popover abre para baixo se couber e para cima se não couber, medido a cada abertura. A lista é limitada ao espaço da janela. Antes `inline` não tinha regra de CSS e o menu cobria o gatilho e saía da tela.
- **Id ativo fora da lista:** o gatilho mostra "Mapa Base" e nenhum item fica marcado. Antes ele mostrava o 1º item (ex.: "Sem Mapa") como se fosse o ativo.
- **Contador dinâmico:** "1 opção" / "N opções" (antes "7 opções" fixo no HTML).
- **Miniatura de tile real:** novo campo `tileUrl` (modelo XYZ) em `MapaBaseItem` e atributo `centro-miniatura="lat,lng[,zoom]"`. Sem `thumbnailUrl`, a miniatura é o tile do provedor naquele ponto. Mudar o centro dentro do mesmo tile não recarrega as imagens. Só aceita URLs http(s).
- **Padrões sem fotos de banco de imagens:** os mapas padrão do kit trocaram as fotos do Unsplash por `tileUrl` dos provedores.
- Miniatura que falha ao carregar vira o ícone neutro.
- Funções puras exportadas: `textoContagem`, `decidirAbertura`, `lerCentroMiniatura`, `tileDoPonto`, `preencherModeloTile`, `urlMiniatura`.

### `<ui-canvas-cad>`: HUD de coordenadas

- **Zoom no HUD:** "Zoom: 14" / "Zoom: 14.5" (no máximo 1 casa), atualizado desde a criação do mapa e a cada `zoomend`. Nova função `textoZoomHud`.
- **Cursor fora do mapa:** o HUD volta a "—" em vez de manter a última posição.
- **Posição configurável:** `--ui-cad-hud-coordenadas-base`, `-esquerda`, `-direita` e `-topo` (padrão: 8 px da base, 12 px da direita).

## 2.29.0 — 2026-12-02

> No app: `npm install @thibezer/ui-components-kit@2.29.0`.

### `<ui-canvas-cad>` (`renderizador="canvas"`): desempenho com dezenas de milhares de formas

- **Nível "miúda":** abaixo do zoom 16, uma forma menor que `limiteMiudaPx` vira um retângulo de 1 `fillRect` (forma `'caixa'`).
  Os valores são 6, 10 e 16 px nos perfis `alta`, `media` e `baixa`. Do zoom 16 em diante tudo é desenhado completo.
  Novo `nivelDetalhe` em `feature_lod.ts`.
- **Simplificação por zoom com cache:** `projetarSimplificado` faz a poda radial e o Douglas-Peucker numa passada. Os 3 últimos zooms ficam em cache:
  projeção, nível, item pronto e agrupador. Com a vista cobrindo a camada e nada mudado, a lista de desenho é reaproveitada.
- **Pan:** um pan dentro da margem de 10% só reposiciona o canvas, sem repintar. A passada de marcadores DOM olha só as feições
  candidatas, e os marcadores de cluster são reaproveitados em vez de recriados.
- **`setLayerData` incremental:** com até 30% da camada mudada, o índice espacial e as versões são atualizados só nas mudadas.
  `definirFeicoes` reaproveita a feição guardada quando o conteúdo é igual (novo `feicoesEquivalentes`).
- `IndiceEspacial.envelope()` e `EstatisticasCamada.miudas` (opcional).
- Hit-test, seleção, snap e edição continuam usando a geometria original. Números em `docs/desempenho-feicoes.md`.

### `<ui-camadas>`: lista virtual e `emLote` por diff

- **Lista virtual:** só as linhas de feição visíveis (+ margem de 4) ficam no DOM, com espaçadores mantendo a altura total. Com 20 mil feições em 5 camadas expandidas a árvore cai de ~10.700 para ~800 elementos. Camadas recolhidas não criam linhas de feição. Sem layout (SSR, testes sem CSS) nada muda.
- **`emLote` por diff:** as mudanças de feições do lote são somadas e aplicadas uma vez, só nas linhas que mudaram (no Chrome, com 20 mil feições: ~1 ms para atualizações pontuais e ~12–17 ms para trocar a lista inteira; antes 150–400 ms). `definirFeicoes` e `atualizarFeicao` usam índice por id (sem varreduras O(F²)).
- **Seleção, teclado e arraste com a lista virtual:** `selecionarFeicao(s)` rola até a feição fora da tela; navegação por setas/Home/End/Shift segue a ordem do modelo e cria a linha de destino; a linha arrastada fica retida até o fim do arraste; linhas e grupos recebem `aria-posinset`/`aria-setsize`.
- **Sem limite de 80 linhas na lista virtual:** o "Mostrar mais" só aparece quando a árvore não tem altura. Shift+clique e Ctrl+A alcançam todas as feições.
- **Seleção em camada recolhida:** se nenhuma feição selecionada tem linha na tela, a camada da primeira (e os grupos acima) é expandida e a árvore rola até ela.
- **Novos métodos:** `rolarAteFeicao(id, expandir?)` e `atualizarJanelaVirtual()`.

### `<ui-ribbon>`: fim do layout thrashing ao selecionar/limpar seleção

- **`atualizarItem` compara por valor:** só as chaves que mudaram de fato contam (`filhos` e `icone` por valor, lógica pura em `ribbon-atualizacao.ts`). Mandar o item inteiro quando só `disabled`/`ativo` mudou volta ao caminho barato (sem recriar o painel nem medir). Parcial igual ao atual não faz nada.
- **Medida juntada por quadro:** a medição dos grupos (desenho nos 3 níveis + `offsetWidth`) e as leituras de layout das abas (`scrollWidth`, `clientWidth`, `getBoundingClientRect`) saem de `atualizarItem`, `selecionarAba`, `abas`, `compacto` e `definirAbaVisivel` e rodam uma vez só no próximo `requestAnimationFrame`, lendo tudo antes de escrever. Muitas chamadas seguidas geram uma medida. O `ResizeObserver` resolve na hora o que estiver pendente.
- **Cache de medidas por aba:** voltar a uma aba já medida, com a mesma largura, não mede de novo e já monta nos níveis certos. Mudar rótulo/ícone de um item invalida só a aba dele.
- **Mudança de comportamento:** o degradê, a rolagem até a aba ativa e o botão "mais abas" passam a se ajustar no quadro seguinte à chamada (antes do pintar), não mais de forma síncrona. Testes que leem esse estado logo após `selecionarAba`/`atualizarItem` devem esperar um `requestAnimationFrame`.

## 2.28.2 — 2026-12-02

> No app: `npm install @thibezer/ui-components-kit@2.28.2`.

### Sistemas de referência e precisão (correções)

- **`<ui-canvas-cad>`, HUD de coordenadas:** sem `zona-projecao`/`fuso` declarado, cada ponto é convertido no seu **fuso UTM natural**. Antes o HUD forçava o fuso 22 (em Salvador, fuso 24, mostrava E = 1.865.510 m). `zonaProjecao` continua devolvendo 22 quando não há declaração (compatibilidade). Quem quiser um fuso fixo deve declará-lo.
- **`zona-projecao`/`fuso`:** só aceitam inteiros de 1 a 60; valores fora disso são ignorados (antes `99` era aceito). Lógica pura em `cad-hud-coordenadas.ts` (`lerFusoUtm`, `textosHudCoordenadas`).
- **`<ui-camadas>`, métricas:** `calcularDistanciaPontos`, `calcularComprimentoLinha`, `calcularAreaAnelSimples` e `calcularAreaPoligono` passam a usar o elipsoide GRS80 do núcleo (`feature_metricas`). Antes usavam uma esfera de raio equatorial, com erro de **+0,4% a +0,7%** (cerca de 5.000 m² a mais em 100 ha). Coordenadas em GeoJSON `[lon, lat]` são reconhecidas quando não há ambiguidade (|lon| > 90).
- **`parseCoordenada`:** aceita DMS em texto (`23°45'30"S`, `46 37 59,88 O`) e recusa texto que não é número nem DMS. Antes o `parseFloat` lia só o começo: `-23°45'30"` virava `-23` (erro de cerca de 84 km) e `-23.456,7` virava `-23.456`.
- **`dmsParaDd` mais estrito:** decimais só no último componente e graus até 180 (`200 0 0` e `-23.456.7` passam a dar `null`). As funções DMS foram para `gerencigeo-canvas/dms.ts`; `feature_algoritmos` continua reexportando.

## 2.28.1 — 2026-11-30

> No app: `npm install @thibezer/ui-components-kit@2.28.1`.

### `<ui-camadas>`: correções estruturais, performance $O(L+F)$ e robustez

- **Lista plana e seleção em ordem mista:** `tentarAtualizacaoIncremental` passa a recuar para o render completo quando `camadas` está vazio (modo lista plana), e `obterIdsVisiveisFeicoes` passa a respeitar `ordemFilhosPorPai` via `mesclarFilhosOrdenados` (corrigindo `Shift+Click` e `Ctrl+A` com subcamadas e feições intercaladas).
- **Performance e consistência de busca:** indexação de escopo em $O(L + F)$ (`indexarMetricasEscopo` e `obterFeicoesVisiveisNoEscopo`) no renderizador da árvore, em `sincronizarSelecaoDOM`, na atualização incremental e no seletor de cor do drawer, unificando a contagem e a seleção de grupos durante busca ativa.
- **Drag & Drop, rodapé, persistência e métricas:** `pointercancel` no arraste por toque cancela o gesto sem efetivar drop; ações em massa do rodapé sincronizam `ordemFilhosPorPai` e persistem estado; `normalizarEstadoPersistido` filtra chaves reservadas (`__proto__`, `constructor`, `prototype`) e usa `Infinity` na ordenação; `formatarMetricaFeicoes` / `calcularComprimentoLinha` passam a suportar `geometryType` `MultiPolygon` e `MultiLineString` unitário.
- **Contratos, tokens e acessibilidade:** `abaAtiva` / `AbaPainelCamadas` marcadas como `@deprecated` (com remoção de `'aba-ativa'` de `observedAttributes`), `ListenerBag` isolado para o resizer, persistência de `mapa-base-ativo` via atributo, proteção de timers após desconexão, `type="button"` nos botões internos e uso do token `--ui-camadas-slider-thumb` no CSS.

### `<ui-tabela>`: modo documento e impressão

- Suporte a modo documento, `@media print`, rodapé `tfoot`, quebra de linha e entrada JSON.

### `<ui-campo-texto>` e `<ui-area-texto>`: variante linha

- Adicionada variante de linha inferior sem preenchimento (`variante="linha" | "sublinhado" | "underline"`).

### Build e tipos de frameworks

- **`custom-elements-manifest.config.mjs` e `tsconfig.json`:** mesclagem de `@attr` JSDoc com constantes `observedAttributes` (restaurando as props de `<ui-campo-texto>` em `tipos-elementos.d.ts` / React / Vue) e exclusão de `privado/` na checagem de tipos do pacote.

## 2.28.0 — 2026-11-28

> No app: `npm install @thibezer/ui-components-kit@2.28.0`.

### `<ui-controle-cores>`: layouts para espaços estreitos

- **Atributo `layout`:** `auto` (preenche a largura do contêiner e nunca transborda: a amostra encolhe, as ações passam de ao lado para abaixo em < 66px e somem em < 40px; use na barra de ferramentas), `lado` (padrão, sem mudança), `abaixo` (inverter, sem cor e padrão em linha sob as amostras, com área de clique maior; altura em `--ui-controle-cores-acao`), `compacto` (só as amostras; as ações seguem na API) e `mini` (uma amostra, a do alvo ativo; alterne com `alternarAlvo()`). Só CSS: API, eventos e estado não mudam.

## 2.27.0 — 2026-11-27

> No app: `npm install @thibezer/ui-components-kit@2.27.0`.

### `<ui-canvas-cad>`: o kit consulta o SIGEF e o app monta o popup (`sem-popup-sigef`)

- **Atributo `sem-popup-sigef` e evento `ui-sigef-parcelas`:** com o atributo, o clique com a camada SIGEF ativa não abre o popup do kit. O componente consulta o Geoportal do INCRA e emite `ui-sigef-parcelas` (`bubbles`, `composed`) com `detail: SigefParcelasDetail` = `{ estado: 'consultando' | 'concluida' | 'erro', latlng, ponto, parcelas, mensagem? }`. `concluida` com `parcelas` vazia = nenhum imóvel certificado no ponto. Um clique novo cancela o anterior em silêncio (sem `erro`). Sem o atributo, o popup do kit continua exatamente como antes. O atributo pode ser ligado/desligado depois de montado.
- **Dados organizados (`sigef_dados.ts`, funções puras sem DOM):** `ParcelaSigef` (`codigo`, `nome`, `props`, `geometria`), `extrairParcelasSigef`, `extrairCodigoParcelaSigef`, `montarUrlConsultaSigef`, `urlProxySigef`, `SIGEF_WMS_URL`, `SIGEF_WMS_CAMADA`. Parcelas duplicadas são removidas e entradas hostis (`null`, `features` inválidas) devolvem lista vazia sem lançar.
- **`consultarSigefParcelas(map, ponto, apiBaseUrl, { signal?, timeoutMs? })`:** a mesma consulta como função, para quem não usa o `<ui-canvas-cad>`. Rejeita com `AbortError` (cancelamento) ou com mensagem clara (timeout, HTTP, resposta `{error}` sem `features`, que não vira "nenhum imóvel"). O popup interno do kit passou a usar essa função.
- Novos exports em `gerencigeo-canvas`: `sigef_dados` e `consultarSigefParcelas`/`pontoDoClique`. Testes: `sigef_dados.test.ts` e `tests/ui-canvas-cad-sigef.test.ts`.

## 2.26.1 — 2026-11-27

> No app: `npm install @thibezer/ui-components-kit@2.26.1`.

### `gerencigeo-canvas`: camada e consulta SIGEF passam a usar o Geoportal do INCRA

- **Servidor desativado:** o i3Geo (`acervofundiario.incra.gov.br`, camada `certificada_sigef_particular_pr`) saiu do ar (NXDOMAIN). O padrão do `WmsLayerRenderer` e o `consultarSigefNoPonto` agora usam o GeoServer oficial (`https://geoportal.incra.gov.br/geoserver/wms`, camada `geonode:sigef_geo`). O app não precisa mais sobrescrever `dados.url`/`dados.layers` da camada `'sigef'`; quem informa `dados` continua mandando.
- **Código da parcela:** o popup priorizava `feature.id`, que no GeoServer é a chave interna `sigef_geo.N` (links de shapefile/detalhe quebrados). Agora usa `parcela_codigo` / `co_parcela` / `id_parcela` e só aceita `feature.id` sem o prefixo `sigef_geo.`.
- Internos novos: `SIGEF_WMS_URL` e `SIGEF_WMS_CAMADA` (`sigef_config.ts`), `montarUrlConsultaSigef` e `extrairCodigoParcelaSigef` (`sigef_consultor.ts`), sem mudança na API pública. Testes em `sigef_consultor.regressao.test.ts`.

## 2.26.0 — 2026-11-22

> No app: `npm install @thibezer/ui-components-kit@2.26.0`.

### `<ui-tabela>`: seleção múltipla, atualização cirúrgica, colunas fixas/ocultas e sombras de rolagem

- **Atualização cirúrgica de seleção (`tabela-selecao.ts`, `tabela-corpo.ts`, `tabela-renderizador.ts`):** `atualizarLinhasSelecionadas()` rastreia as linhas marcadas e atualiza apenas os `<tr>` que perderam ou ganharam seleção na faixa visível, sem varrer o `tbody` com `querySelectorAll`.
- **Seleção múltipla (`selecao="unica" | "multipla"`):** novo atributo `selecao` (padrão `'unica'`), propriedades `itensSelecionados` e `indicesSelecionados`, métodos `selecionarTodos()` e `limparSelecao()`, evento tipado `ui-selecao-alterada` (`UISelecaoAlteradaDetail`), suporte a `aria-multiselectable`, `Space`/`Enter`/`Escape`, reconciliação ao filtrar/ordenar/trocar dados e compatibilidade com a virtualização.
- **Colunas fixas e ocultas (`TabelaColuna.fixa` e `TabelaColuna.oculta`):** colunas com `oculta: true` são omitidas do `colgroup`, `thead`, `tbody` e do filtro padrão; colunas com `fixa: 'esquerda' | 'direita'` aplicam `position: sticky` com `left`/`right` calculados pela largura acumulada das colunas adjacentes visíveis, `z-index` em camadas e fundo opaco via tokens do tema.
- **Sombras laterais de rolagem horizontal (`ui-tabela.css`, `ui-tabela.ts`):** indicadores visuais (`data-scroll-esquerda` / `data-scroll-direita`) via tokens CSS atualizados no `scroll` (via `ListenerBag`), `ui-column-resize` e `ResizeObserver`.

## 2.25.1 — 2026-11-22

### `<ui-lista-flutuante>` / `<ui-select>`: opções filhas como no `<select>` nativo

- `<option value="">` agora é um valor vazio válido (antes virava o índice, "1"), e `<option selected>` define o valor inicial quando o host não tem `value`. Opção sem `value` segue usando o índice. Necessário para trocar `<select>` com opção "Herdar" pelo kit (ConecteMapas). Testes em `ui-lista-flutuante.regressao.test.ts`.


## 2.25.0 — 2026-11-22

> No app: `npm install @thibezer/ui-components-kit@2.25.0`.

### `<ui-editor-prancha>`: `barra-formas="auto"` por transbordo real

- **`barra-formas="auto"` por transbordo (`editor-barra.ts`, `editor-modos.ts`):** troca os botões de pré-definições por `"Formas ▾"`
  sempre que transbordariam para uma segunda linha (em vez do corte fixo de 720 px), medindo via `ResizeObserver` com agrupamento
  de no máximo 1 reajuste por quadro (`requestAnimationFrame`), desconectado e cancelado no `disconnectedCallback`, e histerese
  assimétrica (`HISTERESE_BARRA_FORMAS_PX = 24` px) para não piscar. A lateral (`lateral="auto"`) mantém o corte de 720 px.
  Método público `reajustarBarra()` e cobertura para 600, 800, 1000 e 1300 px, rótulos longos e histerese em
  `tests/ui-editor-prancha.regressao.test.ts`.

### `teclado="modal"` no `<ui-canvas-prancha>` e `<ui-editor-prancha>`

- **`teclado="modal"`**: novo modo de teclado (`ModoTecladoPrancha`, atributo e propriedade `.teclado` em ambos os componentes,
  `instalarTecladoModal` exportado). Enquanto o componente está montado, todo `keydown`, `keyup` e `keypress` cujo alvo não
  passe pelo componente recebe `stopPropagation()` em fase de captura na janela (`window`), mesmo com o foco no corpo da
  página (`document.body`). Continuam passando as teclas reservadas do navegador (`teclaReservadaDoNavegador`) e as teclas de
  campos de texto fora do componente quando o foco está num deles; dentro do componente vale o isolamento completo. Todos os
  ouvintes vão no `ListenerBag` e são limpos no `disconnectedCallback`. O app passa a usar `teclado="modal"` e remove a flag.

## 2.24.2 — 2026-11-21

> Origem: a segunda requisição do ConecteMapas (ressalvas depois de adotar a 2.23.0). No app: `npm install @thibezer/ui-components-kit@2.24.2`.

### Mudanças de comportamento

- **`<ui-editor-prancha>`: `teclado` passa a ser `isolado` por padrão** (era `exclusivo`). Nenhuma tecla com o foco ou o ponteiro no
  editor chega aos atalhos globais do hospedeiro (as que a prancha não tratava, como `F`, `[`, `]`, `Ctrl+D`, vazavam). Para o
  comportamento antigo: `teclado="exclusivo"`.
- **Ctrl+Shift+I e Ctrl+Shift+J** deixam de ser tratados pela prancha (eram "unir" com Shift): são as ferramentas do desenvolvedor.
- **Painel "Folha" sem seleção:** a linha "Seleção" mostra "Nada selecionado" (a dica "Selecione um elemento para editar" vai no `title`).
- **Pacote:** o `dist/` publicado deixa de ter chunks com hash de builds antigos (a 2.23.0 saiu com 534 arquivos e 7,6 MB, com
  cópias repetidas de `ui-tabela-propriedades-*`, `ui-paleta-ferramentas-*` etc.; agora 486 arquivos e 5,6 MB). O código comum de
  `src/core/` fica num chunk `kit-base-*.js`. `package.json` ganha `sideEffects` (lista).

### `<ui-editor-prancha>` responsivo

- **Barra de formas por container query** (a largura do próprio editor, não da janela): atributo `barra-formas="auto" | "botoes" | "menu"`
  (padrão `auto`: abaixo de 720 px os 12 botões viram um botão "Formas ▾" com menu agrupado em molduras, formas, linhas e setas,
  com `role="menu"`, setas/Home/End/Esc e clique fora). `::part(barra)` mantido; novo `::part(menu-formas)`.
- **Lateral recolhível:** `lateral="auto" | "fixa" | "gaveta"` e propriedade `lateralAberta`. Em gaveta (ou `auto` abaixo de 720 px) as camadas
  e propriedades ficam recolhidas e abrem sobre o canvas pelo botão "Propriedades" (`aria-expanded`/`aria-controls`) ou **Alt+P**; Esc
  fecha e devolve o foco ao botão sem cancelar o editor. Largura: `--ui-editor-prancha-lateral` (300px).
- O rodapé (Cancelar/Concluir) não quebra nem some em nenhuma largura; alvos de toque pelo token `--ui-touch-target-min`.
- `ResizeObserver` e ouvintes no `ListenerBag`, desconectados no `disconnectedCallback`. Playground (`prancha.html`) com o editor em
  contêineres de 480, 800 e 1200 px.
- **Correção interna:** o clique num item do menu "Formas" inseria a forma duas vezes (ouvinte da barra e do menu); coberto por teste.

### Teclado isolado

- **`teclado="isolado"`** na prancha e no editor: todo `keydown`/`keyup`/`keypress` que passa pelo editor recebe `stopPropagation()` na
  bolha, tratado ou não. Passam só as teclas do navegador (`teclaReservadaDoNavegador`: `F5`, `F11`, `F12`, `Ctrl/Cmd+R/L/W/T`,
  `Ctrl/Cmd+Shift+I/J`, `Tab`, zoom do navegador fora do canvas). Dentro do canvas a prancha vence o zoom (`Ctrl+=`, `Ctrl+-`,
  `Ctrl+0`). Fora do editor nada muda; campos de texto não são roubados. `instalarIsolamentoDeTeclas`, `lerModoTeclado` exportados.
- O `keyup` passou a ser ouvido em captura (o espaço da mão temporária não pode ficar preso com o isolamento).
- Tabela dos três modos (`local`, `exclusivo`, `isolado`) em `docs/canvas-prancha-eventos.md` e no guia (§6). O app pode apagar a
  flag que bloqueia o `keydown` global enquanto o editor está aberto.

### Empacotamento

- **Causa dos arquivos múltiplos:** o `vite build` em modo biblioteca não removia os chunks com hash de builds anteriores. Novo
  `prebuild` (`scripts/limpar-dist.mjs`, que remove por `unlink`/`rmdir`: o `fs.rmSync` do Node 24.13 no Windows retornava sem apagar
  nada em pastas com caminho não ASCII).
- **`sideEffects`** (lista) em vez de ausente: entrypoints, chunks `ui-*` e `.css` constam como com efeito; `prancha-nucleo`, `motor`,
  `core`, `kit-base-*` e `feature_*` podem ser eliminados.
- **`scripts/check-bundle.mjs`** (`npm run check:bundle`, no `gate:full`): `sideEffects` cobre todo arquivo que registra tag, o núcleo
  não alcança nenhum, e um bundle esbuild só com `/prancha/nucleo` não contém `HTMLElement`/Custom Elements/`document`/`window` e
  cabe em 182 kB.
- **Tamanhos (ESM, sem minificar), antes → depois:** núcleo 187,6 kB (5 arquivos) → igual, bundle 165,3 kB (uma função: 4,4 kB);
  `index` 832,9 → 845,4 kB (o `kit-base` agrupa 14 arquivos pequenos de `core/`); `/prancha` 783,5 → 818,3 kB, com ~344 kB só dele
  (carregáveis sob demanda); chunk do editor 144,2 → 144,1 kB; pacote 534 → 486 arquivos, 7,6 → 5,6 MB.
- **Guia novo** `docs/empacotamento-prancha.md` ("Empacotando: carregar o editor só ao editar") com o exemplo de `manualChunks` seguro.

### Documentação

- `docs/guia-migracao-prancha.md` §3: recomendação final sobre o `setTransform` absoluto (opcional, mas evita recalcular a inversa a cada
  chamada), com o exemplo real do `PdfVectorContext` do app (`M_base` guardada na criação) e o teste de uma linha com `diagnosticarContexto`.
- Testes novos: `tests/ui-editor-prancha.regressao.test.ts` (teclado isolado com global registrado antes, 30 teclas, reservadas, foco
  fora, reconexão; barra de formas, gaveta, menu, ARIA, `ResizeObserver`), `tests/empacotamento.test.ts`.

## 2.24.1 — 2026-11-21

### `<ui-card>`: tipografia (HIG)

- Cada seção ganhou estilo de texto próprio: cabeçalho semibold (headline), corpo com entrelinha 1,5, rodapé menor e em cor secundária. Novas variáveis `--ui-card-fonte-cabecalho`, `--ui-card-peso-cabecalho`, `--ui-card-fonte-corpo`, `--ui-card-fonte-rodape`.
- Cabeçalho e rodapé quebram linha em vez de truncar; palavras longas quebram (`overflow-wrap`); base de peso 400.
- Diretrizes de tipografia em `docs/diretrizes-cards.md` (baseadas nas Human Interface Guidelines da Apple).

## 2.24.0 — 2026-11-21

### Adicionado

- **`<ui-calendario>`**: calendário mensal com todos os dias (grade fixa de 6 semanas), eventos por dia (`eventos` com `data`, `titulo`, `cor`, `tipo`, `id`), chips que viram pontos em telas estreitas (container query) ou com `exibicao="compacto"`, seletores de mês/ano, botão Hoje, moldura colorida (`--ui-calendario-cor`, `variante="simples"` desliga), tema claro/escuro pelos tokens e navegação por teclado (setas, Home/End, PageUp/PageDown, Shift+Page = ano). Eventos: `ui-change`, `ui-mes-change`, `ui-evento-click`.

### `<ui-card>`: cantos concêntricos e diretrizes

- **Raio padrão do card passa de `--ui-raio-borda` (6 px) para `--ui-raio-lg` (10 px)**: card é contêiner, não controle.
- **Cantos concêntricos:** as seções expõem `--ui-card-raio-aninhado` = `max(0, raio − folga − borda)`; cards aninhados herdam
  o raio do pai já descontado. Novas variáveis `--ui-card-raio` e `--ui-card-padding`.
- **Atributo `raio`** (`nenhum|sm|md|lg|xl`, alias `radius`); vence o `formato="squircle"` (que agora usa `xl`).
- Diretrizes em `docs/diretrizes-cards.md`.

## 2.23.0 — 2026-11-21

> Origem: a requisição do ConecteMapas depois de migrar a "Moldura" do layout de impressão para o `<ui-canvas-prancha>`.
> No app: `npm install @thibezer/ui-components-kit@2.23.0`.

### Mudanças de comportamento

- **`inserirPredefinicao(tipo)` sem `caixa`** não usa mais a folha com 10 mm de margem (que podia estar fora da vista): a forma
  nasce no **centro da área visível**, de tamanho proporcional ao zoom, e fica selecionada. Quem queria a folha inteira passa a `caixa`.
- **`categoriasDePropriedades()` do componente sem seleção** devolve a categoria "Folha" (tamanho, unidade, grade, margens, somente
  leitura) e a dica "Selecione um elemento para editar", em vez de `[]`. A função pura `categoriasDePropriedades([])` continua `[]`.
- **Teclado:** quando a prancha trata uma tecla, agora também chama `stopPropagation()` (antes só `preventDefault()`) e marca o
  evento (`eventoTratadoPelaPrancha`). Atalhos globais que escutam na fase de bolha não recebem mais essa tecla.
- **`desenharElementos` sem `setTransform`** deixou de pintar um PDF em branco em silêncio: usa o modo relativo (`transform`) ou,
  sem nenhum dos dois, devolve `falhas > 0` e avisa uma vez. `EstatisticasPintura` ganhou os campos `falhas`, `primeiraFalha?`,
  `transformacao` e `gradientesEmFaixas?`.
- **`@thibezer/ui-components-kit/prancha`** passa a registrar também `<ui-paleta-ferramentas>`, `<ui-camadas>` e
  `<ui-tabela-propriedades>` (o `<ui-editor-prancha>` os compõe). Quem só pinta deve importar de `/prancha/nucleo`.

### Contexto de pintura (PDF vetorial)

- **Corrige o guia** (`docs/guia-migracao-prancha.md`, que afirmava um contrato que o `PdfVectorContext` não cumpria): o pintor
  exige `setTransform` **absoluto**; documentado o exemplo para contextos só com `transform` relativo.
- **Modo relativo automático** (`adaptarContextoRelativo`, `opcoes.transformacao: 'absoluta' | 'relativa'`, padrão detectado):
  `setTransform(M) = transform(inverse(atual) · M)` com rastreio de `save/restore`.
- **`diagnosticarContexto(ctx)`** → `{ obrigatorios, opcionais, transformacao }` (entrypoints `/prancha` e `/prancha/nucleo`).
- Falhas por item contam em `falhas` (e restauram o contexto); aviso único `console.warn`, SSR-safe.
- **Texto:** formato de `ctx.font` (`"<corpo em mm>px <fonte>"`), base alfabética, entrelinha 1,2 e `texto.largura` (só caixa,
  não quebra) documentados e cobertos por teste de paridade. Fixture `tests/fixtures/contexto-pdf-vetorial.ts`.
- **Gradiente em faixas** (opcional): `gradienteEmFaixas: true | n` pinta o gradiente linear em N faixas recortadas pela forma
  quando o contexto não tem `createLinearGradient` (`pintura_gradiente_faixas.ts`); desligado por padrão.

### Núcleo (L2, puro, também em `/prancha/nucleo`)

- **`planejar(elementos, { camadas?, cache? })` + `desenharPlano(ctx, plano, { matriz, fundo?, ... })`**; `desenharElementos` é a
  composição dos dois. O plano só é invalidado por elementos/camadas, não pela matriz (benchmark: repintar 200 elementos com 20
  matrizes é de 2,5× a 4× mais rápido que replanejar (o teste garante ≥ 2×), `tests/prancha-desempenho.test.ts`).
- **`envelopeVisual(el | els, { sombra?, camadas? })`**: caixa de tudo o que o pintor desenha (traço pelo alinhamento, ponta real da
  junção angular, pontas de seta, sombra com desfoque, texto); medido sobre o plano de pintura, a mesma fonte do pintor.
- **`ajustarElementosACaixa`** (`manterProporcao`, `escalarTexto`, `incluirBloqueados`) e **`normalizarParaOrigem`** (`minimo`).
  Garantia testada: espessura, tracejado e pontas não mudam com a escala.
- **`ajustarAparenciaEmLote`** (`espessura: 'absoluta' | 'proporcional'`), **`resumirAparencia`** (`'misto'`) e
  **`ESTILO_DO_TIPO_LINHA`**.
- **Pré-definições:** `ROTULOS_PREDEFINICOES`, `ITENS_PREDEFINICOES`; opções `opacidadePreenchimento`, `opacidadeTraco`,
  `semTraco`, `preenchimentoNa: 'externa' | 'interna'`, `alinhamentoTraco` (o pintor já implementava `alinhamento`; o envelope o
  respeita) e `recuo`. Sem as opções novas o resultado é idêntico.
- **`caixaDoQuadro(largura, altura, margens)`** para folhas e margens quaisquer (`caixaDoQuadroAbnt` a usa).
- **Novo entrypoint `@thibezer/ui-components-kit/prancha/nucleo`** (`src/prancha-nucleo.ts`, L5): só o L2 puro, sem Custom
  Element, CSS nem DOM (Node, SSR, Worker). Tamanho do build ESM (fecho de imports): **núcleo 187,6 kB em 5 arquivos** contra
  **772,6 kB em 19 arquivos** do `/prancha` completo. `tests/check-layers.test.ts` garante que nenhum componente é alcançável.

### `<ui-canvas-prancha>` e `<ui-editor-prancha>`

- **`<ui-editor-prancha>` (novo, L4):** prancha + paleta + camadas + propriedades + menu de pré-definições já ligados. Atributos
  `largura`, `altura`, `margens`, `grade`, `mostrar-grade`, `ajustar-ao-abrir`, `teclado`, `somente-leitura`; propriedades
  `elementos`, `camadas`, `prancha`, `modificado`, `pronto`; eventos `editor-concluir` e `editor-cancelar`.
- **`ligarPaineisPrancha({ prancha, paleta?, camadas?, propriedades?, listaPlana? })`** devolve o desligador; só eventos e
  propriedades públicas, limpa tudo (Regra #2). O playground (`pagina_prancha.ts`) a usa.
- **Ciclo de vida:** `modificado`, `revisao`, `marcarComoSalvo()`, evento `prancha-modificado` (só nas transições), `pronto` e
  `prancha-pronta`, `ajustarElementos(ids?, { margem, zoomMaximo })` (não altera a seleção; teto de zoom), atributo
  `ajustar-ao-abrir`, `focus()` entrega o foco ao viewport.
- **Teclado:** `eventoTratadoPelaPrancha(e)`, atributo `teclado="exclusivo"` (captura em fase de captura, sem roubar campos de
  texto) e evento `prancha-esc-sem-efeito` (cadeia: gesto → âncoras → grupo isolado → seleção → evento).
- **Margens:** atributo `margens="e d s i"` (guia tracejada automática) e `inserirPredefinicao(tipo, undefined, { quadro: 'margens' })`.
- **`<ui-camadas>`:** sem camadas, lista plana de feições da raiz (`layerId: ''`), sem cabeçalho;
  `dadosParaPainelDeCamadas(..., { ocultarSemCamada: true })`.
- **Painel de propriedades:** `categoriasSemSelecao(folha)`.
- **`desenharEm(ctx)`** aceita também contexto só com `transform` relativo.
- **Tags:** `<ui-tabela-propriedades>` é a oficial; `<ui-painel-propriedades>` e `<ui-propriedades>` são aliases suportados por contrato.
- **Testes novos:** `tests/prancha-contexto.regressao.test.ts`, `tests/prancha-envelope-lote.test.ts`,
  `tests/prancha-requisicao.regressao.test.ts`; ampliados `prancha-desempenho`, `ssr-safety`, `check-layers`, `tests/tipos/*`.
- **Docs:** `docs/guia-migracao-prancha.md` reescrito (padrão de hospedagem, valores reais do formato antigo, contrato do
  contexto, armadilhas, dados de fora), `docs/canvas-prancha-eventos.md` e `docs/canvas-prancha.md` atualizados.

## 2.22.0 — 2026-11-21

### `<ui-canvas-cad>`: editor de curvas aprimorado

- **Tipos de nó:** `suave` (alças alinhadas, comprimentos independentes), `simetrico`, `livre` e `canto`. Novo campo opcional `NoCurva.modo` (`ModoNo`); sem ele o tipo é deduzido das alças (`tipoDoNo`). A alça oposta agora acompanha o modo do nó ao arrastar (antes era sempre espelho); Shift deixa o nó `livre`. Inserir um nó numa curva rebaixa o vizinho simétrico para suave (as alças deixam de ter o mesmo tamanho).
- **Alças limpas:** só o nó selecionado (e as alças dos vizinhos que moldam os trechos ligados a ele) mostra alças; sem seleção, só as das curvas existentes. Puxar uma alça seleciona o nó. **Ctrl** trava o ângulo da alça em 45°; o snap atrai a alça para outras feições.
- **Moldar arrastando o traçado:** agarrar um trecho e arrastar ajusta as duas alças (reto vira curva); botões Reto/Curvo no painel.
- **Painel do nó:** tipo, latitude/longitude, comprimento e azimute das alças por número.
- **Arcos CAD:** arco por raio no trecho seguinte (esquerda/direita) e concordância (fillet) de cantos; entram como cúbicas de Bézier e seguem editáveis.
- **API do editor:** `definirTipoDoNoSelecionado`, `moverNoSelecionadoPara`, `definirAlcaDoNoSelecionado`, `endireitarSegmentoSeguinte`, `curvarSegmentoSeguinte`, `arcoNoSegmentoSeguinte`, `concordarNoSelecionado`, `segmentoMaisProximo`, `moldarSegmentoPara`. Operações puras em `feature_edicao_nos.ts`.
- **Correção:** Enter com o foco num botão do HUD não encerra mais a edição.

### `<ui-paleta-ferramentas>`: paleta responsiva e inteligente

- **`colunas="auto"` (vertical):** passa de 1 para 2 colunas quando o elemento pai não comporta a paleta e volta a 1 quando o espaço sobra. A propriedade `colunas` reflete o valor efetivo.
- **`excesso="menu"` (novo padrão):** o que ainda não couber vai para um botão "Mais ferramentas" (flyout, com grupos como submenus). Se a ferramenta ativa estiver oculta, o botão assume o ícone e o destaque dela (e o `tabindex` do roving). Atalhos, `ativar()`, `atualizarItem()` e eventos seguem valendo para itens ocultos. `excesso="rolar"` mantém o comportamento anterior (barra de rolagem).
- **Só reduz com transbordo real:** a estimativa nunca oculta itens num pai de altura automática; o espaço é medido no elemento pai via `ResizeObserver` (um reajuste por quadro, desconectado em `disconnectedCallback`).
- **Novos:** método `reajustar()`, propriedade `excesso`, evento `ui-paleta-ajuste` (`PaletaAjusteDetail`: `colunas`, `visiveis`, `total`, `ocultos`), módulos `paleta-ajuste.ts` (cálculo puro) e `paleta-excesso.ts` (botão "mais").
- **Correções:** bloco de CSS duplicado removido (a cópia antiga sobrescrevia o triângulo do grupo com `right`/`border-left` físicos, quebrando o espelhamento em RTL e o realce no hover); em RTL o flyout vertical agora abre para a esquerda.
- **Atenção:** quem dependia da rolagem em contêiner menor que a paleta passa a ver o botão "mais"; use `excesso="rolar"` para manter o comportamento antigo.

### `<ui-canvas-prancha>`, Fase 6: painéis do kit e migração

- **Dados para os painéis do kit**, sem a prancha importar outros componentes: `FERRAMENTAS_PALETA_PRANCHA` e
  `ferramentaDaPaleta` (`<ui-paleta-ferramentas>`), `categoriasDePropriedades` (`<ui-tabela-propriedades>`),
  `dadosParaPainelDeCamadas`, `camadasComMudanca`, `camadasNaOrdemDoPainel` e `camadaDoPainel` (`<ui-camadas>`).
- **Comandos dos painéis** (API e `ui-bus`, com histórico e motivo `propriedades`): `aplicarPropriedade(id, valor)`
  (aparência, estado e geometria da seleção) e `alterarElementos(ids, mudanca)` (ocultar, travar, renomear, mudar de
  camada).
- **Núcleo de propriedades** (`prancha/propriedades.ts`, L2): `IDS_PROPRIEDADES_PRANCHA`, `valorDaPropriedade`,
  `comPropriedade` (troca validada), fonte única para qualquer painel.
- Playground: página `prancha.html` (`npm run dev` → `/prancha.html`), a prancha A4 com paleta, camadas e propriedades (`pagina_prancha.ts`).
- Guia de migração do layout de impressão do app: `docs/guia-migracao-prancha.md`.

### `<ui-canvas-prancha>`, Fase 5: Pathfinder e efeitos

- **Booleanas de polígonos** no núcleo genérico (`gerencigeo-canvas/booleanas`, L2 puro): `operacaoBooleana` com união,
  subtração, interseção e exclusão; robusta a furos, anéis que se cruzam, arestas comuns e toques; qualquer número de
  operandos; regras `nonzero`/`evenodd`.
- **Pathfinder na prancha**: `aplicarPathfinder` (núcleo) e `pathfinder`, `unirFormas`, `subtrairFrente`,
  `intersectarFormas`, `excluirSobreposicao` (API, `ui-bus`, Ctrl+Alt+Shift+1 a 4). Resultado em caminho composto, um passo
  no histórico (motivo `pathfinder`), recusa `resultado-vazio`.
- **Efeitos na aparência**: `mesclagem` (16 modos; Canvas `globalCompositeOperation`, SVG `mix-blend-mode`) e `sombra`
  (silhueta vetorial deslocada, desfoque com `filter`/`feGaussianBlur`), capacidades opcionais com degradação no PDF.

### `<ui-canvas-prancha>`, Fase 4: organização e operações (e as pendências da Fase 3)

- **Medida real do texto:** o núcleo aceita um medidor (`definirMedidorTexto`, com caches versionados); o componente
  registra um feito com `measureText`. Sem Canvas 2D, a estimativa continua.
- **Cantos arredondados ao vivo:** marcas dentro dos cantos do retângulo selecionado; arrastar arredonda os quatro (Alt:
  só um). `definirRaiosCantos` na API e no `ui-bus`. Núcleo: `prancha/cantos_vivos.ts`.
- **Camadas como dado** (`CamadaPrancha`: ordem, visível, bloqueada, opacidade), respeitadas na tela, no PDF, no SVG e nas
  consultas; camada ativa para os elementos novos; mover para camada.
- **Ordem de empilhamento** (frente, trás, avançar, recuar), **grupos** (com isolamento por duplo clique), **bloquear/
  ocultar** e liberar tudo, **alinhar** (seleção, objeto-chave, folha, caixa) e **distribuir** (centros, espaços).
- **Duplicar** (Alt + arrastar, `duplicarSelecao`), **transformar de novo** (Ctrl+D), **copiar/recortar/colar** (também
  no lugar), **conta-gotas**, **máscara de recorte** (Ctrl+7) e operações de caminho: unir, dividir com linha, deslocar
  caminho, simplificar, contorno do traço, converter em caminho, adicionar/excluir/converter âncora.
- Eventos novos `prancha-ordem`, `prancha-camadas`, `prancha-isolamento`, `prancha-conta-gotas`; novos motivos e a
  recusa `tipo-nao-suportado`. Núcleo novo: `prancha/camadas.ts`, `organizacao.ts`, `operacoes_caminho.ts`.

#### Mudanças de comportamento

- Alt ao arrastar um elemento com a ferramenta de seleção agora **duplica** (antes desligava o snap no arrasto).
- O hit-test desempata pela ordem do documento (antes podia usar a ordem do índice espacial em elementos sobrepostos).
- Clicar num membro de grupo seleciona o grupo inteiro.

### `<ui-canvas-prancha>`, Fase 3: o componente (novo entrypoint `@thibezer/ui-components-kit/prancha`)

- **Novo componente `<ui-canvas-prancha>`** (L4, sem Leaflet): prancha de desenho em mm com réguas, guias, grade, zoom/pan,
  seleção e seleção direta, caixa de transformação (escala, rotação, cisalhamento, pivô), retângulo com cantos arredondados,
  elipse, polígono regular, estrela, linha, seta, polilinha, polígono, caneta Bézier e texto, snap, guias inteligentes,
  teclado, histórico, comandos pelo `ui-bus` (`prancha:comando`), eventos `prancha-*`, `::part()`, tokens e ARIA. Documentação
  em `docs/canvas-prancha-eventos.md` e no README do componente.
- **Novo entrypoint `./prancha`** (`src/prancha.ts`): o componente e o núcleo puro (`espaco/`, `prancha/`). `index.ts`
  ganha `carregarModuloPrancha` e o auto-carregamento da tag; `register.ts` registra a tag.
- **Núcleo:** `guiasInteligentes` (alinhamento de caixas com distância) e `Historico.transformar`.
- **Tokens novos:** `--ui-cor-papel`, `--ui-cor-guia`, `--ui-cor-guia-inteligente`, `--ui-cor-grade-papel`.
- `check-layers`: `ui-canvas-prancha` é L4 e não pode importar `leaflet` nem outro componente L4; `prancha.ts` é L5 sem
  Leaflet.
- Manifesto: eventos `prancha-*` entram no `custom-elements.json` e nos tipos React/Vue (antes só `ui-*`).

### `<ui-canvas-prancha>`, Fase 2: aparência e pintor (L2, puro)

- **Aparência** (`prancha/tipos.ts`): preenchimento com gradiente linear/radial (coordenadas relativas à caixa do elemento),
  hachura vetorial (ângulo, espaçamento em mm, cruzada), além do traço (tipo de linha CAD, pontas de seta, alinhamento
  dentro/fora) e opacidade. Validação de gradiente e hachura em `normalizarAparencia`.
- **Fonte única de estilo**: `resolverAparencia`/`aparenciaDe` (padrões de prancha: preto, 0,25 mm, ponta reta, junção
  angular) e `planejarElemento`/`planoDe` (caminhos na folha + estilo). O hit-test passa a usar a mesma aparência resolvida.
- **Pintor `desenharElementos(ctx, elementos, opcoes)`** com o contrato mínimo `ContextoPrancha2D` (o do PDF vetorial do
  app): tela e exportação com o mesmo código. Gradiente e texto são capacidades opcionais detectadas, com degradação
  (cor sólida; texto contado em `degradacoes`). Hachura por `clip` + linhas funciona em qualquer contexto.
- **Exportação SVG** (`exportarSvg`): string saneada a partir do mesmo plano, em mm.
- Tracejado em mm (`padraoTipoLinhaMm`, reaproveitando `dashTipoLinha`), pontas de seta (`geometriaDaPonta`) e linhas de
  hachura (`linhasDeHachura`) como funções puras.
- `check-layers`: um utilitário L2 importado sem extensão (`'../ui-cores/cores-utils'`) é classificado como L2 (antes caía
  em L3 e acusava violação falsa); `cores-utils.ts` entra em `PUROS_SEM_DOM`.

#### Mudanças de comportamento

- Nenhuma fora da prancha.

### `<ui-canvas-prancha>`, Fase 1: núcleo plano (L2, puro)

- **Espaço de coordenadas** (`gerencigeo-canvas/espaco/`): `ESPACO_GEOGRAFICO` (padrão de todo o núcleo) e `ESPACO_PLANO`
  (folha em mm, y para baixo), com distância, comprimento, área, plano local, deslocamento e círculo na unidade do espaço;
  unidades de exibição (`paraMm`/`deMm`: mm, cm, pt, pol, px); matriz afim 2D (`espaco_matriz.ts`).
- **Núcleo generalizado com parâmetro `espaco` opcional** (padrão geográfico): `feature_metricas`, `feature_formas`,
  `feature_algoritmos`, `feature_edicao_ops`, `feature_caixa`, `feature_amostra`, `feature_indice` e `SessaoDesenho`
  (que ganha `opcoes`: espaço, raio mínimo do círculo, lados do polígono, pontas e raio interno da estrela).
  `gerarEstrela` aceita `proporcaoInterna`. `LatLonPar` passa a ser apelido do novo `Par`.
- **Elemento gráfico da prancha** (`gerencigeo-canvas/prancha/`): modelo `ElementoGrafico`, formas paramétricas (retângulo
  com cantos independentes, elipse/arco em Bézier exata, polígono regular, estrela, linha, caminho, texto), construtores,
  caixa orientada e alças (escala, rotação com passo, cisalhamento), espelhar/girar/mover, hit-test, caixa Window/Crossing,
  laço, `IndicePrancha`, snap (vértice > canto > centro > meio > guia > aresta > grade), edição de âncoras e alças,
  pré-definições do app (retângulo, arredondado, moldura dupla, elipse, círculo, triângulo, losango, linhas, setas) com
  traço contínuo/tracejado/pontilhado/traço-ponto, quadro ABNT (NBR 10068) e normalização de entrada hostil.
- **Histórico genérico** (`feature_historico.ts`): desfazer/refazer por instantâneos, determinístico, com rajadas por chave.
- `check-layers`: `espaco/`, `prancha/`, `feature_historico.ts` e os módulos puros do núcleo entram em `PUROS_SEM_DOM`; a
  checagem de globais de navegador ignora literais de texto (o valor `'window'` de `ModoCaixa` não é o global). `distSegmentoPx`
  (`motor/geometria-px`) passa a ser exportada.

#### Mudanças de comportamento

- Nenhuma no espaço geográfico: o teste golden prova as saídas bit a bit iguais e a suíte existente passa sem edição.

### `<ui-canvas-prancha>` (canvas de elementos gráficos em mm), Fase 0: orientação e rede de segurança

- **Sem mudança de comportamento** e sem código de produção alterado.
- `docs/canvas-prancha.md`: auditoria do que o núcleo de formas tem de geográfico (lat/lon, GRS80, `cos(lat)`, 111 320 m/°,
  Web Mercator, tracejados em px) e do que importa Leaflet, com a classificação "puro / generalizar / separar"; decisão de
  modelagem (`Par` + `Espaco` nos módulos existentes, padrão geográfico) e nomes propostos (`<ui-canvas-prancha>`, `./prancha`).
- Testes de caracterização: `tests/espaco-geografico.caracterizacao.test.ts` grava a saída exata (golden, bit a bit) das
  funções que serão generalizadas (`tests/fixtures/espaco-geografico.golden.json`); `tests/espaco-auditoria-pureza.test.ts`
  trava que o núcleo reaproveitável segue sem Leaflet e sem globais de navegador.

## 2.21.0 — 2026-11-20

### `<ui-ribbon>`: responsividade inteligente

- **Correção:** o colapso automático de grupos nunca disparava num navegador real (media-se `scrollWidth` do contêiner dos grupos, que é `width: max-content`, em vez do painel) e, quando disparava, dava um passo por notificação. Agora o espaço medido é o do painel, e vários degraus se resolvem de uma vez.
- **Degradê em níveis, por prioridade (`ribbon-colapso.ts`, $L_2$ puro):** ao faltar espaço, grupos de menor `prioridade` (empate: da direita para a esquerda) passam por 1) botões pequenos **só com ícone** (rótulo mantido em tooltip e `aria-label`) e 2) **botão único com flyout**. Todos perdem rótulos antes de qualquer grupo virar flyout; níveis que não estreitam o grupo são pulados; ao alargar tudo volta (sem histerese). As larguras são medidas uma vez por aba (cache invalidado ao trocar `abas`, `compacto` ou alterar itens com `atualizarItem`) e a renderização só muda quando o resultado muda, sem laço com o `ResizeObserver`.
- **Sem media query de janela:** removida a regra `@media (max-width: 720px)` que escondia rótulos pelo tamanho da janela (e os tirava do nome acessível); o espaço real do painel decide, inclusive em painéis laterais estreitos.
- **`recolher-abaixo` / `recolherAbaixo` (px):** a faixa se recolhe sozinha abaixo da largura indicada e é restaurada ao alargar, mas só se foi recolhida automaticamente; a escolha manual do usuário nunca é desfeita e só se age ao cruzar o limite. Emite `ui-recolhido-change`.
- **Menu "mais abas" (`::part(mais-abas)`, atributo `rotulo-mais-abas`):** quando as abas não cabem, aparece um botão `⌄` ao lado da lista que abre um menu com todas as abas visíveis (a ativa marcada); escolher uma seleciona, emite `ui-aba-change` e foca a aba. Teclado: Enter/Espaço/Seta para baixo abrem com foco no primeiro item. Some sozinho (e fecha o menu) quando as abas voltam a caber.
- **Aba ativa sempre visível:** com muitas abas, selecionar uma fora da área visível rola a lista de abas até ela (só a lista; a página não se move).

## 2.20.0 — 2026-11-21

### Formulários: atalhos `Ctrl/Cmd+S` e `Esc`

- **`ligarAtalhosFormulario(raiz, { salvar, cancelar })` ($L_1$, `src/core/form-atalhos.ts`):** `Ctrl/Cmd+S` chama `salvar` (e bloqueia o "salvar página" do navegador) mesmo com o foco num campo; `Esc` chama `cancelar` apenas se nenhum filho o tratou antes (lista flutuante aberta, por exemplo), com modificador ou durante composição de texto (IME) é ignorado. Sem a opção correspondente a tecla não é tocada. Devolve a função que remove os ouvintes. Exportado em `src/index.ts`, `src/core/index.ts` e `src/forms.ts`.

## 2.19.0 — 2026-11-20

### Formulários seguros: rascunho, preenchimento reversível, erros inline e confirmação em modal

Peças reutilizáveis para formulários de cadastro de alta frequência (perda de dados por Cancelar/trocar de registro, autopreenchimento que sobrescreve digitação, erros que somem em 3 s, `window.confirm`). Guia: `docs/formularios-seguros.md`.

- **`criarRascunhoFormulario(raiz, { estadoExterno, aoMudar })` ($L_1$, `src/core/form-rascunho.ts`):** detecta alterações não salvas comparando os campos (nativos e `ui-*`) e um estado externo serializável (listas dinâmicas) com a última linha de base (`marcarLimpo()`); `sujo`, `avaliar()`, `destruir()`.
- **`preencherCampos(raiz, valores, { somenteVazios, vazioSe })` ($L_1$, `src/core/form-preenchimento.ts`):** só escreve em campos vazios (o digitado nunca é sobrescrito em silêncio), devolve `aplicados`/`conflitos`/`semAlvo` e `substituirConflitos()`/`desfazer()`; valor ausente na origem nunca apaga; emite `ui-campos-preenchidos`.
- **`validarCampos(raiz, regras, { focarPrimeiro, ignorar })`, `limparErros`, `observarLimpezaDeErros` ($L_1$, `src/core/form-erros.ts`):** aplica `erro` + `mensagem-erro` nos campos (`aria-invalid` + mensagem junto ao campo), devolve a lista de erros na ordem do DOM e foca o primeiro inválido; o erro some ao voltar a digitar.
- **`confirmarAcao({ titulo, mensagem, rotuloConfirmar, destrutivo })` e `confirmarDescarteSeSujo(rascunho)` ($L_3$, `src/components/ui-modal/modal-confirmar.ts`):** substituto acessível de `window.confirm` (foco preso, Esc/fundo cancelam, "Cancelar" é o foco inicial, variante destrutiva).
- **`src/core/form-campos.ts` ($L_1$):** acesso uniforme a campos (`listarCampos`, `lerValorCampo`, `definirValorCampo`, `localizarCampo`, `chaveDoCampo`).
- Exportados em `src/index.ts`, `src/core/index.ts`, `src/forms.ts` (núcleo) e `src/modal.ts` (confirmação).

## 2.18.0 — 2026-11-14

### `<ui-tabela-propriedades>`: revisão do painel (correções e personalização)

- **Correções:** `valores = …` atualiza só os campos alterados (não perde foco nem arrasto do scrubber); chaves `__proto__`/`constructor`/`prototype` são ignoradas em `valores`; `definirValor` de id inexistente é ignorado; `-0` é igual a `0`; sair de `modo-aplicar="manual"` com edições pendentes as aplica (`ui-aplicar`); clicar numa categoria durante a busca alterna a partir do estado visível; reatribuir o mesmo objeto de categoria não perde o padrão original usado por `limparEstadoCategorias()`; a busca não casa mais o valor misto.
- **Personalização:** nova propriedade `textos` (`TextosPropriedades`) para traduzir/trocar mensagens fixas; variáveis CSS `--ui-prop-flutuante-z|sombra|raio`, `--ui-prop-largura-colapsada` e `--ui-prop-fonte-compacta|ultracompacta|relaxada`; `!important` removido de sombra, raio e z-index do modo flutuante; atributo `flutuante` definido de fora agora recebe posição e tamanho; removida a alça `resize` nativa duplicada.
- **Acessibilidade e cores:** o link de ajuda responde à tecla Espaço; cores nomeadas/`rgb()` abrem corretamente no seletor de cor.
- **Calculadora:** parênteses não fechados no fim da expressão são fechados automaticamente (`2*(2+5` = 14); `)` sobrando continua inválido.
- **Guia de funções no campo numérico:** ao digitar letras (`m`), uma lista mostra as funções e constantes correspondentes (`max`, `min`, `mod`) com assinatura e explicação curta da opção destacada (mouse ou teclado). Setas navegam, Enter/Tab aceitam (inserem `nome(`), Esc fecha; `::part(autocomplete)`, `::part(autocomplete-item)` e `::part(autocomplete-dica)`. Catálogo em `CATALOGO_EXPRESSAO` (`avaliador-catalogo.ts`).
- **Argumentos de função:** a vírgula é sempre decimal (`max(1,2)` = `max(1.2)`); os argumentos separam-se por `;` ou espaço (`max(1; 2)`, `max(1 2)`). Para argumento negativo use `;`, pois `max(1 -2)` é a subtração `1-2`.

## 2.17.4 — 2026-11-12

### `<ui-camadas>`: faixa fina de separação entre o painel e o canvas

- **Borda inteligente voltada ao canvas (`borda-canvas`):** no modo acoplado (`:not([flutuante])`), o painel passa a exibir uma faixa fina de `2px` (`--ui-camadas-borda-canvas`) apenas no lado voltado para o canvas, omitindo a borda que está encostada na extremidade da tela (detecção automática via `getBoundingClientRect()`/`window.innerWidth` com atualização em `resize` e `ResizeObserver`, ou controle explícito via atributo `borda-canvas="esquerda" | "direita" | "ambas" | "nenhuma"`).

## 2.17.3 — 2026-11-12

### `<ui-camadas>`: ordenação mista de subcamadas com feições e posição na transferência entre camadas

- **Ordenação mista dentro da camada (`ordemFilhosPorPai`):** subcamadas não ficam mais presas no topo acima das feições irmãs; agora é possível arrastar subcamadas para cima ou para baixo de feições (HTML5 DnD e toque/ponteiro) e arrastar feições para cima ou para baixo de subcamadas (soltar no centro continua movendo para dentro da subcamada), com persistência automática no `localStorage`.
- **Transferência de feição entre camadas:** `ui-feicoes-reordenadas` passa a ser emitido antes de `ui-feicao-movida` (cujo `detail` também passa a incluir `feicoes` na nova ordem) e o cálculo de `acima`/`abaixo` no `drop` possui fallback direto por `clientY`, preservando a posição exata escolhida entre dois objetos mesmo quando a aplicação consumidora resincroniza no `ui-feicao-movida`.

## 2.17.2 — 2026-11-12

### `<ui-camadas>`: alinhamento hierárquico de subcamadas e feições no padrão Adobe Illustrator

- **Alinhamento horizontal no mesmo nível (`--layer-depth`):** removida a coluna `.ui-col-branch` (`└─`) das linhas de feição que empurrava a miniatura `.ui-col-thumb` um nível à direita das subcamadas irmãs; agora feições e subcamadas pertencentes à mesma camada-mãe iniciam exatamente na mesma coluna horizontal.
- **Guias verticais e conectores coloridos por camada:** cada `.ui-children-container` expandido projeta uma linha-guia vertical contínua e conectores horizontais na cor da camada-mãe (`--parent-layer-color`), diferenciando visualmente os filhos diretos da camada principal dos filhos de uma subcamada.
- **Barra de cor da camada nas feições:** `.ui-feat-row .ui-col-colorbar` passa a exibir sempre a cor da camada à qual a feição pertence (`corCamada`), enquanto `.ui-thumb-box` exibe a cor própria da geometria (`feat.color` ou `corCamada`).

## 2.17.1 — 2026-11-12

### `<ui-camadas>` & `<ui-seletor-cor>`: correções de seleção, bloqueio, teclado, DnD touch e usabilidade do seletor de cores

- **`<ui-camadas>`:**
  - **Seleção em intervalo (`Shift+Clique`):** `selecionarFeicao` agora respeita o limite expandido por *"Mostrar mais (+80)"* (`expandedFeatureLimits`), permitindo selecionar em intervalo feições além das 80 iniciais.
  - **Proteção de bloqueio (`locked`):** movimentação e exclusão em lote pelo rodapé, bem como transferência de feições por Drag & Drop, agora ignoram feições individualmente bloqueadas ou pertencentes a camadas/grupos bloqueados; bloquear/desbloquear camada atualiza imediatamente o `<select>` de destino no rodapé.
  - **Sincronização cirúrgica de DOM:** alterar a cor de uma camada atualiza *in-place* a barra lateral e a miniatura SVG das feições filhas que herdam a cor da camada; o círculo de seleção da camada (`.ui-target-circle`) respeita o filtro de busca ativo; `Escape` limpa o timer e restaura imediatamente os rótulos dos botões de exclusão em confirmação.
  - **Navegação WAI-ARIA e Touch DnD:** `ArrowRight` em camada expandida move o foco para a primeira linha filha visível e `ArrowLeft` em feição/subcamada recolhida move o foco para a camada-mãe; arraste por toque (`touch`) suporta aninhamento hierárquico (`drop-into`) e emite `ui-camada-mover-hierarquia`; `.ui-col-actions` fica visível em `:focus-within` e com gaveta ativa.
  - **Tokens e limpeza de estado:** substituição de variáveis CSS inexistentes em `.ui-truncate-notice` / `.ui-truncate-more-btn` pelos tokens oficiais `--ui-cor-fundo-elevado` e `--ui-cor-hover-menu`; limpeza automática de estados órfãos (`activeSettingsLayerId`, `editingLayerId`, `editingFeatureId`, `expandedFeatureLimits`) ao remover ou redefinir camadas/feições.
- **`<ui-seletor-cor>`:**
  - Substituição do ícone de círculo vazio com contorno duplo no botão do seletor do sistema (`.nativo`) por um ícone de conta-gotas (`pipeta`) claro e sem anéis fantasmas extras.
  - Clique direto na metade `"NOVA"` da prévia (`.previa-metade--nova`) também abre o seletor de cor do sistema.
  - No modo simples com `mostrarOpacidade: false`, a prévia antes/depois exibe a cor sólida real em vez de aplicar opacidade padrão de `35%`.

## 2.17.0 — 2026-11-10

### Customização: suporte completo a degradê interno (`degrade`) e `::part()` estruturais

- **Design Tokens ($L_0$):**
  - Novos tokens temáticos `--ui-gradiente-*` (`superficie`, `card`, `elevado`, `primario`, `secundario`, `destaque`, `destrutivo`, `sucesso`, `erro`, `alerta`, `info`, `texto`) declarados de forma consistente nos temas escuro, claro forçado (`[data-tema="claro"]`) e claro automático (`prefers-color-scheme: light`) em `src/tokens/colors.css`.
  - Novo módulo `src/tokens/gradients.css` (importado por `src/tokens/index.css`) com utilitários `.degrade`, `.ui-degrade`, `.gradiente`, `.ui-gradiente` e `[data-degrade]` mapeando `--ui-fundo-*` para gradientes do tema ativo.
- **Fundação Core ($L_1$):**
  - Novo módulo puro e SSR-safe `src/core/degrade.ts` (re-exportado em `src/core/index.ts` e `src/index.ts`) com resolução de presets semânticos, validação anti-XSS/CSS-injection (`gradienteSeguro`, `resolverDegrade`) e sincronização declarativa (`aplicarDegradeNoElemento`) aceitando atributos `degrade`, `gradiente`, `gradient` e classes `.degrade` / `.gradiente`.
- **Estilização e APIs de Componentes ($L_3 / L_4$):**
  - Substituição das declarações bloqueantes `background-color: var(--ui-*)` por `background: var(--ui-degrade-interno, var(--ui-*-fundo, var(--ui-fundo-*, var(--ui-cor-*))))` nos CSS dos componentes, preservando variantes `outline`/`ghost`/`transparent`, shimmer de `<ui-skeleton>`, rótulos flutuantes (`<ui-campo-texto>`, `<ui-area-texto>`), chevrons SVG de `<select>` (`<ui-camadas>`, `<ui-tabela-propriedades>`) e recorte de texto por gradiente (`background-clip: text` opt-in no `<ui-texto>`).
  - Exposição de `::part(base)` e subparts estruturais com documentação `@csspart` em `<ui-stat>`, `<ui-avatar>`, `<ui-skeleton>`, `<ui-ribbon>`, `<ui-paleta-ferramentas>`, `<ui-seletor-mapa-base>`, `<ui-canvas-cad>` e `<ui-mapa>`.
- **Testes e Contratos:**
  - Suíte unitária e adversarial em `src/core/degrade.test.ts` e cobertura de tokens, parts estruturais, classes, presets e bloqueio de CSS hostil em `tests/customizacao.test.ts`.

## 2.16.1 — 2026-11-10

### `<ui-tabela-propriedades>`: memória e persistência automática das abas/categorias abertas

- **Memória em execução + persistência no `localStorage`:**
  - Novo módulo puro e SSR-safe `propriedades-persistencia.ts` (`LembrancaCategoriasPropriedades` e helpers de normalização, chave de storage e proteção contra `Object.freeze`, `JSON` corrompido e poluição de protótipo).
  - Preserva automaticamente quais categorias/abas estavam abertas ou fechadas ao reatribuir `categorias` em memória (mesmo com `persistir="false"` ou antes de conectar ao DOM) e entre sessões no `localStorage` usando o prefixo `ui_tabela_propriedades_estado_`.
  - Suporte aos atributos/propriedades `persistir` (padrão `true`; defina `persistir="false"` para manter apenas em memória) e `storage-key` (com fallback para `id` do elemento ou `'default'`, emitindo `console.warn` caso múltiplos painéis persistentes sem identificador compartilhem a mesma chave padrão), alinhado ao contrato de `<ui-camadas>`.
  - A busca/filtragem continua expandindo temporariamente categorias filtradas na visualização sem sobrescrever nem corromper as preferências salvas.
- **API programática e evento unificado (`ui-categorias-estado`):**
  - Novos métodos públicos `obterEstadoCategorias()`, `definirEstadoCategorias(estado, opcoes?)`, `limparEstadoCategorias()`, `limparLembranca()` e `obterChaveStorageAtual()`, além de `expandirTudo()`, `colapsarTudo()` e `toggleCategoria(id)` sincronizados com a lembrança e tolerantes a objetos `Object.freeze`.
  - Emissão do evento `CustomEvent<UICategoriasEstadoDetail>('ui-categorias-estado')` (`{ estado, abertas, fechadas }`) nas alternâncias de abas e ações em lote, com sincronização cirúrgica do DOM (`sincronizarDomCategorias`) para preservar foco de campos em edição.
- **Testes:**
  - Novos testes unitários em `propriedades-persistencia.test.ts` e ampliação das suítes `ui-tabela-propriedades.test.ts` e `ui-tabela-propriedades.regressao.test.ts` (103 testes no módulo).

## 2.16.0 — 2026-11-08

### Customização: classe e formato `squarecircles` (Squircle / Cantos Suaves)

- **Tokens Globais ($L_0$):** Adicionado token `--ui-raio-squircle: 24%` em `src/tokens/spacing.css` e suporte às classes utilitárias/contextuais `.squarecircles`, `.squarecircle`, `.ui-squarecircles` e `.ui-squarecircle` que elevam os raios base e derivam uma escala contínua com curvatura orgânica.
- **Componentes ($L_3$):** Suporte nativo ao formato e classe nos componentes:
  - `<ui-avatar>`: atributo `formato="squarecircle" | "squircle"` e classe `.squarecircle` aplicando o squircle (~24%).
  - `<ui-botao>`: suporte a `:host(.squarecircle)` e `:host([formato="squarecircle"])` (raio refinado para botões e squircle simétrico para variantes `icone` / `icon-only`).
  - `<ui-badge>`: suporte a formato squircle além da tradicional pílula.
  - `<ui-card>`, `<ui-checkbox>`, `<ui-campo-texto>`, `<ui-area-texto>`, `<ui-modal>` e `<ui-alerta>`: cantos suaves estilizados.
- **Testes e Contratos:** Nova suíte em `tests/customizacao.test.ts` e testes de regressão em `src/components/ui-avatar/ui-avatar.regressao.test.ts`.

## 2.15.0 — 2026-11-05

### `<ui-tabela>`: células interativas (botão, checkbox, campo editável) sem perder foco nem texto

- **Rolagem virtual preserva as linhas visíveis:** novo modo `renderBody('rolagem')` (usado pelo scroll e pela rolagem programática). Linhas com o mesmo item, a mesma posição e as mesmas colunas ficam intactas; só as que entram na janela são criadas. O campo em edição mantém o nó, o foco e o texto digitado, e o `render` roda só para as linhas novas.
- **Foco devolvido após renderização completa** (trocar `dados`, filtrar, ordenar): o foco volta ao mesmo controle da mesma linha (achada pelo objeto, pelo `data-id` ou pela posição), com texto digitado, checkbox marcado e seleção de texto de `input`/`textarea`/`select` nativos, se o dado não mudou nesse meio-tempo (senão o dado novo prevalece). A tabela nunca grava nos dados. Novo micro-módulo `tabela-foco.ts`.
- **Cliques em controles não selecionam a linha:** além de `button`, `input`, `select`, `textarea`, `a` e `summary`, agora também `label`, `contenteditable` e elementos com `role` de controle (`checkbox`, `switch`, `radio`, `textbox`, `combobox`, `slider`, `spinbutton`, `menuitem`, `tab`, `link`), como `<ui-checkbox>` e `<ui-switch>`.
- **`render(valor, item, indice, indiceDados)`:** novo 4º argumento com a posição do item em `dados` (estável ao ordenar e filtrar). `indice` continua sendo a posição exibida.
- **Leitor de tela:** a região de anúncio do filtro só é escrita quando o texto muda (antes era reescrita a cada quadro de rolagem com filtro ativo).
- **Atributos:** mudar `aria-label`, `texto-erro` ou `texto-carregando` não recria mais as linhas.
- Testes de regressão em `ui-tabela-robustez.test.ts`; README com o contrato de células interativas.

## 2.14.0 — 2026-11-05

### `<ui-canvas-cad>` & `gerencigeo-canvas`: auditoria, seleção avançada, navegação e HUD de coordenadas

- **Seleção aditiva e subtrativa:** Suporte a `Shift` (adicionar à seleção) e `Ctrl`/`Cmd` (remover/subtrair da seleção) tanto no clique em feições quanto na caixa de seleção por arraste (caixa vermelha estilizada para operação subtrativa).
- **Escape na Edição de Vértices:** Pressionar `Escape` com nó selecionado desmarca o nó; pressionar `Escape` sem nó selecionado cancela a edição e reverte a feição para a geometria original (`cancelar()`).
- **Navegação com Barra de Espaço (`Hand Tool`):** Segurar a barra de espaço permite pan fluido com botão esquerdo do mouse (ideal para notebooks e trackpads), respeitando campos digitáveis.
- **HUD de Coordenadas em Tempo Real:** Rodapé do canvas exibindo coordenadas UTM (Fuso, Hemisfério, Este e Norte formatados no padrão brasileiro) e coordenadas geográficas (Lat/Lon decimais), com suporte ao atributo `sem-hud-coordenadas`.
- **Desempenho & GC:** Otimização de Garbage Collection em `feature_snap.ts` eliminando alocações de arrays e tuplas intermediárias durante o hot-path do cursor; cancelamento de timers concorrentes no hover de feições.
- Testes abrangentes em `tests/canvas-melhorias-auditoria.test.ts`.

## 2.13.0 — 2026-11-05

### `<ui-canvas-cad>`: atributo `qualidade` (`alta` | `media` | `baixa`)

Perfis que priorizam desempenho sobre o visual no canvas (pan/zoom com muitas feições e seleção em lote). `alta` é o padrão e não muda nada. `media` e `baixa` usam o renderizador `canvas` (se `renderizador` não foi dado), marcas de LOD e simplificação em px mais agressivas e zoom em passos maiores; `baixa` ainda usa DPR 1, linhas sem tracejado, sem animação de zoom nem inércia e menos tiles em memória. Tabela completa em `src/gerencigeo-canvas/README.md`.

- Novo módulo puro `qualidade.ts` (`lerNivelQualidade`, `perfilDe`, `modoRenderizadorEfetivo`, `aplicarPerfilAoMapa`); ganchos `MotorFormas.definirQualidade`, `CanvasFormas.definirDprMaximo` e `PintorCanvas2D.definirTracejado`. Propriedades `qualidade` e `perfilQualidade` no componente.
- Mudar o atributo em execução ajusta o mapa (reversível) e recria as camadas de feições; dados, API e eventos não mudam.
- Testes em `tests/qualidade.test.ts` (perfil, motor, pintor, DPR, componente e entradas hostis).

## 2.12.5 — 2026-11-05

### `<ui-camadas>`: mutação de feição atualiza só as linhas afetadas

Antes, cada `adicionarFeicao`/`atualizarFeicao`/`removerFeicao`/`definirFeicoes` redesenhava o painel inteiro (`innerHTML` da árvore e religação de todos os eventos). Agora o DOM é atualizado de forma cirúrgica, mantendo o contrato síncrono (na volta da chamada o painel já está atualizado):

- Só as linhas afetadas são criadas, trocadas ou removidas, na ordem de `host.feicoes`; também são atualizados o chip de contagem da camada e dos ancestrais, o círculo de seleção, o aviso "Exibindo X de Y" (limite de linhas por camada), a linha "Camada vazia" e o rodapé. Foco, rolagem, roving `tabindex` e listeners das linhas existentes ficam intactos.
- Cai no render completo, como antes, quando não pode garantir o mesmo resultado: busca ativa, renomeação inline aberta, drawer da camada afetada aberto, `layerId` inexistente, ids repetidos ou árvore ainda não desenhada. Dentro de `emLote` nada muda (uma renderização completa ao fim).
- Novos micro-módulos: `camadas-linha-feicao.ts` (marcação da linha, do chip, do aviso e da linha vazia, compartilhada com o render completo) e `camadas-atualizacao-incremental.ts` (decisão pura `decidirAtualizacao` + aplicação no DOM). Os ligadores de eventos (`conectarEventosFeicoes`, `conectarArrasteControles`, `vincularRenomearInline`, arraste das feições) passaram a aceitar uma raiz, e o estado do arraste HTML5 subiu para o `CamadasDragDropManager` (linhas novas enxergam o arraste iniciado numa linha antiga).
- Medições e metodologia em `docs/desempenho-feicoes.md`; testes em `ui-camadas.regressao.test.ts`, `camadas-atualizacao-incremental.test.ts` e `tests/feicoes-desempenho.test.ts`. `emLote` continua sendo a forma ideal para cargas grandes.

### `<ui-camadas>`: opacidade, miniaturas e grade de mapas base

Testes em `ui-camadas.regressao.test.ts`:

- **Opacidade fora de [0, 1]:** o drawer mostrava "700%" para `opacity: 7` e "NaN%" para `NaN`; agora exibe o valor limitado a 0–100% (inválido vira 100%), e o slider só emite `ui-camada-opacidade` com valor finito dentro da faixa.
- **Miniatura de mapa base que não carrega** (offline, CSP, link quebrado) vira o placeholder neutro em vez de um card em branco.
- **Grade de mapas base** passa a 3 colunas a partir de 260 px e 4 a partir de 340 px de largura (container query), devolvendo altura à árvore de camadas.

## 2.12.4 — 2026-11-05

Correções do motor do canvas

Revisão profunda do motor sobre o Leaflet (testes em `tests/layer-manager-opacidade.regressao.test.ts`):

- **Opacidade da camada é só do pane:** o `attachMap` e o `importState` agora a aplicam ao pane (antes camadas de feições com `opacidade < 1` apareciam a 100% até o primeiro `setLayerOpacity`), e `tile`, `wms`, linhas e polígonos não a reaplicam nos objetos (antes ela valia duas vezes).
- `importState`, `setLayerOpacity` e `setLayerZIndex` rejeitam `NaN`/valores fora da faixa e itens nulos (antes viravam `z-index: NaN` no pane).
- `MapaCore.init()` repetido fecha o `BroadcastChannel` anterior (vazava um canal por init).
- `CanvasInteracao.ativar()` repetido solta a ativação anterior (caixa de seleção e ouvintes órfãos).
- `CanvasLayerManager.destroy()` zera mapa e contexto: `updateContext` pós-destroy não re-renderiza mais num mapa removido.
- Removido código morto: `layer_defaults.ts`, `layer_state_ops.ts`, `layer_instance_ops.ts` e os helpers sem uso de `layer_pane_ops.ts`.

## 2.12.3 — 2026-10-31

Junta à 2.12.2 o que estava fora do npm: os complementos do `<ui-tabela-propriedades>` (PR #16) e o restante da revisão do `<ui-camadas>`. Corrige também o CI, que falhava desde a 2.12.0.

### `<ui-camadas>`: estado herdado do grupo e robustez

O que a 2.12.0 ainda não cobria (cada item com teste de regressão em `ui-camadas.regressao.test.ts` ou `camadas-drop-ops.test.ts`):

- **Estado herdado do grupo:** sob um grupo oculto, subcamadas e feições ficam esmaecidas (classe `herdado-oculto`) sem mudar o próprio estado; sob um grupo travado, as feições das subcamadas ficam travadas ("Bloqueada pela camada") e a linha da subcamada ganha `herdado-travado`. Vale na renderização e na troca do olho/cadeado do grupo, sem redesenhar a árvore.
- **Camada travada não recebe nem perde feições:** o arraste é recusado e, no "Mover para..." do rodapé, a camada aparece desabilitada com 🔒.
- **Ciclo ao reordenar:** soltar um grupo acima/abaixo de um descendente dele é recusado (antes o grupo virava filho de si mesmo).
- **`localStorage` corrompido** (listas que não são listas, opacidade fora de [0, 1], JSON que não é objeto) não derruba mais o painel: o estado é validado campo a campo (`normalizarEstadoPersistido`).
- `adicionarCamada` com `children` cadastra as subcamadas (antes apareciam na árvore sem existir na lista, e o olho/cadeado delas não respondiam).
- Remover ou trocar as feições solta a âncora do Shift, que não aponta mais para uma feição que saiu.
- `F2`: ao confirmar (Enter) ou cancelar (Esc) a renomeação, o foco volta para a linha.
- O chip de contagem de um grupo soma as feições das subcamadas (o título detalha quantas são da própria camada).
- `aria-level` nos itens da árvore.
- Camada sem itens diz "Camada vazia" (antes, "Nenhum elemento neste grupo"); o aviso "Mostrar mais" perde os estilos inline, que sobrepunham o CSS com tokens já existente.
- O botão "Excluir" do drawer volta ao rótulo original quando a confirmação expira (voltava como "Excluir Camada").

### `<ui-seletor-cor>`

- Removido do DOM por fora (sem `fechar()`), o seletor aberto por `abrirSeletorCor()` mantinha os ouvintes de `window`, e o de teclado continuava engolindo o Esc da página inteira. Agora solta ao desconectar (Regra #2).

### CI

- `package-lock.json` regerado com npm 10: o lock gerado com npm 11 omitia os *peers* opcionais `@emnapi/core`/`@emnapi/runtime`, e o `npm ci` do workflow (Node 20) falhava desde a 2.12.0.

### `<ui-tabela-propriedades>`: complementos à revisão da 2.12.0

**Correções**

- Só focar e sair de um campo numérico não altera mais o valor: um valor com mais casas que `casasDecimais` era arredondado e um número guardado como texto (`"10"`) virava `10`, marcando a linha como alterada e emitindo `ui-propriedade-alterada`.
- `tipoSelecionado` devolve o tipo que o seletor mostra (o primeiro, sem seleção válida), em vez de `''`.

**Melhorias**

- A unidade pode ser digitada junto do número (`"25 mm"`, `"90°"`), e o resultado de uma expressão sai sem ruído de ponto flutuante (`0.1+0.2` = `0.3`). Função pura `interpretarEntradaNumerica(texto, prop)`.
- Prévia visível do resultado ao lado do campo enquanto se digita uma expressão (`= 15`, ou `= ?` se ainda inválida), além do `title`. Expressão inválida volta ao valor e o campo pisca em vermelho (`.ui-prop__editor-input--invalido`).
- Linha alterada ganha uma faixa à esquerda e o botão **↺ Restaurar valor original** (`::part(restaurar)`), que chama `redefinirValor(id)`. `redefinirValor` agora devolve `false` quando não havia o que restaurar.
- `ui-aplicar` traz `alterados` (só o que mudou) além de `valores`; novo tipo `UIAplicarDetail`.

## 2.12.2 — 2026-10-30

### `<ui-camadas>`: cabeçalho e rodapé simplificados

- **Barras unificadas**: cabeçalho (título + contador) e rodapé usam a mesma altura (`--camada-barra-altura`, 28px), coladas nas bordas do painel e com linha divisória de ponta a ponta.
- **Botões sem borda dupla**: olho, chevron, `Grupo` e `Camada` perdem a borda própria; ficam só com fundo sutil.
- **Criação no rodapé**: `Grupo` e `Camada` saíram da toolbar do topo e ficam à direita do rodapé (eventos `ui-camada-adicionar` e `ui-camada-grupo-adicionar` inalterados). Os ids `btn-add-layer` e `btn-add-group` deixam de existir; use `btn-footer-new-layer` e `btn-footer-new-group`.
- **Rodapé enxuto**: o texto "N camadas" virou ícone de camadas + número (o texto fica em `title`/`aria-label`). Saíram o olho e o cadeado coletivos, a bolinha de cor, a métrica de área e o botão "X" (o `Esc` limpa a seleção).
- **Ações em massa**: `visibilidade`, `bloqueio` e `cor` deixam de ser disparadas pelo painel; seguem `mover` e `excluir`. O seletor de camada de destino ocupa o espaço livre.

### `<ui-texto-editavel>` (novo)

- Novo componente de texto editável inline, exportado em `src/index.ts` e registrado em `src/register.ts`.

## 2.12.0 — 2026-10-26

### `<ui-camadas>`: Verificação e Correção Profunda, Robustez e UX Avançada

- **Proteção Numérica e Degradação Graciosa (Regra #0 do AGENTS.md)**:
  - Eliminação de recursão infinita e loops em `construirHierarquiaCamadas` e `achatarCamadas`: proteção com detecção de ciclos via `Set` de nós visitados e quebra do ciclo elegendo a raiz sem perder camadas da árvore nem travar a UI.
  - Correção do cálculo de área geodésica em `camadas-metricas.ts`: substituição da soma de produtos vetoriais de arestas por Shoelace projetado na esfera WGS84 com projeção local ($\phi_m$), blindagem contra `NaN`/`Infinity`, divisão por zero e clamp trigonométrico na distância esférica.
  - Saneamento defensivo em `atualizarFeicaoNoHost`: proteção contra objetos `feicao` nulos ou indefinidos e clonagem segura de propriedades.
- **Persistência Completa de Hierarquia**:
  - `montarEstadoPersistido` e `aplicarEstadoPersistido` agora salvam e restauram `parentId`, impedindo o "desaninhamento" de subcamadas após reload da página. Saneamento preventivo contra reidratação de ciclos (`ehDescendente`).
- **UX de Paginação Incremental ("Mostrar mais")**:
  - Em camadas densas com centenas de feições, o componente limita a renderização inicial a 80 itens por camada e disponibiliza o botão "Mostrar mais (+80)" e o método público `incrementarLimiteFeicoes(camadaId)`.
  - A seleção em intervalo (Shift+Clique) e seleções em lote respeitam estritamente a hierarquia real das subcamadas e o limite visível.
- **Acessibilidade e Atalhos de Teclado**:
  - `F2`: Inicia a renomeação inline da camada ou feição focada.
  - `Ctrl+A` / `Cmd+A`: Seleciona todas as feições visíveis na árvore (respeitando busca ativa e nós colapsados).
  - `Delete`: Aciona o fluxo de exclusão segura das feições selecionadas com confirmação em dois passos.
  - `Escape`: Cancela o estado de confirmação pendente ou fecha o drawer lateral de configurações.
- **Sincronização de Estado e Rodapé**:
  - O alvo de seleção da camada (`ui-target-circle`) agora monitora a subárvore completa (camada pai e subcamadas filhas), aplicando corretamente os estados `selected`, `partial` ou vazio.
  - O preview de cor do rodapé é atualizado com a cor real da primeira feição selecionada.
  - O evento `ui-camada-mover-hierarquia` agora informa `parentAnteriorId` para rastreabilidade e histórico de operações.
  - Adicionado método público `alternarExpansao(camadaId)`.
- **Customização e Shadow Parts (`::part()`)**:
  - Exposição de partes padronizadas: `base`, `corpo`, `toolbar`, `busca`, `arvore`, `grupo`, `camada`, `camada-ativa`, `feicao`, `feicao-selecionada`, `mapas-base`, `rodape`, `drawer`, `resizer` e `botao-expandir`.

### `<ui-tabela-propriedades>`: Verificação e Correção Profunda, Robustez, UX e Acessibilidade CAD/Revit

- **Proteção e Degradação Graciosa (Regra #0 do AGENTS.md)**:
  - Higienização e tolerância a entradas hostis em `categorias` e `tipos` (itens `null`, propriedades sem rótulo ou malformadas são aceitas sem disparar `TypeError`).
  - Blindagem do parser matemático contra divisão por zero, `NaN`, `Infinity` e estouro de pilha por parênteses recursivos profundos (`MAX_PROFUNDIDADE = 64`).
  - Tratamento seguro de `flutuante`: prevenção contra ciclo de recursão de mutação em `attributeChangedCallback`.
- **Motor Matemático e Expressões Inline CAD/Revit (`avaliador-expressao.ts`)**:
  - Suporte a prefixo `=` opcional de fórmula (ex.: `=10.5 * 2 + (4 / 2)`).
  - Suporte completo a números em notação científica (ex.: `1e-5`, `2.5e3`).
  - Correção na avaliação contextual de porcentagem em termos compostos (`100 + 50 * 10% = 105`).
  - Suporte a funções matemáticas avançadas: `min`, `max`, `pow`, `hypot`, `atan2`, `mod`, `trunc`, `sign`, `log`, `ln`, `deg`, `rad`.
  - Preview visual em tempo real no atributo `title` do campo numérico enquanto uma fórmula é digitada (`.ui-prop__editor-input--calculando`).
- **Ergonomia e UX Técnica (AutoCAD, Revit, Blender e Figma)**:
  - Suporte a limites numéricos `min` e `max` em propriedades numéricas (com clamp automático na digitação, no teclado e no scrubber).
  - Suporte a `passo` e `step` customizados para ajuste fino e grosso via setas `ArrowUp`/`ArrowDown` e scrubber.
  - Suporte a aliases `precisao` (para `casasDecimais`) e `aberta` (para `aberto` em categorias).
  - Exibição de dicas técnicas (`dica?: string` em `ItemPropriedade`) no `title` do rótulo e em `aria-description` do editor.
  - Formatação e cópia de valores somente leitura (`readonly`), suportando casas decimais, resolução de labels de seleção e booleanos.
  - Novo método público `redefinirValor(propId)` para reverter uma propriedade individual ao seu valor original sem descartar as demais alterações.
  - Novo botão de limpar busca (`#btn-limpar-filtro`) e atalho `Escape` para limpar o filtro de busca instantaneamente.
  - Busca expandida: agora localiza propriedades também pelo título da categoria (`cat.titulo`) e pelo valor atual.
  - Exibição de estado vazio informativo quando nenhum resultado coincidir com o filtro.
  - Atalho `Ctrl+Enter` / `Cmd+Enter` para aplicar alterações no modo manual.
  - Tecla `Escape` durante a edição de campos numéricos e de texto cancela a alteração sem propagar o evento para modais ou overlays pais.
  - Suporte a `Shift+Enter` para navegar ao editor anterior, e navegação restrita estritamente a editores visíveis de categorias abertas.
- **Acessibilidade e WAI-ARIA**:
  - Splitter vertical (`#splitter`) agora é um separador acessível (`role="separator"`, `tabindex="0"`, `aria-orientation="vertical"`, `aria-valuenow` dinâmico) ajustável via teclado com `ArrowLeft`, `ArrowRight`, `Home`, `End` e `Enter` para restaurar os 45% padrão.
  - Cabeçalhos de categorias (`.ui-prop__categoria-header`) navegáveis por teclado via `ArrowDown`, `ArrowUp`, `ArrowLeft` (recolhe), `ArrowRight` (expande), `Home` e `End`.
  - Correção de contraste para conformidade WCAG AA no tema claro (`[data-tema="claro"]`).
  - Adição de `aria-label` descritivo nos seletores de tipo e de linha.
- **Shadow Parts (`::part()`) e Registro de Aliases**:
  - Exposição completa de shadow parts: `base`, `faixa-estreita`, `cabecalho`, `titulo`, `acoes-cabecalho`, `seletor-tipo`, `filtro`, `filtro-input`, `splitter`, `corpo`, `lista-categorias`, `vazio`, `categoria`, `categoria-aberta`, `categoria-cabecalho`, `categoria-conteudo`, `linha`, `linha-modificada`, `linha-mista`, `rotulo`, `valor`, `editor`, `unidade`, `rodape`, `ajuda`, `desfazer`, `aplicar`.
  - Registro oficial dos Custom Elements aliases `<ui-painel-propriedades>` e `<ui-propriedades>` (classes `UIPainelPropriedades` e `UIPropriedades`), com tipagem completa gerada para HTML nativo, React e Vue.


## 2.11.1 — 2026-10-23

Junta à 2.11.0 o que estava fora do npm (PR #14): o redesign compacto do seletor de cor no estilo Illustrator.

### `<ui-seletor-cor>`: painel mais compacto, campos no estilo Illustrator

- Opacidade e espessura do traçado viram **campos numéricos** compactos (rótulo à esquerda, campo com setas ▲▼ e unidade `%`/`px`), no lugar das faixas deslizantes e dos atalhos (25–100 % e 1–8 px). No campo: ↑/↓ e a roda do mouse (com o campo em foco) somam um passo (1 % ou 0,5 px), Shift soma dez; o valor digitado ("50", "50%", "2,5 px") vale no Enter, no Tab ou ao sair; texto inválido volta ao valor atual sem emitir evento. Enter no campo não fecha o seletor.
- "Sem cor" deixa de ser um botão largo com texto e vira uma amostra quadrada de 30 px (fundo neutro com diagonal vermelha, como o *None* do Illustrator) ao lado do hexadecimal e do seletor do sistema; mantém a classe `.sem-cor`, `data-cor="none"`, `aria-pressed` e o rótulo acessível.
- Saem as amostras "Cores do projeto" e "Paleta padrão". As opções `coresProjeto` e `paleta` de `abrirSeletorCor()`/`configurar()`, a propriedade `coresProjeto` do `<ui-controle-cores>` e a constante `PALETA_CORES_PADRAO` continuam aceitas, mas ficam obsoletas (`@deprecated`) e são ignoradas pelo seletor.

## 2.11.0 — 2026-10-23

### `<ui-canvas-cad>`: personalização da linha padrão (tipos de linha CAD)

- **Tipos de linha estilo CAD** (`tipoLinha`): `continua`, `tracejada`, `tracejada-curta`, `tracejada-longa`, `pontilhada`, `traco-ponto`, `traco-ponto-ponto`, `oculta`, `centro`, `fantasma` e `divisa`. Os nomes do AutoCAD (`Dashed`, `Hidden`, `Center`, `Phantom`...) também valem, inclusive os do editor de tipo de linha do `<ui-tabela-propriedades>`.
- **Novas opções de traço** em `EstiloFeicao`: `tipoLinha`, `escalaTipoLinha` (LTSCALE), `deslocamentoTracejado`, `opacidadeTraco`, `terminacaoTraco` (`arredondada`/`reta`/`quadrada`) e `juncaoTraco` (`arredondada`/`chanfrada`/`angular`). Em `LayerStyleDef`, como padrão da camada: `tipoLinha`, `escalaTipoLinha`, `opacidadeLinha`, `terminacaoLinha` e `juncaoLinha`. Valem nos renderizadores `leaflet` e `canvas`.
- **Linha padrão do componente**: atributos `linha-cor`, `linha-espessura`, `linha-tipo`, `linha-escala`, `linha-tracejado`, `linha-deslocamento`, `linha-opacidade`, `linha-terminacao` e `linha-juncao`, e os métodos `definirLinhaPadrao(opcoes)` / `obterLinhaPadrao()` (tipo `OpcoesLinhaPadrao`). Gravam no estilo de desenho: as feições desenhadas daqui para frente saem com essa linha.
- O conta-gotas copia também as novas opções.
- Entrada hostil: valor inválido não é aplicado (a opção volta ao padrão); cor e tracejado são saneados; `null` remove a opção. Feição selecionada sempre tem traço opaco.
- Utilitários puros em `gerencigeo-canvas`: `TIPOS_LINHA`, `normalizarTipoLinha`, `dashTipoLinha`, `escalaTipoLinhaSegura`, `terminacaoCanvas`, `juncaoCanvas`. `EstiloVetor` ganha os campos opcionais `opacidadeTraco`, `terminacao`, `juncao` e `deslocamentoDash`.
- Guia: [`docs/linha-padrao-cad.md`](docs/linha-padrao-cad.md).

## 2.10.1 — 2026-10-23

Junta à 2.10.0 tudo o que ainda estava fora do npm: a revisão da edição de formas da 2.4.0 (PR #7), a espessura do traço no controle e no seletor de cor e o estado misto do `<ui-tabela-propriedades>` (PR #12). Sai como 2.10.1 a pedido, embora traga novidades.

### `<ui-controle-cores>` e `<ui-seletor-cor>`: espessura do traço

- **`<ui-controle-cores>`**: atributo `espessura-traco`, propriedade `espessuraTraco` (0,5 a 50 px, padrão 2,5) e `obterCores()`/`definirCores()` com a espessura. `ui-cores-change` ganha `espessuraTraco`, o alterado `'espessuraTraco'` e a origem `'espessura'`.
- **`<ui-seletor-cor>`**: controle de espessura do traçado (faixa e atalhos de 1 a 8 px) e prévia antes × depois com a espessura real. Novas opções `espessuraTraco` e `mostrarEspessura` (padrão: só com o alvo Traço). `ui-cor-input`/`ui-cor-confirmar` trazem `espessuraTraco`.
- Utilitário `normalizarEspessura()`: limita a [0,5; 50] px com uma casa decimal; valor inválido vira 2,5. Um atributo `espessura-traco` vazio volta ao padrão (antes da revisão, viraria o mínimo de 0,5 px).
- Página de exemplos: card 17, com controle e seletor ligados, prévia SVG e estado em JSON.

### `<ui-tabela-propriedades>`: estado misto ("Varia") para seleção múltipla



- Com várias formas selecionadas, a propriedade cujo valor difere entre elas exibe **"Varia"**; as iguais exibem o valor comum (como o *\*VARIES\** do AutoCAD).

- Novo valor sentinela `VALOR_MISTO` (`Symbol.for('ui-tabela-propriedades:misto')`) e atalho `misto: true` em `ItemPropriedade`. Funções puras `combinarValores(registros)`, `valorComum(valores)` e `isValorMisto(valor)`: `painel.valores = combinarValores(formas.map(f => f.propriedades))`.

- Novo atributo/propriedade `texto-misto` / `textoMisto` define a palavra exibida (padrão "Varia").

- Todos os editores suportam o estado: texto e número ficam vazios com "Varia" no placeholder; seleção, tipo/espessura de linha e cor CAD mostram uma opção "Varia" não selecionável; booleano fica indeterminado (`aria-checked="mixed"`, o primeiro clique marca todos); cor e somente leitura exibem "Varia". Linha recebe a classe `ui-prop__linha--misto`; cor ajustável por `--ui-prop-misto-cor`.

- Sair do campo sem digitar, apagar o texto, Esc, ↑/↓ e o arrasto do rótulo não alteram um valor misto. Ao editar, `ui-propriedade-alterada` sai com `valorAnterior: VALOR_MISTO`; **Desfazer** volta ao estado misto. Em `ui-aplicar`, as propriedades não editadas continuam com `VALOR_MISTO` — filtre com `isValorMisto()` antes de gravar.


### `<ui-canvas-cad>`: volta a revisão dos modos de edição da 2.4.0

A 2.4.0 e a 2.4.1 foram publicadas no npm, mas a revisão da edição de formas que elas traziam não entrou na 2.5.0 nem nas versões seguintes. Esta versão a traz de volta, portada para os módulos extraídos depois (`cad-feicoes-edicao.ts`, `cad-feicoes-ponteiro.ts` e o novo `cad-feicoes-teclado.ts`) e combinada com a edição da 2.10.0 (alças latentes, ponto médio arrastável, dica do HUD).

**Novidades**

- **Desfazer/refazer/cancelar na edição**: Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y e botões no HUD (100 gestos); **Cancelar** volta à geometria de quando a edição começou. Mudar a geometria por fora recomeça o histórico.
- **Nó selecionado**: clique na alça destaca o nó; Delete/Backspace ou "Excluir nó" o exclui. Recusas (mínimo de nós, ponto, círculo) avisam no HUD.
- **Mais formas de entrar na edição**: **Enter** com uma só feição editável selecionada e botão **Editar** na barra (`ferramentas="editar"` ou `"todas"`; reflete a edição em curso com `aria-pressed`). `cad-edicao-recusada` ganha o motivo `sem-selecao` (botão Editar sem uma feição selecionada), com aviso visível.
- **Novo evento `cad-feicao-duplo-clique`** (cancelável, `{ camadaId, feicao, coordenada }`). O duplo clique sobre a feição continua abrindo o popup, como na 2.8.1 (na 2.4.0 ele abria a edição). Com `preventDefault()` o consumidor assume o gesto, por exemplo chamando `editarVertices()`.
- **Retângulo**: arrastar um canto de um retângulo alinhado aos eixos mantém o retângulo (Shift solta).
- **Fantasmas** não aparecem em segmentos com menos de 24 px na tela e voltam ao aproximar o zoom.
- **Ferramentas de desenho avisam no HUD** quando recusam o clique (círculo abaixo de 2 m, cantos alinhados, centro repetido) ou quando Enter/duplo clique chega com pontos de menos.
- O HUD de edição passa a ter vários botões (Desfazer, Refazer, Excluir nó, Cancelar, Concluir): quem buscava o botão pelo seletor `#cm-vertex-edit-hud button` deve usar `[data-acao="concluir"]`.

**Correções**

- **Círculo**: o popup oferece o botão **Editar**; a alça da borda fica onde foi solta (antes voltava para o leste do centro).
- **Fantasma de inserção**: o duplo clique insere um vértice e não o converte mais em curva (`dblclick` até 600 ms depois da inserção é ignorado).
- **Camada ou feição fechada durante a edição**: ocultar, bloquear ou remover a camada, ou bloquear a feição, encerra a edição (`cad-edicao-concluida`) e tira alças e HUD.
- **Caneta**: o arraste da alça termina com o `mouseup` na janela; soltar o botão fora do mapa não deixa mais a alça seguindo o cursor.
- **Snap em curvas**: feição com `curva` atrai pelos nós (vértice) e pelo meio do trecho curvo; os vértices de apoio amostrados só valem como aresta.
- **Mudança externa no meio do arraste** (outro operador, API): a alça arrastada não é destruída; o gesto em curso vence ao soltar.
- **Tecla S** e **Enter** com vários canvases na página só valem no que está sob o mouse ou com foco. Com um único canvas nada muda.

## 2.10.0 — 2026-10-23

Junta à 2.9.0 o trabalho que tinha ficado fora do npm: o `<ui-area-texto>` e a lapidação dos textos (PR #10), a usabilidade do desenho e da edição de vértices, as curvas Bézier sempre à mão, o painel de camadas no estilo Adobe e a lapidação do `<ui-card>`.

### Novo: `<ui-area-texto>` (alias `<ui-textarea>`) para textos grandes

- Área de texto de várias linhas, form-associated (`name`, `value`, `required`, `minlength`/`maxlength`, `setCustomValidity`, `form.reset()`), com rótulo, ajuda/erro e os mesmos eventos do `<ui-campo-texto>` (`ui-input`, `ui-change`, `input`, `change`).
- `linhas` (1–50, padrão 4), `auto-altura` (cresce com o conteúdo, sem pular a rolagem da página) com `linhas-max` como teto, `redimensionar` (`nenhum`|`vertical`|`horizontal`|`ambos`) e `contador` (usa `maxlength` como limite).
- **Enter insere quebra de linha** e não submete o formulário. **Ctrl/Cmd + Enter** emite `ui-enviar` (`detail: { value }`).
- Acessibilidade: nome acessível pelo `label`, `aria-label` do host, `<label for>` ou `<label>` envolvente; `aria-required`; `aria-describedby` só com a ajuda visível; o contador avisa leitores de tela apenas quando muda de nível (perto do limite, atingido, excedido), não a cada tecla.
- API programática: `focus()`, `blur()`, `select()`, `setSelectionRange()`, `limpar()`, `readOnly`, `minLength`, `maxLength`.
- Parts: `rotulo`, `campo`, `input`, `rodape`, `ajuda`, `contador`. Exportado por `index`, `register` e `forms`.

### `<ui-texto>`: texto longo e lapidação

- **Novo `linhas`:** limita o texto a N linhas (1–50) com reticências; `truncar` continua tendo prioridade. Valores inválidos são ignorados.
- Palavras e URLs muito compridas passam a quebrar (`overflow-wrap`) em vez de estourar o contêiner; `alinhamento="justificado"` usa hifenização.
- O elemento interno expõe `part="base"`. Sem DOM (SSR) o componente fica inerte, sem casts `any`.

### `<ui-campo-texto>`: lapidação

- **`minlength`/`maxlength` inválidos** (`abc`, vazio, negativo) eram repassados ao `<input>` como `NaN`; agora são ignorados, e os getters `minLength`/`maxLength` devolvem `-1` em vez de `NaN`.
- Acessibilidade: `aria-required` no campo obrigatório; `aria-describedby` só referencia a ajuda enquanto ela está visível; a ajuda/erro é uma região `aria-live="polite"`, então mensagens de erro passam a ser anunciadas.
- Ouvintes via `ListenerBag` e temporizador de sincronização cancelado ao desconectar/reconectar (sem `any`).

### Núcleo

- `core/opcoes`: `escolherInteiro` e `inteiroOuNulo` convertem atributos numéricos hostis (`NaN`, `Infinity`, texto, fora da faixa) em inteiros seguros. `sincronizarFeedbackErro` aceita `<textarea>` e um prefixo de classe opcional (padrão inalterado).

### `<ui-canvas-cad>`: usabilidade do desenho e da edição de vértices



- **Esc voltava a falhar depois do primeiro popup.** O Leaflet mantém `map._popup` apontando para o último popup mesmo fechado, e o atalho de teclado do mapa engole o Esc enquanto essa referência existe: com o foco no mapa, o Esc deixava de encerrar a edição de vértices, cancelar a figura em desenho e limpar a seleção. O mapa agora solta a referência no `popupclose` (`src/gerencigeo-canvas/popup_residual.ts`); popup aberto continua fechando com Esc.

- **Enter em botões durante o desenho.** Com uma ferramenta ativa, o Enter era tratado como "concluir" mesmo com o foco num botão (barra de ferramentas, "Sair" do HUD), e o clique do botão não acontecia. O Enter agora fica com botões, links e controles com `role` acionável (`focoEmControleAcionavel`, em `src/core/alvo-digitavel.ts`).

- **Ferramenta ou edição recusada agora avisa.** Sem camada de desenho (ou com camada bloqueada/inválida), e ao recusar a edição de uma feição (bloqueada, com furos, multiparte...), o componente mostra um aviso visível por 5 s e o anuncia na região viva, além de emitir `cad-desenho-recusado`/`cad-edicao-recusada` como antes. **Novo atributo `sem-avisos`**: o consumidor que mostra o próprio aviso a partir dos eventos desliga o do componente.

- **Ponto médio arrastável na edição de vértices.** Arrastar o ponto médio de uma aresta cria o nó já na posição solta (com snap, prévia e HUD ao vivo e um único `cad-feicao-atualizada`); o clique continua inserindo no meio da aresta. Em feição com curva, o nó nasce sobre o traçado e a curva é mantida (antes, inserir um nó numa curva a convertia em poligonal). A dica do HUD passou a mencionar inserir e excluir.

- **Toque.** Um toque que começa numa alça de edição, num ponto médio ou nos HUDs não move mais o mapa junto; alças de Bézier passam a ser tratadas como as demais alças pelo mouse (não iniciam caixa de seleção).

- Testes de regressão em `tests/ui-canvas-cad-edicao.regressao.test.ts`.

### Canvas CAD: curvas (Bézier) sempre à mão



- **Editor de vértices**: as alças de Bézier agora aparecem **sempre**, inclusive em linhas/polígonos retos (alças latentes pontilhadas a 1/3 do vizinho, até 40 nós). Arrastar uma alça converte o nó em curva; `Shift` solta a simetria.

- **Caneta**: as alças das âncoras já colocadas podem ser **ajustadas durante o desenho** (arraste a alça, ou a própria âncora para criar/ajustar a curva dela). `Shift` solta a simetria; o cursor muda ao passar sobre uma alça.

- A dica do HUD de edição junta os gestos das duas mudanças acima (curvar pelas alças, ponto do meio, botão direito para excluir, duplo clique, Shift).

### `<ui-camadas>`: painel de camadas no estilo Adobe

- **Mudança visual:** os selos "✓ Ativa", "N SUB" e "OFICIAL" saem da linha da camada (a informação continua em `aria-current`, na dica da contagem e no marcador da prévia). Quem estilizava `.ui-active-badge`/`.ui-group-badge` precisa revisar.



- **Cor da camada editável**: clicar (ou Enter/Espaço) na barra de cor da linha abre o `<ui-seletor-cor>` ao lado, com prévia ao vivo, "cores do projeto" e Cancelar que restaura. Emite `ui-camada-cor` como antes.

- **Destaque de seleção na cor da camada**: a camada ativa, as feições selecionadas e o alvo de seleção usam a cor da camada (variável `--layer-active-color`, agora definida no grupo e herdada pelas feições).

- **Menos selos**: removidos "✓ Ativa", "N SUB" e "OFICIAL"; a camada ativa é indicada pelo destaque da linha (`aria-current`), a contagem vira um número discreto (a dica traz feições e subcamadas) e só a geometria prévia ganha um marcador.

- Alça de arraste mais estreita (8px, antes 14px).

- Colunas fixas (alça, olho, cadeado, barra de cor) alinhadas à esquerda em camadas, subcamadas e feições; só seta, miniatura e nome recuam com a profundidade, como no Illustrator. A barra de cor não se expande mais ao passar o mouse.

### `<ui-card>`: lapidação



- **Teclado:** Enter/Espaço vindos de um campo ou botão dentro do card não o ativam mais nem têm o `preventDefault` aplicado (antes era impossível digitar espaço num `<input>` dentro de um card `clicavel`). Tecla mantida (`repeat`) e atalhos com Ctrl/Alt/Meta não ativam.

- **Cliques internos:** o clique num ícone SVG dentro de um botão (alvo `<path>`) passou a ser reconhecido como de controle interno; `label`, `summary`, conteúdo editável, `ui-campo-texto` e `ui-segmented` também. Um `<a>`/`<label>` que *envolve* o card não o bloqueia mais.

- **Acessibilidade:** `aria-label` do host dá nome ao card clicável; `focus()` no host foca o card; anel de foco visível (`:focus-visible`, contorno que sobrevive ao modo de alto contraste).

- **Estilo:** o atributo `hidden` passa a esconder o card (o `display: block` do host o anulava); o realce de hover vale só com `(hover: hover)`; `prefers-reduced-motion` desliga transições e deslocamento.

- **Seções:** `[slot="cabecalho|rodape|midia"]` aninhado em um descendente não revela mais a seção do card (só filhos diretos).

- Lógica extraída para `card-interacao.ts` e `card-secoes.ts`; JSDoc de atributos, slots, parts e evento para o manifesto. API pública inalterada (novo observado: `aria-label`).

## 2.9.0 — 2026-10-23

### Junta a 2.8.2 com a linha 2.6.1–2.8.1

- **Atenção a quem instalou a 2.8.2:** ela foi publicada a partir de um branch baseado na 2.6.0 e **não continha** o que saiu na 2.6.1, 2.7.0, 2.8.0 e 2.8.1 (entre outros: `<ui-linha>` e a altura única dos controles; popups e câmera só a pedido no `<ui-canvas-cad>`; busca por nome de camada e mapa base recolhível no `<ui-camadas>`; as correções de robustez e acessibilidade da 2.7.0 em `<ui-tooltip>`, `<ui-modal>`, `<ui-mapa>`, `<ui-tabela>`, `<ui-camadas>` e `<ui-canvas-cad>`). A 2.9.0 traz as duas linhas juntas: tudo da 2.8.1 mais tudo da 2.8.2 (medidas no elipsoide GRS80 e as pendências do ribbon e da paleta).
- As mudanças da 2.8.2 no `<ui-ribbon>` e na `<ui-paleta-ferramentas>` foram portadas para os módulos extraídos na 2.7.0: grupo colapsado, botão dividido e lançador de diálogo em `ribbon-render.ts` (os cliques seguem delegados pelo painel); ativação manual das abas em `ribbon-teclado.ts` (`acaoDaTeclaAba` ganha a ação `ativar`); atalhos compostos e a paleta "dona" dos atalhos em `paleta-atalhos.ts` (`resolverAtalho` aceita o evento de teclado; `paletaDonaDosAtalhos`).

### `<ui-canvas-cad>`: desenho de muitas formas (Fases 0 e 1 do motor de formas)

- **LOD por tamanho em pixels:** feição (linha, polígono, círculo) com diagonal abaixo de 3 px na tela deixa de ser um objeto Leaflet e vira uma **marca de 1–2 px** na cor do preenchimento/contorno, pintada em lote por cor num canvas por camada (`feature_lod.ts`, `renderers/marcas_lod_layer.ts`). O mapa não fica "furado". Sempre em detalhe completo: selecionada (e em edição), com rótulo e em par oficial × prévia; ponto e texto nunca viram marca. Hit-test, snap, caixa, laço e hover seguem na geometria original, então uma feição de 1 px continua clicável. Reavaliado ao mudar de zoom, não a cada pan.
- **Seleção incremental:** `aplicarSelecao` deixou de reconciliar a camada inteira. Só as feições que mudaram de estado são tocadas, e só no estilo (`setStyle`/`setIcon`, sem `setLatLngs`); a camada só é reconciliada quando há ponto sob agrupamento (selecionado sai do cluster). Selecionar 1 feição em 100 mil: de ~60 ms síncronos para ~6 ms (medido no navegador).
- **Simplificação em pixels:** a tolerância de 1,2 px passa a valer para feições com **mais de 8 vértices** (antes 40) em **qualquer zoom abaixo de 17** (antes 12). `simplificarLinha`/`simplificarAnel` ganham o parâmetro opcional `escalaLat` e a tolerância deixa de ser 1/cos(lat) vezes maior na vertical (2× a 60° de latitude).
- **Instrumentação:** `FeicoesLayerRenderer.estatisticas()` ganha `marcasLOD` e `avaliacoesLOD`; novo `idsDesenhados()`. Página de benchmark `bench/bench-formas.html` (rAF por canal de mensagens e `getImageData`, dados sintéticos com semente fixa) para medir mudança de vista, seleção e ocultar/exibir no navegador.
- **Correções (Regra #0):** `feicaoNoPonto` estourava a pilha (`Math.max(...xs)`) em polígono com ~120 mil vértices ou mais; `toleranciaPorZoom(NaN)` colapsava geometrias a 2 pontos; uma feição que o Leaflet recusa (coordenada NaN) derrubava a reconciliação da camada inteira e agora fica sem desenho.

**Mudanças de comportamento**

- Feições minúsculas não estão mais em `grupo.getLayers()` nem em `map._layers`: quem contava camadas Leaflet para medir desenho deve usar `estatisticas()` (o app usa `map._layers` só no benchmark).
- O desenho de feições com mais de 8 vértices é mais simplificado (até 1,2 px de desvio) abaixo do zoom 17. A geometria da feição nunca é alterada.
- O clique numa marca passa pelo hit-test central do mapa (`layer_hit_test`: nova `FonteHit`), não por um objeto Leaflet: uma ação `feicao-clique` por clique, com a mesma ordem das formas (linha antes de área, camada do topo, menor área) e alternância em cliques repetidos sobre marcas empilhadas (até 20).
- Cada camada com marcas ganha um canvas extra (removido quando não há marcas). Não foi consolidado nesta fase.

### Motor das formas headless e renderizador Canvas opt-in (Fases 2 e 3)

- **Novo atributo/propriedade `renderizador`** em `<ui-canvas-cad>`: `leaflet` (padrão, inalterado) ou `canvas`. Com `canvas`, as camadas de feições são desenhadas por um motor próprio em Canvas 2D em vez de um objeto Leaflet por feição. Trocar o valor em tempo de execução recria só as camadas de feições (`CanvasLayerManager.recriarCamadasDoTipo`), mantendo dados e seleção. Valor inválido cai em `leaflet`. Guia: [`docs/motor-formas.md`](docs/motor-formas.md).
- **`estatisticasFeicoes(camadaId)`:** contadores da camada desenhada (`total`, `materializadas`, `marcasLOD`, `clusters`, `avaliacoesLOD` e, no caminho canvas, `desenhadas`, `marcadoresDom`, `canvases`; mais `renderizador`), para diagnóstico e benchmark. `null` se a camada não está desenhada.
- **Motor headless** (`src/gerencigeo-canvas/motor/`, L2, sem DOM e sem Leaflet; roda em Node e serve para Web Worker): `MotorFormas` com `definirCamada`, `definirFeicoes`, `aplicarDelta`, `listaDesenho(vista, { camadas, parte })`, `listaSobreposicao`, `consultarCaixa`, seleção, `previsualizar`, `destacar` e clusters. Estilo resolvido compartilhado pelos dois renderizadores (`estilo.ts`), geometria em `Float64Array` com projeção própria e Douglas-Peucker em px (`geometria-px.ts`), loja + índice + oficial × prévia (`dados-camada.ts`).
- **Novo entrypoint `@thibezer/ui-components-kit/motor`** (`src/motor.ts`): o motor sem o componente. O `check-layers` garante que nada alcançado por ele importa `leaflet` (`dist/motor.js` não importa).
- **Renderizador Canvas** (`renderers/renderizador_formas.ts`, `PintorCanvas2D`): pinta forma a forma, agrupado por estilo, com recorte. **Pan incremental** (`renderers/canvas_formas_leaflet.ts`): o bitmap é deslocado em pixels de mundo e só as faixas expostas são listadas e pintadas. Seleção, hover e edição vão para uma sobreposição única por mapa, sem repintar a base. Clique e hover passam pelo hit-test central (`FonteHit`).
- **Números com GPU** (máquina do dono, canvas × leaflet intercalados; tabelas em `docs/RELATORIO-motor-formas.md`): o canvas fica de 2 a 6 vezes abaixo do leaflet em todos os tamanhos. Mudança de vista: 20 mil em zoom 12, 90–222 contra 473–676 ms; 100 mil em zoom 15, 166–197 contra 811–1 652 ms. Selecionar 2 000 feições numa camada de 50 mil: 114 contra 1 316 ms. As metas absolutas do prompt (zoom 12: 20 mil ≤ 60 ms, 50 mil ≤ 100 ms, 100 mil ≤ 200 ms) não foram atingidas.
- **Desempenho do caminho canvas:** o item da marca de LOD fica em cache por zoom e é reaproveitado no pan enquanto feição, estilo da camada, seleção e destaque não mudam (lista de 100 mil marcas em zoom 12: de ~390 para ~140 ms por mudança de vista, no Node). Canvas em branco (camada sem nada na vista, sobreposição sem seleção) não é mais deslocado, limpo nem redimensionado a cada pan: cada chamada de desenho fazia o navegador reenviar o canvas inteiro ao compositor (1 000 formas em zoom 18: de ~130 para ~30 ms por pan, medido sem GPU). Camada com até 500 itens na vista é repintada inteira no pan em vez de ter o bitmap deslocado (`CanvasFormas.limiteRepintar`, ajustável; também por instância): com poucas formas, deslocar o bitmap de 3072×1920 custava 3–5× mais que repintar e deixava o canvas mais lento que o leaflet (1 000 formas em zoom 12: de ~200 para ~60 ms).
- **Correções** achadas pela suíte de equivalência: marca de LOD antiga ficava na tela quando a feição passava a ponto agrupado (também no caminho `leaflet`); ícone selecionado ou único restante numa célula de cluster sumia no caminho canvas.

**Mudanças de comportamento do caminho `canvas`** (o caminho `leaflet` não muda)

- Preenchimento translúcido é pintado forma a forma: polígonos sobrepostos da mesma camada continuam escurecendo onde se cruzam, como no Leaflet. A ordem de desenho dentro da camada é por grupo de estilo, não por ordem de inserção.
- Há um canvas por camada de feições mais uma sobreposição por mapa (não 2 canvases no total). Opacidade e visibilidade seguem o pane da camada; a sobreposição ignora a opacidade da camada (a seleção aparece sempre cheia).
- Curvas Bézier (`LinhaCurva`/`PoligonoCurvo`), ícone, texto, cluster e rótulo continuam como objetos/marcadores Leaflet dentro do mesmo renderizador.
- As feições não aparecem em `grupo.getLayers()` nem em `map._layers`; use `estatisticasFeicoes()`.

## 2.8.2 — 2026-10-23

> Publicada a partir de um branch baseado na 2.6.0: não inclui a 2.6.1, a 2.7.0, a 2.8.0 nem a 2.8.1. Use a 2.9.0, que junta as duas linhas.

### Canvas de feições: medidas no elipsoide GRS80

- **Distância, comprimento e área** (`feature_metricas`) deixam a esfera de 6371 km: distância pela escala local do elipsoide (M e N) até 0,1° e Vincenty acima disso; área por Σ(λ[i+1]−λ[i−1])·sen φ·M·N/2. Antes o erro chegava a 0,5% na distância e 0,45% na área; agora fica abaixo de 0,01% na área e de 2e-7 na distância curta (linha Flinders–Buninyong confere em milímetros).
- **Deslocamentos, offsets e alça de borda do círculo** (`feature_algoritmos`, `feature_edicao_ops`) usam a mesma escala (`metrosPorGrau`, exportada), para o raio lido da alça bater com o desenhado.

### `<ui-ribbon>` e `<ui-paleta-ferramentas>`: pendências de UX, acessibilidade e robustez

- **Harmonização de bordas, raios e alinhamento vertical no Ribbon**: botões pequenos agora utilizam `--ui-raio-sm` (4px) com `padding: 0 8px` proporcional; colunas de ferramentas recebem `gap: 2px` evitando colisão de cantos arredondados entre itens adjacentes; botões grandes têm altura calibrada em 76px (equivalente a 3 slots de 24px + gaps) com área de itens centrada verticalmente; grupos sem rótulo não geram nó vazio, eliminando o espaçamento inferior fantasma e garantindo margens perfeitamente simétricas.
- **Tooltip estilizado leve (M2)**: substituição do `title` nativo do browser por tooltip no Shadow DOM exibido em `focus-visible` e `pointerover`, com renderização do atalho formatado (`kbd`). Remoção de `aria-label` duplicado em botões que já possuem rótulo visível.
- **Colapso automático de grupos no Ribbon (A4)**: suporte a `prioridade` em `RibbonGrupo` e colapso dinâmico via `ResizeObserver` quando o espaço é insuficiente, transformando o grupo em botão único com flyout (estilo Office).
- **Botão dividido e Lançador de Diálogo (M4)**: suporte a `item.dividido` no ribbon (ação primária + gatilho de menu independente) e botão lançador de diálogo opcional (`grupo.lancadorDialogo`) com emissão do evento `ui-grupo-dialogo`.
- **Atalhos compostos e escopo multi-paletas (M7/B9)**: suporte a atalhos combinados (`Ctrl+Z`, `Shift+V`, `Esc`, etc.) via `correspondeAtalho`. No ribbon, suporte ao atributo `atalhos` e `keytips` (Alt). Conflito entre múltiplas paletas com atalhos na mesma página resolvido via escopo de foco (`:focus-within`) e ordenação DOM.
- **Navegação em grade de 2 colunas (M9)**: em paletas verticais com `colunas="2"`, navegação bidimensional intuitiva com `ArrowUp`, `ArrowDown`, `ArrowLeft` e `ArrowRight` respeitando a ordem visual e layout RTL.
- **Ativação manual de abas (M10)**: atributo opt-in `ativacao-manual` e propriedade `ativacaoManual` no ribbon, onde setas apenas transferem o foco do teclado e Enter/Espaço ativam a aba.
- **Fechamento de menu no window blur (M8)**: removido fechamento indevido em `window blur` para permitir inspeção no DevTools e troca de janelas; menus fecham apenas por clique fora, `Escape` ou rolagem.
- **Exclusividade configurável de ferramentas no Ribbon (B8)**: suporte a `tipo: 'ferramenta'` com seleção única por grupo e propriedade `grupo.exclusivo` (padrão `true`, `false` para múltipla ativação).
- **Submenus aninhados**: suporte a múltiplos níveis de `filhos` dentro de `filhos` na paleta e no ribbon, com abertura/fechamento via `ArrowRight` e `ArrowLeft` (respeitando RTL).
- **Modo controlado sem mutação de dados (A1)**: propriedade `modoControlado` e atributos `modo-controlado` / `copiar-dados` para clonagem profunda na entrada, garantindo que objetos do consumidor não sofram mutações.
- **IDs em SVG inline e allowlist (B1)**: prefixagem de IDs em `<defs>` de ícones SVG (`url(#...)` e `href`) no `svg-seguro.ts` para evitar colisões no DOM, e aviso em console para elementos descartados pela allowlist.
- **SSR e prevenção de layout shift (B9)**: reserva de altura mínima no `:host` do ribbon para evitar Cumulative Layout Shift (CLS) antes da hidratação.

## 2.8.1 — 2026-10-21

### `<ui-canvas-cad>`: popups e câmera só a pedido (como CAD/GIS)

- **Popups sob demanda (mudança de comportamento):** clicar numa feição, vértice, linha ou polígono **não abre mais o popup nem move o mapa** (o Leaflet abria no clique e fazia auto-pan). Abrem com **duplo clique** sobre a camada, por `abrirPopupFeicao(camadaId, id)` ou, no código, por `marcador.openPopup()` fora de um clique. Popups abertos a pedido não fazem auto-pan. Novo atributo/propriedade `popups`: `sob-demanda` (padrão), `automatico` (comportamento antigo: abre ao selecionar uma feição, com auto-pan e `definirMargensPopup`) e `desligado` (clique e duplo clique não abrem). A consulta SIGEF segue abrindo ao clicar (é um pedido explícito). No modo sob demanda, terminar a edição de vértices não reabre o popup.
- **Implementação:** `popup_gate.ts` (`PortaoPopups`, `liberarPopups`, `lerModoPopups`) intercepta `map.addLayer` só para popups e separa clique do mouse de abertura pelo código; `FeicaoPopup` aceita `liberar`; `PonteiroFeicoes.duploClique` e `GerenciadorFeicoes.abrirPopupFeicao`/`aoDuploClique`.
- **`selectPonto(id)` / `selecionarPonto(id)`:** só seleciona. Antes recentralizava o mapa sempre e abria o popup; agora isso acontece apenas com `zoomLevel` informado (pedido de "ir até o ponto").
- **Zoom em passos finos:** `zoomSnap: 0.25`, `zoomDelta: 0.5`, `wheelPxPerZoomLevel: 90` (antes 1, 1 e 60: cada giro da roda saltava um nível inteiro). Zoom fracionário é aceito por simplificação, clusters, densidade e pré-carga de tiles.
- **Botão do meio:** o duplo clique que enquadra (`zoomExtents`) agora exige dois cliques limpos; dois arrastes rápidos em sequência (pan) não enquadram mais.
- **Toque:** removido o zoom próprio da pinça (passos de 1 nível, em paralelo ao `touchZoom` do Leaflet, que também reagia ao mesmo gesto). Um dedo continua arrastando.
- **Não mudou:** `zoomParaFeicao(s)`, `ajustarTudo`, `ajustarCamada`, `fitBounds`, clique em cluster, ação "zoom" do popup e o botão "Enquadrar" seguem como pedidos explícitos. `zoomExtents` continua considerando só os vértices (não as feições).

### `<ui-camadas>`: busca, espaço da lista e documentação de eventos

- **Busca por nome de camada (correção):** o campo "Buscar camada ou feição" só filtrava feições; buscar `eixos` deixava todas as camadas na tela com "Nenhum item correspondente", inclusive a que casava. Agora a árvore mostra só camadas que casam (pelo nome) ou que levam a um resultado, mantendo os grupos ancestrais; um grupo que casa traz suas subcamadas; sem resultado há uma mensagem única (termo escapado). Nova função pura `filtrarCamadasPorBusca()` em `camadas-selecao.ts`; a seleção em intervalo (`Shift`) segue as mesmas linhas.
- **Mapa base recolhível:** novo atributo/propriedade `mapas-base-recolhido` / `mapasBaseRecolhido`, e o cabeçalho "Mapa Base" vira botão (`aria-expanded`) que mostra o mapa ativo. Novo evento `ui-mapas-base-recolhimento` (`{ recolhido }`), só para ação do usuário. Padrão inalterado (aberta).
- **Espaço da lista:** `.ui-panel-box` passa de `min-height: 80px` para `140px`, para a árvore não ficar espremida por rodapé e mapas base em painéis `docked` baixos (o corpo rola abaixo disso).
- **Documentação:** `ui-camada-grupo-adicionar` é emitido com `{ isGroup: true }` (o README dizia `{ grupoId, nome }`); `ui-camada-adicionar` (`{}` ou `{ parentId }`) passa a constar na tabela. Ambos são pedidos: sem handler no aplicativo, os botões não criam nada.

## 2.8.0 — 2026-10-17

### Controles na mesma linha: altura única e `<ui-linha>`

- **Novo `<ui-linha>`** (L3): contêiner que alinha botão, campo, lista, segmented e badge na mesma linha. `tamanho`/`densidade` (`sm|md|lg`), `altura`, `alinhar`, `justificar`, `espaco`, `sem-quebra`, `inline`; filhos ganham largura natural (botão e campo deixam de ocupar 100%), campos e listas ocupam o espaço restante e qualquer filho aceita `expandir`.
- **`tamanho`, `densidade` e `altura` agora funcionam** em `ui-botao`, `ui-campo-texto`, `ui-lista-flutuante` e `ui-segmented` (o README já os documentava, mas só `altura` tinha efeito). Lógica única em `src/core/altura-controle.ts` (exportada em `core`): entrada hostil é descartada, `altura` é limitada a 15–200px.
- **`ui-segmented` segue `--ui-campo-altura`** (antes tinha alturas fixas de 28/36/42px, o que o desalinhava do botão e do campo). O host passou a `inline-flex` com `vertical-align: middle`. `tamanho` inválido não vira mais classe CSS arbitrária (cai em `md`).
- **Escala de tokens** `--ui-altura-sm|md|lg` (26/34/42px). **Mudança de comportamento:** a altura padrão dos controles passou de 15px para `--ui-altura-md` (34px), o valor que o README já descrevia como padrão. Quem quiser o antigo define `--ui-campo-altura: 15px`.
- **`ui-badge[controle]`** assume a altura dos controles (e o alvo de toque mínimo no mobile).
- Hosts `inline` de botão, campo e lista ganharam `vertical-align: middle`.
- Teste de contrato `tests/contrato-linha.test.ts` + regressões; guia em `docs/layout-linha.md`.

## 2.7.0 — 2026-10-17

### `UIBus`: independente do componente de toast

- `src/core/ui-bus.ts` (L1) deixou de importar `ui-alerta` (L3). Novo `UIBus.registrarProvedorToast(fn | null)`; o `ui-toast` se registra sozinho ao ser carregado (`registrarToastNoBus()`).
- **Mudança de comportamento:** quem importar apenas `core/ui-bus` sem carregar `ui-alerta` (ou o pacote principal) passa a ter `UIBus.notificar()` como no-op, sem erro. Exceções do provedor são capturadas (`console.error`).
- Contratos `UIToastOpcoes`/`UIToastAcao` movidos para `src/core/tipos-toast.ts` e reexportados por `ui-alerta` (nomes públicos inalterados).

### `<ui-ribbon>`, `<ui-paleta-ferramentas>` e `<ui-tabela>`: organização interna

- **Sem mudança de comportamento nem de API.** Teclado, renderização, clique longo, atalhos, rolagem de linhas e estados (erro, anúncio do filtro, aria) passam a viver em módulos próprios com testes unitários.

### Componentes simples e de formulário: robustez e acessibilidade

- **`<ui-skeleton>`:** `linhas` é limitado a 100 (um valor enorme derrubava a página). Decorativo por padrão (`aria-hidden`); com `aria-label` vira `role="status"`.
- **Classes por atributo:** `variante`, `cor`, `peso`, `alinhamento` (`ui-texto`), `elevacao` (`ui-stat`, `ui-card`), `variante`/`estilo` (`ui-badge`) só aceitam valores conhecidos; qualquer outro usa o padrão (antes, o texto virava classes CSS arbitrárias).
- **`<ui-avatar>`:** host com `role="img"` e `aria-label` (nome, e o status quando houver) ou `aria-hidden` sem nome; **a imagem interna agora tem `alt=""`** (antes `alt` = nome ou "Avatar"). `aria-label`/`aria-hidden` do consumidor são respeitados. Tamanho numérico aceito entre 8 e 512 px.
- **`<ui-stat>`:** grupo rotulado e indicador de variação como imagem nomeada. **`<ui-card clicavel>`:** `role="button"`, `aria-disabled`. **`<ui-badge>`:** `disabled` desativa o ✕; nome acessível "Remover …".
- **`<ui-radio>`:** o grupo agora acompanha `setAttribute('name')` depois de conectado, mudança de nome e remoção do formulário; o primeiro radio habilitado entra na ordem de Tab.
- **`<ui-checkbox>`, `<ui-switch>`, `<ui-radio>`:** `focus()` no host foca o controle; checkbox e radio passam a respeitar `<label for>`, `<label>` envolvente e `aria-label` (como o switch).

### `<ui-tooltip>` e `<ui-modal>`: correções de comportamento

- **`<ui-tooltip>`:** o clique no gatilho deixa de ser interrompido (`stopPropagation`) e volta a chegar aos ouvintes de ancestrais; `disabled` fecha o balão aberto (e `aberto` + `disabled` não o mostra); ambientes sem `matchMedia` não lançam; o quadro de animação do posicionamento é cancelado ao fechar/desconectar.
- **`<ui-modal>`:** `Shift+Tab` no botão de fechar agora leva ao último controle do conteúdo (antes o foco escapava do modal); `Tab` no último controle volta ao primeiro. O foco real é lido atravessando Shadow DOMs.
- Ouvintes globais de ambos passam a ser gerenciados por `ListenerBag`. Sem mudança de API.

### `<ui-camadas>`: arrastos interrompidos e organização interna

- Desconectar o painel durante a pintura de controles (olho, cadeado, seleção) deixava `user-select: none` no `body` da página e ouvintes em `window`; o gesto agora é cancelado. O mesmo vale para o arraste por toque de camadas.
- Dados com ciclo de `parentId` não travam mais a verificação de descendência ao aninhar camadas por arraste.
- **Sem mudança de API.** Código dividido em módulos de responsabilidade única (renderização, seleção, lembrança, coleções, regras de soltar, renomear, miniaturas e hierarquia).

### `<ui-mapa>`, `<ui-mapa-marcador>` e `<ui-mapa-linha>`: robustez e acessibilidade

- **Segurança:** `cor` do `<ui-mapa-marcador>` era interpolada em HTML/estilo do ícone (injeção de atributo). O ícone agora é montado com DOM e `cor` só aceita hex, `rgb()`/`hsl()` ou nome de cor; outro valor usa a cor padrão (`#00f5a0`; `#3388ff` na linha).
- `lat`, `lng` e `zoom` inválidos (ou fora de -90..90, -180..180, 0..22) caem no padrão em vez de lançar; `espessura` inválida usa 3.
- Desconectar o `<ui-mapa>` antes de o Leaflet carregar não cria mais um mapa órfão. `<ui-mapa-linha>` reaparece quando o mapa é recriado e ignora pares inválidos em `pontos`.
- **Acessibilidade:** o mapa é uma região com nome (`aria-label` do host, padrão "Mapa"; o atributo passa a ser observado); marcadores são focáveis por teclado (`role=button`) e usam `titulo` como nome acessível.

### `<ui-canvas-cad>`: organização interna e acessibilidade

- **Sem mudança de API.** `GerenciadorFeicoes` virou fachada sobre módulos de responsabilidade única (`cad-feicoes-dados`, `-operacoes`, `-versoes`, `-camera`, `-desenho`, `-edicao`, `-consulta`, `-ponteiro`, `-selecao-regiao`, `-tipos`); tipos do Leaflet em `tipos.ts`, `cad-leaflet-adaptador.ts` e `cad-selecao-pontos.ts` substituem casts `as any`.
- **Acessibilidade:** o canvas é uma região nomeada ("Mapa CAD"), a barra rápida é uma `toolbar` com botões nomeados, o botão de snap expõe `aria-pressed` e uma região viva anuncia a seleção ("2 feições selecionadas") e a ferramenta ativa.

### Ferramentas de arquitetura

- `scripts/check-layers.mjs` verifica o DAG L0→L5 resolvendo imports (estáticos, de efeito colateral, re-exports e dinâmicos); `npm run gate` / `gate:full` agrupam as verificações.

## 2.6.1 — 2026-10-17

### `<ui-controle-cores>` e `<ui-seletor-cor>`: revisão de erros e visual

**Correções**

- O botão "sem cor" ficava por cima da amostra do traço e roubava os cliques da metade inferior esquerda dela. As ações (inverter, sem cor, restaurar padrão) agora ficam numa coluna ao lado das amostras, cada uma com a própria área de clique, sem sobreposição.
- `desabilitado` agora desativa todos os botões (antes só bloqueava o mouse: Tab + Enter ainda inverter/limpar/restaurar) e fecha um seletor aberto; remover o atributo reativa o controle.
- Trocar o alvo pelo controle (`alternarAlvo()`, `definirAlvo()`, clique na outra amostra) agora acompanha a aba do seletor aberto, em vez de deixá-las divergentes.
- `fecharSeletor(false)` agora cancela de verdade: as cores iniciais voltam (com um `ui-cores-change` não confirmado) em vez de ficar a pré-visualização aplicada sem nenhuma confirmação.
- `ui-alvo-change` não é mais emitido em duplicidade no documento (o painel do seletor deixou de repassá-lo ao abrir pelo popover; use `aoTrocarAlvo`).
- Espaço/Enter na amostra ativa com o seletor aberto fecham como o clique, e o Espaço não fecha mais o painel recém-aberto em navegadores que disparam o clique ao soltar a tecla.

**Acessibilidade**

- `abrirSeletorCor({ focar: true })` leva o foco ao painel (o controle usa ao abrir por teclado); ao fechar, o foco volta para a âncora. O painel ganha `aria-label` e as amostras da paleta `aria-pressed`.
- O grupo de amostras é anunciado como "Cores de desenho"; a dica/`aria-label` do preenchimento informa a opacidade.

**Visual**

- Amostras maiores (`--ui-controle-cores-amostra`, padrão 26px), coluna de ações alinhada, ícone "padrão" refeito e anel de foco visível.
- Ambos os componentes passam a usar os tokens do kit (`--ui-cor-texto`, `--ui-cor-borda`, `--ui-cor-primaria`…) e acompanham o tema claro; antes eram fixos no escuro.
- Seletor: trilha da opacidade preenchida até o valor, rótulos ORIGINAL/NOVA sempre legíveis, diagonal de "sem cor" igual à do controle, aba de preenchimento "sem cor" com a diagonal vermelha, `prefers-reduced-motion` respeitado e painel reposicionado ao redimensionar a janela.

## 2.6.0 — 2026-10-17

### `<ui-ribbon>` e `<ui-paleta-ferramentas>`: contrato com o consumidor

- **Valor inicial pendente**: `aba-ativa` / `valor` definidos antes de `abas` / `ferramentas` são aplicados quando os dados chegam; `aba-ativa` reflete a aba realmente ativa.
- **`valor = ''` / `limpar()`** removem a seleção da paleta (`ui-change` com `item: null`). Novas propriedades `orientacao`, `colunas`, `tamanho` (paleta) e `compacto` (ribbon); `valor` reflete no atributo usado (`valor` ou `value`).
- **Eventos**: `ui-ferramenta` agora é cancelável (`preventDefault()` reverte toggle/seleção); `definirAbaVisivel` emite `ui-aba-change` quando a aba ativa muda; novo `ui-recolhido-change`; tipos dos eventos no `HTMLElementEventMap` (`FerramentaDetail`, `AbaChangeDetail`, `PaletaChangeDetail`, `RecolhidoChangeDetail`).
- **Foco e roving tabindex**: re-renderizações preservam o foco; o tabindex acompanha o botão focado; `atualizarItem` não recria o DOM para mudanças de estado (paleta) nem para itens de outra aba (ribbon).
- **Menu/flyout**: `menuitemcheckbox`/`menuitemradio` com `aria-checked`, `aria-controls`, foco devolvido ao botão, fecha ao rolar, `ArrowDown` com menu aberto foca o primeiro item.
- **ARIA**: abas/painel ligados (`aria-controls`/`aria-labelledby`), `aria-label` e `rotulo-abas` configuráveis, `FerramentaItem.rotuloAcessivel`, `aria-keyshortcuts`; o nome acessível não cai mais no `id` quando há `rotulo` ou ícone nomeado.
- **Paleta**: grupo pula filho desabilitado/separador; clique longo cancelado ao arrastar; `suprimirClique` não prende mais o clique seguinte; atalhos ignoram `role=textbox` e `aria-modal`.
- `console.warn` para ids duplicados, `ativar()`/`atualizarItem()`/`selecionarAba()` com id inválido.

## 2.5.0

### `<ui-tabela>`: robustez, modo remoto e ordenação

- **Render protegido**: exceção em `coluna.render` deixa só a célula vazia (com `console.error`); o scroll virtual não trava mais após um erro de render.
- **Modo remoto**: `fetchOpcoes` (headers, credentials...), `fetcher` (substitui o `fetch`), `carregarDoEndpoint()`/`recarregar()` resolvem `true`/`false` (antes `void`; nunca rejeitam) e `carregarDoEndpoint(url)` passa a guardar a URL como `src`. `ui-fetch-erro` ganha `origem` (`rede`, `http`, `json`, `render`) e `status`. Novo evento `ui-fetch-cancelado`. Abortar (desconexão ou nova requisição) libera `carregando`; mesma URL em andamento é reaproveitada (sem requisição duplicada ao registrar o elemento depois do HTML).
- **Ordenação**: `ui-sort` agora é cancelável (`preventDefault()` desfaz); atributo/propriedade `ordenacao-remota` para ordenar no servidor. `TabelaColuna.tipo` (`numero`, `data`, `booleano`, `texto`) e `TabelaColuna.comparador`. `Date`, `dd/mm/aaaa` (com `tipo: 'data'`) e booleanos ordenam pelo valor; `Intl.Collator` reutilizado; **nulos ficam sempre no fim** (antes iam para o início em `desc`).
- **Filtro**: ignora acentos; datas entram na busca; `TabelaColuna.textoFiltro` torna pesquisável o texto formatado por `render`; filtra antes de ordenar (mais rápido).
- **Dados do consumidor**: `colunas` é copiado (redimensionar não altera nem falha com objetos congelados/reativos/compartilhados; `tabela.colunas` devolve a cópia interna); entradas `null`/`undefined` em `dados` são descartadas.
- **Seleção**: `id` nulo não marca várias linhas; a identidade do objeto tem prioridade sobre a chave; novo `ui-selecao-atualizada` quando os dados recarregados trazem outro objeto do mesmo registro.
- **Cliques**: botões dentro do shadow DOM de custom elements na célula não selecionam a linha (`composedPath`).
- **Redimensionamento**: clique na alça sem arrastar não emite `ui-column-resize` (antes `"undefined"`); desconectar durante o arraste não bloqueia mais a ordenação; o popover só emite se a largura mudou.
- Eventos do `<ui-tabela>` documentados no README.

### `<ui-tabela>`: estética, usabilidade e acessibilidade

- **Cabeçalho**: sem as larguras fixas de 90px/70px; o vão texto-seta vem de `--ui-tabela-th-gap` (6px) e a seta de `--ui-tabela-th-icone` (16px). Só colunas ordenáveis têm ícone (dois chevrons, o ativo em destaque); `aria-sort="none"` nas ordenáveis inativas. O `sticky` ficou só nos `<th>`.
- **Tokens**: `--ui-tabela-zebra`, `--ui-tabela-hover`, `--ui-tabela-selecionada(-hover)`, `--ui-tabela-cor-foco`. Zebrado visível nos dois temas; texto do botão "Aplicar" usa `--ui-cor-texto-sobre-primaria`. `tabular-nums` e `--ui-fonte-base`.
- **Estados**: erro de carregamento visível (`part="erro"`, `role="alert"`, "Tentar novamente"; atributo `texto-erro`); overlay de carregamento com a cor do tema, `role="status"` e `texto-carregando`; vazio mantém o cabeçalho e o filtro sem resultado usa `texto-sem-resultados` (também anunciado a leitores de tela).
- **Linhas**: `cursor: pointer`, hover só com `(hover: hover)`, foco de teclado (cor do texto) distinto da seleção (primária), texto das células não é selecionado ao clicar (opt-in: `selecionar-texto`).
- **ARIA**: `role="grid"`, `aria-rowcount/colcount`, `aria-rowindex`, `aria-selected` (mantém `aria-current`), espaçadores `aria-hidden`, contêiner `role="region"` com o `aria-label`.
- **Redimensionamento**: toque/caneta (Pointer Events), traço visível em repouso, alça focável (`role="separator"`; ←/→ ajustam, Shift = passo maior, Enter abre o diálogo) e clique na alça não ordena. Diálogo de largura com rótulo, campo numérico, validação inline, posição dentro da janela e retorno do foco.
- `prefers-reduced-motion` (sem transições; spinner lento) e alvos de toque maiores com `pointer: coarse`. Removido o CSS morto do menu de contexto.

## 2.3.0 — 2026-10-14

### Novos: `<ui-controle-cores>` e `<ui-seletor-cor>` (entrada `@thibezer/ui-components-kit/cores`)

- **`<ui-controle-cores>`**: par de cores de desenho no estilo Illustrator. Preenchimento na frente, traço atrás; clique na amostra de trás a ativa, clique no alvo ativo (ou duplo clique, Enter, Espaço) abre o seletor. Botões de canto para inverter, "sem cor" no alvo ativo e restaurar o padrão (`padrao-preenchimento`/`padrao-traco`). Estado misto (`definirMisto()`, mostra `?`) e `so-traco` (esmaece o preenchimento).
- Ações do usuário emitem `ui-cores-change` com `{ preenchimento, traco, opacidade, alvo, confirmado, alterados, origem }` (`origem`: `seletor`, `inverter`, `sem-cor` ou `padrao`): `confirmado: false` é pré-visualização com o seletor aberto; na confirmação, `alterados` lista o que mudou desde a abertura. `definirCores()`, `definirAlvo()` e `definirMisto()` não emitem eventos.
- O kit não registra atalhos de teclado: a aplicação chama `alternarAlvo()`, `inverter()`, `semCor()` e `restaurarPadrao()` e pode mostrar as teclas nas dicas com `atalhos`.
- **`<ui-seletor-cor>`** + **`abrirSeletorCor({ ancora, ... })`**: painel flutuante com abas Preenchimento/Traço (modo `duplo`) ou cor única (`simples`), prévia antes × depois, hexadecimal, seletor do sistema, opacidade do preenchimento, cores do projeto, paleta padrão e "sem cor". Um aberto por vez; Concluir, ✕, Enter no hexadecimal, Esc e clique fora confirmam; **Cancelar restaura todas as cores iniciais** (preenchimento, traço e opacidade); `X` alterna o alvo.
- Utilitários: `normalizarCor()`, `normalizarOpacidade()`, `coresUnicas()`, `PALETA_CORES_PADRAO`.

## 2.2.2 — 2026-10-14

### `<ui-canvas-cad>`: edição de círculo

- `editarVertices` passa a aceitar `Circle`: alça no centro (move o círculo sem mudar o raio) e alça na borda (define o raio; mínimo 0,5 m). O HUD mostra raio e área ao vivo. `pontosDe`/`comPontos` e `pontoDaBordaDoCirculo` tratam o círculo.

### `<ui-camadas>`: arraste sobre controles

- Clicar e arrastar sobre a coluna de olho, cadeado ou seleção aplica a todos os controles percorridos o estado resultante do primeiro, em vez de reordenar a camada.

## 2.2.1 — 2026-10-14

### `<ui-camadas>`: miniatura da feição fiel à geometria

- A miniatura ao lado do nome da feição desenha a geometria real (polígonos com furos, linhas, multi-geometrias), enquadrada com proporção preservada; sem coordenadas, usa o ícone genérico.
- Miniatura maior (20px; 17px no modo compacto).

## 2.2.0 — 2026-10-14

### `<ui-canvas-cad>`: curvas de Bézier de verdade

- A **caneta** deixou de quebrar a curva em trechos retos. Linha e polígono ganham `curva` (lista de nós `{ ponto, entrada?, saida? }`, alças em coordenadas absolutas); o desenho é calculado a cada zoom (`bezierCurveTo` no canvas, comandos `C` no SVG), então a curva continua lisa em qualquer escala.
- `coordenadas`/`aneis` seguem existindo como vértices de apoio amostrados sobre a curva (24 por segmento): métricas, snap, seleção e exportação continuam funcionando sem mudança.
- Entrada: `adicionarFeicao`/`definirFeicoes` aceitam `curva` em linha de uma parte e polígono de um anel; nós inválidos são ignorados e a feição vira poligonal.
- Edição de vértices numa feição curva trabalha com os nós: mover leva as alças junto, inserir divide o segmento sem mudar o traçado (de Casteljau) e excluir remove o nó. A caneta mostra as alças enquanto se arrasta.
- **Alças editáveis**: em feição curva, o editor mostra uma alça arrastável por alça (com haste até o nó). A oposta espelha; segurar `Shift` solta a simetria. Duplo clique num nó alterna canto ↔ suave; numa linha/polígono comum isso converte em curva.
- Curvas não são simplificadas por zoom; `deslocarGeometria` move nós e alças.

### `<ui-camadas>`: aprimoramento do rodapé e hierarquia de camadas (subcamadas e grupos)

- **Rodapé Redesenhado e Dual-Mode**:
  - Resolução dos conflitos e sobreposição de controles visuais (o contador de camadas não colide mais com o botão de visibilidade nem com o seletor de movimentação).
  - **Modo Resumo (sem seleção)**: Exibe contagem limpa e elegante (`X camadas`), tipografia tabular e botões rápidos `+ Grupo` e `+ Camada`.
  - **Modo Ações em Massa (com seleção ativa)**: Habilita barra contextual com botões de visibilidade, trava, exclusão, preview circular moderno de cor em lote com aro brilhante (substituindo o input retangular nativo) e seletor compacto de destino com recuo hierárquico e truncamento seguro.
- **Hierarquia de Camadas e Subcamadas**:
  - Suporte completo a camadas dentro de outras camadas através de `parentId?: string | null`, `children?: CamadaItem[]` e flag `isGroup?: boolean`. Suporte tanto a arrays planos quanto a árvores aninhadas (com achatamento inteligente e reversão automática).
  - **Arrastar e Soltar Hierárquico**: Arraste de camadas para dentro de outras camadas (`drop-into`) na área central da linha para transformar em subcamada, com prevenção automática de ciclos (não permite arrastar um pai para dentro de seus próprios filhos).
  - **Drawer e Ferramentas**: Seletor de camada pai e botão `+ Subcamada` integrados no drawer de configurações; botão `Novo Grupo` na toolbar superior.
  - **Proteção e Cascata**: Colapsar uma pasta/camada pai recolhe todas as suas subcamadas e feições; excluir um grupo promove automaticamente suas subcamadas para o nível raiz para evitar perda de dados.
  - Novos eventos públicos disparados por ação do usuário: `ui-camada-grupo-adicionar` e `ui-camada-mover-hierarquia`.

## 2.1.0 — 2026-10-11

### `<ui-canvas-cad>`: feições genéricas (migração do MapEngine)

Tudo é opt-in: o componente **não cria camadas** de feições sozinho. Pontos, segmentos, vizinhos e SIGEF continuam como antes.

- **Feições**: `definirFeicoes`, `adicionarFeicao`, `atualizarFeicao`, `removerFeicao`, `obterFeicoes`. Point, LineString, Polygon (com furos), Circle (metros) e Text (arrastável), com estilo por feição, ícones SVG, rótulos permanentes (`area`, `extensao`, propriedades) e atualização incremental.
- **Seleção e popup**: clique, Ctrl/Cmd/Shift, caixa Window (E→D) / Crossing (D→E) com toque geométrico real, popup único (`cad-selecao`, `cad-feicao-selecionada`, `cad-feicao-acao`), hit-test unificado entre camadas empilhadas (tolerância em px, alternância de cliques), `cad-feicao-hover` e `cad-feicao-menu`.
- **Desempenho**: índice espacial próprio (sem dependências), culling por viewport acima de 300 feições, clusters de pontos (grade de 55 px), simplificação Douglas-Peucker por zoom. Meta: 100 mil feições.
- **Snap e edição**: snap vértice > ponto médio > aresta (tecla `S`, `Alt` desliga, botão na barra, `definirSnap`); edição de vértices com alças, fantasmas nos pontos médios, exclusão pelo botão direito e HUD ao vivo (`editarVertices`).
- **Ferramentas**: `ponto`, `linha`, `poligono`, `retangulo`, `elipse`, `poligono-regular` (hexágono), `estrela`, `circulo`, `texto`, `caneta` (Bézier), `medir-distancia`, `medir-area`, `dividir`, `selecao-laco`, `conta-gotas`. Atributo `ferramentas` mostra uma barra opcional; `definirFerramenta(nome, { fechar, iniciarEm })`, `definirCamadaDesenho`, `definirEstiloDesenho`. Clicar no primeiro vértice fecha polígono, laço, medir área e caneta (3+ vértices); o botão direito com ferramenta ativa conclui, desfaz o último vértice ou sai; `selecao-laco` seleciona feições dentro do laço e encerra. Utilitários: `gerarBuffer`, `duplicarFeicao`, `juntarFeicoes`.
- **Versões e colaboração**: oficial × prévia (`entidadeId`, `definirPreviasGlobais`, `alternarPrevia`, `cad-previas`); cursores remotos (`atualizarCursorRemoto`, nome escapado e cor só `#hex`).
- **Câmera**: `zoomParaFeicao(s)`, `ajustarTudo`, `ajustarCamada` (ligam camadas e prévias escondidas).
- Exportados pelo entrypoint `./canvas`: modelo `Feicao`, algoritmos (`dividirPoligonoComLinha`, `gerarBuffer`, `juntarLinhas`, `juntarPoligonos`, `ddParaDms`, `dmsParaDd`, `converterComprimento`, `converterArea`...), índice, snap e editores.
- Guia de migração: `docs/guia-migracao-mapengine.md`.

### `<ui-canvas-cad>`: opções para integração agnóstica com aplicações externas

Tudo opt-in: sem os atributos e opções abaixo, o componente se comporta como antes. Detalhes e exemplos em
`docs/guia-migracao-mapengine.md`; eventos em `docs/canvas-cad-eventos.md`; números em `docs/desempenho-feicoes.md`.

- **Montagem só com API pública**: `inicializarAgora(): L.Map | null` (síncrono, idempotente, cancela o agendamento do `connectedCallback`, nunca cria um 2º mapa); atributos `sem-camadas-padrao` (não cria satélite Google, SIGEF/INCRA, homologados, perímetro, vizinhos, vértices nem grade, e o clique nunca consulta o INCRA), `sem-painel-camadas`, `sem-barra-rapida` e `sem-atalho-snap` (a tecla S não alterna o snap desde o primeiro instante); `definirEstilosExternos(css | CSSStyleSheet[] | null)` injeta CSS do app no shadow root (`adoptedStyleSheets`, com `<style>` de reserva; `destroy()` limpa e a reconexão recoloca). Sem referência a `initCAD`/`initTimeout`.
- **Posição dos HUDs**: `definirMargensHud({ topo, base, esquerda, direita })` (px) e as propriedades CSS `--cad-hud-topo/-base/-esquerda/-direita`. Os HUDs de desenho e de edição de vértices usam a mesma regra: centralizados na área visível, com largura/altura máximas e quebra de linha. Padrões = posição antiga (`base: 16`).
- **Linha multiparte (MultiLineString)**: `LineString` aceita `partes: LatLonPar[][]` (ou `coordenadas`). *Decisão:* estender `LineString` em vez de criar um tipo `MultiLineString`, porque quebra menos: `coordenadas` continua existindo (é a 1ª parte) e todo código/consumidor que só lê `coordenadas` segue enxergando uma linha válida; uma parte só normaliza para a linha simples de sempre; nenhum `switch (geometria.tipo)` do consumidor ganha um caso novo. Coberto: normalização, desenho, hit-test (tolerância por parte), caixa Window/Crossing, laço, snap (vértices e arestas de todas as partes, sem aresta entre partes), extensão somada (métricas e rótulo), popup, simplificação por zoom, `obterFeicoes`, `duplicarFeicao`. Recusas com motivo: `editarVertices` → `cad-edicao-recusada` `multiparte`; `juntarFeicoes` → `cad-uniao-falhou` `multiparte`; `dividir` com só multilinhas → `cad-divisao-falhou` `multiparte`; `gerarBuffer` de multilinha devolve `null`. Helpers exportados: `partesDaLinha`, `ehMultilinha`, `criarLinha`.
- **Lote e ordem**: `aplicarLote(camadaId, { adicionar, atualizar, remover }, opcoes)` faz uma regravação e um `aposDados` e devolve `{ adicionadas, atualizadas, removidas, recusadas }`; `adicionarFeicao`/`atualizarFeicao`/`removerFeicao` passam pelo mesmo caminho. O renderizador recebe só a diferença (índice, loja, oficiais e clusters por célula atualizados item a item) e a busca por id é O(1): com 100 mil feições, uma edição caiu de 60–250 ms para ~0,5 ms (ver `docs/desempenho-feicoes.md`). `atualizarFeicao(camadaId, id, parcial, { substituirPropriedades: true })` (e o mesmo em `aplicarLote`) troca as `propriedades` por inteiro em vez de mesclar.
- **`Feicao.oculta`**: não desenha, não seleciona (clique, caixa, laço, hit-test, hover, `selecionarFeicoes`), não atrai snap e fica fora de `ajustarTudo`/`ajustarCamada`; segue nos dados, não encerra a edição de vértices em andamento, não conta como excluída e participa da regra oficial × prévia como as demais. `excluida` mantém o significado.
- **Estilo**: texto com selo (`corFundo`, `corBorda`, `opacidadeFundo`, `raioBorda`; o selo substitui o `halo`) e ponto sem ícone com `corContorno`/`espessuraContorno`, separados do preenchimento. Cores só passam por `corSegura`; números só se finitos.
- **Ferramentas**: `medir-distancia` com 3+ pontos mostra também área e perímetro no HUD e traz `areaM2`/`perimetroM` em `cad-medicao` (sem criar feição); círculo ignora raio < 2 m; `definirOpcoesPopup({ copiarParaAreaDeTransferencia })` torna opcional a escrita da ação "copiar"; evento cancelável `cad-texto-solicitado` (`preventDefault()` + `detalhe.concluir(texto)`) para usar modal próprio. Teste parametrizado cobre as 15 ferramentas: o ouvinte do evento de conclusão pode desativá-las sem efeito colateral e `cad-selecao` nunca sai com a ferramenta ainda ativa quando a seleção é consequência dela.
- **Coordenada (0, 0)**: atributo/propriedade `aceitar-origem` / `aceitarOrigem` (padrão `false`) e `{ aceitarOrigem }` nas funções puras de normalização.

### Correções da revisão dos componentes

- **`<ui-tabela src>`**: deixou de refazer o `fetch` a cada mudança de atributo (chegava a dezenas de requisições); busca só ao conectar e quando o `src` muda. Filtro e ordenação passam a valer juntos, e o filtro olha as colunas declaradas (ignora campos fora delas e objetos).
- **`<ui-camadas>`**: foco do teclado preservado após redesenhar; novo `emLote(fn)` agrupa mutações numa só renderização; `definirCamadas` troca a camada ativa que sumiu; `selecionarFeicao` alcança feições de camadas recolhidas; a ordem enviada pela aplicação vence a ordem salva do usuário quando ela mudou; excluir uma camada apaga o override guardado; aviso no console quando painéis dividem a chave de persistência padrão.
- **`<ui-lista-flutuante>`**: `formReset` volta ao valor inicial mesmo após mover o elemento; `input` antes de `change`; Esc no gatilho, Tab, Home/End e foco devolvido ao gatilho; abre para cima quando falta espaço embaixo.
- **`<ui-seletor-mapa-base>`**: `desabilitado` agora funciona; `selecionar` ignora ids fora da lista; setas/Home/End e foco no mapa ativo ao abrir pelo teclado; miniaturas sem `referrer`.
- **`<ui-canvas-cad>`**: atalhos (`S`, Backspace, Esc) não disparam mais enquanto se digita em campos com shadow DOM; ferramentas funcionam após reconectar o componente; dividir/juntar não perdem a feição original quando o resultado é recusado; `juntarFeicoes` respeita bloqueios; `tamanhoIcone` não numérico não injeta HTML; texto bloqueado e depois liberado persiste o arraste.
- **`<ui-tabela-propriedades>`**: `-2^2` agora vale -4 (o sinal unário pesa menos que a potência).

### ⚠️ Mudanças de comportamento

- Ctrl/Cmd/Shift + clique no vazio **não limpa mais** a seleção de pontos (modo aditivo).
- Clique em marcador DOM não é mais repassado às feições do canvas por baixo.
- `MapaConfiguracoes.magnetSnap` está **obsoleto** e sem efeito (o snap agora é do componente).
- `adicionarFeicao`/`aplicarLote` com um `id` que já existe **substituem a feição no mesmo lugar**; antes ela ia para o fim da lista (mudava a ordem de empilhamento dentro da camada).
- **`cad-medicao`** de `medir-distancia` passa a trazer `areaM2` e `perimetroM` quando a régua tem 3 ou mais pontos (antes só `medir-area` trazia). Quem usava `areaM2 !== undefined` para distinguir o tipo deve olhar `tipo`.
- **Círculo**: o clique que daria raio menor que 2 m é ignorado (antes aceitava qualquer raio > 0). Feições com `Circle` de raio menor continuam válidas na entrada de dados.
- **`dividir`**: se a feição cortada estava selecionada, a ferramenta encerra antes de a seleção mudar (para `cad-selecao` sair sem ferramenta ativa). Sem seleção envolvida, continua ativa para o próximo corte.
- **Ordem do aviso nas medições**: `cad-medicao` agora sai depois de a ferramenta estar pronta para a próxima figura; desativar a ferramenta dentro desse evento deixava a sessão "ressuscitar" (corrigido).
- **HUDs**: ganham `width: max-content`, largura/altura máximas e quebra de linha (o de edição de vértices não quebrava linha). Na posição padrão ficam onde estavam.
- Valores novos nos `motivo` de `cad-edicao-recusada`, `cad-uniao-falhou` e `cad-divisao-falhou`: `multiparte`. Quem faz `switch` exaustivo precisa tratá-lo.
- `selecionarFeicoes` e `alternarSelecaoFeicao` ignoram feições `oculta`.
- `GerenciadorFeicoes.emitir` (uso interno/testes) ganhou um 3º parâmetro opcional `cancelavel` e pode devolver `true` para "cancelado"; o `normalizarFeicaoEntrada`, `normalizarCoordenada` e `parseCoordenada` ganharam um último parâmetro opcional `{ aceitarOrigem }` (compatível).

## 2.0.0

### ⚠️ Mudanças que podem exigir ajuste

- **Tema segue o sistema operacional por padrão.** Antes o kit era sempre escuro. Para manter o escuro fixo, use `<html data-tema="escuro">`. `UIBus.definirTema('auto')` volta a seguir o sistema.
- **Enter em `<ui-campo-texto>` envia o formulário**, como um campo nativo. Formulários com botão `type="submit"` e sem listener de `submit` com `preventDefault()` passam a enviar (e recarregar a página) ao pressionar Enter.
- **`ui-abrir` / `ui-fechar` do modal disparam também ao mudar o atributo `aberto`**, não só pelos métodos `abrir()`/`fechar()`.
- **A seleção de `<ui-tabela>` é mantida ao ordenar, filtrar ou trocar `dados`** (se o item ainda existir). Use `limparSelecao()` para zerar.
- **Variáveis CSS renomeadas:** `--ui-fonte-mono`, `--ui-fonte-familia` e `--ui-fonte-principal` → `--ui-fonte-codigo` / `--ui-fonte-base`; `--ui-radius-*` → `--ui-raio-*`.
- **Cores do tema claro mais escuras** para atingir contraste WCAG AA (primária `#006b40`). No escuro, o botão destrutivo passou para `#d32f2f`.
- Removidos `UIModal._openCount` e o atributo interno `data-scroll-locked`.

### Usuário final

- Textos legíveis nos dois temas (contraste WCAG AA verificado em testes).
- Tabela por teclado: cabeçalhos ordenáveis com Tab + Enter, linhas com setas, Home/End, PageUp/PageDown, Enter para selecionar.
- Modal: foco inicial no conteúdo (ou `[autofocus]`), foco devolvido ao fechar, Esc fecha o modal do topo, segundo modal aberto continua interativo, "✕" oculto com `bloquear-fechamento`.
- Tooltip lido por leitores de tela, fecha com Esc e não some ao levar o ponteiro até o balão.
- Botões só com ícone recebem nome acessível (`aria-label` ou `title`).
- Gatilhos Zero-JS ignoram botões desabilitados ou carregando.
- Correção de segurança: o `label` de campos nunca é interpretado como HTML.

### Desenvolvedor

- **Tipos para React e Vue** gerados a partir do Custom Elements Manifest: `@thibezer/ui-components-kit/tipos-react`, `/tipos-vue` e `/tipos-elementos`.
- **`custom-elements.json`** publicado (campo `customElements`), para IDEs, Storybook e documentação.
- **`::part`** nos 14 componentes principais, com estados (`opcao-selecionada`, `linha-selecionada`).
- **Tokens unificados:** fontes `--ui-fonte-base` / `--ui-fonte-codigo`; escala de raio derivada de `--ui-raio-borda` (`--ui-raio-sm/lg/xl/pill`); novos `--ui-cor-texto-info`, `--ui-cor-texto-sobre-status`, `--ui-cor-fundo-recuado`, `--ui-sombra-sm/md/lg`.
- `<ui-botao>` form-associated: `form="id"`, `<fieldset disabled>`, `name`/`value` no `e.submitter`, `disabled` como propriedade, `click()` no host.
- `UIBus.obterTema()`; `tema:alterado` também quando o sistema troca de tema.
- `<ui-tabela>`: `aria-label` repassado à tabela, `aria-busy` durante o carregamento.
- README corrigido (exemplo React, atributos do catálogo, import map para mapa/CAD via CDN).

## 1.0.0

- Primeira publicação no npm como `@thibezer/ui-components-kit`.
