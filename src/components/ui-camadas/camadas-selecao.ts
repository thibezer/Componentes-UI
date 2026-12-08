/* ====================================================
   UI Camadas - Lógica de Seleção de Feições
   Funções puras: sem acesso a DOM nem ao componente
   ==================================================== */

import { CamadaItem, FeicaoItem } from './tipos';
import { construirHierarquiaCamadas, obterIdsSubarvoreCamada, type CamadaNodoHierarquico } from './camadas-hierarquia';
import { mesclarFilhosOrdenados } from './camadas-drop-ops';

export interface ResultadoSelecao {
  selecionados: Set<string>;
  ultimoClicadoId: string | null;
}

export const LIMITE_FEICOES_POR_CAMADA = 80;

/**
 * Filtra feições pelo termo de busca (nome, categoria ou tipo). Sem termo, retorna todas.
 */
export function filtrarFeicoesPorBusca(feicoes: FeicaoItem[], termo: string): FeicaoItem[] {
  const q = (termo || '').trim().toLowerCase();
  if (!q) return feicoes;
  return feicoes.filter(
    (f) =>
      (f.name || '').toLowerCase().includes(q) ||
      (f.category || '').toLowerCase().includes(q) ||
      (f.type || '').toLowerCase().includes(q)
  );
}

export interface ResultadoBuscaCamadas {
  /** Camadas que permanecem na árvore: as que casam, seus ancestrais e as subcamadas de quem casa pelo nome. */
  camadasVisiveis: Set<string>;
  /** Feições mostradas em cada camada visível (todas, se a camada casa pelo nome; senão, só as que casam). */
  feicoesPorCamada: Map<string, FeicaoItem[]>;
}

/**
 * Busca em toda a árvore: casa pelo nome da camada ou pelos dados das feições (ver `filtrarFeicoesPorBusca`).
 * Mantém os grupos ancestrais de cada resultado e, quando um grupo casa pelo nome, suas subcamadas.
 * Sem termo, retorna `null` (nada a filtrar). Tolera nomes ausentes e ciclos de `parentId`.
 */
export function filtrarCamadasPorBusca(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  termo: string
): ResultadoBuscaCamadas | null {
  const q = (termo || '').trim().toLowerCase();
  if (!q) return null;

  const camadaPorId = new Map<string, CamadaItem>();
  const filhasPorPai = new Map<string, string[]>();
  for (const l of camadas) {
    camadaPorId.set(l.id, l);
    if (l.parentId && l.parentId !== l.id) {
      if (!filhasPorPai.has(l.parentId)) filhasPorPai.set(l.parentId, []);
      filhasPorPai.get(l.parentId)!.push(l.id);
    }
  }

  const feicoesPorLayer = new Map<string, FeicaoItem[]>();
  for (const f of feicoes) {
    const lid = f.layerId || '';
    if (!feicoesPorLayer.has(lid)) feicoesPorLayer.set(lid, []);
    feicoesPorLayer.get(lid)!.push(f);
  }

  const casaPeloNome = new Set<string>();
  const casam = new Set<string>();
  for (const l of camadas) {
    const nome = typeof l.name === 'string' ? l.name.toLowerCase() : '';
    if (nome.includes(q)) {
      casaPeloNome.add(l.id);
      casam.add(l.id);
    } else if (filtrarFeicoesPorBusca(feicoesPorLayer.get(l.id) || [], q).length > 0) {
      casam.add(l.id);
    }
  }

  const camadasVisiveis = new Set<string>(casam);

  // Ancestrais: o grupo de um resultado precisa aparecer para o resultado ter onde ficar
  for (const id of casam) {
    const vistos = new Set<string>([id]);
    let pai = camadaPorId.get(id)?.parentId;
    while (pai && camadaPorId.has(pai) && !vistos.has(pai)) {
      vistos.add(pai);
      camadasVisiveis.add(pai);
      pai = camadaPorId.get(pai)?.parentId;
    }
  }

  // Descendentes: abrir um grupo pelo nome mostra o que há dentro dele
  const pilha = [...casaPeloNome];
  while (pilha.length > 0) {
    const id = pilha.pop()!;
    for (const filha of filhasPorPai.get(id) || []) {
      if (!camadasVisiveis.has(filha)) {
        camadasVisiveis.add(filha);
        pilha.push(filha);
      }
    }
  }

  const feicoesPorCamada = new Map<string, FeicaoItem[]>();
  for (const id of camadasVisiveis) {
    const daCamada = feicoesPorLayer.get(id) || [];
    feicoesPorCamada.set(id, casaPeloNome.has(id) ? daCamada : filtrarFeicoesPorBusca(daCamada, q));
  }

  return { camadasVisiveis, feicoesPorCamada };
}

export interface MetricaEscopoCamada {
  total: number;
  selecionadas: number;
}

/**
 * Calcula em O(L + F) o total de feições e quantas estão selecionadas na subárvore de cada camada.
 * Quando há busca ativa, considera somente as feições visíveis segundo `filtrarCamadasPorBusca`.
 */
export function indexarMetricasEscopo(
  hierarquia: CamadaNodoHierarquico[],
  feicoesPorCamada: ReadonlyMap<string, FeicaoItem[]>,
  selecionadas: ReadonlySet<string>,
  camadasVisiveis?: ReadonlySet<string>
): Map<string, MetricaEscopoCamada> {
  const resultado = new Map<string, MetricaEscopoCamada>();

  const visitar = (nodo: CamadaNodoHierarquico): MetricaEscopoCamada => {
    const id = nodo.camada.id;
    const visivel = !camadasVisiveis || camadasVisiveis.has(id);
    const proprias = visivel ? feicoesPorCamada.get(id) ?? [] : [];
    let total = proprias.length;
    let sel = 0;
    for (let i = 0; i < proprias.length; i++) {
      if (selecionadas.has(proprias[i].id)) sel++;
    }
    for (const sub of nodo.subcamadas) {
      if (camadasVisiveis && !camadasVisiveis.has(sub.camada.id)) continue;
      const m = visitar(sub);
      total += m.total;
      sel += m.selecionadas;
    }
    const metrica = { total, selecionadas: sel };
    resultado.set(id, metrica);
    return metrica;
  };

  for (const raiz of hierarquia) {
    if (!camadasVisiveis || camadasVisiveis.has(raiz.camada.id)) {
      visitar(raiz);
    }
  }
  return resultado;
}

/**
 * Retorna as feições efetivamente visíveis dentro do escopo (camada + subcamadas) respeitando busca ativa
 * (inclusive quando uma camada casa pelo próprio nome).
 */
export function obterFeicoesVisiveisNoEscopo(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  camadaId: string,
  termoBusca = ''
): FeicaoItem[] {
  if (!camadaId || !Array.isArray(feicoes) || feicoes.length === 0) return [];
  const idsSubarvore = obterIdsSubarvoreCamada(camadas, camadaId);
  const busca = filtrarCamadasPorBusca(camadas, feicoes, termoBusca);
  if (!busca) {
    return feicoes.filter((f) => Boolean(f && f.layerId && idsSubarvore.has(f.layerId)));
  }
  const resultado: FeicaoItem[] = [];
  for (const id of idsSubarvore) {
    if (!busca.camadasVisiveis.has(id)) continue;
    const daCamada = busca.feicoesPorCamada.get(id);
    if (daCamada && daCamada.length > 0) resultado.push(...daCamada);
  }
  return resultado;
}

/**
 * IDs de feições efetivamente exibidas na árvore, na ordem da tela:
 * respeita hierarquia da árvore, ordenação mista, camadas expandidas, filtro de busca e limite de linhas.
 */
export function obterIdsVisiveisFeicoes(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  camadasExpandidas: Set<string>,
  termoBusca = '',
  limitePorCamada = LIMITE_FEICOES_POR_CAMADA,
  limitesCustomizados?: ReadonlyMap<string, number>,
  ordemFilhosPorPai?: ReadonlyMap<string, readonly string[]>
): string[] {
  const busca = filtrarCamadasPorBusca(camadas, feicoes, termoBusca);
  const ids: string[] = [];
  const featsByLayer = new Map<string, FeicaoItem[]>();
  for (let i = 0; i < feicoes.length; i++) {
    const f = feicoes[i];
    if (!f || !f.id) continue;
    const lid = f.layerId || '';
    if (!featsByLayer.has(lid)) featsByLayer.set(lid, []);
    featsByLayer.get(lid)!.push(f);
  }

  if (camadas.length === 0) {
    const q = (termoBusca || '').trim().toLowerCase();
    const raiz = (featsByLayer.get('') ?? []).filter((f) => !q || String(f.name ?? '').toLowerCase().includes(q));
    return raiz.slice(0, limitePorCamada).map((f) => f.id);
  }

  const hierarquia = construirHierarquiaCamadas(camadas);

  function visitarNodo(nodo: CamadaNodoHierarquico): void {
    const l = nodo.camada;
    if (busca && !busca.camadasVisiveis.has(l.id)) return;

    const expandida = busca ? true : camadasExpandidas.has(l.id);
    if (!expandida) return;

    const lista = busca ? busca.feicoesPorCamada.get(l.id) || [] : featsByLayer.get(l.id) || [];
    const maxFeats = limitesCustomizados?.get(l.id) ?? limitePorCamada;
    const lf = lista.slice(0, maxFeats);
    const subVisiveis = busca ? nodo.subcamadas.filter((s) => busca.camadasVisiveis.has(s.camada.id)) : nodo.subcamadas;
    const filhos = mesclarFilhosOrdenados(subVisiveis, lf, ordemFilhosPorPai?.get(l.id));
    for (const item of filhos) {
      if (item.tipo === 'layer') {
        visitarNodo(item.nodo);
      } else {
        ids.push(item.feicao.id);
      }
    }
  }

  for (const raiz of hierarquia) {
    visitarNodo(raiz);
  }

  return ids;
}

/**
 * IDs de camadas efetivamente exibidas na árvore, na ordem da tela:
 * respeita hierarquia, camadas pai expandidas e filtro de busca.
 */
export function obterIdsVisiveisCamadas(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  camadasExpandidas: Set<string>,
  termoBusca = '',
  ordemFilhosPorPai?: ReadonlyMap<string, readonly string[]>
): string[] {
  if (!Array.isArray(camadas) || camadas.length === 0) return [];
  const busca = filtrarCamadasPorBusca(camadas, feicoes, termoBusca);
  const hierarquia = construirHierarquiaCamadas(camadas);
  const ids: string[] = [];

  function visitarNodo(nodo: CamadaNodoHierarquico): void {
    const l = nodo.camada;
    if (busca && !busca.camadasVisiveis.has(l.id)) return;
    ids.push(l.id);

    const expandida = busca ? true : camadasExpandidas.has(l.id);
    if (!expandida) return;

    const subVisiveis = busca ? nodo.subcamadas.filter((s) => busca.camadasVisiveis.has(s.camada.id)) : nodo.subcamadas;
    const filhos = mesclarFilhosOrdenados(subVisiveis, [], ordemFilhosPorPai?.get(l.id));
    for (const item of filhos) {
      if (item.tipo === 'layer') {
        visitarNodo(item.nodo);
      }
    }
  }

  for (const raiz of hierarquia) {
    visitarNodo(raiz);
  }
  return ids;
}

/**
 * Calcula a nova seleção após clique (simples, Ctrl/Cmd acumulado ou Shift em intervalo).
 * Retorna null se o item clicado não estiver visível.
 */
export function calcularSelecaoItem(
  idsVisiveis: string[],
  selecionadosAtuais: Set<string>,
  ultimoClicadoId: string | null,
  itemId: string,
  acumular: boolean,
  intervalo: boolean
): ResultadoSelecao | null {
  if (!idsVisiveis.includes(itemId)) return null;

  const selecionados = new Set(selecionadosAtuais);
  let ultimo = ultimoClicadoId;

  if (intervalo && ultimoClicadoId && idsVisiveis.includes(ultimoClicadoId)) {
    const idxA = idsVisiveis.indexOf(ultimoClicadoId);
    const idxB = idsVisiveis.indexOf(itemId);
    const start = Math.min(idxA, idxB);
    const end = Math.max(idxA, idxB);

    if (!acumular) selecionados.clear();
    for (let i = start; i <= end; i++) {
      selecionados.add(idsVisiveis[i]);
    }
  } else if (acumular) {
    if (selecionados.has(itemId)) {
      selecionados.delete(itemId);
    } else {
      selecionados.add(itemId);
    }
    ultimo = itemId;
  } else {
    selecionados.clear();
    selecionados.add(itemId);
    ultimo = itemId;
  }

  return { selecionados, ultimoClicadoId: ultimo };
}

/**
 * Calcula a nova seleção de feição após clique (simples, Ctrl/Cmd acumulado ou Shift em intervalo).
 * Retorna null se a feição clicada não estiver visível.
 */
export function calcularSelecaoFeicao(
  idsVisiveis: string[],
  selecionadosAtuais: Set<string>,
  ultimoClicadoId: string | null,
  feicaoId: string,
  acumular: boolean,
  intervalo: boolean
): ResultadoSelecao | null {
  return calcularSelecaoItem(idsVisiveis, selecionadosAtuais, ultimoClicadoId, feicaoId, acumular, intervalo);
}

/**
 * Calcula a nova seleção de camada após clique (simples, Ctrl/Cmd acumulado ou Shift em intervalo).
 * Retorna null se a camada clicada não estiver visível.
 */
export function calcularSelecaoCamada(
  idsVisiveis: string[],
  selecionadosAtuais: Set<string>,
  ultimoClicadoId: string | null,
  camadaId: string,
  acumular: boolean,
  intervalo: boolean
): ResultadoSelecao | null {
  return calcularSelecaoItem(idsVisiveis, selecionadosAtuais, ultimoClicadoId, camadaId, acumular, intervalo);
}

/**
 * Remove da seleção IDs que não existem mais na lista informada.
 */
export function removerSelecoesInvalidas(selecionados: Set<string>, itens: ReadonlyArray<{ id: string }>): void {
  if (selecionados.size === 0) return;
  const validos = new Set(itens.map((item) => item.id));
  for (const id of selecionados) {
    if (!validos.has(id)) selecionados.delete(id);
  }
}
