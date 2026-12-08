/* ====================================================
   UI Camadas - Gerenciador de Persistência / Lembrança
   Salva e restaura expansão, visibilidade, travas,
   cores, opacidade e estado de colapso do painel
   ==================================================== */

import { CamadaItem } from './tipos';
import { ehDescendente } from './camadas-drop-ops';

export interface CamadaPropsPersistidas {
  name?: string;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
  strokeWidth?: number;
  dashArray?: string;
  color?: string;
  parentId?: string | null;
}

export interface CamadaOverridePersistido extends CamadaPropsPersistidas {
  /**
   * Valores fornecidos pela aplicação (via definirCamadas/adicionarCamada) quando o override foi salvo.
   * Se a aplicação passar um valor diferente depois, ela vence a customização do usuário.
   */
  origem?: CamadaPropsPersistidas;
}

export interface EstadoPersistidoCamadas {
  versao: number;
  expandedLayerIds: string[];
  collapsedLayerIds: string[];
  camadaAtivaId?: string | null;
  painelColapsado?: boolean;
  ordemCamadasIds?: string[];
  /** Ordem em que a aplicação enviou as camadas quando `ordemCamadasIds` foi salva. */
  ordemOrigemIds?: string[];
  /** Ordem mista (subcamadas + feições) por camada pai. */
  ordemFilhosPorPai?: Record<string, string[]>;
  mapaBaseAtivo?: string;
  densidade?: 'compacto' | 'normal';
  altura?: number | null;
  camadasOverrides?: Record<string, CamadaOverridePersistido>;
  ultimaAtualizacao?: number;
}

const PREFIXO_STORAGE = 'ui_camadas_estado_';

/**
 * Retorna a chave do localStorage para uma determinada instância
 */
export function gerarChaveStorage(chaveProp?: string | null, elementId?: string | null): string {
  const identificador = (chaveProp || elementId || 'default').trim();
  return `${PREFIXO_STORAGE}${identificador}`;
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function ehChaveSegura(chave: string): boolean {
  return chave !== '__proto__' && chave !== 'constructor' && chave !== 'prototype';
}

function listaDeIds(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string') : [];
}

/** Mantém só as propriedades com o tipo esperado; opacidade fora de [0, 1] é descartada. */
function normalizarProps(v: unknown): CamadaPropsPersistidas | undefined {
  if (!ehObjeto(v)) return undefined;
  const props: CamadaPropsPersistidas = {};
  if (typeof v.name === 'string') props.name = v.name;
  if (typeof v.visible === 'boolean') props.visible = v.visible;
  if (typeof v.locked === 'boolean') props.locked = v.locked;
  if (typeof v.opacity === 'number' && Number.isFinite(v.opacity) && v.opacity >= 0 && v.opacity <= 1) {
    props.opacity = v.opacity;
  }
  if (typeof v.strokeWidth === 'number' && Number.isFinite(v.strokeWidth) && v.strokeWidth > 0 && v.strokeWidth <= 20) {
    props.strokeWidth = v.strokeWidth;
  }
  if (typeof v.dashArray === 'string') props.dashArray = v.dashArray;
  if (typeof v.color === 'string') props.color = v.color;
  if (typeof v.parentId === 'string' || v.parentId === null) props.parentId = v.parentId;
  return props;
}

/**
 * Valida o que veio do storage (editado à mão, de outra versão ou corrompido): campos com tipo errado
 * caem para o padrão em vez de derrubar o painel. Algo que nem é objeto vira `null`.
 */
export function normalizarEstadoPersistido(bruto: unknown): EstadoPersistidoCamadas | null {
  if (!ehObjeto(bruto)) return null;
  const overrides: Record<string, CamadaOverridePersistido> = {};
  if (ehObjeto(bruto.camadasOverrides)) {
    for (const [id, ov] of Object.entries(bruto.camadasOverrides)) {
      if (!ehChaveSegura(id)) continue;
      const props = normalizarProps(ov);
      if (!props) continue;
      const origem = normalizarProps((ov as Record<string, unknown>).origem);
      overrides[id] = origem ? { ...props, origem } : props;
    }
  }
  const altura = bruto.altura;
  return {
    versao: typeof bruto.versao === 'number' ? bruto.versao : 1,
    expandedLayerIds: listaDeIds(bruto.expandedLayerIds),
    collapsedLayerIds: listaDeIds(bruto.collapsedLayerIds),
    camadaAtivaId: typeof bruto.camadaAtivaId === 'string' ? bruto.camadaAtivaId : null,
    painelColapsado: typeof bruto.painelColapsado === 'boolean' ? bruto.painelColapsado : undefined,
    ordemCamadasIds: listaDeIds(bruto.ordemCamadasIds),
    ordemOrigemIds: Array.isArray(bruto.ordemOrigemIds) ? listaDeIds(bruto.ordemOrigemIds) : undefined,
    ordemFilhosPorPai: (() => {
      if (!ehObjeto(bruto.ordemFilhosPorPai)) return undefined;
      const mapa: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(bruto.ordemFilhosPorPai)) {
        if (!ehChaveSegura(k)) continue;
        const ids = listaDeIds(v);
        if (ids.length > 0) mapa[k] = ids;
      }
      return Object.keys(mapa).length > 0 ? mapa : undefined;
    })(),
    mapaBaseAtivo: typeof bruto.mapaBaseAtivo === 'string' ? bruto.mapaBaseAtivo : undefined,
    densidade: bruto.densidade === 'compacto' || bruto.densidade === 'normal' ? bruto.densidade : undefined,
    altura: typeof altura === 'number' && Number.isFinite(altura) && altura > 0 ? altura : null,
    camadasOverrides: overrides,
    ultimaAtualizacao: typeof bruto.ultimaAtualizacao === 'number' ? bruto.ultimaAtualizacao : undefined
  };
}

/**
 * Lê o estado persistido do localStorage com tolerância a falhas (SSR, restrições de sandbox, conteúdo corrompido)
 */
export function carregarEstadoPersistido(storageKey: string): EstadoPersistidoCamadas | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    return normalizarEstadoPersistido(JSON.parse(raw));
  } catch (err) {
    console.warn(`[UI-Camadas] Não foi possível carregar o estado persistido (${storageKey}):`, err);
  }
  return null;
}

/**
 * Salva o estado atualizado no localStorage de forma segura
 */
export function salvarEstadoPersistido(storageKey: string, estado: EstadoPersistidoCamadas): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(estado));
  } catch (err) {
    console.warn(`[UI-Camadas] Não foi possível salvar o estado persistido (${storageKey}):`, err);
  }
}

/**
 * Remove o estado persistido no localStorage
 */
export function limparEstadoPersistido(storageKey: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Silencioso em caso de restrição de storage
  }
}

/**
 * Mescla o estado das camadas carregadas com os overrides persistidos pelo usuário
 */
export function snapshotCamada(camada: CamadaItem): CamadaPropsPersistidas {
  return {
    name: camada.name,
    visible: camada.visible !== false,
    locked: !!camada.locked,
    opacity: typeof camada.opacity === 'number' ? camada.opacity : 1,
    strokeWidth: typeof camada.strokeWidth === 'number' && Number.isFinite(camada.strokeWidth) ? camada.strokeWidth : 2,
    dashArray: typeof camada.dashArray === 'string' ? camada.dashArray : '',
    color: camada.color || '#00E08A',
    parentId: camada.parentId !== undefined ? camada.parentId : null
  };
}

export function reidratarCamadasComOverrides(
  camadas: CamadaItem[],
  estadoPersistido: EstadoPersistidoCamadas | null,
  expandedLayersSet: Set<string>,
  origensCamadas?: Map<string, CamadaPropsPersistidas>
): void {
  if (!Array.isArray(camadas)) return;

  const overrides = estadoPersistido?.camadasOverrides || {};
  const persistExpanded = new Set(estadoPersistido?.expandedLayerIds || []);
  const persistCollapsed = new Set(estadoPersistido?.collapsedLayerIds || []);
  const temHistorico = persistExpanded.size > 0 || persistCollapsed.size > 0;

  for (let i = 0; i < camadas.length; i++) {
    const camada = camadas[i];
    const ov = overrides[camada.id];

    // Registra o que a aplicação enviou, antes de qualquer override
    origensCamadas?.set(camada.id, snapshotCamada(camada));

    // Restaura propriedades salvas, exceto as que a aplicação alterou desde o último salvamento
    if (ov) {
      const origem = ov.origem;
      const aplicacaoAlterou = (prop: keyof CamadaPropsPersistidas): boolean => {
        const atual = origensCamadas?.get(camada.id)?.[prop];
        return origem !== undefined && origem[prop] !== atual;
      };
      if (typeof ov.name === 'string' && ov.name.trim() && !aplicacaoAlterou('name')) camada.name = ov.name;
      if (typeof ov.visible === 'boolean' && !aplicacaoAlterou('visible')) camada.visible = ov.visible;
      if (typeof ov.locked === 'boolean' && !aplicacaoAlterou('locked')) camada.locked = ov.locked;
      if (typeof ov.opacity === 'number' && !aplicacaoAlterou('opacity')) camada.opacity = ov.opacity;
      if (typeof ov.strokeWidth === 'number' && !aplicacaoAlterou('strokeWidth')) camada.strokeWidth = ov.strokeWidth;
      if (typeof ov.dashArray === 'string' && !aplicacaoAlterou('dashArray')) camada.dashArray = ov.dashArray;
      if (typeof ov.color === 'string' && !aplicacaoAlterou('color')) camada.color = ov.color;
      if (ov.parentId !== undefined && !aplicacaoAlterou('parentId')) camada.parentId = ov.parentId;
    }

    // Restaura estado de expansão:
    if (temHistorico) {
      if (persistExpanded.has(camada.id)) {
        expandedLayersSet.add(camada.id);
      } else if (persistCollapsed.has(camada.id)) {
        expandedLayersSet.delete(camada.id);
      } else {
        // Camada nova não registrada antes: expande por padrão
        expandedLayersSet.add(camada.id);
      }
    } else {
      // Primeira execução sem histórico: expande
      expandedLayersSet.add(camada.id);
    }
  }

  // Saneia eventuais ciclos em parentId que possam ter surgido após mesclar overrides
  for (let i = 0; i < camadas.length; i++) {
    const c = camadas[i];
    if (c.parentId && (c.parentId === c.id || ehDescendente(camadas, c.parentId, c.id))) {
      c.parentId = origensCamadas?.get(c.id)?.parentId ?? null;
    }
  }

  // Restaura a ordem das camadas persistida pelo usuário (arraste/drag-and-drop),
  // a menos que a aplicação tenha mudado a própria ordem desde então: aí a ordem dela vence
  const idsAtuais = new Set(camadas.map((c) => c.id));
  const origemSalva = estadoPersistido?.ordemOrigemIds;
  const aplicacaoReordenou = Array.isArray(origemSalva) && (() => {
    const salvas = new Set(origemSalva);
    const comuns = (ids: string[]): string => ids.filter((id) => idsAtuais.has(id) && salvas.has(id)).join('|');
    return comuns(origemSalva) !== comuns(camadas.map((c) => c.id));
  })();
  if (!aplicacaoReordenou && Array.isArray(estadoPersistido?.ordemCamadasIds) && estadoPersistido!.ordemCamadasIds.length > 0) {
    const ordemMap = new Map<string, number>();
    estadoPersistido!.ordemCamadasIds.forEach((id, idx) => ordemMap.set(id, idx));
    camadas.sort((a, b) => {
      const posA = ordemMap.has(a.id) ? ordemMap.get(a.id)! : Infinity;
      const posB = ordemMap.has(b.id) ? ordemMap.get(b.id)! : Infinity;
      return posA - posB;
    });
  }
}

export interface EntradaMontagemEstado {
  estadoAnterior: EstadoPersistidoCamadas | null;
  origensCamadas?: Map<string, CamadaPropsPersistidas>;
  camadas: CamadaItem[];
  expandedLayers: Set<string>;
  camadaAtivaId: string | null;
  painelColapsado: boolean;
  mapaBaseAtivo: string;
  densidade: 'compacto' | 'normal';
  altura: number | null;
  /** Camadas excluídas pelo usuário: seus overrides deixam de ser guardados. */
  camadasRemovidas?: Iterable<string>;
  ordemFilhosPorPai?: ReadonlyMap<string, readonly string[]>;
}

/**
 * Monta o estado a persistir. Se ainda não há camadas na instância,
 * preserva listas e overrides do estado anterior.
 */
export function montarEstadoPersistido(entrada: EntradaMontagemEstado): EstadoPersistidoCamadas {
  const { estadoAnterior, camadas, expandedLayers } = entrada;

  let expandedList: string[] = estadoAnterior?.expandedLayerIds || [];
  let collapsedList: string[] = estadoAnterior?.collapsedLayerIds || [];
  let ordemList: string[] = estadoAnterior?.ordemCamadasIds || [];
  let ordemOrigemList: string[] | undefined = estadoAnterior?.ordemOrigemIds;
  const overrides: Record<string, CamadaOverridePersistido> = {
    ...(estadoAnterior?.camadasOverrides || {})
  };

  if (camadas.length > 0) {
    expandedList = [];
    collapsedList = [];
    ordemList = camadas.map((l) => l.id);
    ordemOrigemList = entrada.origensCamadas ? [...entrada.origensCamadas.keys()] : ordemList;

    camadas.forEach((l) => {
      if (expandedLayers.has(l.id)) {
        expandedList.push(l.id);
      } else {
        collapsedList.push(l.id);
      }

      overrides[l.id] = {
        name: l.name,
        visible: l.visible !== false,
        locked: !!l.locked,
        opacity: typeof l.opacity === 'number' ? l.opacity : 1,
        strokeWidth: typeof l.strokeWidth === 'number' && Number.isFinite(l.strokeWidth) ? l.strokeWidth : 2,
        dashArray: typeof l.dashArray === 'string' ? l.dashArray : '',
        color: l.color || '#00E08A',
        parentId: l.parentId !== undefined ? l.parentId : null,
        origem: entrada.origensCamadas?.get(l.id) ?? overrides[l.id]?.origem
      };
    });
  }

  for (const id of entrada.camadasRemovidas ?? []) delete overrides[id];

  let ordemFilhosPorPai: Record<string, string[]> | undefined;
  if (entrada.ordemFilhosPorPai && entrada.ordemFilhosPorPai.size > 0) {
    ordemFilhosPorPai = {};
    entrada.ordemFilhosPorPai.forEach((lista, paiId) => {
      if (lista.length > 0) ordemFilhosPorPai![paiId] = [...lista];
    });
    if (Object.keys(ordemFilhosPorPai).length === 0) ordemFilhosPorPai = undefined;
  } else if (!camadas.length && estadoAnterior?.ordemFilhosPorPai) {
    ordemFilhosPorPai = estadoAnterior.ordemFilhosPorPai;
  }

  return {
    versao: 1,
    expandedLayerIds: expandedList,
    collapsedLayerIds: collapsedList,
    camadaAtivaId: entrada.camadaAtivaId,
    painelColapsado: entrada.painelColapsado,
    ordemCamadasIds: ordemList,
    ordemOrigemIds: ordemOrigemList,
    ordemFilhosPorPai,
    mapaBaseAtivo: entrada.mapaBaseAtivo,
    densidade: entrada.densidade,
    altura: entrada.altura,
    camadasOverrides: overrides,
    ultimaAtualizacao: Date.now()
  };
}
