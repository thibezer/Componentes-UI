/* ====================================================
   UI Camadas - Operações de seleção de feições
   Responsabilidade única: aplicar seleção (clique, intervalo, lote, limpar) sobre o estado do painel e
   emitir `ui-feicoes-selecionadas` / `ui-feicao-selecionada`. O cálculo puro fica em camadas-selecao.ts.
   ==================================================== */

import type { CamadaItem, FeicaoItem } from './tipos';
import {
  obterIdsVisiveisFeicoes,
  obterIdsVisiveisCamadas,
  calcularSelecaoFeicao,
  calcularSelecaoCamada
} from './camadas-selecao';
import { propagarSelecaoDeBlocos, type ProjecaoBlocos } from './camadas-blocos';

/** Estado e ações do painel que a seleção usa. */
export interface HostSelecao {
  camadas: CamadaItem[];
  feicoes: FeicaoItem[];
  expandedLayers: Set<string>;
  expandedFeatureLimits?: ReadonlyMap<string, number>;
  ordemFilhosPorPai?: ReadonlyMap<string, readonly string[]>;
  /** Último plano da árvore: com a lista virtual ativa não há limite de linhas por camada. */
  planoVirtual?: { readonly semLimite: boolean } | null;
  /** Projeção dos blocos do último render: a lista de linhas visíveis e o papel de cada feição de bloco. */
  projecaoBlocos?: ProjecaoBlocos | null;
  selectedFeatureIds: Set<string>;
  lastClickedFeatureId: string | null;
  selectedLayerIds?: Set<string>;
  lastClickedLayerId?: string | null;
  camadaAtivaId?: string | null;
  searchQuery: string;
  sincronizarSelecaoDOM(): void;
  sincronizarSelecaoCamadasDOM?(): void;
  notificarMudancaSelecao(): void;
  notificarMudancaSelecaoCamadas?(): void;
  definirCamadaAtiva?(camadaId: string, emitirEvento?: boolean): void;
  dispararEvento(nome: string, detalhe: unknown): void;
}

/** Ids das feições com linha na árvore, na ordem da tela (Shift+clique, Ctrl+A). */
export function idsVisiveisNoHost(host: Omit<HostSelecao, 'sincronizarSelecaoDOM' | 'notificarMudancaSelecao' | 'dispararEvento' | 'selectedFeatureIds' | 'lastClickedFeatureId'>): string[] {
  // Lista virtual (só com camadas; a lista plana mantém o limite): todas as linhas existem
  const semLimite = host.camadas.length > 0 && host.planoVirtual?.semLimite === true;
  return obterIdsVisiveisFeicoes(
    host.camadas,
    host.projecaoBlocos?.feicoes ?? host.feicoes,
    host.expandedLayers,
    host.searchQuery,
    semLimite ? Infinity : undefined,
    semLimite ? undefined : host.expandedFeatureLimits,
    host.ordemFilhosPorPai
  );
}

export function selecionarFeicaoNoHost(
  host: HostSelecao,
  feicaoId: string,
  acumular: boolean,
  intervalo: boolean,
  emitirEvento: boolean
): void {
  const idsVisiveis = idsVisiveisNoHost(host);
  // Bloco: clicar no mestre ou num membro vale pelo bloco inteiro (o canvas também seleciona o grupo todo)
  const info = host.projecaoBlocos?.info ?? null;
  const deBloco = info?.get(feicaoId);
  if (deBloco && deBloco.mestreId !== feicaoId && idsVisiveis.includes(deBloco.mestreId)) feicaoId = deBloco.mestreId;
  // Feição existente mas fora da tela (camada recolhida, além do limite de linhas): a seleção
  // programática vale mesmo assim; o clique em intervalo continua ignorando o que ninguém vê
  const escondida = !intervalo && !idsVisiveis.includes(feicaoId) && host.feicoes.some((f) => f.id === feicaoId);
  const resultado = calcularSelecaoFeicao(
    escondida ? [...idsVisiveis, feicaoId] : idsVisiveis,
    host.selectedFeatureIds,
    host.lastClickedFeatureId,
    feicaoId,
    acumular,
    intervalo
  );
  if (!resultado) return;

  host.selectedFeatureIds = info ? propagarSelecaoDeBlocos(host.selectedFeatureIds, resultado.selecionados, info) : resultado.selecionados;
  host.lastClickedFeatureId = resultado.ultimoClicadoId;

  host.sincronizarSelecaoDOM();
  if (emitirEvento) host.notificarMudancaSelecao();
}

export function selecionarFeicoesNoHost(host: HostSelecao, ids: string[], emitirEvento: boolean): void {
  const novosIds = ids || [];
  const mesmoTamanho = novosIds.length === host.selectedFeatureIds.size;
  const iguais = mesmoTamanho && novosIds.every((id) => host.selectedFeatureIds.has(id));
  if (iguais) return;

  host.selectedFeatureIds.clear();
  novosIds.forEach((id) => host.selectedFeatureIds.add(id));
  // A âncora do Shift acompanha a seleção programática (última do lote), senão o intervalo parte de uma âncora velha
  host.lastClickedFeatureId = novosIds.length > 0 ? novosIds[novosIds.length - 1] : null;
  host.sincronizarSelecaoDOM();
  if (emitirEvento) host.notificarMudancaSelecao();
}

export function limparSelecaoNoHost(host: HostSelecao, emitirEvento: boolean): void {
  if (host.selectedFeatureIds.size === 0) return;
  host.selectedFeatureIds.clear();
  host.lastClickedFeatureId = null;
  host.sincronizarSelecaoDOM();
  if (emitirEvento) host.notificarMudancaSelecao();
}

export function emitirEventosSelecao(host: HostSelecao): void {
  const selecionadas = host.feicoes.filter((f) => host.selectedFeatureIds.has(f.id));
  host.dispararEvento('ui-feicoes-selecionadas', {
    feicoesIds: Array.from(host.selectedFeatureIds),
    feicoes: selecionadas
  });

  if (selecionadas.length === 1) {
    host.dispararEvento('ui-feicao-selecionada', { feicaoId: selecionadas[0].id, feicao: selecionadas[0] });
  } else if (selecionadas.length === 0) {
    host.dispararEvento('ui-feicao-selecionada', { feicaoId: null, feicao: null });
  }
}

export function idsVisiveisCamadasNoHost(
  host: Pick<HostSelecao, 'camadas' | 'feicoes' | 'expandedLayers' | 'searchQuery' | 'ordemFilhosPorPai'>
): string[] {
  return obterIdsVisiveisCamadas(
    host.camadas,
    host.feicoes,
    host.expandedLayers,
    host.searchQuery,
    host.ordemFilhosPorPai
  );
}

export function selecionarCamadaNoHost(
  host: HostSelecao,
  camadaId: string,
  acumular: boolean,
  intervalo: boolean,
  emitirEvento: boolean
): void {
  if (!host.selectedLayerIds) host.selectedLayerIds = new Set<string>();
  const idsVisiveis = idsVisiveisCamadasNoHost(host);
  const escondida = !intervalo && !idsVisiveis.includes(camadaId) && host.camadas.some((c) => c.id === camadaId);
  const ancora = host.lastClickedLayerId ?? host.camadaAtivaId ?? null;
  const resultado = calcularSelecaoCamada(
    escondida ? [...idsVisiveis, camadaId] : idsVisiveis,
    host.selectedLayerIds,
    ancora,
    camadaId,
    acumular,
    intervalo
  );
  if (!resultado) return;

  host.selectedLayerIds = resultado.selecionados;
  host.lastClickedLayerId = resultado.ultimoClicadoId;

  // Atualiza a camada ativa de desenho quando não estamos apenas removendo via Ctrl
  if (!acumular || host.selectedLayerIds.has(camadaId)) {
    host.definirCamadaAtiva?.(camadaId, emitirEvento);
  }

  host.sincronizarSelecaoCamadasDOM?.();
  if (emitirEvento) host.notificarMudancaSelecaoCamadas?.();
}

export function selecionarCamadasNoHost(host: HostSelecao, ids: string[], emitirEvento: boolean): void {
  if (!host.selectedLayerIds) host.selectedLayerIds = new Set<string>();
  const novosIds = ids || [];
  const mesmoTamanho = novosIds.length === host.selectedLayerIds.size;
  const iguais = mesmoTamanho && novosIds.every((id) => host.selectedLayerIds!.has(id));
  if (iguais) return;

  host.selectedLayerIds.clear();
  novosIds.forEach((id) => host.selectedLayerIds!.add(id));
  host.lastClickedLayerId = novosIds.length > 0 ? novosIds[novosIds.length - 1] : null;
  host.sincronizarSelecaoCamadasDOM?.();
  if (emitirEvento) host.notificarMudancaSelecaoCamadas?.();
}

export function limparSelecaoCamadasNoHost(host: HostSelecao, emitirEvento: boolean): void {
  if (!host.selectedLayerIds || host.selectedLayerIds.size === 0) return;
  host.selectedLayerIds.clear();
  host.lastClickedLayerId = null;
  host.sincronizarSelecaoCamadasDOM?.();
  if (emitirEvento) host.notificarMudancaSelecaoCamadas?.();
}

export function emitirEventosSelecaoCamadas(host: HostSelecao): void {
  const selIds = host.selectedLayerIds ?? new Set<string>();
  const selecionadas = host.camadas.filter((c) => selIds.has(c.id));
  host.dispararEvento('ui-camadas-selecionadas', {
    camadasIds: Array.from(selIds),
    camadas: selecionadas
  });
}
