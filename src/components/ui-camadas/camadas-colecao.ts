/* ====================================================
   UI Camadas - Coleções de camadas e feições
   Responsabilidade única: operações sobre as listas do painel (definir, adicionar, atualizar, remover),
   mantendo seleção, expansão, camada ativa e lembrança coerentes. Renderizar fica por conta do host.
   ==================================================== */

import type { CamadaItem, FeicaoItem, MudancaFeicoes } from './tipos';
import { mesmaLinhaFeicao } from './camadas-linha-feicao';
import type { LembrancaCamadas } from './camadas-lembranca';
import { removerSelecoesInvalidas } from './camadas-selecao';
import { chaveFilhoCamada, chaveFilhoFeicao, removerChaveDeOrdemFilhos } from './camadas-drop-ops';

/** Estado e ações do painel que as coleções usam. */
export interface HostColecao {
  camadas: CamadaItem[];
  feicoes: FeicaoItem[];
  expandedLayers: Set<string>;
  expandedFeatureLimits?: Map<string, number>;
  ordemFilhosPorPai?: Map<string, string[]>;
  selectedFeatureIds: Set<string>;
  lastClickedFeatureId: string | null;
  selectedLayerIds?: Set<string>;
  lastClickedLayerId?: string | null;
  activeSettingsLayerId: string | null;
  editingLayerId?: string | null;
  editingFeatureId?: string | null;
  camadaAtivaId: string | null;
  readonly persistir: boolean;
  /** @internal Guarda de origens/remoções e acesso ao storage. */
  readonly lembranca: LembrancaCamadas;
  getAttribute(nome: string): string | null;
  salvarLembrancaEstado(): void;
  solicitarRenderizacao(): void;
  /** Mutação de feição: atualiza só as linhas afetadas quando possível (ver `UICamadas`). */
  solicitarAtualizacaoFeicoes(mudanca: MudancaFeicoes): void;
}

/** Transforma a árvore (`children`) em lista plana, herdando `parentId` do pai quando não informado. */
export function achatarCamadas(
  camadas: CamadaItem[],
  parentId: string | null = null,
  visitados = new Set<string>()
): CamadaItem[] {
  const resultado: CamadaItem[] = [];
  if (!Array.isArray(camadas)) return resultado;

  for (const c of camadas) {
    if (!c || typeof c !== 'object' || !c.id) continue;
    const idStr = String(c.id);
    if (visitados.has(idStr)) continue;
    visitados.add(idStr);

    const item: CamadaItem = { ...c, id: idStr };
    delete item.children;
    if (parentId && item.parentId === undefined) {
      item.parentId = parentId;
    }
    resultado.push(item);
    if (Array.isArray(c.children) && c.children.length > 0) {
      resultado.push(...achatarCamadas(c.children, idStr, visitados));
    }
  }
  return resultado;
}

/** Mudanças de feições acumuladas num `emLote` (conjuntos próprios, alterados no lugar). */
export interface MudancaFeicoesAcumulada extends MudancaFeicoes {
  camadas: Set<string> | 'todas';
  idsAlterados: Set<string>;
}

/**
 * Junta a mudança `b` ao acumulado do `emLote` (a atualização por diferença do fim do lote refaz a união das
 * camadas e das linhas alteradas). O acumulado é criado na primeira chamada e depois alterado no lugar, para
 * milhares de mutações no mesmo lote custarem O(total) e não O(n²). `b` nunca é alterada.
 */
export function mesclarMudancasFeicoes(
  acumulado: MudancaFeicoesAcumulada | null,
  b: MudancaFeicoes
): MudancaFeicoesAcumulada {
  const acc: MudancaFeicoesAcumulada = acumulado ?? { camadas: new Set<string>(), idsAlterados: new Set<string>(), selecaoAfetada: false };
  if (b.camadas === 'todas') acc.camadas = 'todas';
  else if (acc.camadas !== 'todas') for (const id of b.camadas) acc.camadas.add(id);
  for (const id of b.idsAlterados) acc.idsAlterados.add(id);
  acc.selecaoAfetada = acc.selecaoAfetada || b.selecaoAfetada;
  return acc;
}

/**
 * Índice id → posição em `host.feicoes`, para `adicionarFeicao`/`atualizarFeicao` em laço não custarem O(F) cada.
 * Fica atrelado ao array (que é público e pode ser trocado ou mexido por fora): se o tamanho mudou ou a posição
 * não confere mais, o índice é refeito, então nunca devolve uma posição errada. Com o mesmo tamanho, um id
 * ausente do índice é dado como ausente (as operações do painel que mexem no array no lugar, como reordenar,
 * não trazem ids novos).
 */
const indicesFeicoes = new WeakMap<FeicaoItem[], { tamanho: number; posicoes: Map<string, number> }>();

function indexarFeicoes(feicoes: FeicaoItem[]): Map<string, number> {
  const posicoes = new Map<string, number>();
  for (let i = 0; i < feicoes.length; i++) {
    const f = feicoes[i];
    if (f && f.id && !posicoes.has(f.id)) posicoes.set(f.id, i);
  }
  indicesFeicoes.set(feicoes, { tamanho: feicoes.length, posicoes });
  return posicoes;
}

/** `true` quando o índice da lista (ainda válido) já prova que nenhum id se repete. Barato: não varre a lista. */
export function idsSabidamenteUnicos(feicoes: FeicaoItem[]): boolean {
  const cache = Array.isArray(feicoes) ? indicesFeicoes.get(feicoes) : undefined;
  return cache !== undefined && cache.tamanho === feicoes.length && cache.posicoes.size === feicoes.length;
}

/** Posição da feição com o `id` em `feicoes`, ou -1. */
export function posicaoDaFeicao(feicoes: FeicaoItem[], id: string): number {
  if (!Array.isArray(feicoes)) return -1;
  const cache = indicesFeicoes.get(feicoes);
  const valido = cache !== undefined && cache.tamanho === feicoes.length;
  const posicoes = valido ? cache.posicoes : indexarFeicoes(feicoes);
  const i = posicoes.get(id);
  if (i === undefined) return -1;
  if (feicoes[i]?.id === id) return i;
  if (!valido) return -1;
  // Posição velha (o array foi reordenado no lugar): refaz o índice uma vez e confere de novo
  const j = indexarFeicoes(feicoes).get(id);
  return j !== undefined && feicoes[j]?.id === id ? j : -1;
}

/** Registra no índice a feição que acabou de entrar no fim do array (mantém o índice válido sem refazer). */
function registrarFeicaoNoFim(feicoes: FeicaoItem[], id: string): void {
  const cache = indicesFeicoes.get(feicoes);
  if (!cache || cache.tamanho !== feicoes.length - 1) return;
  if (!cache.posicoes.has(id)) cache.posicoes.set(id, feicoes.length - 1);
  cache.tamanho = feicoes.length;
}

/** A âncora do Shift não pode apontar para uma feição que saiu da lista. */
function soltarAncoraInvalida(host: HostColecao): void {
  const ancora = host.lastClickedFeatureId;
  if (ancora && !host.feicoes.some((f) => f.id === ancora)) host.lastClickedFeatureId = null;
}

function sanitizarListaFeicoes(feicoes: FeicaoItem[]): FeicaoItem[] {
  if (!Array.isArray(feicoes)) return [];
  // O mapa de ids vistos já é o índice id → posição da lista nova (posicaoDaFeicao o reaproveita)
  const posicoes = new Map<string, number>();
  const validas: FeicaoItem[] = [];
  for (const f of feicoes) {
    if (!f || typeof f !== 'object' || !f.id) continue;
    const idStr = String(f.id);
    if (posicoes.has(idStr)) continue;
    posicoes.set(idStr, validas.length);
    validas.push({ ...f, id: idStr });
  }
  indicesFeicoes.set(validas, { tamanho: validas.length, posicoes });
  return validas;
}

/**
 * O que a última `definirCamadas` recebeu e deixou no painel. Se a chamada seguinte traz o mesmo e o painel segue como foi
 * deixado (ninguém mexeu nas camadas por dentro), o resultado seria idêntico: nem refaz nem renderiza.
 */
interface UltimaEntradaCamadas {
  /** Camadas achatadas como entraram (cópias, antes de a lembrança e a reidratação mexerem). */
  entrada: CamadaItem[];
  /** `host.camadas` como ficou (as mesmas referências) e uma cópia rasa de cada item, para notar mudança por dentro. */
  resultado: CamadaItem[];
  instantaneo: CamadaItem[];
}

const ultimasEntradas = new WeakMap<HostColecao, UltimaEntradaCamadas>();

/** Mesmas chaves e mesmos valores (referência), sem alocar. */
function mesmoItemRaso(a: object, b: object): boolean {
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  let n = 0;
  for (const k in ra) {
    if (!Object.prototype.hasOwnProperty.call(ra, k)) continue;
    if (ra[k] !== rb[k]) return false;
    n++;
  }
  let m = 0;
  for (const k in rb) if (Object.prototype.hasOwnProperty.call(rb, k)) m++;
  return n === m;
}

function camadasInalteradas(host: HostColecao, achatadas: CamadaItem[]): boolean {
  const ult = ultimasEntradas.get(host);
  if (!ult || ult.entrada.length !== achatadas.length || host.camadas.length !== ult.resultado.length) return false;
  for (let i = 0; i < achatadas.length; i++) {
    if (host.camadas[i] !== ult.resultado[i] || !mesmoItemRaso(host.camadas[i], ult.instantaneo[i])) return false;
    if (!mesmoItemRaso(achatadas[i], ult.entrada[i])) return false;
  }
  return true;
}

/** A lista que chegou é a que o painel já tem (mesmos ids, ordem e campos exibidos)? Sem alocar: O(F) comparações simples. */
function feicoesIguaisAoPainel(atuais: FeicaoItem[], entrada: FeicaoItem[]): boolean {
  if (!Array.isArray(entrada) || atuais.length !== entrada.length) return false;
  for (let i = 0; i < entrada.length; i++) {
    const nova = entrada[i];
    const atual = atuais[i];
    if (!nova || typeof nova !== 'object' || !atual) return false;
    if (nova.id !== atual.id && String(nova.id) !== atual.id) return false;
    if (!mesmaLinhaFeicao(atual, nova) || atual.style !== nova.style || atual.category !== nova.category || atual.properties !== nova.properties) return false;
  }
  return true;
}

function avisarFeicoesOrfas(host: HostColecao): void {
  const layerIdsExistentes = new Set(host.camadas.map((l) => l.id));
  const orfas = host.feicoes.filter((f) => f.layerId && !layerIdsExistentes.has(f.layerId));
  if (orfas.length > 0) {
    console.warn(
      `[UI-Camadas] ${orfas.length} feição(ões) possuem 'layerId' não cadastrado nas camadas:`,
      orfas.map((f) => ({ id: f.id, nome: f.name, layerId: f.layerId }))
    );
  }
}

export function definirCamadasNoHost(host: HostColecao, camadas: CamadaItem[], feicoes?: FeicaoItem[]): void {
  const achatadas = Array.isArray(camadas) ? achatarCamadas(camadas) : [];
  if (camadasInalteradas(host, achatadas)) {
    // Camadas iguais: nada a refazer nelas. Feições iguais também: sai sem renderizar (refresh sem mudança custa ~0).
    if (!Array.isArray(feicoes) || feicoesIguaisAoPainel(host.feicoes, feicoes)) return;
    // Só as feições mudaram: atualização por diferença (refaz só as linhas alteradas), não o render completo
    definirFeicoesNoHost(host, feicoes);
    avisarFeicoesOrfas(host);
    return;
  }
  const entrada = achatadas.map((c) => ({ ...c }));
  host.camadas = achatadas;
  host.lembranca.limparOrigens();

  // Reidratação inteligente com suporte à lembrança de estado (expansão, visibilidade, travas, opacidade, cor, ordem)
  if (host.persistir) {
    const estado = host.lembranca.carregar();
    host.lembranca.reidratar(host.camadas, estado, host.expandedLayers, host.ordemFilhosPorPai);
    if (estado?.camadaAtivaId && host.camadas.some((l) => l.id === estado.camadaAtivaId)) {
      host.camadaAtivaId = estado.camadaAtivaId;
    }
  } else {
    host.camadas.forEach((l) => {
      host.lembranca.registrarOrigem(l);
      if (!host.expandedLayers.has(l.id)) {
        host.expandedLayers.add(l.id);
      }
    });
  }

  if (Array.isArray(feicoes)) {
    host.feicoes = sanitizarListaFeicoes(feicoes);
    avisarFeicoesOrfas(host);
    removerSelecoesInvalidas(host.selectedFeatureIds, host.feicoes);
    soltarAncoraInvalida(host);
  }

  const idsCamadasAtuais = new Set(host.camadas.map((l) => l.id));
  if (host.selectedLayerIds) {
    removerSelecoesInvalidas(host.selectedLayerIds, host.camadas);
    if (host.lastClickedLayerId && !idsCamadasAtuais.has(host.lastClickedLayerId)) {
      host.lastClickedLayerId = null;
    }
  }
  if (host.activeSettingsLayerId && !idsCamadasAtuais.has(host.activeSettingsLayerId)) {
    host.activeSettingsLayerId = null;
  }
  if (host.editingLayerId && !idsCamadasAtuais.has(host.editingLayerId)) {
    host.editingLayerId = null;
  }
  if (host.expandedFeatureLimits) {
    for (const id of host.expandedFeatureLimits.keys()) {
      if (!idsCamadasAtuais.has(id)) host.expandedFeatureLimits.delete(id);
    }
  }

  // Sem camada ativa, ou com uma que a nova lista não tem mais: a primeira assume
  const ativa = host.getAttribute('camada-ativa');
  if (host.camadas.length > 0 && (!ativa || !idsCamadasAtuais.has(ativa))) {
    host.camadaAtivaId = host.camadas[0].id;
  }

  host.salvarLembrancaEstado();
  ultimasEntradas.set(host, { entrada, resultado: host.camadas.slice(), instantaneo: host.camadas.map((c) => ({ ...c })) });
  host.solicitarRenderizacao();
}

/** Ids cuja linha precisa ser refeita ao trocar a lista: feições novas ou com algum campo exibido diferente. */
function idsAlterados(antigas: FeicaoItem[], novas: FeicaoItem[]): Set<string> {
  const alterados = new Set<string>();
  for (let i = 0; i < novas.length; i++) {
    const f = novas[i];
    // Caminho comum: mesma ordem de antes, sem consultar o índice
    const mesmaPosicao = antigas[i];
    const antiga = mesmaPosicao && mesmaPosicao.id === f.id ? mesmaPosicao : antigas[posicaoDaFeicao(antigas, f.id)];
    if (!antiga || !mesmaLinhaFeicao(antiga, f)) alterados.add(f.id);
  }
  return alterados;
}

export function definirFeicoesNoHost(host: HostColecao, feicoes: FeicaoItem[]): void {
  const antigas = host.feicoes;
  const novas = sanitizarListaFeicoes(feicoes);
  host.feicoes = novas;
  // Tudo por índice (O(1) por id): com 20 mil feições cada varredura extra pesa no emLote
  const existe = (id: string | null | undefined): boolean => !!id && posicaoDaFeicao(novas, id) >= 0;
  const selecaoAntes = host.selectedFeatureIds.size;
  for (const id of host.selectedFeatureIds) {
    if (!existe(id)) host.selectedFeatureIds.delete(id);
  }
  if (host.lastClickedFeatureId && !existe(host.lastClickedFeatureId)) host.lastClickedFeatureId = null;
  if (host.editingFeatureId && !existe(host.editingFeatureId)) {
    host.editingFeatureId = null;
  }
  host.solicitarAtualizacaoFeicoes({
    camadas: 'todas',
    idsAlterados: idsAlterados(antigas, host.feicoes),
    selecaoAfetada: host.selectedFeatureIds.size !== selecaoAntes
  });
}

export function adicionarCamadaNoHost(host: HostColecao, camada: CamadaItem): void {
  if (!camada || !camada.id) return;
  if (host.camadas.some((l) => l.id === camada.id)) {
    console.warn(`[UI-Camadas] adicionarCamada ignorado: já existe uma camada com id '${camada.id}'.`);
    return;
  }
  // `children` entra achatado, como em definirCamadas: senão as subcamadas apareceriam sem existir na lista
  const idsExistentes = new Set(host.camadas.map((l) => l.id));
  for (const nova of achatarCamadas([camada])) {
    if (idsExistentes.has(nova.id)) {
      console.warn(`[UI-Camadas] adicionarCamada: subcamada '${nova.id}' ignorada, o id já existe.`);
      continue;
    }
    idsExistentes.add(nova.id);
    host.camadas.push(nova);
    host.lembranca.registrarOrigem(nova);
    host.expandedLayers.add(nova.id);
    if (nova.parentId) {
      host.expandedLayers.add(nova.parentId);
    }
  }
  host.salvarLembrancaEstado();
  host.solicitarRenderizacao();
}

export function removerCamadaNoHost(host: HostColecao, camadaId: string): void {
  const removida = host.camadas.find((l) => l.id === camadaId);
  // Promover subcamadas para raiz para evitar perda acidental de dados
  host.camadas.forEach((l) => {
    if (l.parentId === camadaId) l.parentId = null;
  });
  host.camadas = host.camadas.filter((l) => l.id !== camadaId);
  host.feicoes = host.feicoes.filter((f) => f.layerId !== camadaId);
  if (host.ordemFilhosPorPai) {
    host.ordemFilhosPorPai.delete(camadaId);
    if (removida?.parentId) {
      removerChaveDeOrdemFilhos(host.ordemFilhosPorPai, removida.parentId, chaveFilhoCamada(camadaId));
    }
  }
  host.lembranca.esquecerCamada(camadaId);
  host.expandedLayers.delete(camadaId);
  host.expandedFeatureLimits?.delete(camadaId);
  if (host.activeSettingsLayerId === camadaId) host.activeSettingsLayerId = null;
  if (host.editingLayerId === camadaId) host.editingLayerId = null;
  if (host.editingFeatureId && !host.feicoes.some((f) => f.id === host.editingFeatureId)) {
    host.editingFeatureId = null;
  }
  // Remove da seleção as feições que deixaram de existir junto com a camada
  removerSelecoesInvalidas(host.selectedFeatureIds, host.feicoes);
  if (host.selectedFeatureIds.size === 0) host.lastClickedFeatureId = null;
  if (host.selectedLayerIds) {
    host.selectedLayerIds.delete(camadaId);
    if (host.lastClickedLayerId === camadaId) host.lastClickedLayerId = null;
  }
  if (host.camadaAtivaId === camadaId) {
    host.camadaAtivaId = host.camadas[0]?.id ?? null;
  }
  host.salvarLembrancaEstado();
  host.solicitarRenderizacao();
}

export function adicionarFeicaoNoHost(host: HostColecao, feicao: FeicaoItem): void {
  if (!feicao || !feicao.id) return;
  if (posicaoDaFeicao(host.feicoes, feicao.id) !== -1) {
    console.warn(`[UI-Camadas] adicionarFeicao ignorado: já existe uma feição com id '${feicao.id}'.`);
    return;
  }
  host.feicoes.push({ ...feicao });
  registrarFeicaoNoFim(host.feicoes, feicao.id);
  host.solicitarAtualizacaoFeicoes({
    camadas: new Set([feicao.layerId || '']),
    idsAlterados: new Set(),
    selecaoAfetada: host.selectedFeatureIds.has(feicao.id)
  });
}

export function atualizarFeicaoNoHost(host: HostColecao, feicaoAtualizada: FeicaoItem): void {
  if (!feicaoAtualizada || typeof feicaoAtualizada !== 'object' || !feicaoAtualizada.id) return;
  const idx = posicaoDaFeicao(host.feicoes, feicaoAtualizada.id);
  if (idx !== -1) {
    const camadaAntes = host.feicoes[idx].layerId || '';
    host.feicoes[idx] = { ...host.feicoes[idx], ...feicaoAtualizada };
    host.solicitarAtualizacaoFeicoes({
      camadas: new Set([camadaAntes, host.feicoes[idx].layerId || '']),
      idsAlterados: new Set([feicaoAtualizada.id]),
      selecaoAfetada: false
    });
  }
}

export function removerFeicaoNoHost(host: HostColecao, feicaoId: string): void {
  const removida = host.feicoes.find((f) => f.id === feicaoId);
  host.feicoes = host.feicoes.filter((f) => f.id !== feicaoId);
  if (removida?.layerId && host.ordemFilhosPorPai) {
    removerChaveDeOrdemFilhos(host.ordemFilhosPorPai, removida.layerId, chaveFilhoFeicao(feicaoId));
  }
  const estavaSelecionada = host.selectedFeatureIds.delete(feicaoId);
  if (host.lastClickedFeatureId === feicaoId) host.lastClickedFeatureId = null;
  if (host.editingFeatureId === feicaoId) host.editingFeatureId = null;
  host.solicitarAtualizacaoFeicoes({
    camadas: new Set(removida ? [removida.layerId || ''] : []),
    idsAlterados: new Set(),
    selecaoAfetada: estavaSelecionada
  });
}
