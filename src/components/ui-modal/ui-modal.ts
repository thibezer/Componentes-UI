import estilosBase from './ui-modal.css?inline';
import estilosAjuste from './modal-ajuste.css?inline';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { ListenerBag } from '../../core/listener-bag';
import { gerarIdUnico } from '../../core/acessibilidade';
import { montarShadowModal } from './modal-template';
import { empilharModal, desempilharModal, ehModalDoTopo } from './modal-pilha';
import { contemFoco, elementoAtivoProfundo, focarConteudoInicial, prenderTab } from './modal-foco';
import { iniciarArrasto, resetarPosicao } from './modal-arrastar';
import { ControleAjuste, lerAjuste } from './modal-ajuste';
import type { AjusteModal } from './tipos';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

const estilos = `${estilosBase}\n${estilosAjuste}`;

/**
 * Janela de diálogo sobreposta (`<ui-modal>`) com pilha de modais, armadilha de foco,
 * bloqueio coordenado de rolagem, `inert` no fundo e modo janela flutuante (`nao-modal`).
 *
 * @tag ui-modal
 * @alias ui-dialog
 *
 * @attr {boolean} aberto - Controla se o modal está visível (sinônimo: `open`).
 * @attr {string} titulo - Título exibido no cabeçalho e associado via `aria-labelledby` (sinônimo: `title`).
 * @attr {string} aria-label - Rótulo acessível direto para o diálogo (sinônimo: `rotulo`).
 * @attr {string} aria-labelledby - ID externo para rotular o diálogo.
 * @attr {boolean} bottom-sheet - Exibe o modal ancorado na base da tela como folha inferior.
 * @attr {boolean} bloquear-fechamento - Impede fechamento por clique no fundo, botão fechar ou tecla `Escape`.
 * @attr {boolean} nao-modal - Modo janela flutuante arrastável, sem fundo escuro, sem `inert` e sem trava de rolagem.
 * @attr {'topo'|'fixo'|'animado'|'crescer'} ajuste - Opcional. Como o painel reage a conteúdo que muda de tamanho (ex.: abas),
 * sempre com o topo ancorado: `topo` (cresce só para baixo), `fixo` (altura `--ui-modal-altura`, o corpo rola),
 * `animado` (desliza a altura) ou `crescer` (nunca encolhe enquanto aberto). Sem o atributo, o modal segue centralizado.
 * Para já abrir no tamanho da maior aba, use `<ui-paineis>` no conteúdo junto com `ajuste="topo"`.
 *
 * @prop {string|null} ajuste - Modo de ajuste de altura (`null` = padrão).
 * @prop {boolean} aberto - Estado aberto/fechado do modal.
 * @prop {string} titulo - Título exibido no cabeçalho.
 * @prop {boolean} bloquearFechamento - Bloqueia o fechamento interativo do modal.
 * @prop {boolean} bottomSheet - Alterna o modo folha inferior.
 * @prop {boolean} naoModal - Alterna o modo janela flutuante não-modal.
 *
 * @fires ui-abrir - Disparado quando o modal é aberto (`bubbles: true, composed: true`).
 * @fires ui-fechar - Disparado quando o modal é fechado (`bubbles: true, composed: true`).
 *
 * @slot - Conteúdo principal do corpo do modal.
 * @slot rodape - Ações e conteúdo do rodapé (sinônimo: `footer`).
 *
 * @csspart fundo - Camada de backdrop escurecido atrás do diálogo.
 * @csspart painel - Contêiner principal do diálogo.
 * @csspart alca - Alça visual exibida no topo quando em modo `bottom-sheet`.
 * @csspart cabecalho - Cabeçalho com título e botão de fechar.
 * @csspart titulo - Elemento de título `<h3>`.
 * @csspart fechar - Botão de fechar `✕`.
 * @csspart corpo - Área rolável do conteúdo principal.
 * @csspart rodape - Área de rodapé para ações.
 *
 * @cssprop --ui-modal-fundo - Cor/fundo do painel do modal.
 * @cssprop --ui-modal-rodape-fundo - Fundo da área de rodapé.
 * @cssprop --ui-modal-backdrop-fundo - Cor de fundo do backdrop escurecido.
 * @cssprop --ui-modal-largura-max - Largura máxima do painel (padrão `560px`).
 * @cssprop --ui-modal-altura-max - Altura máxima do painel (padrão `85vh`).
 * @cssprop --ui-modal-topo - Distância do topo quando há `ajuste` (padrão `8vh`).
 * @cssprop --ui-modal-altura - Altura do painel com `ajuste="fixo"` (padrão `440px`).
 * @cssprop --ui-z-modal - Índice z do diálogo (padrão `1000`).
 */
export class UIModal extends SafeHTMLElement {
  static get observedAttributes() {
    return [
      'aberto',
      'open',
      'titulo',
      'title',
      'aria-label',
      'aria-labelledby',
      'rotulo',
      'bottom-sheet',
      'bloquear-fechamento',
      'nao-modal',
      'ajuste',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private backdropElement: HTMLDivElement;
  private dialogElement: HTMLDivElement;
  private tituloElement: HTMLHeadingElement;
  private closeElement: HTMLButtonElement;
  private headerElement: HTMLElement;
  private footerElement: HTMLElement | null;
  private footerSlots: HTMLSlotElement[];
  private cancelarArrasto: (() => void) | null = null;
  private ouvintes = new ListenerBag();
  private controleAjuste: ControleAjuste;
  private _elementoGatilho: HTMLElement | null = null;
  private _tituloId: string;
  private _timerFoco: ReturnType<typeof setTimeout> | null = null;
  /** Estado já aplicado (pilha, inert, scroll, eventos); difere de `aberto` durante uma transição. */
  private _estaAberto = false;

  constructor() {
    super();
    this._tituloId = gerarIdUnico('ui-modal-title');
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowModal(shadow, estilos);

    this.backdropElement = shadow.querySelector('.ui-modal__backdrop')!;
    this.dialogElement = shadow.querySelector('.ui-modal__dialog')!;
    this.tituloElement = shadow.querySelector('.ui-modal__titulo')!;
    this.closeElement = shadow.querySelector('.ui-modal__close')!;
    this.headerElement = shadow.querySelector('.ui-modal__header')!;
    this.footerElement = shadow.querySelector('.ui-modal__footer');
    this.footerSlots = Array.from(shadow.querySelectorAll('slot[name="rodape"], slot[name="footer"]'));

    this.controleAjuste = new ControleAjuste(this.dialogElement);

    this.tituloElement.id = this._tituloId;
    this.dialogElement.setAttribute('aria-labelledby', this._tituloId);
  }

  connectedCallback() {
    this.ouvintes.cleanup();
    this.ouvintes.add(this.backdropElement, 'click', this.handleBackdropClick);
    this.ouvintes.add(this.closeElement, 'click', this.handleCloseClick);
    this.ouvintes.add(window, 'keydown', this.handleKeyDown);
    this.ouvintes.add(this.headerElement, 'pointerdown', this.handleHeaderPointerDown);
    this.footerSlots.forEach((slot) => {
      this.ouvintes.add(slot, 'slotchange', this.handleSlotChange);
    });

    this.syncState();
  }

  disconnectedCallback() {
    this.ouvintes.cleanup();
    this.limparTimerFoco();
    this.controleAjuste.parar();
    this.cancelarArrasto?.();
    this.cancelarArrasto = null;

    if (this._estaAberto) {
      this._estaAberto = false;
      desempilharModal(this);
    }
  }

  attributeChangedCallback(_name: string, oldVal: string | null, value: string | null) {
    if (oldVal === value) return;
    this.syncState();
  }

  private limparTimerFoco() {
    if (this._timerFoco !== null) {
      clearTimeout(this._timerFoco);
      this._timerFoco = null;
    }
  }

  private handleSlotChange = () => {
    this.syncState();
  };

  get aberto(): boolean {
    return this.hasAttribute('aberto') || this.hasAttribute('open');
  }

  set aberto(val: boolean) {
    if (val) {
      this.setAttribute('aberto', '');
    } else {
      this.removeAttribute('aberto');
      this.removeAttribute('open');
    }
  }

  get titulo(): string {
    return this.getAttribute('titulo') || this.getAttribute('title') || '';
  }

  set titulo(val: string) {
    if (val) {
      this.setAttribute('titulo', val);
    } else {
      this.removeAttribute('titulo');
      this.removeAttribute('title');
    }
  }

  get bloquearFechamento(): boolean {
    return this.hasAttribute('bloquear-fechamento');
  }

  set bloquearFechamento(val: boolean) {
    this.toggleAttribute('bloquear-fechamento', Boolean(val));
  }

  get bottomSheet(): boolean {
    return this.hasAttribute('bottom-sheet');
  }

  set bottomSheet(val: boolean) {
    this.toggleAttribute('bottom-sheet', Boolean(val));
  }

  get ajuste(): AjusteModal | null {
    return lerAjuste(this.getAttribute('ajuste'));
  }

  set ajuste(val: AjusteModal | null) {
    if (val) this.setAttribute('ajuste', val);
    else this.removeAttribute('ajuste');
  }

  public abrir() {
    this.aberto = true;
  }

  /**
   * `nao-modal`: janela flutuante que convive com a página (sem fundo, sem `inert`, sem trava de foco
   * nem bloqueio de rolagem), arrastável pelo cabeçalho. Esc fecha só com o foco dentro dela.
   */
  get naoModal(): boolean {
    return this.hasAttribute('nao-modal');
  }

  set naoModal(val: boolean) {
    this.toggleAttribute('nao-modal', Boolean(val));
  }

  /** Fecha o modal, exceto com `bloquear-fechamento` (remova o atributo ou use `aberto = false` para forçar). */
  public fechar() {
    if (this.hasAttribute('bloquear-fechamento')) return;
    this.aberto = false;
  }

  /**
   * Abrir/fechar pelo método, pela propriedade ou pelo atributo (`aberto`/`open`, comum em
   * React/Vue) passa sempre por aqui: mesmos eventos, mesmo foco e mesma camada de inert.
   */
  private aoAbrir() {
    this._estaAberto = true;
    const ativo = elementoAtivoProfundo();
    this._elementoGatilho = ativo && ativo !== document.body && !this.contains(ativo) ? ativo : null;

    if (!this.naoModal) empilharModal(this);
    this.dispatchEvent(new CustomEvent('ui-abrir', { bubbles: true, composed: true }));

    // Aguarda o slot ser renderizado para localizar o conteúdo focável
    this.limparTimerFoco();
    this._timerFoco = setTimeout(() => {
      this._timerFoco = null;
      if (this._estaAberto) focarConteudoInicial(this.shadowRoot!, this.dialogElement);
    }, 0);
  }

  private aoFechar() {
    this._estaAberto = false;
    this.limparTimerFoco();
    desempilharModal(this);
    this.cancelarArrasto?.();
    this.cancelarArrasto = null;
    resetarPosicao(this.dialogElement);
    this.dispatchEvent(new CustomEvent('ui-fechar', { bubbles: true, composed: true }));

    // Devolve o foco ao gatilho, a menos que a aplicação já o tenha movido para outro lugar
    const gatilho = this._elementoGatilho;
    this._elementoGatilho = null;
    const ativo = document.activeElement;
    const focoPerdido = !ativo || ativo === document.body || ativo === this || this.contains(ativo);
    if (gatilho?.isConnected && focoPerdido) {
      gatilho.focus();
    }
  }

  private syncState() {
    const isAberto = this.aberto;
    const tituloText = this.titulo;

    // Acessibilidade semântica WAI-ARIA
    this.dialogElement.setAttribute('aria-hidden', String(!isAberto));
    this.dialogElement.setAttribute('aria-modal', String(!this.naoModal));
    aplicarDegradeNoElemento(this, this.dialogElement);

    this.tituloElement.textContent = tituloText;
    this.tituloElement.style.display = tituloText ? 'block' : 'none';

    const ariaLabel = this.getAttribute('aria-label') || this.getAttribute('rotulo');
    const ariaLabelledby = this.getAttribute('aria-labelledby');

    if (ariaLabel) {
      this.dialogElement.setAttribute('aria-label', ariaLabel);
      this.dialogElement.removeAttribute('aria-labelledby');
    } else if (ariaLabelledby) {
      this.dialogElement.setAttribute('aria-labelledby', ariaLabelledby);
      this.dialogElement.removeAttribute('aria-label');
    } else if (tituloText) {
      this.dialogElement.setAttribute('aria-labelledby', this._tituloId);
      this.dialogElement.removeAttribute('aria-label');
    } else {
      this.dialogElement.removeAttribute('aria-labelledby');
      this.dialogElement.setAttribute('aria-label', 'Diálogo modal');
    }

    // Ocultar rodapé se não houver elementos atribuídos
    if (this.footerElement) {
      const hasFooterContent = this.footerSlots.some((s) => {
        const nodes = s.assignedNodes({ flatten: true });
        return nodes.some((node) => node.nodeType === Node.ELEMENT_NODE || (node.textContent && node.textContent.trim() !== ''));
      }) || this.querySelector('[slot="rodape"], [slot="footer"]') !== null;

      this.footerElement.style.display = hasFooterContent ? 'flex' : 'none';
    }

    // Transição de estado (inert, bloqueio de rolagem, eventos e foco) só com o elemento no documento
    if (this.isConnected && isAberto !== this._estaAberto) {
      if (isAberto) this.aoAbrir();
      else this.aoFechar();
    }

    this.controleAjuste.aplicar(this.ajuste, this._estaAberto);
  }

  private handleBackdropClick = (e: MouseEvent) => {
    e.stopPropagation();
    this.fechar();
  };

  private handleCloseClick = (e: MouseEvent) => {
    e.stopPropagation();
    this.fechar();
  };

  private handleHeaderPointerDown = (e: PointerEvent) => {
    if (!this.naoModal || !this._estaAberto) return;
    this.cancelarArrasto?.();
    this.cancelarArrasto = iniciarArrasto(e, this.dialogElement, () => { this.cancelarArrasto = null; });
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this._estaAberto) return;

    if (this.naoModal) {
      if (e.key === 'Escape' && contemFoco(this, elementoAtivoProfundo())) {
        this.fechar();
        e.stopImmediatePropagation();
      }
      return;
    }

    // Apenas o modal aberto por último responde ao teclado
    if (!ehModalDoTopo(this)) return;

    if (e.key === 'Escape') {
      this.fechar();
      e.stopImmediatePropagation();
    } else if (e.key === 'Tab') {
      prenderTab(e, this, this.shadowRoot!);
    }
  };
}

export class UIDialog extends UIModal {}

definirCustomElement('ui-modal', UIModal);
definirCustomElement('ui-dialog', UIDialog);
