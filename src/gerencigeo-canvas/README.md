# GerenciGeo CAD Canvas (Módulo Importado)

Este diretório contém a importação estruturada e desacoplada do ecossistema de mapa e canvas CAD do **GerenciGeo**, preparado para futura transposição para Web Components (`<ui-canvas-cad>` / `<ui-mapa>`).

---

## 🏛️ Arquitetura dos Módulos

```
src/gerencigeo-canvas/
├── types.ts                # Interfaces: Ponto, Segmento, BancoPonto, Confrontante, MapaConfiguracoes
├── utils.ts                # Sanitização e escape HTML (escapeHtml), formatadores
├── mapa_config.ts          # MapaConfigManager (Singleton localStorage gerencigeo_mapa_config)
├── mapa_pontos_shapes.ts   # Gerador de SVGs e formatos vetoriais (circle, cross, square, diamond, circle-dot)
├── mapa_core.ts            # Leaflet, Google Satélite, WMS SIGEF, arquitetura de Panes e Toolbar unificada
├── canvas_interacao.ts     # Mesa CAD: Pan na rodinha, Zoom Extents duplo-clique, Seleção Window/Crossing, ESC
├── mapa_linhas.ts          # Segmentos LA1/LN1, fechamento inteligente multi-matrícula, poligonal homologada
├── mapa_marcadores.ts      # Marcadores Rovers/PPP/Físicos, confrontantes vizinhos e polígonos WKT
├── mapa_controller.ts      # GerenciGeoMapaController (Orquestrador unificado)
├── canvas_styles.css       # Estilização completa: Popups compactos dark glass, toolbar, seleções, panes
├── index.ts                # Ponto de entrada e re-exportação pública
└── README.md               # Esta documentação
```

---

## 🧭 Pilares Técnicos Importados

### 1. Núcleo Cartográfico e Gerenciamento de Panes (`MapaCore`)
- **Instância Leaflet:** `preferCanvas: true`, `maxZoom: 28` (`ZOOM_MAXIMO_MAPA`), `scrollWheelZoom: true`, zoom em passos finos (`zoomSnap: 0.25`, `zoomDelta: 0.5`, `wheelPxPerZoomLevel: 90`; ver `zoom_opcoes.ts`).
- **Popups sob demanda (`popup_gate.ts`):** o clique seleciona e não abre popup nem move o mapa. O duplo clique sobre a camada (ou `abrirPopupFeicao`) abre, sem auto-pan. Modos `sob-demanda` (padrão), `automatico` (Leaflet original) e `desligado`; atributo `popups` do `<ui-canvas-cad>`.
- **Camadas Base:** Google Satellite Híbrido com controle de opacidade + WMS INCRA/SIGEF (`certificada_sigef_particular_pr`).
- **Arquitetura de Panes com Z-Index estrito:**
  - `sigefPane` (z-index: 390): WMS do acervo fundiário (abaixo das linhas do imóvel).
  - `perimetroPane` (z-index: 450): Linhas de divisas físicas e polilinhas temporárias.
  - `verticesPane` (z-index: 650): Marcadores de vértices clicáveis.
  - `overlayPane` (z-index: 650): Confrontantes e caixas de seleção.
- **Barra Unificada no Canvas:** Botão de Configurações (engrenagem) e Bússola Norte com função de recentralização.

### 2. Motor de Interações Estilo AutoCAD (`CanvasInteracao`)
- **Pan Dinâmico:** Botão do meio (Scroll Wheel Drag) com cursor `grabbing`.
- **Zoom Extents:** Duplo clique na rodinha do mouse (`< 300ms`) executa `fitBounds`. Só vale para dois cliques limpos: dois arrastes seguidos são pan e não enquadram.
- **Toque:** um dedo arrasta (pan); a pinça e o pan de dois dedos são do `touchZoom` do Leaflet (antes havia um segundo tratador que também dava zoom, de 1 em 1 nível).
- **Janelas de Seleção Retangular:**
  - **Window Selection (Esquerda $\to$ Direita):** Caixa Azul Sólida (`#06b6d4`) — apenas vértices 100% contidos.
  - **Crossing Selection (Direita $\to$ Esquerda):** Caixa Verde Tracejada (`#10b981`) — qualquer vértice interceptado.
- **Supressão de Cliques Indesejados:** Desativa temporariamente `pointer-events` nos panes de vértices durante arrasto de seleção.
- **Teclado:** Tecla `ESC` limpa a seleção ativa imediatamente; `Ctrl`/`Cmd` ativa seleção aditiva múltipla.

### 3. Renderizadores Vetoriais (`MapaLinhas` e `MapaMarcadores`)
- **Linhas (`mapa_linhas.ts`):**
  - `plotSegmentos`: Plota divisas reais com tipos de limites SIGEF (`LA1` verde contínuo, `LN1` azul tracejado).
  - `plotPolilinhaTemporaria`: Reconstrói e fecha automaticamente a poligonal $P_n \to P_{n+1} \to P_1$, com agrupamento inteligente por matrícula.
  - `plotPoligonalHomologada`: Plota o perímetro oficial registrado no SIGEF com marcadores âmbar (`H`).
- **Marcadores (`mapa_marcadores.ts` & `mapa_pontos_shapes.ts`):**
  - SVGs dinâmicos via código (`circle`, `cross`, `square`, `circle-dot`, `triangle`) com cores temáticas:
    - Rovers: `bg-mint-vibrant` (`#00f5a0`)
    - Bases PPP: `bg-indigo-500` (`#6366f1`)
    - Bases Físicas: `bg-rose-500` (`#f43f5e`)
  - Confrontantes vizinhos em roxo (`#a855f7`) com ações de "Integrar ao Levantamento" ou "Ocultar".

### 4. Configurações e Preferências (`MapaConfigManager`)
- Singleton persistido no `localStorage` (`gerencigeo_mapa_config`).
- Controla: espessuras das divisas e fechamento, estilos e tamanhos por tipo de marco (M, P, V), opacidade do satélite, mira/crosshair e snap magnético.

### 5. Estrutura DOM & CSS (`canvas_styles.css`)
- Suporte a `.map-container-wrapper` e `#mapa-triagem`.
- Suporte a splitters de redimensionamento (`.row-splitter`, `.col-splitter`) com `--table-area-h` e `--props-panel-w`.
- Responsividade via eventos `invalidateSize()`.

---

## Feições genéricas (migração do MapEngine)

Além de pontos/segmentos/vizinhos, o módulo trata **feições genéricas** (`Feicao`: Point, LineString, Polygon, Circle, Text).
Nada é criado por padrão: o consumidor escolhe as camadas (`definirFeicoes`). Plano, decisões e limitações:
[`docs/plano-migracao-canvas-cad.md`](../../docs/plano-migracao-canvas-cad.md). Equivalência de API:
[`docs/guia-migracao-mapengine.md`](../../docs/guia-migracao-mapengine.md). Eventos: [`docs/canvas-cad-eventos.md`](../../docs/canvas-cad-eventos.md).

| Arquivo | Papel |
|---|---|
| `feature_types.ts`, `feature_adapters.ts` | Modelo `Feicao`, normalização de coordenadas/anéis e adaptadores dos dados antigos |
| `renderers/feicoes_renderer.ts` | Desenho, atualização incremental, seleção visual, culling por viewport, clusters, simplificação por zoom |
| `feature_indice.ts`, `feature_cluster.ts`, `feature_simplificacao.ts` | R-tree (STR) sem dependências, agrupamento por grade de 55 px, Douglas-Peucker com tolerância de 1,2 px (feição com mais de 8 vértices, abaixo do zoom 17) |
| `feature_lod.ts`, `renderers/marcas_lod_layer.ts` | LOD por tamanho em px (puro): feição com diagonal < 3 px vira marca de 1–2 px, pintada em lote por cor num canvas por camada; Web Mercator própria (`projetarMercator`) |
| `layer_hit_test.ts`, `feature_amostra.ts` | Hit-test unificado (tolerância em px, prioridade, alternância de cliques); feição sob um ponto |
| `feature_selecao.ts`, `feature_caixa.ts`, `feature_popup.ts` | Seleção única/múltipla, caixa Window/Crossing com toque geométrico real, popup único |
| `feature_snap.ts`, `feature_edicao_ops.ts`, `feature_editor_vertices.ts` | Snap (vértice > meio > aresta), operações de vértices, editor com alças e HUD |
| `feature_edicao_nos.ts`, `feature_editor_painel_no.ts` | Edição fina de curvas: tipo do nó, alça por comprimento/azimute, moldar segmento, arco por raio, concordância (puras) e o painel do nó no HUD |
| `feature_desenho.ts`, `feature_desenho_controle.ts`, `feature_algoritmos.ts` | 11 ferramentas, caneta Bézier, medição, divisão/junção/buffer/offset paralelo/deslocamento, unidades, DD ⇄ DMS |
| `dxf/` | Importação e exportação DXF (puro); ver [`docs/dxf.md`](../../docs/dxf.md) |
| `feature_versoes.ts`, `feature_cursores.ts`, `feature_metricas.ts` | Oficial × prévia, cursores remotos, áreas/comprimentos/formatação pt-BR |
| `espaco/` | Espaço de coordenadas: `ESPACO_GEOGRAFICO` (padrão de todo o núcleo, bit a bit igual ao comportamento anterior) e `ESPACO_PLANO` (folha em mm, y para baixo); matriz afim 2D. Ver [`docs/canvas-prancha.md`](../../docs/canvas-prancha.md) |
| `prancha/`, `feature_historico.ts` | Núcleo puro da `<ui-canvas-prancha>`: elemento gráfico em mm, formas paramétricas, transformações e alças, hit-test/caixa/laço/índice, snap, edição de âncoras, pré-definições; histórico genérico de desfazer/refazer |
| `booleanas/`, `prancha/pathfinder.ts` | Operações booleanas de polígonos (unir, subtrair, interseção, excluir), genéricas e puras: divisão de arestas, classificação pelo número de voltas, montagem com furos. A prancha adapta os elementos (Pathfinder) |
| `prancha/aparencia_estilo.ts`, `pintura_*.ts`, `exportar_svg.ts` | Aparência resolvida (fonte única de estilo), plano de pintura, pintor `desenharElementos` (contrato `ContextoPrancha2D`: tela e PDF com o mesmo código; gradiente e texto opcionais com degradação) e exportação SVG saneada |

### Motor das formas e renderizador Canvas (`renderizador="canvas"`)

Caminho opt-in que desenha as camadas de feições sem um objeto Leaflet por feição. Arquitetura, contratos e decisões:
[`docs/motor-formas.md`](../../docs/motor-formas.md). O padrão continua `leaflet` (`feicoes_renderer.ts`).

| Arquivo | Papel |
|---|---|
| `motor/tipos.ts` | Contratos: `Vista`, `ItemDesenho`, `ListaDesenho`, `DefCamadaMotor`, `DeltaMotor`, `EstatisticasCamada` |
| `motor/motor-formas.ts` | `MotorFormas` (puro, sem DOM nem Leaflet): `listaDesenho(vista, { camadas, parte })`, `listaSobreposicao`, `consultarCaixa`, seleção, `previsualizar`, `destacar`, clusters |
| `motor/dados-camada.ts` | Loja da camada, índice espacial, oficial × prévia e aplicação de delta |
| `motor/estilo.ts` | Estilo resolvido, compartilhado pelos dois renderizadores |
| `motor/geometria-px.ts` | Projeção em `Float64Array`, Douglas-Peucker em px, raio de círculo em metros |
| `renderers/renderizador_formas.ts` | `PintorCanvas2D`: pinta a lista forma a forma, por grupo de estilo, com recorte opcional |
| `renderers/canvas_formas_leaflet.ts` | `CanvasFormas` (`L.Canvas`): canvas por camada com pan incremental (desloca o bitmap e pinta só as faixas expostas) e zoom pelo bitmap escalado com redesenho adiado |
| `renderers/agenda_fatias.ts` | `AgendaFatias` / `agendaFormas`: trabalho em fatias por quadro (rAF) e no ocioso, cancelável por chave (redesenho, marcadores DOM, aquecimento de zooms) |
| `renderers/feicoes_canvas_renderer.ts` | Ponte Leaflet: canvas por camada + sobreposição por mapa, marcadores DOM, curvas híbridas, `FonteHit` |
| `renderers/feicoes_despachante.ts` | Registrado para o tipo `feicoes`; escolhe `leaflet` ou `canvas` pelo contexto (`lerModoRenderizador`) |
| `renderers/marcadores_feicoes.ts`, `renderers/selecao_visual.ts` | Ícones dos marcadores DOM (ponto com ícone, texto/selo, cluster) e seleção visual por camada, que sobrevive a ocultar/exibir e à troca de renderizador (comuns aos dois caminhos) |
| `renderers/renderizador_feicoes_tipos.ts` | Contrato `IRenderizadorFeicoes` e `EstatisticasFeicoes`, comum aos dois caminhos |

O motor sai sozinho em `@thibezer/ui-components-kit/motor` (`src/motor.ts`), sem Leaflet: dá para rodá-lo em Node ou num
Web Worker.

### Perfis de qualidade (`qualidade="alta|media|baixa"`)

`qualidade.ts` (puro, sem Leaflet) define três perfis que trocam fidelidade visual por desempenho no `<ui-canvas-cad>`. O
padrão `alta` é o comportamento de sempre. O foco é pan/zoom com muitas feições e a seleção em lote.

| | `alta` (padrão) | `media` | `baixa` |
|---|---|---|---|
| Renderizador, se `renderizador` não foi dado | `leaflet` | `canvas` | `canvas` |
| DPR máximo dos canvases de feições | retina (2) | retina (2) | **1** (4× menos pixels em tela retina) |
| LOD: diagonal abaixo da qual vira marca | 3 px | 6 px | 10 px |
| Tolerância da simplificação (px) | 1,2 | 2 | 3 |
| `dashArray` (tracejado) | sim | sim | **não** (linha contínua) |
| Animação de zoom/fade/marcadores, inércia | sim | sim | **não** |
| `zoomSnap` / `zoomDelta` | 0,25 / 0,5 | 0,5 / 0,5 | **1 / 1** (o cache do motor é por zoom) |
| `keepBuffer` dos tiles | 16 | 8 | 4 |

- O atributo `renderizador`, quando dado, sempre vence o padrão do perfil. Com `renderizador="leaflet"` valem só as opções
  do mapa (animações, zoom e tiles); LOD, DPR e tracejado são do caminho `canvas`.
- Mudar o atributo em execução ajusta o mapa na hora (`aplicarPerfilAoMapa`, reversível: o que o Leaflet calculou na criação
  é guardado e restaurado) e recria as camadas de feições; API, eventos e dados não mudam. Hit-test, snap e seleção usam a
  geometria original, então uma feição que virou marca continua clicável.
- `MotorFormas.definirQualidade({ limiteMarcaPx, toleranciaPx })` e `CanvasFormas.definirDprMaximo(1|2)` são os ganchos de baixo
  nível; valor inválido mantém o atual.

### LOD por tamanho em pixels (marcas)

Feição (linha, polígono ou círculo) cuja **diagonal** na tela fica abaixo de `LIMITE_MARCA_PX` (3 px) não vira objeto Leaflet:
é desenhada como marca de 1–2 px na cor do preenchimento/contorno, em lote por cor (`fillRect`), num canvas único da camada
(`CamadaMarcasLOD`, dentro do sub-pane de polígonos, com `pointer-events: none`). O mapa não fica "furado": o operador vê a
densidade. Regras:

- usa a diagonal, não a área: linha longa e fina (área ~0) continua visível;
- **sempre em detalhe completo**: feição selecionada (a em edição é sempre selecionada), com rótulo (`mostrarRotulo`) e em
  par oficial × prévia; ponto e texto nunca viram marca (já têm a regra de cluster);
- hit-test, snap, caixa, laço e hover usam a geometria **original** (índice + `feicaoNoPonto`): uma feição de 1 px continua
  clicável. O clique das marcas entra no hit-test central do mapa (`layer_hit_test.ts`, `FonteHit`) junto com o das formas:
  uma ação por clique, linha antes de área, camada do topo, alternância em cliques repetidos;
- o resultado é guardado por (feição, zoom): reavaliado ao mudar de zoom ou de geometria, não a cada pan;
- mapa sem vista (zoom desconhecido) não aplica LOD; opacidade e z-order seguem o pane da camada (opacidade de grupo).

`FeicoesLayerRenderer.estatisticas(grupo)` devolve `total`, `materializadas`, `marcasLOD`, `clusters` e `avaliacoesLOD`;
`idsDesenhados(grupo)` lista quem é forma e quem é marca. Benchmark no navegador: `npm run dev` e
`/bench/bench-formas.html` (`await __bench.rodar({ tamanhos: [20000], zooms: [12, 15, 18] })`); resultados em
[`docs/desempenho-feicoes.md`](../../docs/desempenho-feicoes.md).

Limitações conhecidas: contas geométricas em projeção local (glebas, não escala continental); polígonos com furos não são
editados nem divididos; a junção de polígonos usa ponte (não faz união booleana de áreas sobrepostas); a coordenada (0, 0)
exata é descartada (placeholder de erro, herdado de `parseCoordenada`).

---

## Web Component
O módulo é empacotado em `<ui-canvas-cad>` (`src/components/ui-canvas-cad`), que recebe `pontos` e `segmentos` por propriedades
e dispara `CustomEvent`s: `ui-ponto-selecionado`, `ui-camadas-alteradas` e os eventos `cad-*` das feições.
O evento global `gerencigeo:ponto-selecionado` (window) continua sendo emitido pela mesa CAD antiga.

### Ocultar rótulos (`sem-rotulos`)

- O atributo booleano `sem-rotulos` (propriedade `rotulosVisiveis`) do `<ui-canvas-cad>` oculta todos os rótulos das feições de uma vez, nos dois renderizadores. Não mexe na flag `mostrarRotulo` de cada feição: ao tirar o atributo, voltam os que estavam ligados. Recria as camadas de feições; API, eventos e dados não mudam.
- `MotorFormas.definirRotulosVisiveis(boolean)` é o gancho de baixo nível; `CanvasRenderContext.rotulosVisiveis` leva o estado aos renderers.
