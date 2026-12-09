/* ====================================================
   UI Camadas - Atualização incremental das feições
   Responsabilidade única: depois de adicionarFeicao / atualizarFeicao / removerFeicao / definirFeicoes,
   refazer só as linhas afetadas (e os resumos da camada e dos ancestrais) em vez de redesenhar o painel.
   - `decidirAtualizacao` é pura: diz se o caminho incremental garante o resultado do render completo.
   - `tentarAtualizacaoIncremental` lê o DOM, decide e aplica; devolve `false` quando o chamador deve
     redesenhar tudo (o DOM nunca é dado como válido se qualquer passo não puder ser garantido).
   ==================================================== */

import type {
  CamadaItem,
  DecisaoAtualizacao,
  EntradaDecisaoIncremental,
  FeicaoItem,
  MudancaFeicoes,
  SituacaoCamadaAfetada
} from './tipos';
import {
  construirHierarquiaCamadas,
  calcularEstadoHerdado,
  type CamadaNodoHierarquico
} from './camadas-hierarquia';
import type { InfoLinhaBloco, ProjecaoBlocos } from './camadas-blocos';
import { LIMITE_FEICOES_POR_CAMADA } from './camadas-selecao';
import { idsSabidamenteUnicos } from './camadas-colecao';
import {
  renderizarAvisoTruncamento,
  renderizarChipContagem,
  renderizarLinhaVazia,
  textosAvisoTruncamento,
  tituloContagem
} from './camadas-linha-feicao';
import { aplicarContagemTarget, sincronizarRodapeDOM } from './camadas-sincronizacao-dom';
import { escapeHtml } from './camadas-utils';
import {
  planejarArvore,
  janelasDoContainerMudaram,
  type EntradaEstrutura,
  type PlanoArvore,
  type ViewportVirtual
} from './camadas-virtual';
import {
  filhoDireto,
  mapearGrupos,
  reconciliarContainer,
  removerComEspaco,
  sincronizarCamadasFixasDOM,
  type ContextoJanela,
  type LigarElementos
} from './camadas-janela-dom';

export type { LigarElementos };

/** O que a atualização incremental lê do painel. */
export interface HostIncremental {
  camadas: CamadaItem[];
  feicoes: FeicaoItem[];
  selectedFeatureIds: Set<string>;
  expandedLayers: ReadonlySet<string>;
  expandedFeatureLimits: ReadonlyMap<string, number>;
  editingLayerId: string | null;
  editingFeatureId: string | null;
  activeSettingsLayerId: string | null;
  searchQuery: string;
  ordemFilhosPorPai?: ReadonlyMap<string, readonly string[]>;
  /** Plano da lista virtual em uso no DOM (atualizado aqui quando a atualização dá certo). */
  planoVirtual?: PlanoArvore | null;
  /** Projeção dos blocos do último render (`null` sem blocos): com blocos na tela o render completo é sempre usado. */
  projecaoBlocos?: ProjecaoBlocos | null;
  projetarBlocosAgora?(): ProjecaoBlocos | null;
}

/**
 * Decide se a mutação pode ser aplicada só nas linhas afetadas. Função pura: qualquer dúvida sobre o que o
 * render completo produziria (busca, edição inline, drawer, camada fora da árvore, ids repetidos) vira fallback.
 */
export function decidirAtualizacao(entrada: EntradaDecisaoIncremental): DecisaoAtualizacao {
  if (!entrada.arvoreRenderizada) return { incremental: false, motivo: 'arvore-nao-renderizada' };
  if (entrada.buscaAtiva) return { incremental: false, motivo: 'busca-ativa' };
  if (entrada.editandoCamada || entrada.editandoFeicao) return { incremental: false, motivo: 'edicao-inline' };
  for (const camada of entrada.camadasAfetadas) {
    if (!camada.existeNoModelo) return { incremental: false, motivo: 'camada-orfa' };
    if (!camada.renderizadaNoDom) return { incremental: false, motivo: 'camada-fora-do-dom' };
    if (camada.drawerAberto) return { incremental: false, motivo: 'drawer-aberto' };
  }
  if (entrada.idsDuplicados) return { incremental: false, motivo: 'ids-duplicados' };
  return { incremental: true };
}

// --- Leitura do modelo e do DOM ---

function indexarHierarquia(nodos: CamadaNodoHierarquico[], mapa = new Map<string, CamadaNodoHierarquico>()) {
  for (const nodo of nodos) {
    mapa.set(nodo.camada.id, nodo);
    indexarHierarquia(nodo.subcamadas, mapa);
  }
  return mapa;
}

/** Mesma indexação do render completo: feições sem id são ignoradas e sem `layerId` ficam em `''`. */
export function agruparPorCamada(feicoes: FeicaoItem[]): Map<string, FeicaoItem[]> {
  const porCamada = new Map<string, FeicaoItem[]>();
  for (let i = 0; i < feicoes.length; i++) {
    const f = feicoes[i];
    if (!f || !f.id) continue;
    const lid = f.layerId || '';
    const lista = porCamada.get(lid);
    if (lista) lista.push(f);
    else porCamada.set(lid, [f]);
  }
  return porCamada;
}

/** Entrada do plano sem busca (a busca ativa sempre cai no render completo). */
export function entradaPlanoSemBusca(
  host: HostIncremental,
  hierarquia: CamadaNodoHierarquico[],
  porCamada: ReadonlyMap<string, FeicaoItem[]>,
  blocos: ReadonlyMap<string, InfoLinhaBloco> | null = null
): EntradaEstrutura {
  return {
    hierarquia,
    feicoesPorCamada: porCamada,
    camadasVisiveis: null,
    expandida: (id) => host.expandedLayers.has(id),
    limite: (id) => host.expandedFeatureLimits.get(id) ?? LIMITE_FEICOES_POR_CAMADA,
    ordemFilhosPorPai: host.ordemFilhosPorPai,
    blocos
  };
}

function temIdsRepetidos(lista: FeicaoItem[] | undefined): boolean {
  if (!lista || lista.length < 2) return false;
  const vistos = new Set<string>();
  for (const f of lista) {
    if (vistos.has(f.id)) return true;
    vistos.add(f.id);
  }
  return false;
}

/** A camada e todos os ancestrais pelo `parentId` (os mesmos grupos cujo "escopo" contém as feições dela). */
function comAncestrais(ids: Iterable<string>, camadas: CamadaItem[]): Set<string> {
  const porId = new Map(camadas.map((c) => [c.id, c]));
  const resultado = new Set<string>();
  for (const id of ids) {
    let atual: string | null | undefined = id;
    while (atual && porId.has(atual) && !resultado.has(atual)) {
      resultado.add(atual);
      atual = porId.get(atual)?.parentId;
    }
  }
  return resultado;
}

// --- Aplicação no DOM ---

function paraElementos(html: string): { modelo: HTMLTemplateElement; elementos: Element[] } {
  const modelo = document.createElement('template');
  modelo.innerHTML = html;
  return { modelo, elementos: Array.from(modelo.content.children) };
}

interface ContextoAplicacao {
  host: HostIncremental;
  porCamada: Map<string, FeicaoItem[]>;
  nodos: Map<string, CamadaNodoHierarquico>;
  grupos: Map<string, Element>;
  ligar: LigarElementos;
}

/**
 * Reconcilia os containers indicados com o plano (linhas da janela, espaçadores e ARIA). Devolve `false` se
 * algum não puder ser garantido. Usada pela rolagem e pela expansão (sem mutação de feições) e pelo caminho
 * incremental (com `idsRefazer`).
 */
export function aplicarPlanoNosContainers(
  ctx: ContextoJanela,
  grupos: ReadonlyMap<string, Element>,
  ids: Iterable<string>
): boolean {
  for (const id of ids) {
    const cont = ctx.plano.estrutura.containers.get(id);
    const grupo = grupos.get(id);
    const container = grupo ? filhoDireto(grupo, 'ui-children-container') : null;
    if (!cont || !container) return false;
    if (!reconciliarContainer(ctx, container, cont)) return false;
  }
  return true;
}

/** Containers cujo conteúdo muda entre o plano anterior e o novo (janela, exibição ou virtualização). */
export function containersComJanelaAlterada(antes: PlanoArvore | null | undefined, depois: PlanoArvore): string[] {
  const ids: string[] = [];
  depois.estrutura.containers.forEach((cont, id) => {
    const anterior = antes?.estrutura.containers.get(id);
    if (!antes || !anterior || anterior.exibido !== cont.exibido) {
      ids.push(id);
      return;
    }
    if (janelasDoContainerMudaram(cont, antes.janelas, depois.janelas)) ids.push(id);
  });
  return ids;
}

/** Aviso "Exibindo X de Y" e linha "Camada vazia": existem conforme o total de feições da camada. */
function atualizarAvisoELinhaVazia(
  ctx: ContextoAplicacao,
  container: Element,
  nodo: CamadaNodoHierarquico,
  limite: number,
  total: number
): boolean {
  const camadaIdSeguro = escapeHtml(nodo.camada.id);
  const ehGrupo = Boolean(nodo.camada.isGroup || nodo.subcamadas.length > 0);
  const precisaAviso = total > limite;
  const precisaVazia = nodo.subcamadas.length === 0 && total === 0;
  const aviso = filhoDireto(container, 'ui-truncate-notice');
  const vazia = filhoDireto(container, 'ui-empty-row');

  if (vazia && !precisaVazia) removerComEspaco(vazia);
  if (aviso && !precisaAviso) removerComEspaco(aviso);

  if (precisaAviso) {
    if (aviso) {
      const textos = textosAvisoTruncamento(limite, total);
      const resumo = aviso.querySelector('span');
      const botao = aviso.querySelector('.ui-truncate-more-btn');
      if (!resumo || !botao) return false;
      if (resumo.textContent !== textos.resumo) resumo.textContent = textos.resumo;
      if (botao.textContent !== textos.botao) botao.textContent = textos.botao;
    } else {
      const { modelo, elementos } = paraElementos(renderizarAvisoTruncamento(camadaIdSeguro, limite, total));
      if (elementos.length !== 1) return false;
      ctx.ligar(modelo.content);
      container.appendChild(elementos[0]);
    }
  }

  if (precisaVazia && !vazia) {
    const { elementos } = paraElementos(renderizarLinhaVazia(ehGrupo));
    if (elementos.length !== 1) return false;
    container.appendChild(elementos[0]);
  }
  return true;
}

/** Conta feições e selecionadas no ramo da camada em O(subcamadas) quando não há seleção, sem alocar arrays. */
function contarRamo(
  nodo: CamadaNodoHierarquico,
  porCamada: ReadonlyMap<string, FeicaoItem[]>,
  selecionadas: ReadonlySet<string>
): { total: number; sel: number } {
  let total = 0;
  let sel = 0;
  const proprias = porCamada.get(nodo.camada.id);
  if (proprias) {
    total += proprias.length;
    if (selecionadas.size > 0) {
      for (let i = 0; i < proprias.length; i++) {
        if (selecionadas.has(proprias[i].id)) sel++;
      }
    }
  }
  for (const sub of nodo.subcamadas) {
    const r = contarRamo(sub, porCamada, selecionadas);
    total += r.total;
    sel += r.sel;
  }
  return { total, sel };
}

/** Chip de contagem e círculo de seleção da linha da camada (a própria e as ancestrais). */
function atualizarResumoCamada(ctx: ContextoAplicacao, camadaId: string): boolean {
  const grupo = ctx.grupos.get(camadaId);
  const nodo = ctx.nodos.get(camadaId);
  const linha = grupo ? filhoDireto(grupo, 'ui-layer-row') : null;
  const nome = linha?.querySelector('.ui-col-name');
  if (!grupo || !nodo || !linha || !nome) return false;

  const { host } = ctx;
  const { total, sel } = contarRamo(nodo, ctx.porCamada, host.selectedFeatureIds);
  const proprias = (ctx.porCamada.get(camadaId) ?? []).length;
  const subcamadas = nodo.subcamadas.length;
  const ehGrupo = Boolean(nodo.camada.isGroup || subcamadas > 0);

  const chip = nome.querySelector('.ui-count-chip');
  if (chip) {
    if (total === 0 && ehGrupo) {
      removerComEspaco(chip);
    } else {
      const texto = String(total);
      const titulo = tituloContagem(total, proprias, subcamadas);
      if (chip.textContent !== texto) chip.textContent = texto;
      if (chip.getAttribute('title') !== titulo) chip.setAttribute('title', titulo);
    }
  } else {
    const html = renderizarChipContagem(total, proprias, subcamadas, ehGrupo);
    if (html) {
      const { elementos } = paraElementos(html);
      if (elementos.length !== 1) return false;
      nome.appendChild(elementos[0]);
    }
  }

  aplicarContagemTarget(linha.querySelector('.ui-target-circle'), total, sel);
  return true;
}

/**
 * Aplica a mudança de feições só nas linhas afetadas (e nas janelas virtuais que a mudança deslocou). Devolve
 * `false` quando não pôde garantir o mesmo resultado do render completo (o chamador então redesenha o painel
 * inteiro, o que também corrige o DOM). `contexto` recebe o resultado (para o foco perdido, por exemplo).
 */
export function tentarAtualizacaoIncremental(
  host: HostIncremental,
  shadow: ShadowRoot,
  mudanca: MudancaFeicoes,
  ligar: LigarElementos,
  viewport: ViewportVirtual | null = null,
  contexto?: { focoPerdido?: boolean; tabulavelRemovida?: boolean }
): boolean {
  // Lista plana (sem camadas): feições ficam na raiz da árvore; cai no render completo
  if (host.camadas.length === 0) return false;
  // Blocos mudam a estrutura da camada inteira (membros somem, contam como 1): só o render completo é garantido
  if (host.projecaoBlocos || host.projetarBlocosAgora?.()) return false;

  const arvore = shadow.getElementById('ui-layer-tree-mount');
  const hierarquia = construirHierarquiaCamadas(host.camadas);
  const nodos = indexarHierarquia(hierarquia);
  const grupos = arvore ? mapearGrupos(arvore) : new Map<string, Element>();
  const porCamada = agruparPorCamada(host.feicoes);
  const afetadas = mudanca.camadas === 'todas' ? Array.from(nodos.keys()) : Array.from(mudanca.camadas);

  const situacoes: SituacaoCamadaAfetada[] = afetadas.map((id) => ({
    existeNoModelo: nodos.has(id),
    renderizadaNoDom: grupos.has(id),
    drawerAberto: host.activeSettingsLayerId === id
  }));
  const decisao = decidirAtualizacao({
    arvoreRenderizada: arvore !== null,
    buscaAtiva: (host.searchQuery || '').trim() !== '',
    editandoCamada: host.editingLayerId !== null,
    editandoFeicao: host.editingFeatureId !== null,
    // A lista saneada já vem com índice de ids únicos; só listas sem índice são varridas
    idsDuplicados: !idsSabidamenteUnicos(host.feicoes) && afetadas.some((id) => temIdsRepetidos(porCamada.get(id))),
    camadasAfetadas: situacoes
  });
  if (!decisao.incremental) return false;

  const plano = planejarArvore(entradaPlanoSemBusca(host, hierarquia, porCamada), viewport, host.activeSettingsLayerId);
  let herdado: ReturnType<typeof calcularEstadoHerdado> | null = null;
  const ctxJanela: ContextoJanela = {
    shadow,
    plano,
    selecionadas: host.selectedFeatureIds,
    editandoFeicaoId: host.editingFeatureId,
    herdado: () => (herdado ??= calcularEstadoHerdado(host.camadas)),
    idsRefazer: mudanca.idsAlterados,
    ligar
  };
  // Camadas afetadas e as que a mudança deslocou (a janela virtual de quem está abaixo anda junto)
  const alvos = new Set<string>(afetadas);
  for (const id of containersComJanelaAlterada(host.planoVirtual, plano)) alvos.add(id);
  if (!aplicarPlanoNosContainers(ctxJanela, grupos, alvos)) return false;
  if (contexto) {
    if (ctxJanela.focoPerdido) contexto.focoPerdido = true;
    if (ctxJanela.tabulavelRemovida) contexto.tabulavelRemovida = true;
  }

  const ctx: ContextoAplicacao = { host, porCamada, nodos, grupos, ligar };
  for (const id of afetadas) {
    const cont = plano.estrutura.containers.get(id);
    const nodo = nodos.get(id);
    const grupo = grupos.get(id);
    const container = grupo ? filhoDireto(grupo, 'ui-children-container') : null;
    if (!cont || !nodo || !container) return false;
    if (!atualizarAvisoELinhaVazia(ctx, container, nodo, cont.limite, cont.totalFeicoes)) return false;
  }
  for (const id of comAncestrais(afetadas, host.camadas)) {
    if (!atualizarResumoCamada(ctx, id)) return false;
  }
  sincronizarCamadasFixasDOM(grupos, plano.camadasFixas);
  host.planoVirtual = plano;
  if (mudanca.selecaoAfetada || host.selectedFeatureIds.size > 0) sincronizarRodapeDOM(host, shadow);
  return true;
}
