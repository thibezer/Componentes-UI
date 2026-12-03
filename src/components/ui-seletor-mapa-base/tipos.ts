/* ====================================================
   UI Seletor de Mapa Base - Tipos e Interfaces
   Componente flutuante e discreto para alternância de camadas base
   ==================================================== */

export interface MapaBaseItem {
  id: string;
  nome: string;
  descricao?: string;
  /** Imagem fixa da miniatura (http/https). Tem prioridade sobre `tileUrl`. */
  thumbnailUrl?: string;
  /**
   * Modelo XYZ do provedor (`{z}`, `{x}`, `{y}`, `{s}`). Sem `thumbnailUrl`, a miniatura é o tile real
   * que contém `centro-miniatura`.
   */
  tileUrl?: string;
  icone?: string;
}

/** `inline` e `auto`: o popover abre para baixo se couber, senão para cima (medido a cada abertura). */
export type PosicaoSeletorMapaBase =
  | 'auto'
  | 'bottom-left'
  | 'bottom-right'
  | 'top-left'
  | 'top-right'
  | 'inline';

export type VarianteSeletorMapaBase = 'pill' | 'compacto' | 'icone' | 'flutuante';

export interface UISeletorMapaBaseOpcoes {
  mapasBase?: MapaBaseItem[];
  mapaBaseAtivo?: string;
  posicao?: PosicaoSeletorMapaBase;
  variante?: VarianteSeletorMapaBase;
  aberto?: boolean;
  desabilitado?: boolean;
  rotulo?: string;
}

export interface DetalheEventoMapaBaseAlterado {
  mapaBaseId: string;
  item?: MapaBaseItem;
}
