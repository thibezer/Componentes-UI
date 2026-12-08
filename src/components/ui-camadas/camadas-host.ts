/* ====================================================
   UI Camadas - Contrato do Host
   Superfície mínima que os módulos de eventos e de
   sincronização de DOM precisam do componente <ui-camadas>
   ==================================================== */

import { UICamadasHost } from './camadas-drag-drop';

export interface CamadasHostCompleto extends UICamadasHost {
  expandedLayers: Set<string>;
  expandedFeatureLimits: Map<string, number>;
  selectedFeatureIds: Set<string>;
  lastClickedFeatureId: string | null;
  selectedLayerIds: Set<string>;
  lastClickedLayerId: string | null;
  activeSettingsLayerId: string | null;
  searchQuery: string;
  readonly titulo: string;
  readonly mostrarBusca: boolean;
  salvarLembrancaEstado(): void;
  agendarSalvarLembranca(): void;
  colapsar(emitirEvento?: boolean): void;
  readonly camadaAtivaId: string | null;
  readonly mapaBaseAtivo: string;
  definirCamadaAtiva(camadaId: string, emitirEvento?: boolean): void;
  selecionarMapaBase(id: string, emitirEvento?: boolean): void;
  alternarMapasBaseRecolhido(emitirEvento?: boolean): void;
  selecionarFeicao(
    feicaoId: string,
    acumular?: boolean,
    intervalo?: boolean,
    emitirEvento?: boolean
  ): void;
  selecionarFeicoes(ids: string[], emitirEvento?: boolean): void;
  limparSelecao(emitirEvento?: boolean): void;
  notificarMudancaSelecao(): void;
  selecionarCamada(
    camadaId: string,
    acumular?: boolean,
    intervalo?: boolean,
    emitirEvento?: boolean
  ): void;
  selecionarCamadas(ids: string[], emitirEvento?: boolean): void;
  limparSelecaoCamadas(emitirEvento?: boolean): void;
  notificarMudancaSelecaoCamadas(): void;
  sincronizarSelecaoCamadasDOM(): void;
  alternarVisibilidadeTodas(emitirEvento?: boolean): void;
  alternarExpansao(camadaId: string): void;
  incrementarLimiteFeicoes(camadaId: string): void;
  expandirTodas(): void;
  colapsarTodas(): void;
  removerCamada(camadaId: string): void;
  sincronizarSelecaoDOM(): void;
  /** Último plano da árvore (lista virtual): sem limite de linhas por camada quando `semLimite`. */
  planoVirtual?: { readonly semLimite: boolean } | null;
  /** Linha que recebeu o foco por último (`L:<camada>` / `F:<feição>`), mesmo fora da janela virtual. */
  chaveLinhaFocada?: string | null;
  /** Chaves das linhas navegáveis na ordem da tela, incluindo as que a lista virtual deixou fora do DOM. */
  ordemLinhasNavegaveis?(): string[] | null;
  /** A linha da chave, criada (rolando até ela) se estiver fora da janela virtual. */
  garantirLinhaRenderizada?(chave: string): HTMLElement | null;
  /** Cria/remove linhas de feição depois de expandir ou recolher uma camada no lugar. */
  atualizarArvoreVirtual?(reestruturar?: boolean): void;
}
