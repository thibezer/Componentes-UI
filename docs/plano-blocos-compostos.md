# Plano: Blocos paramétricos no kit (estilo AutoCAD)

> Status: **plano para aprovação, nenhum código escrito.** Base: kit 2.44.0, código lido de verdade (arquivos citados).
> Versão sugerida: 2.45.0 (aditiva). Sem commit, push ou npm sem o seu pedido. O app não é tocado.

## 0. Princípio (corrigido)

**O kit não traz bloco pronto.** Ele traz as **ferramentas de criar bloco**, como o AutoCAD: Block Definition, parâmetros, ações, tabela de variantes, inserir, explodir. Rua, quadra, lote, placa e planta são **definições feitas pelo app** com essas peças. Fica fora do kit: qualquer definição de domínio, catálogo, regra de negócio, numeração, persistência. (O `./urbano` do plano anterior foi **descartado**.)

A definição do bloco é **dado declarativo** (JSON), não função de código. Assim o app grava a definição no banco, edita, versiona, e um editor visual pode ser feito depois sobre o mesmo formato.

---

## 1. O que o código real diz (vale para qualquer desenho)

| # | Achado | Consequência |
|---|---|---|
| 1 | `feature_versoes.ts` é **oficial × prévia**, não undo. `feature_historico.ts` (`Historico<T>`) só serve à prancha. O canvas CAD **não tem undo de documento** (só pilha por gesto no editor de vértices) | "Um passo de histórico" = **transação atômica** que devolve o **patch inverso**. Undo global do canvas é outro projeto (D1) |
| 2 | O canvas só arrasta feição **Text**. Linha/polígono mudam por edição de vértices, API ou alça de escala (que só avisa). **Não há gesto de mover/girar** | Mover/girar/escalar a instância entram como **API**. Gesto de mouse fica no backlog |
| 3 | `ui-bus` é barramento genérico; `cad-broadcast.ts` é só canal de **config**. O padrão de comandos agent-native está na **prancha** (`prancha-bus.ts`, lista branca) | Criar `cad-comandos-bus.ts` copiando o padrão (canal `cad:comando`) |
| 4 | O canvas **não tem exclusão de feição** (quem exclui é o app: `removerFeicao`, `aplicarLote({remover})`, `excluida`) | Cascata no **repositório** (`RepositorioFeicoes.aplicar`), que cobre todos os caminhos |
| 5 | `Feicao.entidadeId` já existe (oficial × prévia). O normalizador **descarta campos desconhecidos na raiz** | Marcas do bloco **só em `propriedades`** |
| 6 | `previsualizar` do motor só aceita feição **já existente**, uma por vez | Novo `previsualizarLote(camadaId, { mostrar, ocultar })` no contrato `IRenderizadorFeicoes`, nos dois backends + despachante, com teste de paridade |
| 7 | `clonarFeicao` copia `propriedades` inteiras: duplicar uma feição de bloco **herdaria o `grupo_id`** | Duplicar/buffer/offset/dividir/juntar tiram as marcas; duplicar o mestre duplica o **bloco inteiro** |
| 8 | `ui-tabela-propriedades` já é guiado por dados (`tipo`, `min`, `max`, `passo`, `unidade`, `opcoes`, evento `ui-aplicar`). Mas é L4 e **L4 não importa L4** | Só um **mapper puro L2** (parâmetros ↔ itens da tabela). Cola por eventos |
| 9 | Já existem no kit, prontos para reuso: **`avaliarExpressaoMatematica`** (parser seguro, sem `eval`, trig em graus), **`Matriz2D`** (`translacao`, `rotacao`, `escala`, `espelhamento`, `compor`, `aplicarTodos`), `offsetParalelo`, `dividirPoligonoComLinha`, `deslocarGeometria`, `areaMetros2`, `comprimentoMetros`, `AlcaEscala`, `agenda_fatias` | Não reescrever geometria. O avaliador **não tem variáveis**: os valores dos parâmetros entram por substituição numérica (seguro) |
| 10 | Nenhuma chave `grupo_*`, `nome_auto` ou `grupo_geo` existe no kit; o formato legado só está no app | **Lacuna D3** (amostras reais) |
| 11 | O kit não instancia Worker (os módulos puros são "rodáveis em Worker") | v1 síncrona com prazo cooperativo; Worker fica no backlog |

---

## 2. Modelo

**Definição × instância**, como no AutoCAD.

- **Definição** (dado JSON, registrada no kit pelo app ao iniciar, como a tabela de blocos do desenho): descreve os objetos do bloco em **coordenadas locais (metros, relativas ao ponto base)**, os parâmetros e as ações.
- **Instância** (o que é persistido): uma **feição mestre** (o ponto de inserção, ou a linha/polígono "guia" que o usuário controla) mais as **feições membros** geradas. Tudo plano, GeoJSON-compatível, ligado por `grupo_id`. Tabela, camadas, filtros, exportação e colaboração do app seguem funcionando.
- Membros são **sempre reproduzíveis** a partir de (mestre + valores dos parâmetros + definição). Nunca são fonte de verdade da geometria.

### 2.1 Definição (esboço dos tipos)

> **Implementado como em `src/gerencigeo-canvas/blocos/tipos.ts`** (fonte da verdade). Diferenças do esboço abaixo: a *consulta* é um parâmetro `consulta` + `tabela` de linhas `{ id, rotulo?, valores }` (não há ação `consulta`); `estados` mora no parâmetro `visibilidade`; a política é `exclusaoMembro: 'recusar' | 'permitir'` (excluir o mestre sempre leva os membros); `dividir` aceita `angulo`; o `nome` do elemento aceita `{chave}`; `inverter` usa `eixo: 'horizontal' | 'vertical'` na ação; nova marca `grupo_sig`.

```ts
interface DefinicaoBloco {
  nome: string;                       // ex.: 'rua' (o app escolhe)
  versao: number;                     // para migrar instâncias antigas
  descricao?: string;
  unidade: 'm';                       // v1: metros
  pontoBase: [number, number];        // origem local
  guia: 'ponto' | 'linha' | 'poligono';   // geometria que o usuário controla (padrão 'ponto')
  comportamento: { escalaUniforme: boolean; permitirExplodir: boolean };
  parametros: ParametroBloco[];       // os "controles"
  elementos: ElementoBloco[];         // objetos do bloco
  acoes: AcaoBloco[];                 // aplicadas em ordem
  estados?: string[];                 // estados de visibilidade
  tabela?: LinhaTabela[];             // variantes (Lookup / Block Properties Table)
  politicas?: { selecao: 'grupo' | 'membro'; exclusao: 'cascata' | 'recusar' };
}

type ParametroBloco =                 // MVP
  | { tipo: 'linear'; id; rotulo?; padrao; min?; max?; passo?; grupo?; formula?: string }   // distância (m)
  | { tipo: 'rotacao'; id; padrao; min?; max? }                                              // ângulo (°)
  | { tipo: 'inverter'; id; padrao: boolean; eixo: 'horizontal' | 'vertical' }               // Flip
  | { tipo: 'visibilidade'; id; estados: string[]; padrao: string }
  | { tipo: 'consulta'; id; coluna: string }                                                  // Lookup

interface ElementoBloco {
  id: string;                         // papel do elemento
  geometria: GeometriaFeicao | '@guia';   // local, ou a própria guia
  camadaId?: string; nome?: string; estilo?: EstiloFeicao; propriedades?: Record<string, unknown>;
  estado?: string[];                  // visível só nestes estados
}

type AcaoBloco =                      // cada ação liga um parâmetro a elementos
  | { tipo: 'mover'; elementos; parametro; direcao: [number, number] }
  | { tipo: 'escalar'; elementos; parametro; base?: [number, number] }
  | { tipo: 'girar'; elementos; parametro; base?: [number, number] }
  | { tipo: 'inverter'; elementos; parametro }
  | { tipo: 'matriz'; elemento; contagem: expr; passo: expr; modo: 'retangular' | 'ao-longo-da-guia' }
  | { tipo: 'deslocar-paralelo'; de: '@guia' | string; distancia: expr; lados: ('esquerda'|'direita')[]; gera: string }  // extra do kit
  | { tipo: 'dividir'; de: string; partes?: expr; comprimento?: expr; vao?: expr; gera: string }                        // extra do kit
  | { tipo: 'consulta'; parametro; tabela }
```

`expr` é uma string avaliada com `avaliarExpressaoMatematica`, com os valores dos parâmetros substituídos (ex.: `"=largura * 0,2"`). Expressão inválida ou resultado `NaN` → usa o padrão do parâmetro e emite aviso (Regra #0).

### 2.2 Como cada necessidade do app cai nas peças (para validar a ideia, não para o kit ter)

| O app quer | Peças |
|---|---|
| Rua (eixo + pista + calçadas) | guia `linha` + `deslocar-paralelo` (pista, calçadas) com parâmetros lineares |
| Quadra com lotes | guia `poligono` + `dividir` por comprimento (frente do lote) |
| Faixa de pedestres | guia `linha` + `matriz` ao longo da guia (barras) |
| Placa | guia `ponto` + `consulta` (catálogo do **app** vira a tabela) |
| Planta/árvore | guia `ponto` + parâmetro linear de raio + alça de escala ligada ao parâmetro |

Nenhuma dessas definições existe no kit.

### 2.3 Formato de gravação (`propriedades`, retrocompatível)

| Chave | Em | Conteúdo |
|---|---|---|
| `grupo_id` | todos | id do grupo (legado) |
| `grupo_tipo` | todos | `nome` da definição (legado) |
| `grupo_papel` | todos | `'mestre'` ou `id` do elemento (legado) |
| `grupo_params` | mestre | valores dos parâmetros (objeto; leitura aceita string JSON; gravação preserva a forma de origem) (legado) |
| `grupo_chave` | membro | chave estável (`lote:03`, `barra:5`) |
| `grupo_versao` | mestre | versão da definição que gerou |
| `grupo_xf` | mestre | transformação da instância (rotação, escala, espelho) quando a guia é ponto |
| `grupo_geo` | mestre | assinatura da geometria da última geração (legado; semântica a confirmar, D3; o kit lê e nunca reescreve) |
| `grupo_sig` | mestre | assinatura (geometria + parâmetros + versão + transformação) da última geração; decide se precisa regerar |
| `grupo_gerado` | membro | `{ campo: hash }` do último gerado (baseline do merge) |
| `nome_auto` | membro | legado, lido na migração; passa a ser deduzido de `grupo_gerado.nome` |

Migração é **de leitura** (`lerMarcasDeBloco` entende legado e novo); a primeira regeração grava o formato novo. Nenhum script destrutivo.

---

## 3. O que entra agora × backlog (cada função do AutoCAD anotada)

Legenda: **AGORA** = esta entrega · **PRÓXIMA** = logo depois · **FUTURO** = quando houver demanda · **NÃO** = não faz sentido aqui.

### 3.1 Block Definition (criar bloco)

| Função do CAD | Status | Nota |
|---|---|---|
| Name | AGORA | `nome` único no registro |
| Base point: pick point / X, Y | AGORA | `pontoBase`; "Pick point" = clique no mapa (API recebe a coordenada) |
| Base point: Z | NÃO | kit é 2D |
| Objects: Select objects | AGORA | usa a seleção atual do canvas |
| Objects: Retain / Convert to block / Delete | FEITO | manter as feições, trocar por instância, ou apagar |
| Objects: Specify on-screen | FUTURO | seleção guiada por clique |
| Quick select (botão ao lado) | FUTURO | filtro por propriedade |
| Behavior: Scale uniformly | AGORA | `escalaUniforme` |
| Behavior: Allow exploding | AGORA | `permitirExplodir`; explodir recusa quando falso |
| Behavior: Annotative / Match orientation to layout | FUTURO | ligado à prancha (escala de plotagem) |
| Settings: Block unit | FEITO | v1 só metros |
| Settings: Hyperlink | FUTURO | metadado simples |
| Description | AGORA | `descricao` |
| Preview (miniatura) | FUTURO | gerar SVG da definição |
| Open in block editor | FEITO | `<ui-editor-bloco>` (UI) sobre o mesmo JSON |

### 3.2 Inserir, editar e desfazer

| Função | Status | Nota |
|---|---|---|
| Inserir (posição, rotação, escala) | AGORA | `inserirBloco` |
| Atualizar valores dos parâmetros | AGORA | `atualizarParametrosBloco`, em lote = uma transação |
| Explodir | AGORA | vira feições comuns, reversível pelo patch inverso |
| Selecionar o grupo todo / só o membro | AGORA | política por definição; funil `SelecaoFeicoes` |
| Excluir mestre = excluir membros; bloquear mestre = bloquear membros | AGORA | cascata no repositório |
| Recusar edição de vértice de membro derivado | AGORA | motivo novo `membro-de-bloco` |
| Mover / girar / escalar a instância (API) | AGORA | `moverBloco`, `girarBloco`, `escalarBloco` (usa `Matriz2D`) |
| Editar a definição (`atualizarDefinicao`) e regerar todas as instâncias | AGORA | equivale a "salvar no Block Editor"; por API |
| Prévia no arraste (sem gravar) | AGORA | `previsualizarLote` |
| Preservar ajustes do usuário (nome, cor, camada, propriedades) | AGORA | merge de 3 vias por campo |
| Gesto de mouse para mover/girar/escalar a instância e inserir pelo mouse | FEITO | o canvas ainda não tem gesto de mover |
| Undo/redo de documento no canvas | FUTURO | D1; por ora patch inverso |
| Redefinir bloco (substituir definição mantendo instâncias) | FEITO | migração por `versao` + `migrar` |

### 3.3 Parameters

| Parâmetro do CAD | Status | Nota |
|---|---|---|
| **Linear** | AGORA | `linear`: distância em metros, `min/max/passo`, `formula` opcional |
| **Rotation** | AGORA | `rotacao`: ângulo em graus |
| **Flip** | AGORA | `inverter` |
| **Visibility** | AGORA | `visibilidade`: estados; cada elemento diz em quais estados aparece |
| **Lookup** | AGORA | `consulta`: valor vem de uma coluna da tabela de variantes |
| **Basepoint** | AGORA | é o `pontoBase` da definição |
| **Point** | FEITO (controle; o desenho do grip é do app) | ponto de controle arrastável (grip) |
| **Polar** | FEITO | distância + ângulo juntos |
| **XY** | FEITO | largura e altura juntas |
| **Alignment** | FUTURO | alinhar ao objeto vizinho (depende de snap de bloco) |

### 3.4 Actions

| Ação do CAD | Status | Nota |
|---|---|---|
| **Move** | AGORA | `mover` |
| **Scale** | AGORA | `escalar` |
| **Rotate** | AGORA | `girar` |
| **Flip** | AGORA | `inverter` |
| **Array** | AGORA | `matriz` retangular e **ao longo da guia** (para faixa de pedestres) |
| **Lookup** | AGORA | `consulta` |
| **Block Properties Table** | AGORA | `tabela` (variantes), junto com Lookup |
| *(extra do kit)* **Deslocar paralelo** | AGORA | usa `offsetParalelo` (rua, calçada) |
| *(extra do kit)* **Dividir em partes** | AGORA | usa `dividirPoligonoComLinha` (lotes); por quantidade ou por comprimento + vão |
| **Stretch** | FEITO (`esticar`) | precisa de janela de vértices; é o que faz o Linear "esticar" geometria rígida |
| **Polar Stretch** | FEITO (`esticar-polar`) | idem, com ângulo |
| *(extra futuro)* Buffer / Juntar / Aparar como ações | FUTURO | algoritmos já existem no kit |

### 3.5 Parameter Sets e Constraints

| Função | Status | Nota |
|---|---|---|
| **Parameter Sets** (parâmetro + ação já prontos) | FEITO | atalhos sobre o que já existe, sem motor novo |
| **Constraints geométricas**: Coincident, Perpendicular, Parallel, Tangent, Horizontal, Vertical, Collinear, Concentric, Smooth, Symmetric, Equal, Fix | FUTURO | exigem **solver** (sistema de equações geométricas); é o maior item. Hoje `formula` entre parâmetros cobre "igual a" e "proporcional a" |
| **Constraints dimensionais** (Dimensional) | FUTURO | mesma razão; `formula` cobre o caso comum |
| Fix (travar) | FEITO | caso simples: elemento ignora ações |

---

## 4. Arquitetura

| Peça | Camada | Arquivos (propostos) |
|---|---|---|
| Tipos, esquema, saneamento, fórmulas, hash, marcas, migração | L2 | `gerencigeo-canvas/blocos/{tipos,esquema,formula,hash,marcas,migracao}.ts` |
| Motor: avaliar definição → membros, ações, reconciliar, merge 3 vias, selecionar/excluir grupo, criar definição de feições | L2 | `blocos/{avaliar,acoes/*,reconciliar,merge,grupo,definicao-de-feicoes}.ts` |
| Mapper do inspetor (parâmetros ↔ `ItemPropriedade`, `alterados` → valores) | L2 | `blocos/inspetor.ts` |
| Cola com o canvas: coordenador, interceptor do repositório, transação multi-camada, prévia, comandos | L4 (dentro de `ui-canvas-cad`) | `cad-blocos*.ts` |
| Entrypoint | L5 | `src/blocos.ts` (motor puro; entra em `ENTRYPOINTS_L5` do `check-layers`, `package.json#exports`, `vite.config`, `tests/ssr-safety`, manifesto) |

`ui-canvas-cad.ts` só ganha delegações (Thin Shell, Regra #4).

### 4.1 Fluxo de regeração (um funil)

1. Todo `aplicar` do repositório passa por um **interceptor** (porta opcional).
2. Mestre tocado (geometria, parâmetros ou versão) → calcula assinatura; se mudou: avalia a definição → reconcilia → incorpora criar/atualizar/remover dos membros **no mesmo lote**.
3. Remoção ou `excluida` do mestre → cascata (menos bloqueados) no mesmo lote.
4. Membros gravados pelo kit levam marca "gerado" e não disparam nova regeração (guarda anti-recursão).
5. `transacao(fn)` agrupa lotes de várias camadas e chama `aposDados` **uma vez**.
6. Um único `cad-bloco-regerado` com o diff e o patch inverso (sem `cad-feicao-criada/atualizada` por membro, para não inundar a persistência do app).

### 4.2 Reconciliação e merge

- **Por chave estável**, não por índice: `(elemento, chave)`; id do membro = `${grupoId}:${elemento}:${chave}`. Mudar a quantidade de lotes não embaralha atributos. Sobra gerada cria; sobra antiga remove (bloqueada fica órfã, com evento).
- **Merge de 3 vias por campo** (nome, estilo, camada, bloqueio, propriedades geradas): `atual == baseline` recebe o novo; `atual != baseline` é ajuste do usuário e fica. Propriedades que o gerador não produz (ex.: "proprietário") nunca são tocadas. Baseline legado: reconstruído com `grupo_params` + `grupo_geo`; se impossível, preserva o atual e grava baseline. Hash: FNV-1a 53 bits sobre JSON canônico (números arredondados).
- Regera **só** quando muda geometria do mestre, parâmetros ou versão. Renomear, recolorir, bloquear e trocar camada não regeram.

### 4.3 Canvas

Seleção por grupo (dependência `expandir` em `SelecaoFeicoes`, que cobre clique, caixa, laço e API); bloqueio propagado; recusa de vértice de membro; **entrar no bloco** (`entrarNoBloco`/`sairDoBloco`, isola um membro para ajustar atributos); explodir; `duplicarFeicao` do mestre duplica o bloco.

### 4.4 API, eventos e comandos

Métodos: `registrarBloco`, `definirBlocoDeSelecao`, `atualizarDefinicao`, `inserirBloco`, `atualizarParametrosBloco`, `moverBloco`, `girarBloco`, `escalarBloco`, `explodirBloco`, `excluirBloco`, `blocoDe(feicaoId)`, `entrarNoBloco`, `sairDoBloco`, `aplicarTransacao(inverso)`.
Eventos: `cad-bloco-definido`, `cad-bloco-criado`, `cad-bloco-regerado` `{ grupoId, nome, criados, atualizados, removidos, inverso }`, `cad-bloco-explodido`, `cad-bloco-parametros`, `cad-bloco-erro`, `cad-bloco-orfaos`.
Comandos em `cad:comando` com lista branca. Docs: `docs/blocos-compostos.md` (guia novo) e `docs/canvas-cad-eventos.md`.

---

## 5. Fases (cada uma com testes verdes antes da próxima)

| Fase | Entrega | Testes principais |
|---|---|---|
| **F0** ✅ | Tipos, esquema, saneamento, fórmulas (com `avaliarExpressaoMatematica`), marcas, hash, migração de leitura, transformação local → mapa (metros → lat/lon com `Matriz2D`) | A: clamp/enum/NaN, fórmula inválida, `lerMarcasDeBloco` legado e novo, hash estável, projeção ida e volta |
| **F1** ✅ | Motor: ações Move/Scale/Rotate/Flip/Array/Deslocar paralelo/Dividir/Lookup, Visibility; reconciliar por chave; merge 3 vias; cascata e seleção de grupo | A: rua, quadra e faixa **montadas só com dados de teste** (provam que as peças bastam), mudar quantidade de lotes mantém atributos, definição hostil (ação desconhecida, ciclo, 10 000 membros) |
| **F2** ✅ | `definirBlocoDeSelecao` (Retain/Convert/Delete + ponto base) e integração no canvas: registro, `inserirBloco`, interceptor, transação multi-camada, eventos, seleção por grupo, cascata, bloqueio, recusa de vértice, explodir, mover/girar/escalar por API, duplicar bloco | B/C: ciclo de vida e `ListenerBag` (reconexão idempotente), ordem dos eventos, patch inverso restaura, clique/caixa/laço/API, cascata com bloqueado, `*.regressao.test.ts` |
| **F3** ✅ | `previsualizarLote` nos dois renderers; prévia no arraste (1 por quadro) | Paridade Leaflet × canvas; nenhum evento por quadro; Camada E |
| **F4** ✅ | `cad:comando`, mapper do inspetor, alça de escala ligada a parâmetro linear, docs/README/CHANGELOG | Comandos desconhecidos recusados; mapper ida e volta; `tests/tipos/react.tsx` e `vue.ts` |
| **PRÓXIMAS** | — (todas as pendências do prompt foram entregues) | — |
| **FUTURO** | Constraints (solver), Alignment, Annotative, undo global, `dependeDe` entre blocos ("Detectar Quadras" exige função de planarização que o kit não tem), Worker | — |

**Estado:** F0 a F4 prontas no worktree (núcleo puro, integração no canvas, prévia, `cad:comando`, mapeador do inspetor, docs). Falta só lançar (release 2.45.0 pela `main`). D3 (dados legados): dono corrige os poucos legados depois. Diferenças: a alça de escala não ganhou campo na definição (o app liga `cad-feicao-escalada` a `editarBloco`); `definirBlocoDeSelecao` (Retain/Convert/Delete) e a ferramenta de inserir pelo mouse ficaram no backlog.

Release: um 2.45.0 depois de F0 a F4 (D4). Publicar só da `main`; `check:release` bloqueia worktree.

---

## 6. Desempenho

| Caminho | Orçamento | Como |
|---|---|---|
| Prévia no arraste | ≤ 16 ms/quadro | throttle por `requestAnimationFrame`; só o bloco tocado; sem gravar, sem evento |
| Regeração ao soltar | alvo ≤ 100 ms para ~2 000 membros | `aplicarLote` mede ~98 ms para 5 000 mistos (`docs/desempenho-feicoes.md`); reconciliação O(n) com `Map`; hash evita reescrever membro igual |
| Avaliação pesada | prazo cooperativo | estourou → `cad-bloco-erro` e o bloco fica como está; limite de membros por bloco (padrão 5 000); porta `executor` para Worker no futuro |
| Regerar muitos blocos (importar 500) | sem travar a UI | fila fatiada (`agenda_fatias`) |

Camada E ganha: avaliar + reconciliar 2 000 lotes, regerar 1 bloco com 2 000 membros numa camada de 100 mil, `previsualizarLote` com 500 membros. Limites medidos antes de fixar.

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Formato legado desconhecido | D3; leitura tolerante; sem escrita destrutiva |
| Laço de regeração (membro grava e dispara regeração) | marca "gerado", guarda in-flight, teste de regressão |
| Definição JSON hostil (ação desconhecida, referência a elemento inexistente, ciclo, fórmula maliciosa) | validação no registro e na avaliação; `avaliarExpressaoMatematica` não usa `eval`; recusa com `cad-bloco-erro`, nada quebra |
| Duas pessoas editando o mesmo bloco (tempo real) | ids determinísticos + chave tornam a regeração idempotente; baseline reduz briga; última escrita vence |
| `previsualizarLote` mexe em motor e renderers | método aditivo; teste de paridade existente |
| Motivo novo `membro-de-bloco` quebra `switch` exaustivo | registrar no CHANGELOG e na doc (precedente 2.1.0) |
| Escopo cresce rumo a "todo o AutoCAD" | tabela da seção 3 é o contrato: só **AGORA** entra |

## 8. Decisões que ainda preciso de você

**D1. Undo de documento.** (1) **patch inverso em `cad-bloco-regerado` + `aplicarTransacao(inverso)` (recomendada)**; (2) histórico global no canvas (projeto grande, separado); (3) nada, regerar resolve.

**D3. Amostras do formato legado.** 3 a 5 feições reais por tipo (mestre e membros, com `grupo_*`, `nome_auto`, `grupo_geo`), ou autorização para eu ler `UrbanParametricSync.js` / `UrbanGenerator.js` (somente leitura). Sem isso a migração fica no escuro.

**D4. Release.** (1) um 2.45.0 ao fim da F4 **(recomendada)**; (2) um por fase.

*(A antiga D2, geometria de membro livre ou derivada, ficou resolvida: **derivada sempre**; quem quer liberdade usa "explodir".)*
