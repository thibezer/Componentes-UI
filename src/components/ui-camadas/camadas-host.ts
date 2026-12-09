/* ====================================================
   UI Camadas - Contrato do Host
   Superfície mínima que os módulos de eventos e de
   sincronização de DOM precisam do componente <ui-camadas>
   ==================================================== */

import { UICamadasHost } from './camadas-drag-drop';
import type { ProjecaoBlocos } from './camadas-blocos';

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
  /** Tipos de bloco paramétrico registrados no app (só eles viram "linha de bloco"); vazio = sem agrupamento. */
  tiposBloco?: ReadonlySet<string>;
  /** `grupoId` dos blocos expandidos (mostram os membros sob a linha do bloco). */
  blocosExpandidos?: Set<string>;
  /** Projeção dos blocos usada no último render (o que está no DOM); `null` sem blocos. */
  projecaoBlocos?: ProjecaoBlocos | null;
  /** Calcula a projeção dos blocos com o estado atual (`null` quando não há o que agrupar). */
  projetarBlocosAgora?(): ProjecaoBlocos | null;
  /** Expande/recolhe a linha de um bloco. */
  alternarBloco?(grupoId: string, emitirEvento?: boolean): void;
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
