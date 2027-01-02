# Diário Técnico do Canvas

Registro vivo da evolução, correções de precisão, decisões arquiteturais e próximos passos do ecossistema Canvas do `@thibezer/ui-components-kit` (`<ui-canvas-cad>`, `<ui-canvas-prancha>` e núcleo puro `src/gerencigeo-canvas/`).

## Como registrar novas entradas

1. Adicione sempre a entrada mais recente no topo da seção **Histórico de entradas**, usando o formato `### AAAA-MM-DD — Título curto`.
2. Registre **causa raiz**, **arquivos/módulos impactados**, **efeito prático** e **testes adicionados**.
3. Mantenha o texto objetivo e restrito ao pacote público (não registre código ou fluxos de uso interno fora de `src/`, `docs/` e `tests/`).
4. Atualize o **Radar técnico** sempre que uma limitação conhecida for resolvida ou descoberta.

---

## Mapa rápido de camadas e módulos

| Camada | Diretório / Módulo | Responsabilidade |
| :--- | :--- | :--- |
| **L2 (Núcleo puro)** | `src/gerencigeo-canvas/` | Geometria computacional, métricas elipsoidais (GRS80), conversões UTM/datum (`espaco/`), offset SGL/plano/curvas (`feature_offset*`), cotas, DXF, renderizadores Leaflet (`renderers/`) e núcleo vetorial da prancha em mm (`prancha/`). |
| **L4 (Mapa CAD)** | `src/components/ui-canvas-cad/` | Custom Element `<ui-canvas-cad>`: calibração espacial, HUD de coordenadas, linha de comando, ferramentas de desenho/edição, cotas e importação/exportação DXF. |
| **L4 (Prancha plana)** | `src/components/ui-canvas-prancha/` | Custom Element `<ui-canvas-prancha>`: folha vetorial em mm sem Leaflet, réguas HiDPI, grade recortada ao viewport, guias inteligentes, gestos de transformação e integração com painel de propriedades. |

---

## Histórico de entradas

### 2027-01-02 — Revisão de precisão geodésica/plana e fechamento de lacunas de calibração

**Contexto e causa raiz:** Após a entrega da base de calibração unificada (`5df15d1`), a revisão técnica identificou pontos onde parâmetros calibrados (SGL padrão, `datum`, `altitudeReferenciaM`, `dpiTela`, `origemRegua`, `escalaCartografica` e `toleranciaGuiasPx`) ainda não chegavam de ponta a ponta ou sofriam efeitos colaterais numéricos em curvas suaves e elementos rotacionados.

#### Núcleo geodésico e mapa CAD (`src/gerencigeo-canvas/`, `src/components/ui-canvas-cad/`)

- **Offset SGL padrão sem argumentos:** `offsetParalelo` (`feature_algoritmos.ts`), `ladoEDistancia` e `previaOffset` (`feature_offset.ts`) passaram a usar `{}` como padrão efetivo, garantindo o Sistema Geodésico Local (SGL GRS80) mesmo quando o chamador omite o 4º argumento. Chamadas explícitas com `ESPACO_PLANO` continuam operando em 2D plano.
- **Junção suave de curvas Bézier em SGL (`feature_offset_curva.ts`):** Em coordenadas geodésicas projetadas no SGL, a pequena curvatura local (~`1e-5` rad) disparava o limiar antigo de canto (`1e-6`), dividindo nós suaves em múltiplos vértices de esquadria. O limiar foi elevado para `LIMIAR_CANTO_SEN = Math.sin(Math.PI / 180)` (1°), com fusão explícita de nó suave preservando a continuidade das alças.
- **Grade UTM real respeitando datum e altitude (`renderers/grid_renderer.ts`, `types.ts`):** `CanvasRenderContext` recebeu `datum` e `altitudeReferenciaM`. O `GridLayerRenderer` converte centro, cantos e vértices amostrados entre `SIRGAS2000` e `SAD69`/`SAD69-classico` (usando `ELIPSOIDE_SAD69`), mantendo as linhas da grade alinhadas ao HUD de coordenadas.
- **Propagação de altitude de referência:**
  - `feature_metricas.ts`: `areaDaGeometria`, `extensaoDaGeometria` e `textoRotulo` aceitam `altitudeM`, aplicando `(R+h)/R` para medidas lineares e `((R+h)/R)²` para áreas.
  - `feature_desenho_controle.ts`, `cad-feicoes-desenho.ts` e `cad-feicoes.ts`: `ControleDesenho` recebe `altitudeM` e repassa para medições (`medir-distancia`, `medir-area`), rótulos de segmentos e HUD de desenho.
  - `cad-comando.ts`: `executarComando` aplica `fatorAltitude(alt)` em comandos relativos/polares e repassa `alt` ao `converterDatum`.
  - `ui-canvas-cad.ts`: propaga `datum` e `altitudeReferenciaM` para o contexto do `layerManager` e para as portas de `executarComando`.
- **Exportação DXF (`cad-dxf.ts`):** Passou a usar `partesDaLinha(g)` (suporte correto a multilinhas ao inferir hemisfério/fuso) e `fusoUtmNatural(lon)`.
- **Reset de `fusoUtm` para `'auto'` (`ui-canvas-cad.ts`):** Ao voltar `fusoUtm` para `'auto'`, `context.zonaProjecao` agora é limpo (`undefined`) tanto no controlador quanto na atualização do `layerManager`.

#### Prancha plana (`src/components/ui-canvas-prancha/`)

- **DPI real da tela no zoom (`ui-canvas-prancha-base.ts`):** `definirZoom` e o teto `zoomMaximo` em `ajustarElementos` agora usam `this.c.vista.pxPorMm100` (derivado de `dpiTela / 25.4`) em vez da constante fixa de 96 dpi.
- **Cache da grade por origem (`prancha-render.ts`):** A chave de invalidação da camada base passou a incluir `c.origemMm().join(',')`, garantindo repintura imediata da grade quando `origemRegua` muda.
- **Guias inteligentes (`prancha-gestos.ts`):** `moverGesto` passou a usar `c.toleranciaGuiasPx / c.vista.zoom` (em vez de valor fixo).
- **Redimensionamento local exato em elementos rotacionados (`prancha-comandos-propriedades.ts`):** Para elemento único com rotação oblíqua, alterar largura ou altura escala no referencial local via `caixaOrientada` + `inverter` + `compor`, preservando ortogonalidade (sem cisalhamento) e atingindo exatamente a medida pedida.
- **Painel de propriedades sincronizado com origem e escala (`prancha-painel-propriedades.ts`, `prancha-comandos-propriedades.ts`, `ui-canvas-prancha.ts`):** `categoriasDePropriedades` e `aplicarPropriedade` passaram a considerar `origemMm` e `escalaCartografica` (com ida e volta fiel na unidade ativa) e exibem as dimensões locais reais para elementos rotacionados.

#### Cobertura de testes adicionada

Em `tests/coordenadas-calibracao-auditoria.test.ts` (bloco `Revisão 2027-01-02 — Regressões de SGL, curvas, grade UTM, altitude e prancha`):
- `offsetParalelo` (3 args) e `ladoEDistancia` (2 args) coincidindo com `offsetElipsoide`/`ladoEDistanciaElipsoide`, além de `ESPACO_PLANO` explícito.
- Curva Bézier suave de 8 nós em SGL sem 4º argumento mantendo `<= 12` nós.
- `GridLayerRenderer` em São Paulo comparando `SIRGAS2000` vs `SAD69-classico` (deslocamento ~65 m e vértices com erro < 1 mm).
- `altitudeM = 1000` em `areaDaGeometria`, `extensaoDaGeometria`, `textoRotulo`, `executarComando` (`1000<0` com azimute e `utm` em `SAD69-classico`) e `ControleDesenho` (`medir-distancia` / `medir-area`).
- Prancha: `dpiTela: 144` com `definirZoom(100)`, invalidação de `pinturasBase` ao mudar `origemRegua`, `moverGesto` respeitando `toleranciaGuiasPx`, redimensionamento exato de elemento rotacionado 30° e ida e volta de `origemRegua`/`escalaCartografica` em `cm`.

---

### 2027-01-01 — Commit `5df15d1` (Auditoria inicial de precisão geodésica, calibração unificada e SRP)

Resumo consolidado da base registrada na seção `3.0.1` do `CHANGELOG.md`:
- **Offset e elipsoide:** adoção de SGL GRS80 como base de cálculo de offset, com suporte a `altitudeM` e `referenciasAltitude`.
- **UTM, datum e leitura de coordenadas:** normalização de Δλ no antimeridiano, proteção de `fusoUtmNatural(NaN)`, suporte a `SAD69-classico` (IBGE R.PR 1/2005) e `converterDatum`, melhorias de validação em `dms.ts`, `wkt.ts` e `formatUTM`.
- **Métricas, círculos, cotas e DXF:** desdobramento do antimeridiano em áreas, fallback esférico de Vincenty para pares antipodais, alinhamento de envelope do círculo ao elipsoide GRS80, DXF `local` em escala GRS80, cotas horizontais simétricas e ângulo real no terreno.
- **Renderizadores e interação:** grade UTM real, correção de *stale rAF* e escala CSS no HUD/ponteiro/seleção por caixa, snap em furos de polígonos e pontos na origem `(0, 0)`.
- **Calibração unificada:** contratos `CalibracaoEspacial` (`<ui-canvas-cad>`) e `CalibracaoPrancha` (`<ui-canvas-prancha>`), propagação para HUD, cotas, grade, linha de comando, DXF, réguas HiDPI e SVG.
- **Arquitetura SRP:** extração de módulos puros compartilhados (`src/core/texto-seguro.ts`, `espaco/mercator.ts`, `espaco/coordenadas.ts`, `espaco/calibracao.ts`, `wkt.ts`, `popup-acoes-dom.ts`, `cad-calibracao.ts`, `cad-hud-coordenadas-dom.ts` e `prancha-calibracao.ts`).

---

## Radar técnico / Próximas melhorias conhecidas

- **Círculo geográfico no DXF:** hoje aproximado por escala de meridiano/elipsoide no ponto central; avaliar opção de exportação como elipse ou polilinha densificada quando a distorção entre eixos em latitudes extremas for relevante.
- **Altitude no deslocamento de blocos compostos:** propagar `altitudeReferenciaM` de forma consistente nas operações de deslocamento em lote de blocos compostos.
- **Metadados na exportação:** considerar inclusão opcional de comentários/metadados de escala cartográfica, datum e altitude de referência ao exportar DXF e SVG.
- **Unificação de helpers UTM:** consolidar chamadas legadas remanescentes de conversão UTM diretamente sobre `src/gerencigeo-canvas/espaco/utm.ts`.
