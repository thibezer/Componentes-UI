import estilos from './ui-segmented.css?inline';
import { ListenerBag } from '../../core/listener-bag';
import { SegmentedIndicadorController } from './segmented-indicador';
import { tratarTecladoSegmented } from './segmented-teclado';
import {
  montarShadowSegmented,
  criarBotaoOpcao,
  ATRIBUTOS_OBSERVADOS_SEGMENTED
} from './segmented-template';
import { definirCustomElement } from '../../core/ssr-safe';
import { FormAssociatedElement } from '../../core/form-associated-element';
import { alternarPart } from '../../core/parts';
import { aplicarDegradeNoElemento } from '../../core/degrade';
import { aplicarAlturaControle, normalizarTamanhoControle } from '../../core/altura-controle';

export interface UISegmentedOpcao {
  valor: string;
  rotulo: string;
  icone?: string;
  disabled?: boolean;
}

/**
 * Controle segmentado de seleção única (padrão `radiogroup`) associado a formulários.
 *
 * @tag ui-segmented
 * @alias ui-segmento
 *
 * @attr {string} valor - Valor atualmente selecionado (sinônimo: `value`)
 * @attr {string} name - Nome do campo ao participar de `<form>`
 * @attr {boolean} disabled - Desabilita o controle inteiro
 * @attr {string} tamanho - Tamanho visual: `sm` | `md` | `lg` (sinônimos: `size`, `densidade`)
 * @attr {string} altura - Altura explícita em px ou CSS (sinônimo: `height`)
 * @attr {boolean} largura-total - Expande o controle para 100% da largura (sinônimo: `full-width`)
 * @attr {boolean} obrigatorio - Exige seleção na validação de formulário (sinônimo: `required`)
 * @attr {boolean} sem-selecao-inicial - Evita selecionar a primeira opção automaticamente quando `valor` está vazio
 * @attr {string} mensagem-validacao - Mensagem personalizada de validação obrigatória
 *
 * @fires ui-change - Disparado quando a seleção muda por interação (`{ valor, rotulo, indice }`)
 * @fires ui-selecionar - Disparado junto com `ui-change` ao selecionar uma opção (`{ valor, rotulo, indice }`)
 *
 * @part base - Contêiner raiz do grupo (`role="radiogroup"`)
 * @part indicador - Pílula deslizante da opção ativa
 * @part opcao - Botão de cada opção
 * @part opcao-selecionada - Aplicado ao botão atualmente ativo
 * @part icone - Contêiner do ícone da opção
 * @part texto - Rótulo textual da opção
 */
export class UISegmented extends FormAssociatedElement {
  static get observedAttributes() {
    return ATRIBUTOS_OBSERVADOS_SEGMENTED;
  }

  private rootElement: HTMLDivElement;
  private trackElement: HTMLDivElement;
  private indicadorElement: HTMLDivElement;
  private slotElement: HTMLSlotElement;
  private _opcoes: UISegmentedOpcao[] = [];
  private _origemOpcoes: 'nenhuma' | 'propriedade' | 'slot' = 'nenhuma';
  private _defaultValue: string = '';
  private listeners = new ListenerBag();
  private indicadorController: SegmentedIndicadorController;

  constructor() {
    super();

    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowSegmented(shadow, estilos);

    this.rootElement = shadow.querySelector('.ui-segmented')!;
    this.indicadorElement = shadow.querySelector('.ui-segmented__indicador')!;
    this.trackElement = shadow.querySelector('.ui-segmented__track')!;
    this.slotElement = shadow.querySelector('slot')!;

    this.indicadorController = new SegmentedIndicadorController(
      this.trackElement,
      this.indicadorElement
    );
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.rootElement, 'keydown', this.handleKeyDown);
    this.listeners.add(this.slotElement, 'slotchange', this.handleSlotChange);

    if (!this._defaultValue) {
      this._defaultValue = this.getAttribute('valor') || this.getAttribute('value') || '';
    }

    this.indicadorController.iniciarObserver(this.rootElement);
    this.carregarOpcoes();
    this.syncState();
  }

  disconnectedCallback() {
    this.listeners.cleanup();
    this.indicadorController.destruir();
  }

  attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (old === value) return;
    if (name === 'valor' || name === 'value') {
      this.atualizarSelecao(value || '');
    } else {
      this.syncState();
    }
  }

  // === Ciclo de Vida Form-Associated Custom Elements (W3C FACE) ===
  public formResetCallback(): void {
    this.valor = this._defaultValue;
    this.syncState();
  }

  public formStateRestoreCallback(state: any, _mode: 'restore' | 'autocomplete'): void {
    if (typeof state === 'string') {
      this.valor = state;
    }
    this.syncState();
  }

  get type(): string {
    return 'select-one';
  }

  public atualizarValidade(): void {
    if (!this.internals || typeof this.internals.setValidity !== 'function') return;

    if (this.disabled) {
      this.internals.setValidity({});
      return;
    }

    if (this._customErrorMessage) {
      this.internals.setValidity({ customError: true }, this._customErrorMessage, this.rootElement);
      return;
    }

    const isRequired = this.hasAttribute('obrigatorio') || this.hasAttribute('required');
    if (isRequired && (!this.valor || this.valor.trim() === '')) {
      const msg = this.getAttribute('mensagem-validacao') || 'Selecione uma opção.';
      this.internals.setValidity({ valueMissing: true }, msg, this.rootElement);
      return;
    }

    this.internals.setValidity({});
  }

  get valor(): string {
    return this.getAttribute('valor') || this.getAttribute('value') || '';
  }

  set valor(val: string) {
    const normalizado = val == null ? '' : String(val);
    if (this.getAttribute('valor') !== normalizado) {
      this.setAttribute('valor', normalizado);
    } else {
      this.atualizarSelecao(normalizado, false);
    }
  }

  get value(): string {
    return this.valor;
  }

  set value(val: string) {
    this.valor = val;
  }

  get name(): string {
    return this.getAttribute('name') || '';
  }

  set name(val: string) {
    this.setAttribute('name', val);
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled') || this._formDisabled;
  }

  set disabled(val: boolean) {
    if (val) this.setAttribute('disabled', '');
    else this.removeAttribute('disabled');
  }

  get opcoes(): UISegmentedOpcao[] {
    return this._opcoes;
  }

  set opcoes(val: UISegmentedOpcao[]) {
    this._origemOpcoes = 'propriedade';
    this._opcoes = Array.isArray(val)
      ? val
          .filter((item): item is UISegmentedOpcao => Boolean(item) && typeof item === 'object')
          .map((item) => ({
            valor: item.valor == null ? '' : String(item.valor),
            rotulo:
              item.rotulo == null
                ? item.valor == null
                  ? ''
                  : String(item.valor)
                : String(item.rotulo),
            icone: typeof item.icone === 'string' && item.icone.trim() !== '' ? item.icone : undefined,
            disabled: Boolean(item.disabled)
          }))
      : [];
    this.renderizarOpcoes();
  }

  private handleSlotChange = () => {
    if (this._origemOpcoes !== 'propriedade') {
      this.carregarOpcoes();
    }
  };

  private carregarOpcoes() {
    if (this._origemOpcoes === 'propriedade') return;
    const slottedNodes = this.slotElement.assignedElements();
    if (slottedNodes.length > 0) {
      const extraidas: UISegmentedOpcao[] = [];
      slottedNodes.forEach(node => {
        if (node instanceof HTMLElement) {
          const val = node.getAttribute('valor') || node.getAttribute('value') || node.getAttribute('data-value') || node.textContent?.trim() || '';
          const rotulo = node.getAttribute('label') || node.getAttribute('rotulo') || node.textContent?.trim() || val;
          const icone = node.getAttribute('icone') || node.getAttribute('icon') || undefined;
          const dis = node.hasAttribute('disabled');
          extraidas.push({ valor: val, rotulo, icone, disabled: dis });
        }
      });
      this._origemOpcoes = 'slot';
      this._opcoes = extraidas;
      this.renderizarOpcoes();
    } else if (this._origemOpcoes === 'slot') {
      this._origemOpcoes = 'nenhuma';
      this._opcoes = [];
      this.renderizarOpcoes();
    }
  }

  private renderizarOpcoes() {
    this.trackElement.innerHTML = '';
    const valorAtual = this.valor;
    const isDesabilitadoGeral = this.disabled;

    this._opcoes.forEach((opcao, indice) => {
      const btn = criarBotaoOpcao(
        opcao,
        indice,
        valorAtual,
        isDesabilitadoGeral,
        () => this.selecionarIndice(indice)
      );
      this.trackElement.appendChild(btn);
    });

    const permiteSemSelecao = this.required || this.hasAttribute('sem-selecao-inicial');
    if (!valorAtual && this._opcoes.length > 0 && !permiteSemSelecao) {
      this.selecionarIndice(0, false);
    } else {
      this.garantirTabIndexQuandoSemSelecao();
      this.indicadorController.atualizar();
    }
    this.atualizarValidade();
  }

  private garantirTabIndexQuandoSemSelecao() {
    const botoes = Array.from(this.trackElement.querySelectorAll('.ui-segmented__item')) as HTMLButtonElement[];
    if (botoes.some(b => b.classList.contains('ui-segmented__item--ativo'))) return;
    const primeiroHabilitado = botoes.find(b => !b.disabled);
    if (primeiroHabilitado) {
      primeiroHabilitado.tabIndex = 0;
    }
  }

  public selecionarIndice(indice: number, dispararEventos: boolean = true, focar: boolean = false) {
    if (this.disabled || !Number.isInteger(indice)) return;
    const opcao = this._opcoes[indice];
    if (!opcao || opcao.disabled) return;

    const valorAntigo = this.valor;
    if (this.getAttribute('valor') !== opcao.valor) {
      this.setAttribute('valor', opcao.valor);
    }
    this.atualizarSelecao(opcao.valor, focar);

    if (dispararEventos && valorAntigo !== opcao.valor) {
      this.dispatchEvent(
        new CustomEvent('ui-change', {
          detail: { valor: opcao.valor, rotulo: opcao.rotulo, indice },
          bubbles: true,
          composed: true
        })
      );
      this.dispatchEvent(
        new CustomEvent('ui-selecionar', {
          detail: { valor: opcao.valor, rotulo: opcao.rotulo, indice },
          bubbles: true,
          composed: true
        })
      );
    }
  }

  private atualizarSelecao(novoValor: string, focar: boolean = false) {
    const botoes = Array.from(this.trackElement.querySelectorAll('.ui-segmented__item')) as HTMLButtonElement[];
    let algumAtivo = false;
    botoes.forEach(btn => {
      const isAtivo = btn.dataset.valor === novoValor;
      if (isAtivo) algumAtivo = true;
      btn.classList.toggle('ui-segmented__item--ativo', isAtivo);
      alternarPart(btn, 'opcao-selecionada', isAtivo);
      btn.setAttribute('aria-checked', String(isAtivo));
      btn.tabIndex = isAtivo ? 0 : -1;
      if (isAtivo && focar) {
        btn.focus();
      }
    });

    if (!algumAtivo) {
      this.garantirTabIndexQuandoSemSelecao();
    }

    if (this.internals) {
      this.internals.setFormValue?.(novoValor);
    }

    this.indicadorController.atualizar();
    this.atualizarValidade();
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    tratarTecladoSegmented(e, this.trackElement, this.disabled, (indice) => {
      this.selecionarIndice(indice, true, true);
    });
  };

  protected syncState() {
    aplicarAlturaControle(this);
    const tamanho = normalizarTamanhoControle(
      this.getAttribute('tamanho') ?? this.getAttribute('size') ?? this.getAttribute('densidade')
    ) ?? 'md';
    const isFull = this.hasAttribute('largura-total') || this.hasAttribute('full-width');
    const isDisabled = this.disabled;

    this.rootElement.className = `ui-segmented ui-segmented--${tamanho}`;
    if (isFull) {
      this.rootElement.classList.add('ui-segmented--full');
    }
    aplicarDegradeNoElemento(this, this.rootElement);

    this.rootElement.setAttribute('aria-disabled', String(isDisabled));

    const botoes = Array.from(this.trackElement.querySelectorAll('.ui-segmented__item')) as HTMLButtonElement[];
    botoes.forEach((b, idx) => {
      b.disabled = isDisabled || Boolean(this._opcoes[idx]?.disabled);
    });

    this.indicadorController.atualizar();
    this.atualizarValidade();
  }
}

export class UISegmento extends UISegmented {}

definirCustomElement('ui-segmented', UISegmented);
definirCustomElement('ui-segmento', UISegmento);

export * from './segmented-indicador';
export * from './segmented-teclado';
export * from './segmented-template';
