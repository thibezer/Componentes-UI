export interface ItemLista {
  id: string;
  label: string;
  /** Rótulo do `<optgroup>` pai (ou null/ausente quando o item não está em grupo). */
  grupo?: string | null;
  /** Identifica o grupo (dois `<optgroup>` com o mesmo rótulo continuam grupos distintos). */
  grupoId?: number | null;
  /** Item não selecionável (`option[disabled]` ou `optgroup[disabled]`). */
  desabilitado?: boolean;
}
