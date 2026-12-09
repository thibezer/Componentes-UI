/* ====================================================
   UI Components Kit - Ponto de Entrada Principal (Entrypoint)
   ==================================================== */

// 1. Importação dos Design Tokens Globais
import './tokens/index.css';

// 2. Camada 1: Componentes Fundamentais
export * from './components/ui-botao';
export * from './components/ui-lista-flutuante';
export * from './components/ui-texto';
export * from './components/ui-campo-texto';
export * from './components/ui-area-texto';
export * from './components/ui-texto-editavel';
export * from './components/ui-icone';

// 3. Camada 2: Controles e Seleção de Dados
export * from './components/ui-checkbox';
export * from './components/ui-radio';
export * from './components/ui-switch';
export * from './components/ui-badge';
export * from './components/ui-avatar';
export * from './components/ui-segmented';
export * from './components/ui-calendario';
export * from './components/ui-linha';
export * from './components/ui-animar';

// 4. Camada 3: Contêineres, Overlays e Feedback
export * from './components/ui-card';
export * from './components/ui-modal';
export * from './components/ui-paineis';
export * from './components/ui-drawer';
export * from './components/ui-alerta';
export * from './components/ui-tooltip';
export * from './components/ui-tabela';
export * from './components/ui-stat';
export * from './components/ui-skeleton';
export * from './components/ui-tabela-propriedades';
export * from './components/ui-barra-ferramentas';
export * from './components/ui-cores';
export * from './components/ui-camadas';
export { UISeletorMapaBase, UIMapaBase } from './components/ui-seletor-mapa-base';
export type {
  PosicaoSeletorMapaBase,
  VarianteSeletorMapaBase,
  UISeletorMapaBaseOpcoes,
  DetalheEventoMapaBaseAlterado
} from './components/ui-seletor-mapa-base';

// 5. Núcleo Inteligente, Orquestração e Barramento de Eventos
export * from './core/ui-bus';
export * from './core/zero-js-triggers';
export * from './core/listener-bag';
export * from './core/leaflet-loader';
export * from './core/ssr-safe';
export * from './core/acessibilidade';
export * from './core/degrade';
export * from './core/form-campos';
export * from './core/form-rascunho';
export * from './core/form-preenchimento';
export * from './core/form-erros';
export * from './core/form-atalhos';

// 6. Carregamento Sob Demanda (Lazy) para Componentes Geoespaciais (Leaflet Opcional)
export const carregarModuloMapa = () => import('./mapa');
export const carregarModuloCanvas = () => import('./canvas');
/** Prancha de desenho em mm (sem Leaflet). */
export const carregarModuloPrancha = () => import('./prancha');
/** Editor visual de blocos paramétricos (sem Leaflet). */
export const carregarModuloEditorBloco = () => import('./editor-bloco');

// Tipos exportados para IntelliSense sem custo de runtime
export type { UIMapa } from './components/ui-mapa';
export type { UIMapaMarcador } from './components/ui-mapa/ui-mapa-marcador';
export type { UIMapaLinha } from './components/ui-mapa/ui-mapa-linha';
export type { UICanvasCAD } from './components/ui-canvas-cad';
export type { UICanvasPrancha } from './components/ui-canvas-prancha';
export type { UIEditorPrancha } from './components/ui-editor-prancha';
export type { UIEditorBloco } from './components/ui-editor-bloco';

// Auto-carregamento declarativo caso as tags existam no DOM (Ambiente CDN / HTML)
if (typeof document !== 'undefined') {
  const verificarTagsGeo = () => {
    if (document.querySelector('ui-mapa, ui-mapa-marcador, ui-mapa-linha') && !customElements.get('ui-mapa')) {
      import('./mapa');
    }
    if (document.querySelector('ui-canvas-cad') && !customElements.get('ui-canvas-cad')) {
      import('./canvas');
    }
    if (document.querySelector('ui-editor-bloco') && !customElements.get('ui-editor-bloco')) {
      import('./editor-bloco');
    }
    if (document.querySelector('ui-canvas-prancha, ui-editor-prancha') && !(customElements.get('ui-canvas-prancha') && customElements.get('ui-editor-prancha'))) {
      import('./prancha');
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', verificarTagsGeo, { once: true });
  } else {
    verificarTagsGeo();
  }
}

// Inicialização automática das ações declarativas Zero-JS
import { initZeroJSTriggers } from './core/zero-js-triggers';
if (typeof document !== 'undefined') {
  initZeroJSTriggers();
}

// Declaração de Tipagem Global para Document.querySelector e Frameworks
import type { UIBotao, UIBotaoPrimario } from './components/ui-botao';
import type { UIListaFlutuante, UISelect } from './components/ui-lista-flutuante';
import type { UITexto } from './components/ui-texto';
import type { UICampoTexto, UIInput } from './components/ui-campo-texto';
import type { UIAreaTexto, UITextarea } from './components/ui-area-texto';
import type { UIIcone } from './components/ui-icone';
import type { UICheckbox } from './components/ui-checkbox';
import type { UIRadio } from './components/ui-radio';
import type { UISwitch, UIToggle } from './components/ui-switch';
import type { UIBadge, UIChip, UITag } from './components/ui-badge';
import type { UIAvatar } from './components/ui-avatar';
import type { UISegmented, UISegmento } from './components/ui-segmented';
import type { UICalendario } from './components/ui-calendario';
import type { UILinha } from './components/ui-linha';
import type { UIAnimar } from './components/ui-animar';
import type { UICard } from './components/ui-card';
import type { UIModal, UIDialog } from './components/ui-modal';
import type { UIPaineis } from './components/ui-paineis';
import type { UIDrawer, UISheet, UIPainelLateral, UIGaveta } from './components/ui-drawer';
import type { UIAlerta, UIToast } from './components/ui-alerta';
import type { UITooltip, UIPopover } from './components/ui-tooltip';
import type { UITabela } from './components/ui-tabela';
import type { UIStat, UIKpi, UIMetrica } from './components/ui-stat';
import type { UIMapa } from './components/ui-mapa';
import type { UIMapaMarcador } from './components/ui-mapa/ui-mapa-marcador';
import type { UIMapaLinha } from './components/ui-mapa/ui-mapa-linha';
import type { UISkeleton, UIEsqueleto } from './components/ui-skeleton';
import type { UICanvasCAD } from './components/ui-canvas-cad';
import type { UICanvasPrancha } from './components/ui-canvas-prancha';
import type { UIEditorPrancha } from './components/ui-editor-prancha';
import type { UIEditorBloco } from './components/ui-editor-bloco';
import type { UITabelaPropriedades, UIPainelPropriedades, UIPropriedades } from './components/ui-tabela-propriedades';
import type { UIRibbon, UIPaletaFerramentas } from './components/ui-barra-ferramentas';
import type { UICamadas, UIPainelCamadas, UILayerPanel } from './components/ui-camadas';
import type { UISeletorMapaBase } from './components/ui-seletor-mapa-base';
import type { UIControleCores, UISeletorCor } from './components/ui-cores';

declare global {
  interface HTMLElementTagNameMap {
    'ui-botao': UIBotao;
    'ui-botao-primario': UIBotaoPrimario;
    'ui-lista-flutuante': UIListaFlutuante;
    'ui-select': UISelect;
    'ui-texto': UITexto;
    'ui-campo-texto': UICampoTexto;
    'ui-input': UIInput;
    'ui-area-texto': UIAreaTexto;
    'ui-textarea': UITextarea;
    'ui-icone': UIIcone;
    'ui-checkbox': UICheckbox;
    'ui-radio': UIRadio;
    'ui-switch': UISwitch;
    'ui-toggle': UIToggle;
    'ui-badge': UIBadge;
    'ui-chip': UIChip;
    'ui-tag': UITag;
    'ui-avatar': UIAvatar;
    'ui-segmented': UISegmented;
    'ui-segmento': UISegmento;
    'ui-calendario': UICalendario;
    'ui-linha': UILinha;
    'ui-animar': UIAnimar;
    'ui-card': UICard;
    'ui-modal': UIModal;
    'ui-paineis': UIPaineis;
    'ui-dialog': UIDialog;
    'ui-drawer': UIDrawer;
    'ui-sheet': UISheet;
    'ui-painel-lateral': UIPainelLateral;
    'ui-gaveta': UIGaveta;
    'ui-alerta': UIAlerta;
    'ui-toast': UIToast;
    'ui-tooltip': UITooltip;
    'ui-popover': UIPopover;
    'ui-tabela': UITabela;
    'ui-stat': UIStat;
    'ui-kpi': UIKpi;
    'ui-metrica': UIMetrica;
    'ui-mapa': UIMapa;
    'ui-mapa-marcador': UIMapaMarcador;
    'ui-mapa-linha': UIMapaLinha;
    'ui-skeleton': UISkeleton;
    'ui-esqueleto': UIEsqueleto;
    'ui-canvas-cad': UICanvasCAD;
    'ui-canvas-prancha': UICanvasPrancha;
    'ui-editor-prancha': UIEditorPrancha;
    'ui-editor-bloco': UIEditorBloco;
    'ui-tabela-propriedades': UITabelaPropriedades;
    'ui-painel-propriedades': UIPainelPropriedades;
    'ui-propriedades': UIPropriedades;
    'ui-ribbon': UIRibbon;
    'ui-paleta-ferramentas': UIPaletaFerramentas;
    'ui-camadas': UICamadas;
    'ui-painel-camadas': UIPainelCamadas;
    'ui-layer-panel': UILayerPanel;
    'ui-seletor-mapa-base': UISeletorMapaBase;
    'ui-mapa-base': UISeletorMapaBase;
    'ui-controle-cores': UIControleCores;
    'ui-seletor-cor': UISeletorCor;
  }
}


