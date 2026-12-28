# Callbacks do MapEngine → eventos do `<ui-canvas-cad>`

Decisão da Fase 0: callbacks viram `CustomEvent` (bubbles + composed) disparados pelo componente.
Nomes novos usam o prefixo `cad-`; os eventos já existentes no componente não mudam.

| Callback / hook do MapEngine | Evento | `detail` | Estado |
|---|---|---|---|
| `onFeaturesSelected(lista)` | `cad-selecao` | `{ feicoes: Feicao[] }` (sempre que a seleção muda) | Fase 3 |
| (novo) | `cad-feicao-escalada` | `{ camadaId, id, centro, raioM }` ao soltar a alça de escala (`estilo.alcaEscala`); o consumidor refaz a feição | 2.44.0 |
| (novo) | `cad-bloco-inserido` / `cad-bloco-regerado` / `cad-bloco-explodido` | `{ grupoId, tipo, mestre, criadas, atualizadas, removidas, criadasIds, removidasIds, avisos, inverso }`: **um evento por operação de bloco** (nunca um `cad-feicao-*` por membro). `inverso` é um `PatchBloco` que `desfazerBloco(inverso)` aplica. Ver [blocos-compostos.md](./blocos-compostos.md) | 2.45.0 |
| (novo) | `cad-bloco-removido` | `{ grupoId, tipo }` quando o mestre sai (os membros saem junto, em cascata, sem evento próprio) | 2.45.0 |
| (novo) | `cad-bloco-erro` | `{ operacao, grupoId?, motivo, detalhe }` quando uma operação de bloco é recusada ou falha; os dados ficam como estavam | 2.45.0 |
| (novo) | `cad-bloco-desfeito` | `{ camadas }` depois de `desfazerBloco(patch)` | 2.45.0 |
| (novo) | `cad-comando-recusado` | `{ comando, motivo: 'comando-desconhecido' \| 'erro', detalhe? }`: um comando do canal `cad:comando` fora da lista permitida (`COMANDOS_CAD`) | 2.45.0 |
| `onFeatureSelected(feat \| null)` | `cad-feicao-selecionada` | `{ feicao: Feicao \| null }` (só com ≤ 1 feição) | Fase 3 |
| `onFeatureUpdated` | `cad-feicao-atualizada` | `{ camadaId, feicao }` (texto arrastado; fim de cada gesto de edição de vértices; também ao desfazer, refazer e cancelar a edição) | Fase 2/5 / 2.4.0 |
| `onFeatureAction` | `cad-feicao-acao` | `{ acao: 'inspecionar' \| 'zoom' \| 'vertices' \| 'copiar', feicao }` (com `definirOpcoesPopup({ copiarParaAreaDeTransferencia: false })` o componente não escreve na área de transferência; o evento sai igual) | Fase 3 / 2.1.0 |
| (clique numa feição) | `cad-feicao-clique` | `{ camadaId, feicao, aditivo }` | Fase 2 |
| (duplo clique numa feição) | `cad-feicao-duplo-clique` (**cancelável**) | `{ camadaId, feicao, coordenada }` — sem `preventDefault()` o componente abre o popup da feição (a não ser com `popups="desligado"`); com `preventDefault()` o consumidor assume o gesto. Ignorado durante desenho ou edição de vértices | 2.10.1 |
| (clique com a camada SIGEF ativa, com o atributo `sem-popup-sigef`) | `ui-sigef-parcelas` | `SigefParcelasDetail`: `{ estado: 'consultando' \| 'concluida' \| 'erro', latlng, ponto, parcelas: ParcelaSigef[], mensagem? }` — o kit consulta o Geoportal do INCRA e **não abre popup**; `concluida` com `parcelas` vazia = nenhum imóvel certificado ali; clique novo cancela o anterior sem `erro` | 2.27.0 |
| `onSnappingChange` | `cad-snap` | `{ ativo, ligado, temporario }` (`ativo` = ligado e sem Alt) | Fase 5 |
| (filtros de snap alterados) | `cad-snap-tipos` | `{ tipos: TiposSnapAtivos }` (`vertice`, `intersecao`, `centro`, `centroGeometrico`, `quadrante`, `perpendicular`, `tangente`, `meio`, `aresta`) | — |
| (edição de vértices) | `cad-edicao-iniciada` / `cad-edicao-concluida` | `{ feicao }` | Fase 5 |
| (estado das barras) | `cad-edicao-estado`, `cad-desenho-estado`, `cad-offset-estado` | `EstadoEditorVertices`, `EstadoDesenho`, `EstadoOffset` (`ativo: false` ao encerrar) | próxima |
| (visuais do app) | `cad-cursor-remoto`, `cad-caixa-selecao` | `{ usuario, coord \| null }`, `EstadoCaixaSelecao` | próxima |
| (avisos das barras) | `cad-edicao-aviso`, `cad-desenho-aviso`, `cad-offset-aviso` | `{ texto }` | próxima |
| (edição recusada) | `cad-edicao-recusada` | `{ motivo: 'bloqueada' \| 'tipo-nao-suportado' \| 'poligono-com-furos' \| 'multiparte' \| 'muitos-vertices' \| 'sem-selecao', feicao }` (`sem-selecao`, do botão Editar da barra, vem com `feicao: null`) | Fase 5 / 2.1.0 / 2.4.0 |
| `onSplitFailed` | `cad-divisao-falhou` | `{ motivo: 'nenhum-poligono' \| 'sem-intersecao' \| 'bloqueada' \| 'poligono-com-furos' \| 'multiparte' \| 'geometria-invalida' }` | Fase 6 / 2.1.0 |
| `onFeatureSplit` | `cad-feicao-dividida` | `{ origem: Feicao, partes: Feicao[] }` | Fase 6 |
| (offset paralelo) | `cad-feicao-offset` | `{ origem: Feicao, criada: Feicao, lado: 'esquerda' \| 'direita', metros: number, origemApagada: boolean }` — vem **depois** de `cad-feicao-criada` (que também é emitido); `origem` é a feição de partida, para o consumidor herdar estilo e nome | 2.35.0 |
| (mover feições) | `cad-feicao-movida` | `{ camadaId: string \| null, ids: string[], refs: {camadaId, id}[], lesteM, norteM, feicoes: Feicao[], recusadas: {camadaId, id, motivo}[], inverso: PatchBloco }` — **um** evento por movimento, mesmo com várias feições e camadas (`camadaId` é `null` quando há mais de uma); `desfazerBloco(inverso)` desfaz tudo de uma vez e devolve o patch que refaz | 2.54.0 |
| (movimento recusado) | `cad-movimento-recusado` | `{ camadaId, motivo: 'camada-bloqueada' \| 'feicao-bloqueada' \| 'bloco' \| 'inexistente', ids: string[] }` — um por camada e motivo; as demais feições do pedido se movem normalmente | 2.54.0 |
| (gesto de mover) | `cad-mover-gesto-iniciado` / `cad-mover-gesto-encerrado` | `{ refs }` / `{ refs, motivo: 'concluido' \| 'cancelado' \| 'substituido' \| 'desconectado' \| 'erro' }` (a ferramenta também emite `cad-ferramenta` `'mover'` e `null`) | 2.54.0 |
| `onEyedropperSampled` | `cad-conta-gotas` | `{ cor: string, feicao: Feicao \| null, estilo }` (`cor` vazia e `feicao` nula se clicou no vazio) | Fase 6 |
| (ferramenta ativa mudou) | `cad-ferramenta` | `{ ferramenta: string \| null }` | Fase 6 |
| (feição desenhada, buffer ou cópia) | `cad-feicao-criada` | `{ camadaId, feicao }` | Fase 6 |
| (medição) | `cad-medicao` | `{ tipo: 'distancia' \| 'area', pontos, comprimentoM, areaM2?, perimetroM? }` — `areaM2`/`perimetroM` vêm em `medir-area` e também em `medir-distancia` com 3 ou mais pontos | Fase 6 / 2.1.0 |
| (texto pedido) | `cad-texto-solicitado` (**cancelável**) | `{ coordenada: [lat, lon], camadaId: string \| null, concluir(texto): Feicao \| null }` | 2.1.0 |
| (valores digitados) | `cad-entrada-valores` | `EstadoEntradaValores` | 2.40.0 |
| (começou a digitar) | `cad-entrada-valores-solicitada` (**cancelável**) | `EstadoEntradaValores & { primeiraTecla, definir(v), confirmar(), cancelar() }` | 2.40.0 |
| (desenho recusado) | `cad-desenho-recusado` | `{ ferramenta, motivo: 'sem-camada' \| 'camada-invalida' \| 'camada-bloqueada' \| 'geometria-invalida' }` | Fase 6 |
| (junção) | `cad-feicao-unida` / `cad-uniao-falhou` | `{ origens, resultado }` / `{ motivo: 'feicoes-insuficientes' \| 'tipos-incompativeis' \| 'sem-ligacao' \| 'bloqueada' \| 'multiparte' \| 'geometria-invalida' }` | Fase 6 / 2.1.0 |
| (previas) | `cad-previas` | `{ global }` ou `{ camadaId, entidadeId, ativa }` | Fase 7 |
| (hover / menu de contexto) | `cad-feicao-hover` / `cad-feicao-menu` | `{ feicao \| null }` / `{ feicao \| null, coordenada, x, y }` | Fase 7 |

Os métodos (`renderFeatures`, `selectFeature`, `zoomToFeature` etc.) viram métodos públicos do componente,
com nomes em português seguindo o restante da API; o mapeamento exato está em [guia-migracao-mapengine.md](guia-migracao-mapengine.md).

## Ordem dos eventos nas ferramentas de desenho (garantias)

Vale para **todas** as ferramentas (`ponto`, `linha`, `poligono`, `retangulo`, `elipse`, `poligono-regular`, `estrela`,
`circulo`, `texto`, `caneta`, `medir-distancia`, `medir-area`, `dividir`, `offset`, `selecao-laco`, `conta-gotas`; `mover` tem a
seção própria abaixo); há um teste
parametrizado para cada uma (`tests/feicoes-ferramentas-lacunas.test.ts`).

1. Quando o evento de conclusão sai (`cad-feicao-criada`, `cad-medicao`, `cad-feicao-dividida`, `cad-selecao` do laço,
   `cad-conta-gotas`), o componente **já está pronto para a próxima figura**: quem escuta pode chamar
   `definirFerramenta(null)` (ou trocar de ferramenta) ali dentro, sem efeito colateral. Nada que roda depois do evento
   religa a ferramenta, e o HUD, o cursor e os listeners de mouse/teclado já saíram quando `definirFerramenta` volta.
   - Em `medir-distancia`/`medir-area` isso nem sempre foi assim: o aviso saía antes de a próxima sessão ser montada e
     desativar dentro de `cad-medicao` deixava a ferramenta "ressuscitar". Corrigido na 2.1.0.
2. Desativar emite `cad-ferramenta { ferramenta: null }` uma única vez.
3. `cad-selecao` **nunca** sai com a ferramenta ativa quando a mudança de seleção é consequência dela:
   - `selecao-laco` encerra antes de selecionar;
   - `dividir`, quando a feição cortada estava selecionada (ela sai e a seleção muda), encerra a ferramenta antes de
     remover a original. Sem seleção envolvida, `dividir` continua ativa para o próximo corte.
4. As demais ferramentas não mexem na seleção (criar uma feição não a seleciona).

## Transformar, aparar e estender

| Ferramenta | Cliques | API |
|---|---|---|
| `girar` | centro, referência, destino (Shift: passos de 45°) | `girarFeicoes(refs, graus, centro?)` |
| `escalar` | centro, referência, destino | `escalarFeicoes(refs, fator, centro?)` |
| `espelhar` | dois pontos do eixo (Ctrl no segundo: copia) | `espelharFeicoes(refs, a, b, { copiar })` |
| `aparar` | no trecho a apagar; segue ligada | `apararFeicao(camadaId, id, clique)` |
| `estender` | perto da ponta a prolongar; segue ligada | `estenderFeicao(camadaId, id, clique)` |

Os limites de aparar/estender são as demais feições visíveis. Evento `cad-feicao-transformada`:
`{ operacao, refs, feicoes, inverso }`; `desfazerBloco(inverso)` desfaz. O gesto usa os eventos
`cad-mover-gesto-iniciado`/`-encerrado`, agora com `modo`. Cada passo mostra a instrução na tela e emite
`cad-mover-gesto-passo` `{ modo, dica }`; `definirHuds({ desenho: 'nenhum' })` (ou UI própria) oculta a barra do kit. Camada ou feição bloqueada e feição de bloco são recusadas
(`cad-movimento-recusado`). Aparar uma curva a transforma em vértices; linhas multiparte e polígonos com furo não são aparados.

## Concordância e chanfro

| Ferramenta | Cliques | API |
|---|---|---|
| `concordar` | um em cada lado do canto; segue ligada | `concordarFeicoes(a, b, raio)` |
| `chanfrar` | idem | `chanfrarFeicoes(a, b, d1, d2 = d1)` |

`a` e `b` são `{ camadaId, id, clique }`. O clique diz qual lado e qual pedaço fica. Valem entre duas linhas simples (que
são aparadas ou prolongadas na ponta, e o arco/chanfro vira uma feição nova na camada de `a`) ou entre dois lados vizinhos
da mesma linha ou polígono sem furo (o vértice é substituído). Medida zero só fecha o canto. O arco é gravado como curva
Bézier (`geometria.curva`, com os vértices amostrados para métricas e DXF) e as curvas que a feição já tinha são mantidas,
então dá para arredondar vários cantos seguidos; os dois lados do canto precisam ser retos (`lado-curvo`). Medidas em metros: campo na instrução da tela,
`definirRaioConcordancia(r)`, `definirDistanciasChanfro(d1, d2)` ou linha de comando (`f 5`, `cha 2;3`; com a ferramenta
ligada, um número solto). Evento `cad-feicao-transformada` (`operacao`: `concordar` ou `chanfrar`). Recusas: `paralelas`,
`nao-cabe`, `lados-nao-vizinhos`, além das de movimento.

## Matriz

`matrizFeicoes(refs, definicao)` copia numa só transação: `{ tipo: 'retangular', linhas, colunas, dx, dy }` (metros para
leste e norte) ou `{ tipo: 'polar', centro, quantidade, angulo = 360, girar = true }` (`quantidade` conta o original).
Ferramentas `matriz` (ajuste os campos e clique no mapa) e `matriz-polar` (clique no centro), sobre a seleção, com prévia;
comandos `ar linhas;colunas;x;y` e `arp itens;ângulo`. Máximo de 2.000 cópias. `operacao: 'matriz'`.

## Hachura

`hachurarFeicoes(refs, { angulo = 45, espacamentoMetros, espacamento = 8, cor, espessura = 1, cruzada })` vale para polígonos
e círculos;
`null` tira (inclusive a da camada). Também `estilo.hachura` na feição e na camada. Com `espacamentoMetros` o espaçamento
acompanha o zoom (entre 3 e 1024 px na tela); sem ele, `espacamento` é fixo em px. `espessura` é sempre em px. Ferramenta
`hachura` (em metros; Shift+clique tira) e comando `h ângulo;metros;cruzada`. Precisa do Canvas 2D
(padrão do kit, `preferCanvas`); o DXF não exporta hachura. `operacao: 'hachura'`.

## Ferramenta `mover` (feições comuns pelo mouse)

Move a **seleção** (uma ou várias feições, de uma ou várias camadas desbloqueadas). Gesto igual ao dos blocos:

1. Ligar: `definirFerramenta('mover')` ou `moverFeicoesPorMouse(refs?)` (sem `refs`, usa a seleção). Sem seleção devolve
   `{ ok: false, motivo: 'sem-selecao' }`; sem nada movível, o motivo da recusa (`camada-bloqueada`, `feicao-bloqueada`, `bloco`)
   e o evento `cad-movimento-recusado`.
2. Clique no **ponto de referência**, depois clique no **destino**. O cursor mostra a prévia ao vivo (nada é gravado) e uma linha
   elástica da referência ao cursor. **Snap** vale nos dois cliques (como nas demais ferramentas) e **Shift** trava a direção em
   múltiplos de 45° (ortogonal) a partir da referência. Destino igual à referência é ignorado.
3. **Esc** ou **botão direito** cancela: nada é gravado e a tela volta ao gravado.
4. Confirmou: **uma** transação, **um** `cad-feicao-movida` e **um** patch `inverso` (`desfazerBloco(inverso)` desfaz todas as feições de
   uma vez e devolve o patch que refaz). O kit não guarda histórico: o app registra o `inverso` na própria pilha de desfazer.
5. Com um **bloco** selecionado, a ferramenta usa o gesto de blocos (`moverBlocoPorMouse`, evento `cad-bloco-regerado`); feições de bloco
   misturadas a feições comuns são recusadas (`motivo: 'bloco'`).

Sem o mouse: `moverFeicoes(refs, lesteM, norteM)` (metros para leste e norte; curvas e alças acompanham, como em `deslocarGeometria`).
Camada ou feição bloqueada, bloco e feição inexistente são **puladas e reportadas** (`recusadas` e `cad-movimento-recusado`); o resto se move.
Entrada inválida (`NaN`, `Infinity`, refs malformadas) é recusada sem lançar. Pelo `ui-bus`: `moverFeicoes`, `moverFeicoesPorMouse`, `cancelarMoverFeicoes`.

**Atalho e ícone:** o ícone é `mover` (`ICONES_FERRAMENTAS.mover` / `icone: 'mover'` na paleta) e o atalho sugerido é **M** (como o `MOVE` do CAD).
Quem registra a tecla é o item da paleta ou da ribbon (`{ id: 'mover', icone: 'mover', atalho: 'M' }`, e `ui-change` → `definirFerramenta('mover')`);
o canvas em si só trata Esc e o botão direito durante o gesto. No botão da barra rápida (`ferramentas="mover"` ou `todas`) o botão é marcado enquanto o gesto está ativo.

### `cad-texto-solicitado` (texto com modal próprio)

Sai quando o usuário clica com a ferramenta `texto`, **antes** do campo inline. Sem `preventDefault()`, o campo inline
aparece como sempre. Com `preventDefault()`, o componente não abre nada: o app abre o próprio modal e, ao confirmar,
chama `detail.concluir(texto)` (cria o texto na camada de desenho, com o estilo de desenho, e emite `cad-feicao-criada`).
Para cancelar basta não chamar `concluir`. A ferramenta continua ativa.

```js
mesa.addEventListener('cad-texto-solicitado', (e) => {
  e.preventDefault();
  abrirModalDeTexto().then((texto) => texto && e.detail.concluir(texto));
});
```

### Valores digitados na criação (`cad-entrada-valores*`, 2.40.0)

**Antes do 1º ponto** os campos são `x` e `y` (a coordenada: longitude/latitude em graus no geográfico; x/y no plano); vale para todas as ferramentas de criação, inclusive `ponto` e `texto`. Fora do globo (|lat| > 90, |lon| > 180) é ignorado. **Depois do 1º ponto** o usuário pode **digitar medidas** em vez de clicar o próximo ponto:

| Ferramenta | Campos |
| --- | --- |
| `linha`, `poligono`, `caneta`, `medir-*`, `dividir`, `selecao-laco` | `comprimento`, `angulo` |
| `retangulo` | `largura`, `altura` |
| `circulo` | `raio` |
| `poligono-regular`, `estrela` | `raio`, `angulo` |
| `elipse` | `raioX`, `raioY` |

Medidas em metros (mm no plano da prancha); ângulo em graus, 0° = direita/leste, anti-horário; `altura`/`raioY` positivos
sobem na tela. O que o usuário digita **trava**; os campos não digitados continuam seguindo o mouse. Um clique ou Enter
coloca o ponto; `Esc` solta os valores.

- `cad-entrada-valores` (informativo): a cada mudança da figura enquanto há campos (e uma vez, vazio, quando acabam).
  `detail`: `{ ferramenta, campos: [{ id, rotulo, unidade, valor, fixo }], ancora, cursor, posicaoPx, ativa }`. `posicaoPx`
  (px do container do mapa) serve para desenhar uma caixa **junto do cursor**.
- `cad-entrada-valores-solicitada` (**cancelável**): sai quando o usuário aperta um dígito (`0-9 . , -`). Sem
  `preventDefault()`, o HUD abre os campos padrão. Com `preventDefault()` o app assume (modal, caixa junto do cursor) e usa
  `detail.definir({ raio: 12 })` (merge; `null` solta o campo), `detail.confirmar()` e `detail.cancelar()`.
- API sem evento: `camposEntradaDesenho()`, `definirValoresDesenho(v)`, `confirmarValoresDesenho()`, `cancelarValoresDesenho()`.

```js
mesa.addEventListener('cad-entrada-valores-solicitada', (e) => {
  e.preventDefault();
  abrirCaixaJuntoDoCursor(e.detail.posicaoPx, e.detail.campos, {
    aoDigitar: (v) => e.detail.definir(v),
    aoEnter: () => e.detail.confirmar(),
    aoEsc: () => e.detail.cancelar()
  });
});
```

## Valores novos nos `motivo` (2.45.0)

- `cad-edicao-recusada`: `membro-de-bloco` (a geometria de um membro é derivada do mestre; edite o mestre ou explode o bloco).

## Valores novos nos `motivo` (2.1.0)

`multiparte` aparece em `cad-edicao-recusada` (linha multiparte não tem edição de vértices), `cad-uniao-falhou`
(`juntarFeicoes` com multilinha) e `cad-divisao-falhou` (só havia multilinhas na seleção). Quem faz `switch` exaustivo
nos motivos precisa tratar o valor novo.

## Edição de vértices (2.4.0)

**Como entrar:** botão "Vértices" (ou "Editar", no círculo) do popup, **Enter** com uma só feição editável selecionada, botão **Editar** da barra
(`ferramentas="editar"` ou `"todas"`) e `editarVertices(camadaId, id)`. O duplo clique sobre a feição abre o popup
(pedido de informações, 2.8.1); quem quiser que ele abra a edição chama `editarVertices` no ouvinte de `cad-feicao-duplo-clique`
e `preventDefault()`.

**Dentro da edição:**

| Gesto | Efeito |
|---|---|
| Arrastar alça | move o nó (com snap; Alt desliga; S alterna). Num **retângulo** alinhado aos eixos, o canto arrastado leva os vizinhos e o oposto fica fixo; segurar **Shift durante o arraste** solta os cantos |
| Clique no nó | seleciona (destacado); **Delete**/**Backspace** ou o botão "Excluir nó" o exclui |
| Botão direito no nó | exclui (abaixo do mínimo, 3 no polígono e 2 na linha, o HUD avisa) |
| Clique no ponto fantasma | insere um nó (fica selecionado). Segmentos com menos de 24 px na tela não têm fantasma; aproxime o zoom |
| Duplo clique no nó | alterna canto ↔ curva |
| Alças de Bézier | Aparecem só para o **nó selecionado** (reais e latentes) e para as alças dos vizinhos que moldam os trechos ligados a ele; sem seleção, só as das curvas já existentes. **Shift durante o arraste** deixa as duas alças independentes e o nó vira `livre` (o Leaflet ignora um arraste que começa com Shift apertado); **Ctrl** trava o ângulo da alça em múltiplos de 45° em relação ao nó; o snap atrai a alça para vértices e arestas de **outras** feições. Puxar uma alça seleciona o nó dela |
| Arrastar o traçado | agarrar um trecho (a até 7 px) e arrastar o **molda**: o ponto agarrado acompanha o cursor e as duas alças do trecho se ajustam (a mais próxima mexe mais). Trecho reto vira curva; clique sem mover não altera; Shift/Ctrl/Alt/botão direito não agarram |
| **Ctrl+Z** / **Ctrl+Shift+Z** ou **Ctrl+Y** | desfaz / refaz o último gesto (até 100); também há botões no HUD |
| **Cancelar** (HUD) | volta à geometria de quando a edição começou e encerra |
| **Enter**, **Esc** ou **Concluir** | encerra mantendo as alterações |

O histórico recomeça quando outro operador (ou a API) troca a **geometria** da feição durante a edição; mudar só estilo ou
propriedades não o apaga. Se a camada é ocultada, bloqueada ou removida, ou a feição é bloqueada, a edição encerra
(`cad-edicao-concluida`). Elipse, hexágono e estrela são polígonos comuns depois de criados: mover um nó os deforma.

**Tipos de nó.** Um nó com alças é `suave` (alças alinhadas, cada uma com o seu comprimento), `simetrico` (alinhadas e do mesmo
comprimento) ou `livre` (independentes, cúspide); sem alças é de `canto`. O tipo decide o que acontece com a alça oposta quando uma é
arrastada. `NoCurva.modo` guarda a escolha; ausente, o tipo é deduzido da geometria das alças (`tipoDoNo`). A primeira alça
arrastada num nó de canto nasce simétrica, como na caneta.

**Painel do nó** (linha extra do HUD, só em linha/polígono, com um nó selecionado):

| Controle | Efeito |
|---|---|
| Canto / Suave / Simétrico / Livre | muda o tipo do nó selecionado (`definirTipoDoNoSelecionado`) |
| Lat / Lon | move o nó para a coordenada digitada (vírgula decimal aceita), levando as alças (`moverNoSelecionadoPara`) |
| Alça ← / Alça → | comprimento (m) e azimute (°, 0 = norte, horário) de cada alça (`definirAlcaDoNoSelecionado`) |
| Segmento → Reto / Curvo | tira / dá alças ao trecho que **sai** do nó selecionado (`endireitarSegmentoSeguinte`, `curvarSegmentoSeguinte`) |
| Raio + Arco ⟲ / Arco ⟳ | troca o trecho que sai do nó por um **arco circular** de raio dado (metros), abaulado para a esquerda/direita; raio menor que meia corda vira semicírculo (`arcoNoSegmentoSeguinte`). O arco entra como cúbicas de Bézier (um nó novo a cada 90°) |
| Raio + Concordar | **concordância (fillet)**: arredonda o canto do nó (sem alças, com dois trechos não alinhados) com um arco tangente; o raio é reduzido se os vizinhos forem curtos (`concordarNoSelecionado`) |

Cada ação é um gesto de desfazer. Entradas inválidas (vazio, texto, NaN, fora de faixa, raio ≤ 0) mostram um aviso no HUD e não alteram a feição.
As operações puras estão em `feature_edicao_nos.ts` (`definirTipoDoNo`, `moldarSegmento`, `arcoNoSegmento`, `concordarNo`, `restringirAngulo`, ...).

**Atalhos com vários canvases:** com mais de um `<ui-canvas-cad>` na página, **S** (snap) e **Enter** (editar) valem só no
canvas sob o mouse ou com foco; com um único canvas valem em qualquer lugar da página, como antes.

## Trava de direção e linha de comando

**Trava** (linha, polígono, caneta, medições, divisão, laço, polígono regular e estrela): F8 = orto (90°), F10 = polar (45°),
Shift = 45° enquanto pressionado. `definirTravaAngular(30)` usa outro passo; `null` desliga. O snap tem prioridade.
Evento `cad-trava-angular` `{ passo }`; `cad-desenho-estado` traz o rótulo em `trava`.

**Linha de comando**: atributo `linha-comando` mostra a caixa; `digitarComando(texto)` funciona com ou sem ela e devolve
`{ ok, mensagem }` (evento `cad-comando` `{ texto, resultado }`). Vírgula ou ponto decimal; pares separados por `;` ou espaço.

| Digite | Efeito |
|---|---|
| `l`, `pl`, `r`, `c`, `m`, `ro`, `sc`, `mi`, `tr`, `ex`... | liga a ferramenta (nomes completos também) |
| `-51,5;-23` | ponto em longitude;latitude |
| `@10;5` | 10 m a leste e 5 m a norte do último ponto |
| `20<45` | 20 m a 45° (0° = leste, anti-horário) |
| `20` | 20 m na direção do cursor (ou raio do círculo) |
| `orto`, `polar 30`, `orto off` | trava |
| Enter vazio, `u`, `esc` | concluir, desfazer ponto, sair |

Coordenadas digitadas valem para as ferramentas de desenho; nas de transformação (mover, girar...) a marcação é pelo mouse.

## Cotas

Padrão CAD. Ferramentas `cota` (alinhada), `cota-linear` (horizontal/vertical conforme o lado) e `cota-angular`
(comandos `dal`, `dli`, `dan`). Dois pontos (ou vértice e dois lados) e o clique da posição; botão direito desfaz, Esc sai.
Clique numa cota para selecionar; Delete apaga.

```ts
canvas.definirEstiloCota({ distancia: 24, alturaTexto: 14, afastamentoTexto: 4 });
canvas.adicionarCota({ tipo: 'alinhada', pontos: [p1, p2], posicao });   // angular: [vértice, p1, p2]
canvas.addEventListener('cad-cotas-alteradas', e => salvar(e.detail.cotas));
canvas.definirCotas(salvas);                                             // ao abrir o projeto
```

| Estilo | Significado (AutoCAD) | Padrão px / m |
|---|---|---|
| `unidade` | `'px'` tamanho fixo na tela; `'m'` acompanha o zoom | `'px'` |
| `distancia` | do objeto à linha de cota; `null` = onde clicar (DIMDLI) | `null` |
| `folgaChamada` | vão entre o ponto e a linha de chamada (DIMEXO) | 4 / 0,3 |
| `sobraChamada` | quanto a chamada passa da linha (DIMEXE) | 6 / 0,5 |
| `tamanhoSeta`, `tipoSeta` | `'seta'`, `'traco'`, `'ponto'`, `'nenhuma'` (DIMASZ) | 9 / 0,8 |
| `alturaTexto` | (DIMTXT) | 12 / 1 |
| `afastamentoTexto` | do texto à linha (DIMGAP) | 3 / 0,25 |
| `posicaoTexto` | `'acima'` ou `'centro'` | `'acima'` |
| `casas`, `casasAngulo`, `separadorDecimal`, `prefixo`, `sufixo` | texto da medida | 2, 1, `,`, `''`, `' m'` |
| `fatorEscala` | multiplica a medida (DIMLFAC) | 1 |
| `cor`, `corTexto`, `espessura` | aparência | amarelo, 1 px |

Cada cota aceita `estilo` próprio e `texto` (`<>` = a medida). Métodos: `obterCotas`, `removerCota`, `selecionarCota`,
`obterEstiloCota`; evento `cad-cota-selecionada`.

**Associativa:** um ponto marcado exatamente num vértice (ou centro de círculo) fica ligado a ele (`vinculos`): mover,
girar, escalar ou editar a feição atualiza a cota (`acao: 'acompanhou'`). Sem a feição, a cota fica onde estava.
`vinculos: []` cria uma cota solta.

**Desfazer:** desfazer a mudança na feição traz a cota junto. Para criar/apagar cota, o evento traz `inverso`:
`desfazerCotas(inverso)` desfaz e devolve o patch que refaz (mesmo padrão de `desfazerBloco`).

Limites atuais: ponto médio e interseção não são associados; a exportação DXF ainda não leva as cotas.
