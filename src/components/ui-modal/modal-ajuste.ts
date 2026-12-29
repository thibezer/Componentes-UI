/**
 * Atributo `ajuste` do <ui-modal>: como o painel reage quando o conteúdo muda de tamanho.
 * Responsabilidade única: validar o modo e controlar o ciclo de vida do observador e da estratégia.
 * `topo` e `fixo` são só CSS (modal-ajuste.css); `animado` e `crescer` precisam observar o tamanho.
 */
import { criarAlturaAnimada } from './modal-ajuste-animado';
import { criarAlturaCrescente } from './modal-ajuste-crescer';

export const AJUSTES_MODAL = ['topo', 'fixo', 'animado', 'crescer'] as const;
export type AjusteModal = (typeof AJUSTES_MODAL)[number];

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

const ESTRATEGIAS: Partial<Record<AjusteModal, (painel: HTMLElement, pausa: PausaObservacao) => EstrategiaAltura>> = {
  animado: criarAlturaAnimada,
  crescer: criarAlturaCrescente,
};

export function lerAjuste(valor: string | null | undefined): AjusteModal | null {
  const normalizado = valor?.trim().toLowerCase();
  return AJUSTES_MODAL.find((modo) => modo === normalizado) ?? null;
}

export class ControleAjuste {
  private observador: ResizeObserver | null = null;
  private estrategia: EstrategiaAltura | null = null;
  private modoEmExecucao: AjusteModal | null = null;

  constructor(private readonly painel: HTMLElement) {}

  /** Idempotente: chamado a cada sincronização de estado do modal. */
  aplicar(modo: AjusteModal | null, aberto: boolean): void {
    if (modo) this.painel.setAttribute('data-ajuste', modo);
    else this.painel.removeAttribute('data-ajuste');

    const desejado = aberto ? modo : null;
    if (desejado === this.modoEmExecucao) return;

    this.parar();
    // As alturas do uso anterior só são limpas ao iniciar de novo, para o painel não encolher no fade de saída
    this.painel.style.removeProperty('min-height');
    this.modoEmExecucao = desejado;

    const criar = desejado ? ESTRATEGIAS[desejado] : undefined;
    if (!criar || typeof ResizeObserver === 'undefined') return;

    const observador = new ResizeObserver(() => this.estrategia?.aoRedimensionar());
    this.observador = observador;
    this.estrategia = criar(this.painel, {
      pausar: () => observador.disconnect(),
      retomar: () => observador.observe(this.painel),
    });
    observador.observe(this.painel);
  }

  parar(): void {
    this.observador?.disconnect();
    this.estrategia?.parar();
    this.observador = null;
    this.estrategia = null;
    this.modoEmExecucao = null;
  }
}
