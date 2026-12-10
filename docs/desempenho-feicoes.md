# Desempenho das camadas de feições

Meta do kit: camadas de **100 mil feições** com edição fluida. Esta página registra o que foi medido e o que mudou na 2.1.0.

## O que mudou

Antes, `adicionarFeicao`, `atualizarFeicao` e `removerFeicao` copiavam a lista inteira, e o renderizador diferenciava a
camada inteira contra a anterior (um `Set`, um `Map`, o índice de oficiais e, com pontos, o agrupamento em clusters
refeitos a cada edição). O custo era proporcional ao tamanho da camada.

Agora toda mudança passa por `aplicarLote` (as operações unitárias são lotes de um item) e o gerenciador manda ao
renderizador **só a diferença** (`mudadas` + `removidas`) junto com os dados:

- o índice espacial, a loja de feições e a contagem de oficiais são atualizados item a item;
- só as feições tocadas são recriadas ou remendadas na tela;
- os clusters de pontos são mantidos **por célula** (`AgrupadorCluster`): um ponto que entra, sai ou se move reavalia só
  as células afetadas;
- a busca por id é O(1) (índice de posições mantido pelo gerenciador), em vez de varrer a lista a cada consulta de
  seleção, popup ou edição;
- o renderizador desiste do caminho incremental e reconcilia a camada toda quando muda o **conjunto**: a regra oficial ×
  prévia (com prévias na camada), a entrada/saída do corte por viewport (300 feições) ou do agrupamento, ou quando a lista
  foi trocada por fora (`definirFeicoes`).

## Números (100 mil feições, uma camada)

Medidos em Node + happy-dom (sem GPU nem layout real; o custo de desenhar no navegador fica por conta do Leaflet e só
envolve as feições na tela). Máquina de desenvolvimento, valores em ms; use como ordem de grandeza.

| Operação | Pontos (zoom 16, com clusters) | Pontos (zoom 17) | Linhas | Polígonos |
|---|---|---|---|---|
| `definirFeicoes` (100 mil) | ~830 | ~480 | ~610 | ~610 |
| `atualizarFeicao` (1) | **0,5** | 0,3 | 0,5 | 0,3 |
| `adicionarFeicao` (1) | 3,9 | 1,1 | 2,6 | 2,2 |
| `removerFeicao` (1) | 3,0 | 1,9 | 2,2 | 2,2 |
| `aplicarLote` 1 000 atualizações | 29 | 14 | 15 | 23 |
| `aplicarLote` 5 000 mistos (1 000 remoções + 2 000 atualizações + 2 000 adições) | 98 | 33 | 39 | 58 |

Antes da mudança, na mesma camada: `atualizarFeicao` de **60 a 250 ms** (linhas ~60–100 ms, pontos ~230 ms) e
`removerFeicao` de **160 a 420 ms**. Uma edição passou de "proporcional à camada" a "milissegundos", com folga em relação
ao quadro de 16 ms (adicionar/remover custam um pouco mais porque copiam a lista de referências).

O que continua proporcional ao tamanho da camada: `definirFeicoes` (troca total), a primeira consulta por id depois de
uma **remoção** (o índice de posições é refeito sob demanda, numa varredura da lista) e a reconciliação completa que roda
quando o conjunto muda (mudança de zoom com clusters, regra de versões).

## Desenhar e reconciliar a vista (motor de formas, Fases 0 e 1)

Os números acima são de **dados** (Node + happy-dom, sem canvas). O que o operador sente com milhares de formas na tela é
o custo de **mudar a vista** (pan + reconciliação + redesenho dos canvases do Leaflet). Ele passou a ser medido no
navegador, em `bench/bench-formas.html` (`npm run dev`, depois `await __bench.rodar({ tamanhos: [20000], zooms: [12, 15, 18] })`).

**Metodologia.** Dados sintéticos com semente fixa: 50% polígonos de 14 vértices (63–90 m), 25% linhas de 8 vértices, 25%
pontos, 5 camadas, bloco de ~13 km, sem mapa base, canvas 1280×800. A mudança de vista é um `panBy` de 120 px (alternando o
sentido), com **redesenho forçado de forma síncrona**: `requestAnimationFrame` trocado por canal de mensagens (o painel
estrangula o rAF quando a janela perde o foco) e `getImageData` em cada canvas para esperar a rasterização. Mediana de 3–5
repetições depois de 2 de aquecimento. Colunas `camadas Leaflet` (`map._layers`) e `canvases` são contadores, sem ruído.

**Ressalva importante sobre ruído.** Medi com o painel do navegador escondido (sem GPU de verdade no raster) e a máquina
variando de carga: a mesma versão oscilou ±25% entre execuções (20 mil formas, zoom 12: 167–361 ms). Diferenças dentro dessa
faixa **não** são ganho nem perda. Os contadores (camadas Leaflet) e as operações pontuais são confiáveis; os tempos de vista
servem como ordem de grandeza e como comparação A/B na mesma sessão. O custo de pintura é maior em máquina com GPU
(medição do app: ~1,4 s para 20 mil formas em zoom 12), e esta tabela deve ser refeita lá.

**Antes (2.8.1, caminho Leaflet puro), mediana em ms, `__bench`:**

| Formas | zoom 12 | zoom 15 | zoom 18 | camadas Leaflet (z12) |
|---|---|---|---|---|
| 1 000 | 29 | 22 | 16 | 932 |
| 5 000 | 58–115 | 43–82 | 14 | 4 029 |
| 20 000 | 155–191 | 111–126 | 22–66 | 15 293 |
| 50 000 | 614–715 | 441–583 | 59–116 | 37 794 |
| 100 000 | 1 241 | 932 | 115 | 75 295 |

**Depois da Fase 1 (LOD em px, seleção incremental, simplificação em px), mesma metodologia:**

| Formas | zoom 12 | zoom 15 | zoom 18 | camadas Leaflet (z12) |
|---|---|---|---|---|
| 1 000 | 34 | 20 | 17 | 742 |
| 5 000 | 75–95 | 57 | 12–15 | 3 102 |
| 20 000 | 167–206 | 129–169 | 21–77 | 11 513 |
| 50 000 | 464–635 | 535–597 | 63–125 | 28 302 |
| 100 000 | 1 252 | 793 | 95 | 56 184 |

Leitura honesta: com a diagonal de **3 px** como limite, só ~40% dos polígonos deste gerador (diâmetro de 63 a 90 m, diagonal
da caixa de 89 a 127 m, contra ~105 m = 3 px em zoom 12 a 23,5° S) ficam abaixo dele. Por isso as camadas Leaflet caem
**25%** (15 293 → 11 513) e o tempo de vista fica dentro do ruído. O ganho depende de quanto da camada é pequeno na
tela. Com polígonos de ~50 m (`raioPoligonoM: 25`, diagonal ~70 m, todos abaixo de 3 px em zoom 12), as camadas Leaflet
caem **86%** (15 293 → 2 116) e a mudança de vista de 20 mil formas em zoom 12 cai de ~280 ms para ~160 ms (A/B na mesma
sessão, duas rodadas cada).

**Onde está o resto do custo.** Medido em 20 mil formas, zoom 12 (~190 ms): `panBy` é síncrono por ~80 ms (os canvases do
Leaflet reprojetam e repintam todas as camadas vetoriais no `moveend`), a nossa reconciliação soma ~45 ms (5 camadas × ~9 ms)
e o redesenho agendado pelo Leaflet no quadro seguinte, ~70 ms. Ou seja, cerca de 80% do tempo é o Leaflet pintando objetos
por feição: só tirar objetos da tela (LOD) ou sair do Leaflet mexe nesse custo. Sair do Leaflet é o renderizador Canvas
(seção seguinte): um canvas por camada e coordenadas projetadas em cache no lugar de `Path2D`.

**Operações pontuais** (tempo **síncrono** da chamada, ms; antes → depois):

| Operação | 20 mil | 50 mil | 100 mil |
|---|---|---|---|
| selecionar 1 feição | 5–8 → **1–2** | 24–31 → **2** | 60 → **6–9** |
| limpar a seleção de 1 | 5,5 → **0,3** | 30 → **0,2** | 115 → **0,5** |
| selecionar 2 000 | 104–190 → 122–165 | 400–430 → 156–221 | 766 → 425–533 |
| limpar 2 000 | 73–108 → 102–158 | 357–474 → 278–400 | 732 → 428 |

`aplicarSelecao` deixou de reconciliar a camada inteira (era O(visíveis)): selecionar/limpar 1 feição é O(1) em relação ao
tamanho da camada, e só troca o estilo (`setStyle`/`setIcon`, sem `setLatLngs`). Selecionar muitas ainda é O(mudanças) com
custo do Leaflet por forma (meta de 30 ms para 2 000 fica para o renderizador Canvas). Meta da Fase 1 de "selecionar 1 feição
≤ 20 ms síncronos": **cumprida** (1–9 ms aqui). A meta de "20 mil formas, zoom 12, mudança de vista ≤ 250 ms" **não pôde ser
confirmada nesta máquina** (ver o ruído acima): ela depende de o app ter polígonos pequenos o bastante para o LOD pegar.

`tests/feicoes-desempenho.test.ts` ganhou orçamentos para o LOD (20 mil polígonos de 40 m em zoom 12 = 20 mil marcas e zero
objetos Leaflet; pan sem reavaliar o LOD) e para a seleção (1 feição sem `reconciliar`; custo igual com 2 mil ou 20 mil).

## Renderizador Canvas (motor de formas, Fases 2 e 3)

Com `renderizador="canvas"`, as camadas de feições deixam de ter um objeto Leaflet por feição: o motor
(`src/gerencigeo-canvas/motor/`) monta a lista de desenho da vista e o `PintorCanvas2D` a pinta num canvas por camada, com
**pan incremental** (o bitmap é deslocado e só as faixas expostas são listadas e pintadas). Arquitetura em
[`docs/motor-formas.md`](motor-formas.md). Mesma metodologia e mesmo gerador da seção anterior.

**Primeira rodada (painel do navegador escondido, máquina mais folgada), A/B na mesma sessão, mediana em ms:**

| | Leaflet | Canvas |
|---|---|---|
| 20 mil, zoom 12, mudança de vista | 229–250 | **48–61** |
| 50 mil, zoom 12 | 598–667 | **98–148** |
| 50 mil, zoom 15 | 419–476 | **107–117** |
| selecionar 1 (síncrono) | 1–2 | <1 |
| selecionar 2 000 (síncrono, 20 mil) | 182 | 14 |
| exibir camada (síncrono, 20 mil) | 254 | 112 |

**Rodada final (versão final, painel visível, máquina carregada), canvas × leaflet na mesma sessão, mediana em ms.** Nesta
rodada há um **piso de ~100 ms** que não é desenho: 1 000 formas em zoom 18, com zero itens pintados, já custam 95–130 ms no
caminho canvas. Os valores absolutos estão inflados; vale a razão entre as colunas e os contadores. (Depois explicado e
corrigido: o piso era do próprio caminho canvas, que tocava canvases em branco a cada pan; ver "Otimização" abaixo.)

| Formas | zoom 12 (canvas / leaflet) | zoom 15 | zoom 18 | camadas Leaflet z12 (canvas / leaflet) | canvases |
|---|---|---|---|---|---|
| 1 000 | 184 / 323 | 117 / 255 | 131 / 239 | 79 / 742 | 6 / 20 |
| 20 000 | **143** / 396 | **164** / 470 | **95** / 229 | 275 / 11 513 | 6 / 20 |
| 50 000 | **234** / 548 | **223** / 715 | **101** / 535 | 290 / 28 302 | 6 / 15 |
| 100 000 | **298** / 844 | **266** / 1 382 | **170** / 643 | 291 / 56 184 | 6 / 15 |

As "camadas Leaflet" que sobram no caminho canvas são os marcadores DOM (pontos com ícone, clusters) e o próprio mapa; os
6 canvases são um por camada (5) mais a sobreposição de seleção.

**Operações pontuais da rodada final** (tempo **síncrono** da chamada, ms, canvas / leaflet):

| Operação | 20 mil | 50 mil | 100 mil |
|---|---|---|---|
| selecionar 1 feição | 0,8 / 2,2 | 8 / 6,6 | 8,9 / 5,1 |
| selecionar 2 000 | **24** / 185 | **37** / 471 | **78** / 219 |
| limpar 2 000 | **3,8** / 309 | **9** / 389 | **9,8** / 526 |
| ocultar camada | 4,7 / 37 | 38 / 290 | 18 / 155 |
| exibir camada | 228 / 67 | 216 / 606 | 324 / 702 |

"Exibir camada" com 20 mil saiu pior no canvas nesta rodada (228 contra 67 ms), ao contrário da primeira (112 contra 254):
exibir lista e pinta a vista inteira de uma vez e fica perto do piso de ruído; precisa ser medido de novo antes de concluir.

O tempo "total" (até a rasterização) das operações pontuais não entra na tabela: nesta rodada ele tem picos de 0,5–1,8 s nos
**dois** caminhos logo depois de "selecionar 1". Isolado no navegador (100 mil feições, zoom 14, 3 seleções seguidas, com e
sem painel de camadas), a tarefa longa de ~600 ms aparece em uma seleção qualquer e não em todas, nos dois casos: é coleta de
lixo depois de gerar e carregar 100 mil objetos, não custo da seleção.

**Metas do prompt** (vista com zoom 12: 20 mil ≤ 60 ms, 50 mil ≤ 100 ms, 100 mil ≤ 200 ms): atingidas na primeira rodada para
20 mil e no limite para 50 mil; **não confirmadas** na rodada final por causa do piso de ~100 ms. Nas duas, o caminho canvas
fica 2,3–5× abaixo do leaflet. A tabela deve ser refeita numa máquina com GPU e sem carga (a do app).

**Motor puro em Node** (`tests/feicoes-desempenho.test.ts`, sem canvas, 100 mil quadrados de 40 m num bloco de 13 km; medido
nesta máquina, os orçamentos do teste têm folga de 10× ou mais para a suíte em paralelo):

- `listaDesenho` da vista inteira em zoom 12 (100 mil marcas): ~650 ms na primeira vista (projeta e avalia o LOD de tudo),
  **~140 ms** por mudança de vista (eram ~390–450 ms; ver "Otimização" abaixo);
- zoom 15 (~5 500 formas na tela): vista inteira ~21 ms; faixa de 120 px do pan incremental ~4,5 ms (~950 formas);
- `consultarCaixa` de ~8 px (hover): média 0,05 ms, pior 0,4 ms em 1 000 consultas.

### Otimização: marcas em cache e canvas em branco intocado

Duas mudanças depois da rodada final.

**1. Item da marca em cache por zoom** (`motor-formas.ts`). Perfil do `listaDesenho` com 100 mil marcas em zoom 12 (Node,
`--cpu-prof`): o maior custo era montar, a cada vista, um `ItemDesenho` e internar o estilo da marca (`InternadorEstilos.interno`
monta uma chave de texto por item), mais um `Set` de ids vistos e a concatenação por spread. Agora o item pronto fica na entrada
de geometria da feição (já em cache por zoom e apagada quando a feição muda) e é reaproveitado no pan enquanto a feição (mesmo
objeto), o estilo da camada (`revEstilo`), a seleção e o destaque não mudam: sem alocar, sem reavaliar LOD nem revisão. O `Set`
saiu (o índice devolve cada id uma vez). Mudança de vista com 100 mil marcas: **~389 → ~137 ms** (mediana de 20 pans, três
execuções). Testes em `tests/motor-formas.regressao.test.ts` (item reaproveitado; seleção, destaque, cor da feição, estilo da
camada, remoção, prévia, regra e `oculta` invalidam), conferidos com mutação (tirar a checagem de seleção ou de `revEstilo`
reprova).

**2. Canvas em branco não é tocado** (`canvas_formas_leaflet.ts`, `feicoes_canvas_renderer.ts`). Medido no navegador, a primeira
tarefa depois de cada pan esperava 110–150 ms **sem nenhuma tarefa longa** (nem `longtask` nem `long-animation-frame`): o tempo
era da etapa de renderização. A cada pan, o caminho canvas deslocava o bitmap de **todas** as camadas (`drawImage` com `copy`) e
limpava a sobreposição, mesmo em branco; cada chamada de desenho faz o navegador reenviar o canvas inteiro (3072×1920 com dpr 2)
ao compositor, o que sem GPU custa caro. Agora o `CanvasFormas` sabe se o bitmap está em branco (`QuadroCanvas.branco`; o
callback de pintura devolve se ficou algo): canvas em branco não é deslocado nem redimensionado de novo, e a pintura sem itens de
canvas não chama o pintor. 1 000 formas em zoom 18 (camadas sem nada na vista): **95–130 → 16–38 ms**, abaixo do leaflet
(79–101 ms na mesma sessão). Testes em `tests/feicoes-canvas-renderer.test.ts` (camada vazia, camada que esvazia, sobreposição
sem seleção), conferidos com mutação.

**Medição intercalada depois das duas mudanças** (mesma página, canvas e leaflet alternados, duas voltas por tamanho; mediana
em ms de cada volta, canvas / leaflet). Rodadas separadas variaram até 2× nesta máquina; só a intercalada compara:

| Formas | zoom 12 | zoom 15 | zoom 18 |
|---|---|---|---|
| 1 000 | 153, 165 / 113, 133 | 155, 164 / 108, 127 | **32, 38** / 79, 101 |
| 20 000 | **170, 192** / 440, 219 | **202, 205** / 441, 280 | 167, 168 / 148, 76 |
| 50 000 | **167, 176** / 289, 351 | **246, 124** / 929, 602 | **75, 84** / 155, 151 |
| 100 000 | **265, 213** / 838, 1 846 | **226, 371** / 751, 760 | 105, 204 / 126, 139 |

Leitura: o caminho canvas ganha com folga em 20 mil (z12/z15) e de 50 mil para cima (100 mil em zoom 12: ~240 contra
~840–1 850 ms). **Perde** quando há poucas formas na vista mas as camadas não estão em branco (1 000 em z12/z15, 20 000 em z18):
o pan ainda desloca bitmaps cheios de 3072×1920 por camada, e sem GPU isso custa mais que o Leaflet redesenhar poucas formas.
Resolvido em seguida (item 3).

**3. Poucos itens: repintar em vez de deslocar** (`canvas_formas_leaflet.ts`). A pintura passa a devolver quantos itens de
canvas deixou no bitmap (`PintarQuadro` → número; numa faixa do pan, quantos acrescentou, então entre repinturas completas a
conta é uma estimativa por cima). No pan, uma camada com até `CanvasFormas.limiteRepintar` itens (padrão **500**, também por
instância em `OpcoesCanvasFormas.limiteRepintar`) é repintada inteira sobre o mesmo bitmap, sem deslocar nem redimensionar.
Acima disso, desloca como antes. `NaN`/negativo valem 0 (sempre desloca); `Infinity` sempre repinta.

Escolha do limite: medição intercalada na mesma página, três configurações por tamanho (sempre deslocar, limite 0; sempre
repintar, limite ∞; leaflet), duas voltas, mediana em ms. "itens/camada" é o total de formas e marcas na vista dividido pelas
5 camadas:

| Caso | itens/camada | sempre desloca | sempre repinta | leaflet |
|---|---|---|---|---|
| 1 000, z18 | 0 | 43, 44 | **6, 9** | 83, 122 |
| 20 000, z18 | ~12 | 127, 146 | **31, 43** | 75, 85 |
| 1 000, z15 | ~32 | 180, 180 | **40, 55** | 117, 163 |
| 1 000, z12 | ~180 | 192, 204 | **52, 65** | 138, 156 |
| 20 000, z15 | ~650 | 126, 180 | 114, 185 | 222, 240 |
| 50 000, z15 | ~1 560 | **187, 311** | 267, 420 | 353, 1 501 |
| 20 000, z12 | ~3 050 | **105, 140** | 195, 209 | 262, 376 |
| 50 000, z12 | ~7 560 | **96, 250** | 1 178, 1 538 | 421, 1 276 |
| 100 000, z12 | ~15 000 | **175, 336** | 1 106, 2 275 | 1 682, 2 121 |

Até ~200 itens por camada, repintar é 3–5× mais rápido; perto de 650 empata; de ~1 500 para cima, deslocar ganha (e com 7 mil
ou mais, repintar fica 5–10× pior). O limite de 500 fica do lado seguro do empate.

**Confirmação com o padrão final (limite 500), canvas / leaflet intercalados, duas voltas, ms:**

| Formas | zoom 12 | zoom 15 | zoom 18 |
|---|---|---|---|
| 1 000 | **85, 75** / 345, 392 | **57, 52** / 983, 537 | **8, 8** / 866, 575 |
| 20 000 | **218, 193** / 237, 309 | 243, 178 / 176, 266 | **41, 57** / 61, 57 |
| 50 000 | **147, 300** / 1 214, 1 138 | **222, 317** / 1 810, 1 878 | **30, 89** / 916, 311 |
| 100 000 | **400, 441** / 2 027, 2 080 | **451, 451** / 2 946, 3 196 | **177, 135** / 832, 871 |

Os casos que perdiam (1 000 em z12/z15, 20 000 em z18) agora ficam abaixo do leaflet; 20 000 em z15 (~650 itens por camada,
o ponto de empate) fica empatado. **Ressalva:** nesta rodada o leaflet saiu anormalmente lento (1 000 em z18: 575–866 ms, contra
26–122 ms nas anteriores), provavelmente por pressão de memória na aba depois de muitas medições; a vantagem do canvas aqui está
exagerada. A comparação que decide o limite é a tabela anterior. As metas do prompt (20 mil ≤ 60 ms, 50 mil ≤ 100 ms, 100 mil
≤ 200 ms em z12) continuam **não confirmadas** nesta máquina, e o limite deve ser conferido numa máquina com GPU (lá o
deslocamento é uma cópia de textura e o equilíbrio pode ficar em outro ponto).

### Com GPU (máquina do dono, 2026-10-23)

Protocolo completo do bench (`__bench.protocoloGPU()`), Chrome 155. Tabelas completas em
[`docs/RELATORIO-motor-formas.md`](RELATORIO-motor-formas.md). Resumo:

- **Canvas × leaflet:** o canvas fica de 2 a 6 vezes abaixo em todos os tamanhos e zooms (1 000 em zoom 18: 4 contra
  151–195 ms; 20 000 em zoom 12: 90–222 contra 473–676 ms; 100 000 em zoom 15: 166–197 contra 811–1 652 ms).
- **Operações em lote:** selecionar 2 000 feições numa camada de 50 mil, 114 contra 1 316 ms; limpar, 22 contra 1 355 ms.
- **Metas do prompt em zoom 12** (20 mil ≤ 60, 50 mil ≤ 100, 100 mil ≤ 200 ms): **não atingidas** (90–222, 224–300 e
  218–375 ms).
- **Limite de repintura:** com GPU o equilíbrio fica abaixo do medido sem GPU (deslocar já ganha um pouco a ~180 itens por
  camada: 67–86 contra 90–96 ms; repintar segue muito melhor com ~10 itens: 2 contra 25–26 ms). O limite ficou em 500: com
  GPU a perda na faixa 180–500 é de ~15–20 ms, sem GPU repintar é 3× melhor. Algumas células da medição de limite saíram com
  0 ms (janela sem foco naquele trecho) e foram descartadas.

### 50 mil formas no canvas: nível "miúda", cache por zoom e folga no pan (2026-12-02)

Cenário: 50 mil formas em 5 camadas num bloco de ~13 km (50% polígonos de 14 vértices de ~90 m, 25% linhas de 8, 25%
pontos). Antes, cada mudança de vista custava 172 ms em z12, 57 em z15 e 6 em z18.

Onde ia o tempo em z12: projetar e simplificar cada forma a cada mudança de zoom (~185 ms), a passada "dom" varrendo as
50 mil feições a cada pan (~55 ms), os marcadores de cluster recriados (~44 ms) e a rasterização de ~28 mil caminhos de
14 vértices com preenchimento e traço (~340 ms na GPU; um `fillRect` custa ~18 ms para o mesmo número).

O que mudou:

- **Nível "miúda"** (`nivelDetalhe` em `feature_lod.ts`): abaixo do zoom 16, uma forma com diagonal menor que
  `limiteMiudaPx` (perfil `alta` 6 px, `media` 10, `baixa` 16) vira o seu envelope, desenhado com **um `fillRect`** inteiro
  (forma `'caixa'`); uma linha miúda é simplificada até o mínimo. A partir do zoom 16 tudo volta em detalhe: sem diferença
  visível. Abaixo de 3 px continua a marca de antes.
- **Projeção simplificada numa passada** (`projetarSimplificado` em `motor/geometria-px.ts`): poda radial de vértices a
  menos da tolerância e Douglas-Peucker iterativo com buffers reaproveitados; um anel nunca fica com menos de 3 vértices.
- **Cache por zoom** (os 3 últimos zooms, LRU; hoje 5, saindo o mais distante, ver a seção seguinte): geometria projetada, nível de detalhe, item pronto e agrupador de pontos.
  Ir de z12 a z13 e voltar não reprojeta nada. Mudar uma feição limpa só aquela feição em todos os zooms guardados.
- **Lista guardada:** quando a vista cobre a camada inteira e nada mudou (dados, estilo, seleção, destaque, regra de
  versão), a lista de desenho do zoom é reaproveitada.
- **Passada "dom" só nas candidatas** (ícone, texto, curva, rótulo): o pan não varre mais as 50 mil.
- **Folga no pan:** o canvas já é pintado com 10% de margem; um pan que cabe na margem só reposiciona o canvas (sem
  repintar). Acima disso continua o deslocamento do bitmap com a pintura só das faixas novas.
- **Clusters reaproveitados:** marcadores que saem da vista ficam numa reserva e são reutilizados (posição, texto e
  tooltip trocados) em vez de recriados.
- **`setLayerData` incremental:** com até 30% da camada mudada, `DadosCamada.sincronizar` aplica um delta (índice, loja e
  contagem de versões só nas mudadas) e o motor mantém caches e agrupamento. No componente, `definirFeicoes` reaproveita o
  objeto já guardado quando a feição normalizada é igual (`feicoesEquivalentes`), e assim reenviar a lista inteira com 1
  mudança custa ~2–3 ms no motor (antes ~25 ms, sempre refazendo tudo). A normalização das feições de entrada (~5 µs por
  feição) continua.
- `_update` do canvas limpa com `clearRect` em vez de reatribuir `width` quando o tamanho não muda (~11 ms por camada).

Medições no navegador (RTX 4050, variação de ±30%):

| Operação | Antes | Agora |
| --- | --- | --- |
| Pan de 120 px, z12 | 55–119 ms | 2–4 ms |
| Pan de 120 px, z15 | 55–100 ms | ~2 ms |
| Pan de 120 px, z18 | ~6 ms | ~0,3 ms |
| Pan de 300 px, z12 | — | ~25 ms |
| Pan de 300 px, z15 | — | ~45 ms (JS ~7 ms; o resto é rasterizar a faixa) |
| Zoom 13 → 12 | ~600 ms | ~100 ms (qualidade `media`: ~89 ms) |
| Zoom 16 → 15 | — | ~140 ms |

Metas (< 50 ms em z12, < 20 ms em z15): **atingidas no pan dentro da folga e no pan de 300 px em z12**. Ainda acima: o
pan de 300 px em z15 e as trocas de zoom. Nelas o gargalo é rasterizar traços de 1,5 px (~3,5× mais lentos que 1 px), e
não o JS do motor. O hit-test, a seleção, o snap e a edição de vértices continuam usando a geometria original.

### Troca de zoom sem bloco longo: bitmap escalado, redesenho fatiado e aquecimento ocioso (2026-12-02)

Mesmo cenário (50 mil formas, 5 camadas, tudo na tela em z12). Medido no navegador com o tempo real de cada quadro,
contando o trabalho feito no `requestAnimationFrame` (bench `/bench/bench-zoom.html`, `await __zoom.rodar()`). O bench
antigo só media a parte síncrona.

Onde ia o tempo de um 12→13 frio (~350 ms num bloco só): listagem do motor (projetar, simplificar, LOD) ~200 ms,
marcadores DOM de cluster ~50 ms, pintura ~35 ms, e `_reset` do Leaflet apagando e redimensionando os canvases. Descartar
formas menores que 1–2 px pelo envelope do índice já existia (marca < 3 px, miúda < 6 px).

O que mudou:

- **Bitmap escalado:** na troca de zoom o `_update` escala o quadro atual (`drawImage` sobre si mesmo, `copy`) em vez
  de apagar. O `_reset` fica em poucos ms.
- **Redesenho pela `AgendaFatias`:** preparo (aquecimento do motor na vista), pintura e marcadores DOM em fatias de 12 ms
  por quadro. Cada canvas usa a própria chave, então um zoom novo cancela o redesenho anterior. Lista com mais de
  `limiteFatiar` itens é pintada em fatias num buffer compartilhado e trocada num `drawImage`.
- **Aquecimento ocioso** dos zooms ±1 e ±0,5 depois de cada redesenho. O cache guarda 5 zooms e, quando enche, sai o mais
  distante do zoom atual.
- **Carga:** índice montado em lote e `limitesDaGeometria` sem alocação (`setLayerData` de ~186 para ~120–130 ms).

| Caso | Maior bloco | Canvas nítido | Com marcadores DOM |
| --- | --- | --- | --- |
| 12→13 frio (antes: 346 ms num bloco) | ~25 ms | ~305 ms | ~354 ms |
| 12→13 aquecido (antes: 94 ms num bloco) | 20–25 ms | 85–111 ms | 127–174 ms |
| 13→12 | ≤ 16 ms | 16–37 ms | até ~140 ms |
| Roda 12→16 seguida (antes: 1455 ms bloqueado) | ~15 ms | ~350 ms no total | 6 redesenhos concluídos para 5 camadas |

Com a meta atingida, nenhum bloco síncrono passa de 50 ms e o `setZoom` síncrono custa 1–9 ms. O quadro nítido fica
pronto em ≤ 150 ms quando o zoom de destino foi aquecido, que é o caso comum depois de um instante parado. Frio, o
preparo do motor ainda leva ~300 ms, mas em fatias. Zooms fracionários fora de ±1/±0,5 (`zoomSnap` 0,25) ficam frios.
O que sobra da carga (~65–100 ms) está na normalização das feições no componente.

### Editar 1 feição: repintura só da região dela (2026-12-10)

Antes, qualquer edição (`atualizarFeicao`, `aplicarLote`) refazia a lista e repintava o canvas da camada INTEIRO: custo fixo de
~85–121 ms no navegador com 20 mil feições, igual com 100 mil (o custo era pintar a vista, não varrer os dados; no motor, o
delta + a lista custam ~1–14 ms). Agora, com um delta de até 16 feições, o `FeicoesCanvasRenderer` apaga e repinta só as regiões
(caixa antes + depois da feição, com folga do traço), reaproveitando o caminho das faixas do pan (`CanvasFormas.repintarRegioes`,
`QuadroCanvas.suja`). Vira repintura completa quando: mais de 16 feições, regiões somam mais de 25% do canvas, mudança de estilo
da camada, redesenho em andamento ou bitmap em branco/provisório, ponto que mudou de posição/visibilidade (entra ou sai de
cluster). Testes: `tests/feicoes-canvas-renderer.test.ts` ("repintura parcial").

## Painel de camadas (`<ui-camadas>`): mutação de feição

> **`definirCamadas` repetida (2026-12-10):** com as mesmas camadas e as mesmas feições (mesmos campos exibidos) a chamada sai sem refazer nem renderizar: ~0,4–2 ms com 20 mil feições (antes ~20 ms). Se só as feições mudaram, vai pela atualização por diferença (`definirFeicoes`: refaz só as linhas alteradas). Camada mudada, ou estado do painel mexido por dentro (visibilidade, remoção...), segue o caminho completo de sempre.

Antes, `adicionarFeicao`, `atualizarFeicao`, `removerFeicao` e `definirFeicoes` redesenhavam o painel inteiro (`innerHTML` da
árvore e religação de todos os eventos): o custo de **cada** chamada era o de um render completo. Agora o DOM é atualizado
só nas linhas afetadas (e no chip de contagem, no círculo de seleção, no aviso "Exibindo X de Y", na linha "Camada vazia" e
no rodapé), mantendo o contrato síncrono. Detalhes em [`src/components/ui-camadas/README.md`](../src/components/ui-camadas/README.md).

**Metodologia.** 5.000 feições (polígonos de 5 vértices) em 5 camadas de ~1.000 feições (80 linhas desenhadas em cada) mais uma
camada pequena, onde a feição nova ganha linha: 400 linhas no DOM. Navegador do painel de preview (Chromium), medido com
`performance.now()` (resolução de 0,1 ms), mediana de 60–100 chamadas, painel visível no DOM.

| Operação (síncrona) | Antes (= render completo) | Depois |
|---|---|---|
| render completo (`solicitarRenderizacao`) | 208 ms | 208 ms (não mudou: é o caminho de fallback) |
| `adicionarFeicao` em camada que passa do limite (só aviso e contagem) | ~208 ms | **0,8 ms** |
| `adicionarFeicao` que cria linha | ~208 ms | **1,0 ms** |
| `atualizarFeicao` (troca a linha) | ~208 ms | **1,0 ms** |
| `removerFeicao` (linha ou só contagem) | ~208 ms | **0,6–0,8 ms** |
| laço de 200 `adicionarFeicao` sem `emLote` | ~42 s (200 × 208 ms, extrapolado) | **132 ms** |
| 200 `adicionarFeicao` dentro de `emLote` | 335 ms (um render completo ao fim) | 335 ms (inalterado) |
| `definirFeicoes` com 5.000 e 1 alterada | ~208 ms | 22 ms |

Meta do prompt (mutação isolada com 5.000 feições ≤ 4 ms): **cumprida** (0,6–1,0 ms). O "antes" do laço é extrapolação (não foi
medido o laço de 200 no código antigo); o render completo de 208 ms é medido neste mesmo cenário. Os números absolutos
dependem da máquina; o que importa é a razão.

**O que continua proporcional ao tamanho da lista.** Cada mutação ainda varre `host.feicoes` algumas vezes (checagem de id
repetido, agrupamento por camada, escopo do grupo): ~0,3–0,8 ms com 5.000 feições, linear. Para **cargas grandes** (milhares de
`adicionarFeicao` seguidos) `emLote` (ou um único `definirFeicoes`) continua sendo a forma ideal: o DOM é refeito uma só vez.

**No happy-dom** (suíte de testes) o analisador de HTML custa ~4 ms por linha criada e um render completo com 400 linhas ~2,6–3 s;
as medianas ficam em ~1,5 ms (feição além do limite) e ~9 ms (feição que ganha linha). Por isso `tests/feicoes-desempenho.test.ts`
usa orçamentos folgados (< 8 ms e < 60 ms por chamada, e uma fração do render completo) e um laço de 200 adições < 1 s; a meta de
4 ms vale para o navegador.

## Prancha (núcleo plano, Fase 1): 2 mil elementos

`tests/prancha-desempenho.test.ts`, em Node (sem DOM), folha A0 com 2 mil elementos (retângulos, alguns com cantos
arredondados, elipses, estrelas e linhas; 30% girados), cache de contorno quente. Medianas na máquina de desenvolvimento
(2026-11-14); o teste exige ≤ 16 ms (o quadro) em cada caminho quente:

| Operação | Mediana |
|---|---|
| Hover: 100 hit-tests pelo índice | 1,0 ms (≈ 0,01 ms cada) |
| Hover sem índice (varredura dos 2 mil) | 0,3 ms |
| Snap no arrasto, 20 buscas (grade + guia + elementos) | 0,9 ms |
| Seleção por caixa (crossing + window) | 1,2 ms |
| Zoom/pan: vista inteira + caixa da seleção de todos | 0,5 ms |
| Mover 200 selecionados + atualizar o índice | 2,8 ms |
| Mover os 2 mil + `atualizarVarios` (remonta uma vez) | 6,0 ms |
| Escalar os 2 mil pela alça (só a matriz) | 0,4 ms |
| Recalcular o contorno de 2 mil movidos (contorno local em cache) | 8,7 ms |
| Montar o índice (uma vez por carga) | 9–11 ms |
| Pintar os 2 mil num contexto 2D (plano em cache) — Fase 2 | 2,7 ms |
| Planejar a pintura de 2 mil elementos novos (frio) | 11 ms |
| Exportar o SVG da folha A0 com 2 mil elementos | 18 ms (exportação, não por quadro) |

`<ui-canvas-prancha>` (Fase 3, `tests/ui-canvas-prancha-desempenho.test.ts`, happy-dom): por quadro, o evento de ponteiro + o
gesto + a pintura (base, sobreposição e réguas) num contexto 2D que não faz nada (o custo do Canvas real é do navegador).
Medianas com o arquivo sozinho; os testes de desempenho da prancha afirmam 16 ms × 4, porque com a suíte inteira em
paralelo a máquina fica ~4× mais lenta (folga para CI, como os demais testes de desempenho do kit).

| Gesto (2 mil elementos) | Mediana |
|---|---|
| Hover | 0,7 ms |
| Arrastar um elemento (snap, guias inteligentes; a base fica fixa e o elemento vai na sobreposição) | 0,9 ms (era 11 ms repintando a base a cada quadro) |
| Caixa de seleção (arrasto) · soltar | 0,9 ms · 7,5 ms |
| Zoom pela roda (repinta a base) | 8 ms |
| Escalar centenas de elementos selecionados (comando) | 22 ms (operação única) |

Operações de organização (Fase 4, `tests/prancha-desempenho.test.ts`, 2 mil elementos): reordenar 500 1,3 ms; agrupar 500
0,9 ms; alinhar 500 2,2 ms; distribuir 500 2,1 ms; duplicar 200 1,9 ms; planejar a pintura com 3 camadas 2,0 ms.

Pathfinder e efeitos (Fase 5, `tests/booleanas.robustez.test.ts` e `tests/prancha-desempenho.test.ts`): booleanas de dois
círculos de 1000 vértices 2,7 a 4,1 ms; união de 100 estrelas sobrepostas (4680 cortes) ~20 ms, como operação única
(orçamento 50 ms); unir 50 retângulos 3,3 ms; planejar a frio 2 mil elementos com sombra 22,7 ms (depois, em cache).

Antes do cache do contorno local por objeto de geometria, recalcular 2 mil contornos levava 20–100 ms. Com ele, mover,
girar e escalar (que só trocam a matriz) só transformam os pontos. O índice usa o envelope por 4 cantos e não precisa do
contorno.

## Regressão

`tests/feicoes-lote.test.ts`:

- `aplicarLote` de 5 mil mudanças numa camada de 5 mil feições em **menos de 1 s** (medido: dezenas de ms);
- 100 mil feições: uma edição em menos de **40 ms** em média (medido: ~1 ms) — limite folgado para CI lenta;
- renderizador incremental = renderizador completo: sequências aleatórias de lotes comparadas, feição a feição e cluster
  a cluster, com a camada reconstruída do zero (pontos sem cluster, com cluster, com seleção no meio, linhas acima do
  corte por viewport, travessia do limite de 300, oficial × prévia).

`<ui-camadas>`: `src/components/ui-camadas/ui-camadas.regressao.test.ts` ("atualização incremental de feições": DOM igual ao do
render completo para adicionar/atualizar/remover/definir, limite de 80, fallbacks, entradas hostis, listeners não duplicados
após 100 mutações, foco, 10.000 feições) e `camadas-atualizacao-incremental.test.ts` (decisão pura).

Motor de formas (Fases 0 e 1):

- `tests/feicoes-caracterizacao.test.ts`: o que o renderizador Leaflet faz hoje (z-order por camada/`zIndex`, opacidade de
  grupo, `oculta` × `excluida`, oficial × prévia, seleção aditiva, culling de 300), régua para o renderizador Canvas;
- `tests/feicoes-lod.test.ts` (puro) e `tests/feicoes-lod-renderer.test.ts`: LOD em pixels, marcas, clique em marca,
  ciclo de vida, entrada hostil e seleção incremental;
- `tests/feicoes-lod-equivalencia.test.ts`: desenho incremental = desenho completo, agora incluindo marcas;
- `tests/feicoes-lod.regressao.test.ts`: simplificação em px, zoom `NaN`, `feicaoNoPonto` em anel enorme.

Motor de formas (Fases 2 e 3):

- `tests/motor-formas.test.ts` e `tests/motor-formas.regressao.test.ts` (Node, sem DOM): lista de desenho, LOD, clusters,
  seleção, prévia, delta e entrada hostil;
- `tests/renderizador-formas.test.ts` e `tests/feicoes-canvas-renderer.test.ts`: pintura, recorte, pan incremental (desloca
  o bitmap e pinta só as faixas), sobreposição, ciclo de vida;
- `tests/feicoes-renderizadores-paridade.test.ts`: a mesma suíte nos dois caminhos e equivalência por sequências aleatórias;
- `tests/ui-canvas-cad-renderizador.test.ts`: atributo `renderizador`, troca em execução, `estatisticasFeicoes`, reconexão;
- `tests/feicoes-desempenho.test.ts`: orçamentos do motor com 100 mil feições (`listaDesenho`, faixa do pan, hover).
- `tests/motor-formas-zoom.regressao.test.ts`: simplificação por zoom (`projetarSimplificado`, `nivelDetalhe`, caixa em z12 e
  polígono completo em z16, geometria original no hit-test e na seleção, cache por zoom, lista guardada) e
  `tests/feicoes-identidade.regressao.test.ts` (`definirFeicoes` reenviado mantém os objetos e cai no delta);
  `tests/feicoes-desempenho.test.ts` ganhou o cenário de 50 mil formas.

## Dicas de uso

- Para sincronizar com um estado externo, prefira **um** `aplicarLote` a muitas chamadas unitárias (uma regravação, um
  evento de camadas, uma reconciliação de seleção/popup).
- Troca total de dados: `definirFeicoes`. Mudança parcial: `aplicarLote`.
- O corte por viewport só vale acima de 300 feições; abaixo disso tudo fica materializado (sem *pop-in*).
