/* ====================================================
   UI Camadas - Planejamento da lista virtual
   Responsabilidade única (funções puras, sem DOM): dizer o que cada container de filhos da árvore mostra
   (subcamadas e "corridas" de feições consecutivas), onde cada corrida começa (em px, no conteúdo rolável da
   árvore) e qual fatia de cada corrida entra no DOM para a janela visível. O render completo, a atualização
   incremental e a rolagem usam o mesmo plano: o DOM que cada caminho produz é sempre o mesmo.
   ==================================================== */

import type { CamadaItem, FeicaoItem } from './tipos';
import type { CamadaNodoHierarquico } from './camadas-hierarquia';
import { mesclarFilhosOrdenados } from './camadas-drop-ops';
import type { InfoLinhaBloco } from './camadas-blocos';

/** Corridas com mais linhas que isto viram janela virtual; as menores entram inteiras (o DOM fica como sempre foi). */
export const LIMIAR_VIRTUALIZACAO = 30;
/** Linhas extras acima e abaixo da área visível, para a rolagem não mostrar o espaço vazio antes do próximo quadro. */
export const MARGEM_LINHAS_VIRTUAIS = 4;
/** Altura das linhas quando ainda não há linha medida (`--camada-linha-altura` do CSS). */
export const ALTURA_LINHA_PADRAO = { normal: 25, compacto: 22 } as const;
/** Estimativas (px) usadas só enquanto o elemento correspondente não pode ser medido. */
export const ALTURA_AVISO_TRUNCAMENTO = 42;
export const ALTURA_LINHA_VAZIA = 22;
export const ALTURA_DRAWER_ESTIMADA = 190;
/** `border-bottom` de cada `.ui-layer-group`. */
export const BORDA_GRUPO = 1;

/** Área visível da árvore, lida do DOM numa só fase de leitura (antes de qualquer escrita). */
export interface ViewportVirtual {
  /** `scrollTop` da árvore. */
  topo: number;
  /** `clientHeight` da árvore; sem altura (painel oculto, ambiente sem layout) não há virtualização. */
  altura: number;
  /** Altura de uma linha de camada ou feição (px). */
  alturaLinha: number;
  /** Altura medida do drawer de configurações aberto, se houver. */
  alturaDrawer?: number;
  /** Altura medida do aviso "Exibindo X de Y" (com margens), se houver. */
  alturaAviso?: number;
}

/** Sequência de feições consecutivas dentro de um container (entre subcamadas, na ordem mista). */
export interface CorridaFeicoes {
  /** Identifica a corrida no DOM (`data-virtual-espaco`): `<camadaId>#<k>`. */
  chave: string;
  camadaId: string;
  feicoes: FeicaoItem[];
  /** `aria-posinset` (1-based) da primeira feição entre todos os irmãos do container. */
  posInicial: number;
}

export type FilhoPlano =
  | { tipo: 'camada'; nodo: CamadaNodoHierarquico; posicao: number }
  | { tipo: 'corrida'; corrida: CorridaFeicoes };

/** O que o container de filhos de uma camada mostra. */
export interface ContainerPlano {
  camada: CamadaItem;
  profundidade: number;
  /** A camada e todos os ancestrais estão expandidos: só então as linhas de feição existem no DOM. */
  exibido: boolean;
  filhos: FilhoPlano[];
  /** Irmãos exibidos (subcamadas + feições dentro do limite): `aria-setsize`. */
  totalIrmaos: number;
  /** Feições da camada (após a busca), antes do limite de linhas. */
  totalFeicoes: number;
  /** Feições dentro do limite de linhas ("Mostrar mais"). */
  feicoesExibidas: number;
  limite: number;
}

export interface EstruturaArvore {
  raizes: CamadaNodoHierarquico[];
  containers: Map<string, ContainerPlano>;
}

/** Onde a feição exibida está: corrida e índice dentro dela. */
export interface LocalFeicao {
  chave: string;
  indice: number;
  camadaId: string;
}

// Índice id → local, montado só quando alguém pergunta (rolar até a feição): com 20 mil feições
// montá-lo a cada plano custaria mais que o resto do plano inteiro
const locaisPorEstrutura = new WeakMap<EstruturaArvore, Map<string, LocalFeicao>>();

/** Local da feição na árvore (só camadas expandidas), ou `undefined`. Primeira ocorrência vale. */
export function localDaFeicao(estrutura: EstruturaArvore, feicaoId: string): LocalFeicao | undefined {
  let locais = locaisPorEstrutura.get(estrutura);
  if (!locais) {
    locais = new Map();
    // Os containers estão na ordem de visita da árvore: a mesma ordem da tela
    for (const cont of estrutura.containers.values()) {
      if (!cont.exibido) continue;
      for (const filho of cont.filhos) {
        if (filho.tipo !== 'corrida') continue;
        const { chave, camadaId, feicoes } = filho.corrida;
        for (let i = 0; i < feicoes.length; i++) {
          const id = feicoes[i].id;
          if (!locais.has(id)) locais.set(id, { chave, indice: i, camadaId });
        }
      }
    }
    locaisPorEstrutura.set(estrutura, locais);
  }
  return locais.get(feicaoId);
}

/** Fatia de uma corrida que entra no DOM. */
export interface JanelaCorrida {
  /** Posição (px) da primeira linha da corrida no conteúdo rolável da árvore. */
  topo: number;
  inicio: number;
  fim: number;
  /** A corrida usa espaçadores (só parte das linhas está no DOM). */
  virtual: boolean;
}

export interface PlanoArvore {
  estrutura: EstruturaArvore;
  janelas: Map<string, JanelaCorrida>;
  /** Camadas expandidas cujos filhos ultrapassam a altura útil da árvore (cabeçalho fixo no topo). */
  camadasFixas: ReadonlySet<string>;
  alturaLinha: number;
  /** Lista virtual ativa (árvore com altura): sem o limite de linhas do "Mostrar mais". */
  semLimite: boolean;
  /** Papel de cada feição de bloco desenhada (mestre = linha do bloco, membro = derivado); `null` sem blocos. */
  blocos: ReadonlyMap<string, InfoLinhaBloco> | null;
}

export interface EntradaEstrutura {
  hierarquia: CamadaNodoHierarquico[];
  /** Feições por camada, já filtradas pela busca. */
  feicoesPorCamada: ReadonlyMap<string, FeicaoItem[]>;
  /** Com busca ativa: camadas que continuam na árvore. */
  camadasVisiveis?: ReadonlySet<string> | null;
  /** Expansão efetiva (com busca ativa, tudo expandido). */
  expandida: (camadaId: string) => boolean;
  limite: (camadaId: string) => number;
  ordemFilhosPorPai?: ReadonlyMap<string, readonly string[]>;
  /** Papéis de bloco das feições (ver `projetarBlocos`); só é repassado ao plano. */
  blocos?: ReadonlyMap<string, InfoLinhaBloco> | null;
}

/** Monta os filhos de cada container na ordem da tela. O(camadas + feições exibidas). */
export function estruturarArvore(entrada: EntradaEstrutura): EstruturaArvore {
  const containers = new Map<string, ContainerPlano>();
  const busca = entrada.camadasVisiveis ?? null;
  const visitados = new Set<string>();

  const visitar = (nodo: CamadaNodoHierarquico, paiExibido: boolean): void => {
    const camada = nodo.camada;
    if (visitados.has(camada.id)) return; // ids repetidos ou ciclos: a primeira ocorrência vale
    visitados.add(camada.id);

    const subExibidas = busca ? nodo.subcamadas.filter((s) => busca.has(s.camada.id)) : nodo.subcamadas;
    const todas = entrada.feicoesPorCamada.get(camada.id) ?? [];
    const limiteBruto = Number(entrada.limite(camada.id));
    const limite = Number.isFinite(limiteBruto) || limiteBruto === Infinity ? Math.max(0, limiteBruto) : 0;
    const exibidas = todas.length > limite ? todas.slice(0, limite) : todas;
    const exibido = paiExibido && entrada.expandida(camada.id);

    const filhos: FilhoPlano[] = [];
    let posicao = 0;
    let corrente: CorridaFeicoes | null = null;
    let corridas = 0;
    const ordem = entrada.ordemFilhosPorPai?.get(camada.id);
    if (!ordem || ordem.length === 0) {
      // Caminho comum (sem ordem mista salva): subcamadas e depois uma corrida só, sem copiar as feições
      for (const sub of subExibidas) filhos.push({ tipo: 'camada', nodo: sub, posicao: ++posicao });
      if (exibidas.length > 0) {
        filhos.push({
          tipo: 'corrida',
          corrida: { chave: `${camada.id}#0`, camadaId: camada.id, feicoes: exibidas, posInicial: posicao + 1 }
        });
        posicao += exibidas.length;
      }
    } else for (const item of mesclarFilhosOrdenados(subExibidas, exibidas, ordem)) {
      posicao++;
      if (item.tipo === 'layer') {
        corrente = null;
        filhos.push({ tipo: 'camada', nodo: item.nodo, posicao });
        continue;
      }
      if (!corrente) {
        corrente = { chave: `${camada.id}#${corridas++}`, camadaId: camada.id, feicoes: [], posInicial: posicao };
        filhos.push({ tipo: 'corrida', corrida: corrente });
      }
      corrente.feicoes.push(item.feicao);
    }

    containers.set(camada.id, {
      camada,
      profundidade: nodo.depth,
      exibido,
      filhos,
      totalIrmaos: posicao,
      totalFeicoes: todas.length,
      feicoesExibidas: exibidas.length,
      limite
    });

    for (const sub of subExibidas) visitar(sub, exibido);
  };

  const raizes = busca ? entrada.hierarquia.filter((n) => busca.has(n.camada.id)) : entrada.hierarquia;
  for (const raiz of raizes) visitar(raiz, true);
  return { raizes, containers };
}

/** Número finito e não negativo, ou o `padrao`. */
function positivo(valor: number | undefined, padrao: number): number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor > 0 ? valor : padrao;
}

/**
 * Fatia `[inicio, fim)` de uma corrida de `total` linhas que começa em `topo` e cruza a área visível
 * (com `margem` linhas de folga em cada lado). Pura e tolerante a `NaN`/negativos.
 */
export function calcularJanela(
  topo: number,
  total: number,
  alturaLinha: number,
  vpTopo: number,
  vpAltura: number,
  margem = MARGEM_LINHAS_VIRTUAIS
): { inicio: number; fim: number } {
  const n = Math.max(0, Math.floor(Number.isFinite(total) ? total : 0));
  const h = positivo(alturaLinha, ALTURA_LINHA_PADRAO.normal);
  const t = Number.isFinite(topo) ? topo : 0;
  const vt = Number.isFinite(vpTopo) ? Math.max(0, vpTopo) : 0;
  const va = Number.isFinite(vpAltura) ? Math.max(0, vpAltura) : 0;
  const folga = Math.max(0, margem) * h;
  const inicio = Math.min(n, Math.max(0, Math.floor((vt - folga - t) / h)));
  const fim = Math.min(n, Math.max(inicio, Math.ceil((vt + va + folga - t) / h)));
  return { inicio, fim };
}

/**
 * Posiciona as corridas (em px) e calcula a janela de cada uma. Sem viewport (ou sem altura), nada é virtual:
 * toda corrida exibida entra inteira, como antes da virtualização. O(camadas + corridas).
 */
export function posicionarJanelas(
  estrutura: EstruturaArvore,
  viewport: ViewportVirtual | null,
  drawerCamadaId: string | null = null
): { janelas: Map<string, JanelaCorrida>; camadasFixas: Set<string>; alturaLinha: number } {
  const ativo = viewport !== null && Number.isFinite(viewport.altura) && viewport.altura > 0;
  const h = positivo(viewport?.alturaLinha, ALTURA_LINHA_PADRAO.normal);
  const alturaDrawer = positivo(viewport?.alturaDrawer, ALTURA_DRAWER_ESTIMADA);
  const alturaAviso = positivo(viewport?.alturaAviso, ALTURA_AVISO_TRUNCAMENTO);
  const janelas = new Map<string, JanelaCorrida>();
  const camadasFixas = new Set<string>();
  const visitados = new Set<string>();
  let y = 0;

  const visitar = (nodo: CamadaNodoHierarquico, exibidoNaTela: boolean): void => {
    const id = nodo.camada.id;
    if (visitados.has(id)) return;
    visitados.add(id);
    const cont = estrutura.containers.get(id);
    if (!cont) return;

    if (exibidoNaTela) {
      y += h; // linha da camada
      if (drawerCamadaId === id) y += alturaDrawer;
    }
    const filhosNaTela = exibidoNaTela && cont.exibido;
    const inicioFilhos = y;
    for (const filho of cont.filhos) {
      if (filho.tipo === 'camada') {
        visitar(filho.nodo, filhosNaTela);
        continue;
      }
      const total = filho.corrida.feicoes.length;
      if (!filhosNaTela) {
        janelas.set(filho.corrida.chave, { topo: y, inicio: 0, fim: 0, virtual: false });
        continue;
      }
      const virtual = ativo && total > LIMIAR_VIRTUALIZACAO;
      const janela = virtual ? calcularJanela(y, total, h, viewport!.topo, viewport!.altura) : { inicio: 0, fim: total };
      janelas.set(filho.corrida.chave, { topo: y, inicio: janela.inicio, fim: janela.fim, virtual });
      y += total * h;
    }
    if (filhosNaTela) {
      if (cont.totalFeicoes > cont.feicoesExibidas) y += alturaAviso;
      if (cont.filhos.length === 0 && cont.totalFeicoes === 0) y += ALTURA_LINHA_VAZIA;
      if (ativo && y - inicioFilhos > viewport!.altura) {
        camadasFixas.add(id);
      }
    }
    if (exibidoNaTela) y += BORDA_GRUPO;
  };

  for (const raiz of estrutura.raizes) visitar(raiz, true);
  return { janelas, camadasFixas, alturaLinha: h };
}

/** A árvore tem altura (layout real): a lista é virtual e não precisa do limite de linhas por camada. */
export function listaSemLimite(viewport: ViewportVirtual | null | undefined): boolean {
  return !!viewport && Number.isFinite(viewport.altura) && viewport.altura > 0;
}

export function planejarArvore(
  entrada: EntradaEstrutura,
  viewport: ViewportVirtual | null,
  drawerCamadaId: string | null = null
): PlanoArvore {
  const semLimite = listaSemLimite(viewport);
  // Com a lista virtual só as linhas visíveis vão ao DOM: o "Mostrar mais" deixa de ser necessário
  const estrutura = estruturarArvore(semLimite ? { ...entrada, limite: () => Infinity } : entrada);
  const { janelas, camadasFixas, alturaLinha } = posicionarJanelas(estrutura, viewport, drawerCamadaId);
  return { estrutura, janelas, camadasFixas, alturaLinha, semLimite, blocos: entrada.blocos ?? null };
}

/** Alguma corrida do container é virtual (as linhas levam `aria-setsize`/`aria-posinset`). */
export function containerVirtual(cont: ContainerPlano, janelas: ReadonlyMap<string, JanelaCorrida>): boolean {
  return cont.filhos.some((f) => f.tipo === 'corrida' && janelas.get(f.corrida.chave)?.virtual === true);
}

/** A janela do container mudou entre dois planos (inclusive deixar de ser exibido ou de ser virtual). */
export function janelasDoContainerMudaram(
  cont: ContainerPlano,
  antes: ReadonlyMap<string, JanelaCorrida>,
  depois: ReadonlyMap<string, JanelaCorrida>
): boolean {
  for (const filho of cont.filhos) {
    if (filho.tipo !== 'corrida') continue;
    const a = antes.get(filho.corrida.chave);
    const d = depois.get(filho.corrida.chave);
    if (!a || !d || a.inicio !== d.inicio || a.fim !== d.fim || a.virtual !== d.virtual) return true;
    if (d.virtual && a.topo !== d.topo) return true;
  }
  return false;
}

/**
 * Chaves das linhas navegáveis por teclado, na ordem da tela (`L:<camada>` / `F:<feição>`), incluindo as que a
 * janela virtual deixou fora do DOM. Camadas dentro de grupo recolhido não entram.
 */
export function chavesLinhasNavegaveis(estrutura: EstruturaArvore): string[] {
  const chaves: string[] = [];
  const visitados = new Set<string>();
  const visitar = (nodo: CamadaNodoHierarquico): void => {
    const id = nodo.camada.id;
    if (visitados.has(id)) return;
    visitados.add(id);
    chaves.push(`L:${id}`);
    const cont = estrutura.containers.get(id);
    if (!cont || !cont.exibido) return;
    for (const filho of cont.filhos) {
      if (filho.tipo === 'camada') visitar(filho.nodo);
      else for (const f of filho.corrida.feicoes) chaves.push(`F:${f.id}`);
    }
  };
  for (const raiz of estrutura.raizes) visitar(raiz);
  return chaves;
}

/** Posição (px) da linha da feição no conteúdo rolável, ou `null` se ela não está na tela (camada recolhida). */
export function topoDaFeicao(plano: PlanoArvore, feicaoId: string): number | null {
  const local = localDaFeicao(plano.estrutura, feicaoId);
  if (!local) return null;
  const janela = plano.janelas.get(local.chave);
  if (!janela) return null;
  return janela.topo + local.indice * plano.alturaLinha;
}

/** `scrollTop` que deixa a linha `[topo, topo + h)` visível; `null` se ela já está (mesmo que em parte) na tela. */
export function scrollParaRevelar(topo: number, h: number, vpTopo: number, vpAltura: number): number | null {
  if (![topo, h, vpTopo, vpAltura].every(Number.isFinite) || vpAltura <= 0) return null;
  if (topo + h > vpTopo && topo < vpTopo + vpAltura) return null;
  return Math.max(0, Math.round(topo - (vpAltura - h) / 2));
}
