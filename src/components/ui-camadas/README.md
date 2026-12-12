# 📚 Componente UI Camadas (`<ui-camadas>`)

> **Web Component W3C Nativo** para visualização, gerenciamento hierárquico e edição de camadas vetoriais e feições geográficas em aplicações web de CAD, GIS, mapeamento e análise espacial.

---

## 🚀 Características Principais

- **Zero Dependências Externas**: Criado puramente com Web Standards W3C (Custom Elements v1, Shadow DOM, CSS Variables).
- **Hierarquia Profissional em Árvore (Camadas e Subcamadas)**: Suporte completo a camadas dentro de camadas (pastas/grupos com profundidade arbitrária, guias tracejadas, badge de contagem de subcamadas e arraste hierárquico `drop-into`).
- **Rodapé Ergonômico Dual-Mode**:
  - **Modo Resumo**: Exibe no rodapé só o contador (ícone de camadas + número, estilo Illustrator); os botões `Grupo` e `Camada` ficam à direita do rodapé.
  - **Modo Ações em Massa**: Habilita dinamicamente operações em lote (visibilidade, trava, exclusão, preview de cor circular com aro brilhante e migração hierárquica) apenas quando há itens selecionados.
- **Estabilidade de Altura Profissional**: O componente mantém a altura exata definida pelo layout ou barra de arraste sem colapsar nem retrair quando há poucas ou nenhuma camada.
- **Barra de Arraste de Altura (Splitter / Resizer)**:
  - Suporte a redimensionamento vertical nativo com arraste por ponteiro (mouse/touch) via atributo `redimensionavel`.
  - Duplo-clique na barra de arraste restaura instantaneamente a altura padrão.
  - Compatibilidade total com splitters externos (divisores flex/grid entre painéis).
  - Persistência automática da altura no `LocalStorage`.
- **Performance de 60 FPS**: Atualizações in-place cirúrgicas para visibilidade, travas, opacidade e cores (sem repaints pesados).
- **Drag & Drop Híbrido (HTML5 + Pointer/Touch)**:
  - Reordenação da ordem de desenho / Z-Index das camadas (suporte a mouse e toque no handle de arraste).
  - Aninhamento de camadas ao soltar no centro de outra camada (`drop-into`) com proteção contra ciclos.
  - Reordenação de feições internas e transferência de feições entre camadas distintas arrastando sobre o grupo.
- **Busca por camada e feição**: o campo filtra a árvore inteira. Casar pelo nome de uma camada (ou grupo) mostra a camada com todas as suas feições (e as subcamadas, no caso de grupo); casar por uma feição mostra a camada e o grupo ancestral só com as feições que casam. Sem resultado, aparece uma mensagem única.
- **Edição Inline de Nomes**: Duplo-clique no nome da camada ou feição, ou `F2` na linha focada, para editar (`Enter` para confirmar, `Esc` para cancelar; nos dois casos o foco volta para a linha).
- **Estado herdado do grupo**: ocultar um grupo esmaece as subcamadas e feições (`herdado-oculto`); travar um grupo trava as feições das subcamadas (`herdado-travado`). O estado próprio de cada camada não muda. Camada travada (ou sob grupo travado) não recebe nem perde feições, nem por arraste nem pelo "Mover para..." do rodapé (onde aparece desabilitada com 🔒).
- **Contagem por ramo**: o chip de contagem de um grupo soma as feições das subcamadas; o título detalha quantas são da própria camada.
- **Drawer de Configurações**: Ajuste contínuo de opacidade, seletor de cor HEX/nativo, definição de camada pai (`parentId`), botão de adicionar subcamada e exclusão com confirmação em 2 passos.
- **Cálculo Geodésico Automático (WGS84)**: Cálculo de área em hectares/m² com desconto de furos/ilhas interiores (*donut polygons*) e comprimento em metros/km com base esférica precisa.
- **Adaptadores de Compatibilidade**: Utilitários prontos (`converterCanvasLayerParaCamadaItem`, `converterCamadaItemParaCanvasLayer`, `converterFeicaoParaItem`) para interoperabilidade direta com o `<ui-canvas-cad>` e motores cartográficos.
- **Seletor de Mapas Base com Fallback Offline**: Miniaturas com fallback automático para a grade vetorial CAD quando offline ou quando uma imagem falha ao carregar.

---

## 📦 Como Usar

### 1. Importação

```typescript
import '@thibezer/ui-components-kit';
// Ou importando o módulo específico:
import '@thibezer/ui-components-kit/camadas';
```

### 2. No HTML

```html
<!-- Painel embutido lateral com altura de 500px e barra de arraste ativa -->
<ui-camadas id="meu-painel-camadas" redimensionavel altura="500px"></ui-camadas>

<!-- Painel flutuante sobreposto ao mapa / CAD -->
<ui-camadas id="painel-flutuante" flutuante></ui-camadas>
```

### 3. Alimentando com Dados (TypeScript / JavaScript)

```typescript
const painel = document.querySelector('ui-camadas');

painel.definirCamadas(
  [
    { id: 'camada-lotes', name: 'Lotes Urbanos', color: '#00E08A', visible: true, locked: false },
    { id: 'camada-vias', name: 'Eixos Viários', color: '#38BDF8', visible: true, locked: false }
  ],
  [
    {
      id: 'lote-01',
      name: 'Lote 01 Quadra B',
      layerId: 'camada-lotes',
      type: 'Polygon',
      status: 'oficial',
      coordinates: [[[-23.55, -46.63], [-23.551, -46.63], [-23.551, -46.631], [-23.55, -46.631], [-23.55, -46.63]]]
    }
  ]
);

// Atalhos reativos (equivalentes a definirCamadas / definirFeicoes / definirMapasBase)
painel.layers = camadas;
painel.features = feicoes;
painel.basemaps = mapasBase;
```

---

## 📂 Hierarquia de Camadas e Grupos (Subcamadas)

O `<ui-camadas>` suporta estruturação hierárquica em múltiplos níveis (pastas, grupos e subcamadas). Há suporte a duas formas de alimentação de dados 100% interoperáveis:

### 1. Formato Plano com `parentId` (Recomendado para Bancos de Dados)

```typescript
painel.definirCamadas([
  // Pasta ou Grupo Pai
  { id: 'grupo-planejamento', name: 'Planejamento Urbano', isGroup: true, visible: true },
  
  // Subcamadas vinculadas ao grupo pai via parentId
  { id: 'camada-zoneamento', parentId: 'grupo-planejamento', name: 'Zoneamento', color: '#8B5CF6' },
  { id: 'camada-lotes', parentId: 'grupo-planejamento', name: 'Lotes Cadastrais', color: '#10B981' },
  
  // Camada Raiz Independente
  { id: 'camada-limite', name: 'Perímetro Municipal', color: '#F59E0B' }
]);
```

### 2. Formato Aninhado com `children` (Estrutura em Árvore JSON)

```typescript
painel.definirCamadas([
  {
    id: 'grupo-infra',
    name: 'Infraestrutura',
    isGroup: true,
    children: [
      { id: 'camada-drenagem', name: 'Rede de Drenagem', color: '#06B6D4' },
      { id: 'camada-iluminacao', name: 'Postes e Iluminação', color: '#EAB308' }
    ]
  }
]);
```

### 3. Recursos de UX da Hierarquia:
- **Arraste Hierárquico (`drop-into`)**: Arraste uma camada sobre a área central de outra para aninhá-la automaticamente como subcamada. O sistema previne loops/ciclos (não permite soltar um elemento pai dentro de seus próprios filhos, nem acima/abaixo deles).
- **Ajuste via Drawer de Configurações**: O drawer lateral permite alterar a camada pai diretamente por um menu suspenso ou clicar em `+ Subcamada`.
- **Criação Rápida de Grupos**: Clique em `Grupo` no rodapé para criar uma pasta organizada.
- **Cascata e Proteção**: Colapsar a camada pai oculta todas as suas subcamadas e feições. Ao excluir uma pasta pai, as subcamadas filhas são preservadas e promovidas ao nível raiz (`parentId: null`).

---

## 📏 Controle de Altura, Estabilidade e Barra de Arraste (Splitter)

O `<ui-camadas>` foi desenvolvido para se comportar com estabilidade em layouts densos do tipo Workbench:

### 1. Preenchimento Estável sem "Retração"
Por padrão, o componente ocupa `100%` da altura do container onde foi inserido (`height: var(--ui-camadas-altura, 100%)`). 
* **Se houver apenas 1 camada:** O painel **não encolhe** para 50px; ele preenche a altura designada e mantém o rodapé fixado na base.
* **Se houver 50 camadas:** A lista rola suavemente com barra de rolagem estilizada, sem quebrar o layout externo.

### 2. Barra de Arraste Nativa (`redimensionavel`)
Ao adicionar o atributo `redimensionavel` (ou `redimensionavel-altura`), o componente exibe uma barra de arraste sutil na borda inferior:

```html
<ui-camadas id="camadas-docked" redimensionavel altura="420px" min-altura="160px" max-altura="800px"></ui-camadas>
```

* **Arraste com Mouse ou Toque:** Altera dinamicamente a altura e dispara o evento `ui-redimensionar-altura`.
* **Duplo-clique no Grip:** Restaura a altura automática/original do layout.

### 3. Uso com Splitter Externo / Layout Flexível
Se você estiver utilizando uma barra de arraste externa (ex: um divisor entre o painel de camadas e uma tabela de propriedades):

```typescript
const painel = document.querySelector('ui-camadas');

// Define altura programática estável
painel.definirAltura(380);

// Ou via CSS padrão:
painel.style.height = '450px';
```

---

## 🎛️ Atributos e Propriedades Reativas

| Atributo | Propriedade JS | Tipo | Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `altura` | `el.altura` | `string \| number` | `null` | Altura fixa do componente (ex: `'450px'` ou `450`). |
| `min-altura` | `el.minAltura` | `string \| number` | `'140px'` | Altura mínima permitida durante o redimensionamento. |
| `max-altura` | `el.maxAltura` | `string \| number` | `'1600px'`| Altura máxima permitida durante o redimensionamento. |
| `redimensionavel` | `el.redimensionavel` | `boolean` | `false` | Exibe a barra de arraste inferior para redimensionamento vertical. |
| `flutuante` | `el.flutuante` | `boolean` | `false` | Posiciona o painel flutuante sobre a tela/mapa. |
| `colapsado` | `el.colapsado` | `boolean` | `false` | Colapsa o painel lateralmente (com botão flutuante para restaurar). |
| `camada-ativa` | `el.camadaAtivaId` | `string \| null` | `null` | ID da camada de trabalho atualmente ativa para inserção de vetores. |
| `mapa-base-ativo`| `el.mapaBaseAtivo` | `string` | `'satelite'`| ID do mapa base ativo no seletor inferior. |
| `mostrar-mapas-base` | `el.mostrarMapasBase` | `boolean` | `true` | Exibe ou oculta a seção de mapas base no rodapé do painel. |
| `mapas-base-recolhido` | `el.mapasBaseRecolhido` | `boolean` | `false` | Recolhe a grade de mapas base, deixando só o cabeçalho com o mapa ativo. O usuário alterna clicando no cabeçalho (o atributo acompanha). Recomendado em painéis `docked` baixos, para dar espaço à árvore. |
| `mostrar-rodape` | `el.mostrarRodape` | `boolean` | `true` | Exibe ou oculta a barra de ações em massa e contadores. |
| `mostrar-busca` | `el.mostrarBusca` | `boolean` | `true` | Exibe o campo de busca/filtro textual de camadas e feições. |
| `densidade` | `el.densidade` | `'compacto' \| 'normal'` | `'normal'` | Densidade visual das linhas (22px vs 25px). |
| `persistir` | `el.persistir` | `boolean` | `true` | Ativa a lembrança transparente de estado no `LocalStorage`. |
| `storage-key` | `el.storageKey` | `string \| null` | `null` | Chave personalizada no `LocalStorage` (padrão: `ui_camadas_estado_{id}`). |

---

## 🛠️ Métodos Públicos da Instância

```typescript
const painel = document.querySelector('ui-camadas');

// Define camadas e feições do painel
painel.definirCamadas(camadas, feicoes);

// Redimensiona a altura (2º parâmetro = persistir no LocalStorage; não dispara evento)
painel.definirAltura(520, true);

// Seleciona o mapa base ativo
painel.selecionarMapaBase('topografia');

// Define camada ativa por ID
painel.definirCamadaAtiva('camada-lotes');

// Seleção programática de feições
painel.selecionarFeicoes(['lote-01', 'lote-02']);
painel.limparSelecao();

// Expansão e colapso de pastas
painel.expandirTodas();
painel.colapsarTodas();
painel.alternarExpansao('camada-lotes');

// Paginação incremental de feições ("Mostrar mais")
painel.incrementarLimiteFeicoes('camada-lotes');

// Colapso geral do painel
painel.colapsar();
painel.expandir();
painel.alternarColapso();

// Métodos que alteram estado observável são silenciosos por padrão.
// Para propagar como se fosse ação do usuário, passe emitirEvento = true:
painel.definirCamadaAtiva('camada-lotes', true);  // dispara ui-camada-selecionada
painel.selecionarMapaBase('osm', true);           // dispara ui-mapa-base-alterado
painel.selecionarFeicao('lote-01', false, false, true);
painel.limparSelecao(true);
painel.alternarVisibilidadeTodas(true);
painel.colapsar(true);                            // dispara ui-colapso-alterado

// Limpar dados salvos no LocalStorage
painel.limparLembranca();

// Lista virtual: rola até a linha da feição (false se ela não puder aparecer, ex.: camada recolhida)
painel.rolarAteFeicao('lote-01');
painel.rolarAteFeicao('lote-01', true); // expande a camada (e os grupos acima) se estiver recolhida
// Recalcula a janela visível (após mudar o tamanho do painel por fora, sem ResizeObserver)
painel.atualizarJanelaVirtual();
```

### Mutações de feição e desempenho

`adicionarFeicao`, `atualizarFeicao`, `removerFeicao` e `definirFeicoes` atualizam o DOM **de forma síncrona** (na volta da chamada o painel já reflete a lista) e **cirúrgica**: só as linhas afetadas são criadas, trocadas ou removidas, junto com o chip de contagem da camada e dos grupos ancestrais, o círculo de seleção, o aviso "Exibindo X de Y", a linha "Camada vazia" e o rodapé. Foco, rolagem, `tabindex` das demais linhas e os listeners das linhas existentes não são tocados.

O painel redesenha tudo (como antes) quando não consegue garantir o mesmo resultado: busca ativa, renomeação inline aberta, drawer da camada afetada aberto, feição com `layerId` que não existe nas camadas, ids repetidos na lista ou árvore ainda não desenhada. Camadas recolhidas e o limite de 80 linhas por camada (que só vale sem a lista virtual) são tratados no caminho incremental.

> **Cargas grandes: use `emLote`.** O caminho incremental torna cada mutação barata (~1 ms com 5.000 feições), mas o custo de cada chamada ainda cresce com o tamanho da lista. Para importar milhares de feições de uma vez, agrupe-as: as mudanças do lote são somadas e aplicadas **por diff** uma só vez ao fim (só as linhas que mudaram são refeitas; mudanças em camadas no lote ainda refazem a árvore). Números em [`docs/desempenho-feicoes.md`](../../../docs/desempenho-feicoes.md).
>
> ```typescript
> painel.emLote(() => {
>   for (const f of feicoes) painel.adicionarFeicao(f);
> });
> // ou, para trocar a lista inteira:
> painel.definirFeicoes(feicoes);
> ```

### Lista virtual (milhares de feições)

Quando a árvore tem altura (layout real) e uma camada tem mais de 30 feições seguidas, só as linhas **visíveis + 4 de margem** vão para o DOM; espaçadores `.ui-virtual-espaco` ocupam a altura do resto, então a barra de rolagem continua certa. Com 20 mil feições em 5 camadas expandidas a árvore fica com cerca de 800 elementos (antes ~10.700).

- **Sem limite de 80 linhas:** com a lista virtual o "Mostrar mais" some e todas as feições da camada ficam acessíveis pela rolagem (Shift+clique e Ctrl+A também alcançam todas). Sem altura o limite volta a valer.
- **Camadas recolhidas** não criam linhas de feição; ao expandir, as linhas são criadas.
- **Rolagem e redimensionamento** recalculam a janela num `requestAnimationFrame` (leituras de layout separadas das escritas).
- **`selecionarFeicao`/`selecionarFeicoes`** rolam até a feição se nenhuma selecionada estiver visível, e a linha já aparece destacada. Se todas estiverem em camadas recolhidas, a camada da primeira (e os grupos acima) é expandida.
- **Teclado** (setas, Home/End, Shift) navega pela ordem do modelo e cria a linha de destino quando ela está fora da janela. Se a linha focada sair da janela, o foco vai para a árvore e volta à linha ao navegar.
- **Arraste:** a linha arrastada fica retida (oculta) até o `dragend`, mesmo se rolar para fora.
- **Acessibilidade:** linhas e grupos recebem `aria-posinset`/`aria-setsize` com a posição real entre os irmãos.
- A altura da linha é medida uma vez (por densidade). Sem layout (SSR, testes sem CSS) a lista é desenhada inteira, como antes.

---

## 🧩 Blocos paramétricos (uma linha por bloco)

Um bloco paramétrico (veja [docs/blocos-compostos.md](../../../docs/blocos-compostos.md)) é um **mestre** mais **membros** ligados por `properties.grupo_id`. Com `tiposBloco`, o painel mostra cada bloco como **uma linha só**, como o bloco do CAD.

```typescript
painel.tiposBloco = ['arvore', 'faixa']; // os `nome` das definições que o app passou a registrarBloco() no canvas
```

- **Só vale como bloco o que tem definição registrada e um mestre.** `grupo_*` de tipo não registrado, grupo sem mestre ou mestre repetido continuam sendo linhas normais. Sem `tiposBloco` (padrão), o painel é idêntico ao de sempre.
- **A linha:** nome do mestre, ícone do tipo de geometria do mestre e o número de membros. Vem **recolhida**; `▸`, clique no chevron ou `→` expandem (`←` recolhe; num membro, `←` volta ao bloco). A linha leva `aria-expanded`. Os membros aparecem sob o bloco, em itálico, com o selo "derivado", **somente leitura** (sem olho, cadeado nem renomear) e sem arraste.
- **Ações valem para o grupo todo:** o olho e o cadeado mudam o mestre e todos os membros no modelo e disparam **um** evento (`ui-bloco-visibilidade`, `ui-bloco-bloqueio`, com `feicoesIds`); bloquear o mestre bloqueia os membros, como o kit já faz no canvas (o app repassa ao canvas pelo `mestreId`). Enquadrar traz `feicoesIds` no `ui-feicao-enquadrar`.
- **Seleção sincronizada:** clicar no bloco (ou num membro, ou o `Ctrl`/`Shift`) seleciona e desmarca o grupo inteiro; `ui-feicoes-selecionadas` traz todos os ids. No sentido contrário, `painel.selecionarFeicoes(ids)` com os ids de `cad-selecao` marca a linha do bloco.
- **Contagem:** o chip da camada e o contador do rodapé contam **blocos** (um bloco inteiro selecionado conta 1). O título do chip mostra os dois: "1 bloco · 8 feições". O drawer da camada mostra as feições reais.
- **Membro em outra camada:** continua aparecendo **na camada dele**, como linha própria com o selo "derivado" (clicar nele seleciona o bloco). O mestre decide onde o bloco aparece; o chip de membros do bloco diz "(k em outras camadas)".
- **Arraste:** o bloco se move como uma unidade (a linha do mestre leva mestre e membros, inclusive os de outras camadas; `ui-feicao-movida` sai por feição). Membros têm `draggable="false"`. Bloco bloqueado não troca de camada.
- **Busca:** com busca ativa nada fica escondido: os membros que casam viram linhas próprias, marcadas como derivadas.
- **Lista virtual:** o bloco recolhido vale 1 linha; expandido vale 1 + membros, e as duas formas continuam virtuais. Mutações de feição com blocos na tela redesenham a árvore (não usam a atualização incremental). A expansão dos blocos não é persistida.
- **Partes (`::part()`):** `bloco` e `bloco-membro` (somadas a `feicao`). Classes de tema: `--camada-*` e os tokens de sempre.

```typescript
painel.alternarBloco('g1', true);            // expande/recolhe por grupoId (true = emitir ui-bloco-expandido)
painel.addEventListener('ui-bloco-visibilidade', (e) => { /* { grupoId, mestreId, feicoesIds, visivel } */ });
painel.addEventListener('ui-bloco-bloqueio', (e) => { /* { grupoId, mestreId, feicoesIds, bloqueado }: o app bloqueia o mestre no canvas e o kit leva os membros */ });
```

O agrupamento é o mapeador puro `agruparPorBlocos` (`@thibezer/ui-components-kit/blocos`, L2): dado as feições e os tipos registrados, devolve "camada → itens (feição ou bloco com membros)". O painel só o consome.

---

## 📡 Eventos Customizados Disparados

Todos os eventos disparam com `{ bubbles: true, composed: true }`.

> **Somente interações do usuário disparam eventos.** Clique, drag-and-drop, teclado e o arraste da barra de altura emitem os eventos abaixo. Mutações feitas pelo aplicativo — `painel.layers = [...]`, `setAttribute('camada-ativa' | 'colapsado' | 'mapa-base-ativo' | 'altura', ...)` ou métodos públicos — atualizam apenas o DOM interno, **sem** redisparar eventos. Assim, o padrão reativo "evento → atualiza estado → reatribui `layers`" nunca entra em loop.
>
> ```typescript
> painel.addEventListener('ui-camada-visibilidade', (e) => {
>   store.setVisivel(e.detail.camadaId, e.detail.visivel);
>   painel.layers = store.camadas; // seguro: não redispara ui-camada-visibilidade
> });
> ```

| Evento | Detalhe (`event.detail`) | Descrição |
| :--- | :--- | :--- |
| `ui-redimensionar-altura` | `{ altura: number \| null }` | Disparado ao finalizar o redimensionamento ou resetar a altura |
| `ui-redimensionando-altura` | `{ altura: number }` | Disparado continuamente em tempo real durante o arraste da barra |
| `ui-camada-selecionada` | `{ camadaId, camada }` | Camada ativa selecionada para desenho |
| `ui-camada-visibilidade` | `{ camadaId, visivel }` | Visibilidade da camada alterada |
| `ui-camada-bloqueio` | `{ camadaId, bloqueado }` | Bloqueio/trava de edição da camada |
| `ui-camada-cor` | `{ camadaId, cor }` | Cor do vetor da camada alterada |
| `ui-camada-opacidade` | `{ camadaId, opacidade }` | Opacidade contínua (0.05 a 1.0) |
| `ui-camada-renomeada` | `{ camadaId, novoNome }` | Camada renomeada via duplo-clique |
| `ui-camada-excluida` | `{ camadaId }` | Camada removida pelo usuário |
| `ui-camadas-reordenadas`| `{ camadas }` | Nova ordem das camadas pós Drag & Drop |
| `ui-camada-adicionar` | `{}` ou `{ parentId }` | **Pedido** de nova camada (botão `Camada` do rodapé, ou `+ Subcamada` no drawer, que envia `parentId`). O painel não cria nada sozinho: o aplicativo trata o evento e chama `adicionarCamada()` |
| `ui-camada-grupo-adicionar` | `{ isGroup: true }` | **Pedido** de novo grupo/pasta (botão `Grupo`). O payload não traz id nem nome: o aplicativo escolhe ambos e chama `adicionarCamada({ id, name, isGroup: true })` |
| `ui-camada-mover-hierarquia` | `{ camadaId, novoParentId, parentAnteriorId, camada }` | Camada mudou de pai (arrastada para dentro de outra, solta junto de uma subcamada de outro grupo ou trocada no drawer; `null` = raiz) |
| `ui-feicao-selecionada` | `{ feicaoId, feicao }` | Feição individual selecionada |
| `ui-feicoes-selecionadas`| `{ feicoesIds, feicoes }`| Conjunto de feições selecionadas |
| `ui-feicao-movida` | `{ feicaoId, camadaOrigemId, camadaDestinoId }` | Feição transferida de camada via DnD |
| `ui-bloco-expandido` | `{ grupoId, mestreId, expandido }` | Linha de bloco paramétrico expandida/recolhida (ver `tiposBloco`) |
| `ui-bloco-visibilidade` | `{ grupoId, mestreId, feicoesIds, visivel }` | Olho do bloco: vale para o mestre e todos os membros (um evento só) |
| `ui-bloco-bloqueio` | `{ grupoId, mestreId, feicoesIds, bloqueado }` | Cadeado do bloco: bloquear o mestre bloqueia os membros |
| `ui-acao-massa` | `{ acao, feicoesIds, feicoes }` | Ação coletiva disparada no rodapé (mover, cor, excluir) |
| `ui-mapa-base-alterado` | `{ mapaBaseId }` | Mapa base alterado no seletor |
| `ui-colapso-alterado` | `{ colapsado: boolean }` | Painel colapsado ou expandido |
| `ui-mapas-base-recolhimento` | `{ recolhido: boolean }` | Seção "Mapa Base" recolhida ou aberta pelo usuário (cabeçalho da seção) |

> **Sem handler, `Camada` e `Grupo` não fazem nada.** Exemplo mínimo:
>
> ```typescript
> painel.addEventListener('ui-camada-adicionar', (e) => {
>   painel.adicionarCamada({ id: crypto.randomUUID(), name: 'Nova camada', parentId: e.detail.parentId ?? null });
> });
> painel.addEventListener('ui-camada-grupo-adicionar', () => {
>   painel.adicionarCamada({ id: crypto.randomUUID(), name: 'Novo grupo', isGroup: true });
> });
> ```

---

## 🧠 Sistema de Persistência / Lembrança Inteligente (LocalStorage)

O `<ui-camadas>` possui suporte nativo à persistência transparente de estado para que o operador encontre o painel exatamente como deixou:

| Propriedade Persistida | Como Funciona |
| :--- | :--- |
| **Altura do Painel** | Salva a altura ajustada pelo operador via barra de arraste (`altura`). |
| **Expansão / Recolhimento** | Lembra individualmente quais camadas estavam abertas ou fechadas (`expandedLayers`). |
| **Ordem das Camadas** | Preserva a hierarquia visual (Z-Index) alterada via Drag & Drop. |
| **Estado do Painel** | Lembra se o painel estava colapsado/minimizado ou expandido (`colapsado`). |
| **Camada Ativa** | Mantém a camada de trabalho ativa selecionada (`camadaAtivaId`). |
| **Visibilidade da Camada** | Salva se a camada estava visível ou oculta (`visible`). |
| **Bloqueio da Camada** | Lembra se o cadeado estava trancado (`locked`). |
| **Opacidade Customizada** | Salva o percentual de transparência ajustado no slider (`opacity`). |
| **Cor Personalizada** | Salva a cor atribuída no seletor de cor (`color`). |
| **Nome Renomeado** | Preserva a edição inline de nome realizada pelo usuário. |
| **Mapa Base Ativo** | Lembra o mapa base orbital/vetorial selecionado no grid. |

> O estado salvo é validado campo a campo ao ser lido: conteúdo editado à mão, de outra versão ou corrompido cai para o padrão em vez de derrubar o painel.

---

## ⌨️ Atalhos de Teclado e Acessibilidade

O componente é totalmente operável por teclado, respeitando as diretrizes WAI-ARIA para árvores e painéis densos:

| Tecla / Atalho | Contexto | Ação |
| :--- | :--- | :--- |
| `↑` / `↓` | Foco em linha | Navega verticalmente entre camadas e feições |
| `Home` / `End` | Foco em linha | Pula diretamente para o primeiro ou último elemento da árvore |
| `Enter` / `Espaço` | Foco em camada | Alterna a seleção ou expande/recolhe o grupo |
| `F2` | Foco em linha | Inicia a renomeação inline do nome da camada ou feição; ao confirmar ou cancelar, o foco volta para a linha |
| `Ctrl+A` / `Cmd+A` | Foco na árvore | Seleciona todas as feições visíveis (respeitando busca e colapso) |
| `Delete` | Feições selecionadas | Inicia exclusão das feições com confirmação de segurança em dois passos |
| `Escape` | Qualquer | Cancela confirmação pendente de exclusão ou fecha o drawer de configurações |

---

## 🎨 Variáveis CSS e Shadow Parts (`::part()`)

### Shadow Parts Disponíveis:
O componente expõe partes customizáveis para estilização externa pontual:
- `::part(base)`: Container principal do painel.
- `::part(corpo)`: Área de conteúdo que envolve toolbar, busca, árvore e rodapé.
- `::part(toolbar)`: Barra de ferramentas superior com botões de colapso e adição.
- `::part(titulo)`: Título da seção no cabeçalho.
- `::part(contador)`: Badge numérico de contagem no cabeçalho e no rodapé.
- `::part(busca)`: Bloco de campo de busca textual.
- `::part(campo-busca)`: Campo `<input>` de busca por camadas e feições.
- `::part(arvore)`: Container rolável com as camadas e feições.
- `::part(grupo)`: Elemento de grupo ou pasta na árvore.
- `::part(camada)`: Linha de camada vetorial.
- `::part(camada-ativa)`: Camada marcada como ativa para desenho.
- `::part(camada-selecionada)`: Linha de camada com estado de seleção ativo.
- `::part(feicao)`: Linha de feição geográfica individual.
- `::part(feicao-selecionada)`: Linha de feição com estado de seleção ativo.
- `::part(bloco)` / `::part(bloco-membro)`: Linha de bloco paramétrico e membro derivado.
- `::part(barra-cor)`: Indicador lateral de cor da camada ou feição.
- `::part(estado-vazio)`: Mensagem ou slot de estado vazio (busca sem resultado, camada vazia ou painel sem camadas).
- `::part(mapas-base)`: Seção inferior com os cards de mapas base.
- `::part(mapa-base-card)`: Card individual de mapa base.
- `::part(rodape)`: Barra inferior de resumo e ações em massa.
- `::part(rodape-acoes)`: Grupos de botões de ação do rodapé.
- `::part(drawer)`: Drawer lateral de configurações da camada.
- `::part(resizer)`: Barra inferior de arraste para redimensionamento vertical.
- `::part(botao-expandir)`: Botão flutuante para restaurar o painel colapsado.

### Slots Declarativos (`<slot>`):
- `slot="topo"`: Conteúdo fixo exibido acima do corpo rolável (ex.: banners, avisos).
- `slot="cabecalho-acoes"`: Botões/ações extras na barra de ferramentas do cabeçalho.
- `slot="vazio"`: Estado vazio personalizado quando não há camadas nem feições.
- `slot="rodape-acoes"`: Controles extras inseridos no rodapé de ações.
- `slot="rodape-extra"`: Conteúdo fixo exibido abaixo do corpo rolável, acima do resizer.

### Variáveis CSS:
```css
ui-camadas {
  --ui-camadas-altura: 500px;
  --ui-camadas-min-altura: 160px;
  --ui-cor-fundo-elevado: #141418;
  --ui-cor-fundo-base: #101014;
  --ui-cor-primaria: #00E08A;
  --ui-cor-borda: rgba(255, 255, 255, 0.08);
  --ui-cor-texto: #f1f1f5;
  --ui-cor-texto-secundario: #888899;
}
```
