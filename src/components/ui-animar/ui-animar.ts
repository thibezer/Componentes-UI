import estilos from './ui-animar.css?inline';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { animar, escalonar, cancelarAnimacao, type Animacao } from '../../core/animacao';
import { lerConfigAnimar } from './animar-opcoes';
import { observarVisibilidade } from './animar-visibilidade';

/**
 * Anima o conteúdo (ou, com `escalonar`, cada filho em cascata) com os presets do núcleo de animação.
 * Por padrão toca ao conectar; `gatilho="visivel"` toca ao entrar na tela; `gatilho="manual"` só por `reproduzir()`.
 * Respeita `prefers-reduced-motion` e `data-ui-movimento`.
 *
 * @element ui-animar
 *
 * @attr {string} preset - `fade` (padrão), `slide-cima|baixo|esquerda|direita`, `escala`, `tremer`, `pulsar`, `fade-sair`, `escala-sair`, `slide-cima-sair`, `colapsar`, `expandir` ou um preset registrado.
 * @attr {string} duracao - ms (`300`), token (`rapida|normal|lenta|enfase`) ou CSS (`0.3s`).
 * @attr {string} easing - Token (`padrao|entrada|saida|expressivo|elastico|linear`) ou valor CSS.
 * @attr {number} atraso - Atraso em ms.
 * @attr {string} distancia - px, token (`pequena|media|grande`) ou `12px`.
 * @attr {number} iteracoes - Repetições.
 * @attr {string} gatilho - `carga` (padrão), `visivel` ou `manual`.
 * @attr {boolean} sempre - Com `gatilho="visivel"`, repete a cada vez que entra na tela (padrão: uma vez).
 * @attr {boolean} escalonar - Anima os filhos em cascata em vez do bloco todo.
 * @attr {number} intervalo - ms entre filhos no `escalonar` (padrão: token `--ui-mov-intervalo-escalonado`).
 * @attr {boolean} manter - Mantém o estado final (padrão: só nos presets `-sair`, `colapsar`).
 * @attr {boolean} inline - Exibe como `inline-block`.
 *
 * @slot - Conteúdo a animar.
 *
 * @fires ui-animar-fim - Ao terminar. `detail: { preset: string, completa: boolean }` (`completa` é false se foi cancelada).
 */
export class UIAnimar extends SafeHTMLElement {
  private animacaoAtual: Animacao | null = null;
  private pararObservacao: (() => void) | null = null;
  private conectado = false;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = `<style>${estilos}</style><slot></slot>`;
  }

  connectedCallback() {
    this.conectado = true;
    this.armar();
  }

  disconnectedCallback() {
    this.conectado = false;
    this.pararObservacao?.();
    this.pararObservacao = null;
    this.cancelar();
  }

  /** Toca a animação agora. Resolve `true` se completou. Nunca rejeita. */
  reproduzir(): Promise<boolean> {
    try {
      this.cancelar();
      const cfg = lerConfigAnimar(this);
      const anim = cfg.escalonar
        ? escalonar(Array.from(this.children), cfg.preset, { ...cfg.opcoes, intervalo: cfg.intervalo })
        : animar(this, cfg.preset, cfg.opcoes);
      this.animacaoAtual = anim;
      this.setAttribute('data-animado', '');
      return anim.terminada.then((completa) => {
        if (this.animacaoAtual === anim) {
          this.animacaoAtual = null;
          this.dispatchEvent(new CustomEvent('ui-animar-fim', { bubbles: true, composed: true, detail: { preset: cfg.preset, completa } }));
        }
        return completa;
      });
    } catch {
      return Promise.resolve(false);
    }
  }

  /** Interrompe a animação em curso. */
  cancelar(): void {
    this.animacaoAtual?.cancelar();
    this.animacaoAtual = null;
    cancelarAnimacao(this);
  }

  /** Volta ao estado inicial (para o gatilho `visivel` tocar de novo). */
  reiniciar(): void {
    this.cancelar();
    this.removeAttribute('data-animado');
    if (this.conectado) this.armar();
  }

  private armar() {
    this.pararObservacao?.();
    this.pararObservacao = null;
    const { gatilho, sempre } = lerConfigAnimar(this);
    if (gatilho === 'manual') return;
    if (gatilho === 'carga') {
      queueMicrotask(() => { if (this.conectado) void this.reproduzir(); });
      return;
    }
    this.pararObservacao = observarVisibilidade(this, (visivel) => {
      if (!this.conectado) return;
      if (visivel) {
        void this.reproduzir();
        if (!sempre) { this.pararObservacao?.(); this.pararObservacao = null; }
      } else if (sempre) {
        this.cancelar();
        this.removeAttribute('data-animado');
      }
    });
  }
}

definirCustomElement('ui-animar', UIAnimar);
