/** Contratos do atributo `ajuste` do <ui-modal>. */

/** Como o painel reage quando o conteúdo muda de tamanho. */
export type AjusteModal = 'topo' | 'fixo' | 'animado' | 'crescer';

/** Contrato de uma estratégia de altura. */
export interface EstrategiaAltura {
  aoRedimensionar(): void;
  parar(): void;
}

/** Permite à estratégia suspender a observação enquanto ela mesma muda o tamanho do painel. */
export interface PausaObservacao {
  pausar(): void;
  retomar(): void;
}
