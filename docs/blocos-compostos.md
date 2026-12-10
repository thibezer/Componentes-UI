# Blocos paramétricos (`@thibezer/ui-components-kit/blocos`)

O kit traz as **ferramentas de autoria de blocos**, como o editor de blocos do CAD: definição, parâmetros, ações, inserção, regeração e explodir. **Não traz nenhum bloco pronto** (nada de rua, quadra, lote): quem monta o bloco de domínio é o app, escrevendo uma definição em JSON.

Plano completo e backlog: [plano-blocos-compostos.md](./plano-blocos-compostos.md).

> **Estado:** núcleo puro (L2) e integração com o `<ui-canvas-cad>` prontos (API, seleção do grupo, exclusão em cascata, regeração ao editar o mestre, prévia ao arrastar, eventos `cad-bloco-*`, canal `cad:comando`, mapeador do inspetor). Ainda não há ferramenta de mouse para inserir (o app chama `inserirBloco` com a guia que desenhou) nem editor visual de definição: ver o backlog no plano.

## Ideia em 30 segundos

- **Definição** (JSON, registrada pelo app): parâmetros + elementos + ações.
- **Instância** (o que fica no desenho): um **mestre** (ponto, linha ou polígono-guia) + **membros** (feições comuns ligadas por `grupo_id`). Tudo em `propriedades`, então a persistência do app não muda.
- **Regerar**: mudou a guia ou um parâmetro, o kit recalcula os membros e devolve só o **diff** (criar, atualizar, remover). O que o usuário editou à mão nos membros (nome, cor, dados do app) **é preservado**.

## Definição

```ts
const faixa = {
  nome: 'faixa', versao: 1, guia: 'linha',
  parametros: [{ tipo: 'linear', id: 'largura', padrao: 6, min: 1, max: 50 }],
  elementos: [
    { id: 'eixo', geometria: '@guia', nome: 'Eixo' },
    { id: 'borda', geometria: '@acao', nome: 'Borda {chave}', estilo: { corTraco: '#111' } }
  ],
  acoes: [{ tipo: 'deslocar-paralelo', de: '@guia', distancia: 'largura / 2', lados: ['esquerda', 'direita'], gera: 'borda' }]
};
```

- **Referencial local:** metros, x leste, y norte; origem = primeiro vértice da guia (ou o `pontoBase` quando a guia é ponto).
- **Elementos:** `geometria` fixa (local), `'@guia'` (a própria guia) ou `'@acao'` (gerado por uma ação). `estado: [...]` mostra o elemento só em certos estados de um parâmetro de visibilidade.
- **`auxiliar: true`:** elemento de trabalho. Serve de fonte para as ações (um `dividir` sobre ele, um `deslocar-paralelo`...) mas **não vira feição**: sem membro, sem camada, sem mapa. É o "construction geometry" do CAD (ex.: a fileira intermediária de um lote).
- **Fórmulas** (`distancia`, `passo`, `partes`, `largura`...): texto como `largura / 2 + 1` usando os ids dos parâmetros. Sem variável desconhecida, sem código: valor inválido vira aviso e a ação segue/é ignorada.
  - **Variáveis da guia** (começam com `@`, em metros / m²): guia `linha`: `@comprimento`, `@vertices`; guia `poligono`: `@area` (descontando furos), `@perimetro`, `@frente` (o 1º lado, do 1º ao 2º vértice), `@profundidade` (maior distância dos vértices à reta da frente), `@angulo` (direção do maior lado em graus, anti-horário do leste — a mesma direção padrão de `dividir`), `@vertices`. Citar uma que o tipo da guia não tem é erro de definição.
  - **Condição:** `se(condicao; entao; senao)`, com `;` (a vírgula é a decimal). Comparadores `<`, `<=`, `>`, `>=`, `==`, `!=`; combinações `&&` e `||`; sem comparador vale "diferente de zero". Só o ramo escolhido é avaliado; pode aninhar. Ex.: `partes: "se(@profundidade >= 12; 2; 1)"`, `partes: "max(1; floor(@area / areaLote))"`.
  - Parâmetros `visibilidade` e `consulta` entram nas fórmulas pela **posição** do estado/linha escolhido (0, 1, 2...): `se(modo == 1; 4; 2)`.
- **Textos com `{marcadores}`** (em `nome`, em qualquer texto de `propriedades`, mesmo aninhado, e no `texto` de um elemento `Text`): `{chave}` = chave do item; `{n}` = posição sequencial `1..N` do membro dentro do mesmo elemento, na ordem de geração (`{n:3}` fixa zeros à esquerda; `{n+inicio}` ou `{n+10}` / `{n-1}` desloca o início por um parâmetro numérico ou inteiro); `{id}` = valor do parâmetro `id`; `{id:2}` fixa as casas decimais; `{@area:1}` / `{@angulo:1}` usa uma variável da guia. Número sem casas sai com até 6 decimais; booleano, "sim"/"não". Marcador que não existe é erro de definição (JSON como `{"a":1}` não conta como marcador).

### Parâmetros

| Tipo | O que faz |
| :--- | :--- |
| `linear` | número (m ou unidade livre), `min`/`max`/`passo`, `formula` opcional (calculado, não editável) |
| `rotacao` | graus |
| `inverter` | liga/desliga espelhamento |
| `visibilidade` | escolhe entre `estados`; elementos com `estado` aparecem conforme o valor |
| `consulta` | escolhe uma linha da `tabela` (variantes); a linha define os valores dos outros parâmetros |
| `texto` | texto livre (`padrao`, `maxCaracteres`, até 500): nome da rua, código da quadra, detalhe da placa. Entra nos `{marcadores}`; não entra nas contas. Sem caracteres de controle; o kit nunca o interpreta como HTML |

### Ações (agora)

| Ação | O que faz |
| :--- | :--- |
| `mover` | desloca elementos na `direcao` pelo valor de um parâmetro linear |
| `escalar` | escala elementos em torno de uma `base` |
| `girar` | gira elementos pelo valor de um parâmetro de rotação |
| `inverter` | espelha (`horizontal`/`vertical`) quando o parâmetro está ligado |
| `matriz` | cópias `retangular` (grade) ou `ao-longo-da-guia` (a cada `passo`, alinhadas à tangente) |
| `deslocar-paralelo` | gera paralelas da guia/elemento (`esquerda`/`direita`) |
| `dividir` | divide um polígono em `partes` iguais ou a cada `comprimento` (opcional `angulo`, ex. `"@angulo + 90"`, e `maximo` para limitar o total de peças geradas pela ação) |
| `corredor` | gera um **polígono a partir de uma linha**: faixa de `largura` m, centrada a `deslocamento` m do eixo (positivo = esquerda de quem anda do 1º ao último vértice; negativo = direita; padrão 0). Quinas em mitra, com chanfro quando a ponta passa de `limiteMitra` (padrão 4) vezes a meia-largura; pontas retas. Uma ação por faixa: pista (`deslocamento` 0) e calçadas (`"pista / 2 + calcada / 2"` e o negativo) |

O que ainda não existe (alongar, esticar, pontos de dados, restrições, conjuntos de parâmetros...) está anotado como backlog no plano.

## Uso (núcleo puro)

```ts
import { RegistroBlocos, inserirBloco, mestreComParametros, regerarBloco, indexarGrupos } from '@thibezer/ui-components-kit/blocos';

const registro = new RegistroBlocos();
const { ok, erros } = registro.registrar(faixa);        // valida; definição ruim é recusada, nunca lança

const def = registro.obter('faixa')!;
const novo = inserirBloco(def, { grupoId: 'g1', camadaId: 'vias', guia: linhaGeoJson, parametros: { largura: 8 } });
if (novo.ok) { /* gravar novo.mestre e novo.membros */ }

// editar: o mestre ganha o valor novo e o kit devolve o diff
const mestre2 = mestreComParametros(def, novo.mestre, { largura: 12 })!;
const r = regerarBloco(def, mestre2, novo.membros);
if (r.ok && r.regerou) { /* r.reconciliacao: { criados, atualizados, removidos, orfaos } e r.mestre */ }
```

Todas as funções devolvem `{ ok: false, motivo, detalhe }` em vez de lançar (`definicao-invalida`, `guia-invalida`, `limite-membros`, `prazo-estourado`, `acao-falhou`, `saida-invalida`, `chave-duplicada`, `erro-inesperado`).

## No `<ui-canvas-cad>`

```ts
const cad = document.querySelector('ui-canvas-cad')!;
cad.registrarBloco(faixa);                                        // definição (JSON); inválida => { ok: false, erros }
const r = cad.inserirBloco('faixa', { camadaId: 'vias', guia: linha, parametros: { largura: 8 } });
cad.editarBloco(r.grupoId, { parametros: { largura: 12 } });      // regera só o que mudou
cad.moverBloco(id, 0, 10); cad.girarBloco(id, 90); cad.escalarBloco(id, 2);   // girar e escalar: guia de ponto
cad.duplicarBloco(id, { norteM: 20 }); cad.explodirBloco(id);
cad.desfazerBloco(r.inverso);                                     // patch inverso (desfaz inserir/editar/explodir)
```

- **Uma gravação por operação:** várias camadas, um só `aposDados`, um evento `cad-bloco-inserido`/`-regerado`/`-explodido` com o `inverso` (nada de `cad-feicao-*` por membro).
- **Só vale como bloco o que tem definição registrada.** Feições com marcas `grupo_*` de um tipo que o app não registrou (legado que o próprio app gerencia) continuam sendo feições comuns para o canvas: sem seleção em grupo, cascata nem recusa de edição/exclusão. Registre as definições ao iniciar, antes de carregar os dados.
- **Persistência:** o app deve gravar o que o kit regera: ouça `cad-bloco-regerado` (traz `criadasIds`/`removidasIds` e o `mestre`) e persista os membros afetados. Dados antigos sem `grupo_sig` são regerados uma vez, na primeira edição do mestre.
- **Seleção:** clicar, caixa, laço ou `selecionarFeicoes` em qualquer feição do bloco seleciona o bloco inteiro (política `selecao: 'grupo'`; com `'membro'`, só a clicada).
- **Exclusão:** excluir o mestre leva os membros (menos os bloqueados, que viram feições comuns); excluir um membro isolado é recusado (`exclusaoMembro: 'recusar'`, padrão) e vem em `recusadas`.
- **Editar o mestre por fora** (vértices, `atualizarFeicao`, `substituir`) regera os membros sozinho. Renomear, recolorir ou trocar de camada o mestre não regera. Bloquear o mestre bloqueia os membros.
- **Membro:** a geometria é derivada; `iniciarEdicao` recusa com `membro-de-bloco`. Duplicar, buffer, offset e dividir de um membro dão feição comum (sem marcas); duplicar o **mestre** duplica o bloco inteiro.
- **Prévia:** ao arrastar um vértice do mestre, os membros acompanham na tela sem gravar (`previsualizarLote` nos dois renderizadores; blocos pesados são amostrados). `previsualizarBloco(mestre)` é a mesma coisa por API.
- **Comandos:** `UIBus.emit('cad:comando', { alvo: 'meu-canvas', comando: 'editarBloco', args: ['g1', { parametros: { largura: 10 } }] })`. Só os métodos de `COMANDOS_CAD` (blocos e seleção) são aceitos; o resto sai em `cad-comando-recusado`.
- **Inspetor:** `itensDoInspetor(def, valores)` gera os itens (prefixo `bloco.param.`) para o `<ui-tabela-propriedades>` e `parametrosDoInspetor(def, alterados)` devolve o que o usuário mudou, pronto para `editarBloco`. O kit não liga os dois componentes: o app faz a cola pelos eventos `cad-selecao` e `ui-aplicar`.
- **Alça de escala ligada a um parâmetro:** ouça `cad-feicao-escalada` e chame `editarBloco(grupoId, { parametros: { raio: raioM } })`.

## No `<ui-camadas>`: um bloco = uma linha

```ts
const painel = document.querySelector('ui-camadas')!;
painel.tiposBloco = ['arvore', 'faixa'];   // os mesmos `nome` das definições passadas a cad.registrarBloco()
```

- Dentro de cada camada, o mestre e os membros **da mesma camada** viram uma linha do bloco (nome do mestre, ícone da geometria do mestre, nº de membros), **recolhida**; `▸` expande e mostra os membros, somente leitura e marcados como derivados.
- **Valem para o grupo todo:** olho (`ui-bloco-visibilidade`), cadeado (`ui-bloco-bloqueio`, o mestre bloqueado bloqueia os membros), clique/Ctrl/Shift (seleciona e desmarca o grupo), enquadrar e arraste (o bloco se move como unidade; membro não se arrasta sozinho).
- **Seleção sincronizada com o canvas:** `cad-selecao` → `painel.selecionarFeicoes(ids)` marca a linha do bloco; clique no painel → `ui-feicoes-selecionadas` com todos os ids → `cad.selecionarFeicoes(ids)`.
- **Contagem:** chip da camada e rodapé contam blocos (título: "1 bloco · 8 feições").
- **Membro em outra camada que a do mestre:** o bloco aparece na camada do **mestre**; o membro continua na camada dele como linha própria, marcada como derivada (clicar nele seleciona o bloco), e o chip do bloco diz "(k em outras camadas)".
- **Só vale como bloco o que tem definição registrada e mestre.** Tipo não registrado, grupo sem mestre e mestre repetido continuam linhas normais. Sem `tiposBloco` o painel não muda.
- O mapeamento é L2 e puro: `agruparPorBlocos(feicoes, leitor, tipoRegistrado)` devolve `{ porCamada, blocos, grupoDe, resumoPorCamada, totalBlocos }` (camada → itens `feicao` ou `bloco`). O `<ui-camadas>` só o consome (não importa o canvas). Detalhes e eventos: [README do ui-camadas](../src/components/ui-camadas/README.md).

## Criar, redefinir e atalhos (núcleo puro)

```ts
import { definirBlocoDeSelecao, redefinirBloco, aplicarConjuntos } from '@thibezer/ui-components-kit/blocos';

// BLOCK: seleção + ponto base -> definição. originais: 'manter' | 'converter' | 'apagar'
const r = definirBlocoDeSelecao(feicoesSelecionadas, { nome: 'Poste', pontoBase: [lat, lon], originais: 'converter' });
if (r.ok) { registro.registrar(r.definicao); /* aplicar r.remover e r.inserir no repositório */ }

// Redefinir: mesma `nome`, `versao` maior (ou omitida); regera as instâncias informadas
const out = redefinirBloco(registro, novaDefinicao, { instancias: [{ mestre, membros }], migrar: (v) => ({ ...v, altura: v.alt }) });

// Parameter Sets: parâmetro + ação prontos
const v = aplicarConjuntos(definicaoBruta, [{ tipo: 'linear-mover', id: 'dx', elementos: ['a'], direcao: [1, 0], padrao: 3 }]);
```

`fixo: true` no elemento (Fix) o protege de `mover`, `escalar`, `girar` e `inverter`.

## Gestos de mouse no `<ui-canvas-cad>`

```ts
canvas.inserirBlocoPorMouse('poste', { camadaId: 'postes' });   // clique = ponto de inserção (linha/polígono: um clique por vértice, duplo clique ou Enter conclui)
canvas.moverBlocoPorMouse();   // sem argumento: o bloco selecionado
canvas.girarBlocoPorMouse('g1'); // só guia de ponto; Shift trava em 15°
canvas.escalarBlocoPorMouse('g1');
canvas.cancelarGestoBloco();   // ou Esc / botão direito
```

Mover, girar e escalar: 1º clique = referência, o cursor mostra a prévia (mestre e membros, nada é gravado), 2º clique confirma (uma transação, `cad-bloco-regerado`, patch inverso). Eventos `cad-bloco-gesto-iniciado` e `cad-bloco-gesto-encerrado` (`motivo`). Pelo `ui-bus`: `cad:comando` com `inserirBlocoPorMouse`, `moverBlocoPorMouse`, `girarBlocoPorMouse`, `escalarBlocoPorMouse`, `cancelarGestoBloco`.

## Unidade, controles e Stretch

- **`unidade`** (`m`, `cm`, `mm`, `km`, `ft`, `in`): tudo o que a definição diz (coordenadas, distâncias, fórmulas, variáveis da guia) está nessa unidade; os membros saem em metros.
- **Point / XY / Polar:** `{ "id": "tam", "tipo": "xy", "padrao": [4, 3], "min": 1 }` vira `tam_x` e `tam_y`; `{ "id": "braco", "tipo": "polar", "padrao": { "distancia": 5, "angulo": 90 } }` vira `braco_dist` e `braco_ang`. Use os escalares em ações e fórmulas. `canvas.controlesDoBloco(grupoId)` devolve onde desenhar cada grip e `canvas.moverControleBloco(grupoId, 'tam', coordenada)` grava o arraste.
- **Stretch:** `{ "tipo": "esticar", "elementos": ["caixa"], "janela": [9, -1, 11, 5], "dx": "tam_x - 4" }` move só os vértices dentro da janela. `esticar-polar` gira os da janela `angulo` graus em torno de `base` e os afasta `distancia`.

## Editor visual: `<ui-editor-bloco>`

```html
<ui-editor-bloco id="ed"></ui-editor-bloco>
<script type="module">
  import '@thibezer/ui-components-kit/editor-bloco';
  ed.definicao = minhaDefinicao;                       // objeto (ou atributo `definicao` em JSON)
  ed.addEventListener('ui-bloco-alterado', (e) => console.log(e.detail.valida, e.detail.erros));
  ed.addEventListener('ui-bloco-salvar', (e) => salvar(e.detail.definicao)); // já saneada pelo motor
</script>
```

Estrutura à esquerda, formulário do item no meio, prévia SVG e valores de teste à direita; aba **JSON** para colar/ler a definição. Atalhos: Ctrl+Z / Ctrl+Y (fora de campo de texto), setas e Delete na estrutura. `somente-leitura` trava tudo. Quem persiste e regera as instâncias é o app (`redefinirBloco`).

## Como o kit preserva edições do usuário

- Cada membro tem uma **chave estável** (`papel` + `chave`, ex.: `borda/esquerda`, `parte/03`), então mudar a quantidade de partes não embaralha atributos.
- Em cada campo que o gerador produz (camada, bloqueio, nome, cada chave de estilo/propriedade gerada) o kit guarda o **hash do último valor gerado** (`grupo_gerado`). Na regeração: igual ao hash = recebe o valor novo; diferente = ajuste do usuário, mantido. Propriedades que o gerador não conhece **nunca** são tocadas.
- Dados legados (sem chave nem hash): casa por ordem dentro do papel, mantém o que o usuário já tem e só troca o nome quando `nome_auto === true`.
- Membro **bloqueado** que sobra numa regeração fica, marcado com `grupo_orfao`; os demais saem.

## Marcas gravadas em `propriedades`

`grupo_id`, `grupo_tipo`, `grupo_papel` (`'mestre'` ou id do elemento), `grupo_params`, `grupo_chave`, `grupo_versao`, `grupo_xf`, `grupo_sig` (assinatura do que gera os membros), `grupo_gerado`, `grupo_orfao`. `grupo_geo` e `nome_auto` legados continuam sendo lidos. `semMarcasDeBloco()` remove todas (usado por explodir e por duplicar/offset/dividir de feições comuns).

## Limites e desempenho

Até 5000 membros por bloco (configurável, `maxMembros`) e prazo cooperativo de 2000 ms (`prazoMs`); a definição aceita até 100 parâmetros, 200 elementos e 200 ações. Regerar só calcula quando a assinatura muda (`precisaRegerar`).

## Testes

`tests/blocos-esquema.test.ts` (validação, fórmulas, hash, marcas, registro), `tests/blocos-motor.test.ts` (avaliação das ações, inserir/regerar, reconciliação, grupos) e `tests/blocos-arvore.test.ts` (mapeador camada → itens), `src/components/ui-camadas/ui-camadas.blocos.test.ts` e `camadas-blocos.test.ts` (painel) e `tests/blocos-canvas.test.ts` (integração no canvas: transação, seleção, cascata, regeração, explodir, patch inverso, prévia, dados legados, `cad:comando`, inspetor). O entrypoint também é coberto por `tests/ssr-safety.test.ts`.
