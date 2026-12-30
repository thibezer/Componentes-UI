import { ListenerBag } from '../../core/listener-bag';
import { ItemLista } from './tipos';
import { ListaFlutuantePosicionamento } from './lista-flutuante-posicionamento';
import { ListaFlutuanteTeclado } from './lista-flutuante-teclado';
import {
  montarShadowListaFlutuante,
  ATRIBUTOS_OBSERVADOS_LISTA_FLUTUANTE
} from './lista-flutuante-template';
import { renderizarItensLista, atualizarEstadoSelecaoLista } from './lista-flutuante-render';
import { definirCustomElement } from '../../core/ssr-safe';
import { aplicarAlturaControle } from '../../core/altura-controle';
import { aplicarDegradeNoElemento, ehAtributoDegrade } from '../../core/degrade';
import { FormAssociatedElement } from '../../core/form-associated-element';
import { gerarIdUnico, obterRotuloExterno, cliqueVeioDeRotuloExterno } from '../../core/acessibilidade';
import { renderizarRotulo } from '../../core/rotulo';

export * from './tipos';
export * from './lista-flutuante-posicionamento';
export * from './lista-flutuante-teclado';
export * from './lista-flutuante-template';
export * from './lista-flutuante-render';

/**
 * Seletor suspenso (dropdown/select) acessível, com suporte a grupos (`<optgroup>`),
 * navegação por teclado com busca por prefixo, bottom-sheet responsivo e associação a formulários (W3C FACE).
 *
 * @tag ui-lista-flutuante
 * @tag ui-select
 *
 * @attr {boolean} aberta - Controla o estado aberto/fechado da lista.
 * @attr {string} value - Valor selecionado atualmente.
 * @attr {string} texto-padrao - Texto exibido quando nenhuma opção está selecionada.
 * @attr {string} placeholder - Alias HTML para `texto-padrao`.
 * @attr {string} label - Texto do rótulo exibido acima do campo.
 * @attr {string} rotulo - Alias HTML para `label`.
 * @attr {boolean} disabled - Desabilita interação, validação e envio em formulários.
 * @attr {string} name - Nome do campo no formulário.
 * @attr {boolean} obrigatorio - Torna a seleção obrigatória na validação de formulário.
 * @attr {boolean} required - Alias HTML para `obrigatorio`.
 * @attr {string} mensagem-validacao - Mensagem personalizada exibida quando `obrigatorio` não é atendido.
 * @attr {boolean} bottom-sheet - Força o modo bottom-sheet responsivo.
 * @attr {boolean} modo-mobile - Alias HTML para `bottom-sheet`.
 * @attr {boolean} inline - Ajusta a largura do host ao conteúdo.
 * @attr {string} tamanho - Tamanho/densidade do controle (`'sm'`, `'md'`, `'lg'`).
 * @attr {string} altura - Altura explícita do controle.
 * @attr {boolean} interno - Uso dentro de outro componente do kit: eventos não atravessam o shadow root e
 *   reescolher o valor atual não emite `change`.
 *
 * @fires ui-selecionar - Disparado quando o usuário seleciona um item, com `detail: ItemLista`.
 * @fires input - Disparado ao selecionar um item (antes de `change`).
 * @fires change - Disparado ao selecionar um item.
 *
 * @csspart base - Contêiner raiz do componente.
 * @csspart rotulo - Elemento `<label>` interno.
 * @csspart backdrop - Camada de fundo quando a lista está aberta.
 * @csspart campo - Botão gatilho que exibe o valor atual.
 * @csspart valor - Texto do valor selecionado ou placeholder.
 * @csspart seta - Ícone indicador de abertura.
 * @csspart lista - Painel flutuante (`role="listbox"`).
 * @csspart grupo - Contêiner de `<optgroup>`.
 * @csspart grupo-rotulo - Rótulo de `<optgroup>`.
 * @csspart opcao - Item selecionável (`role="option"`).
 * @csspart opcao-selecionada - Item atualmente selecionado.
 *
 * @cssprop --ui-campo-altura - Altura do botão gatilho.
 * @cssprop --ui-lista-flutuante-fundo - Cor de fundo do gatilho.
 * @cssprop --ui-lista-flutuante-menu-fundo - Cor de fundo do painel da lista.
 * @cssprop --ui-lista-flutuante-font-size - Tamanho da fonte do texto do gatilho.
 */
export class UIListaFlutuante extends FormAssociatedElement {
  static get observedAttributes() {
    return ATRIBUTOS_OBSERVADOS_LISTA_FLUTUANTE;
  }

  private labelElement: HTMLLabelElement;
  private button: HTMLButtonElement;
  private content: HTMLDivElement;
  private listElement: HTMLUListElement;
  private textoElement: HTMLSpanElement;
  private backdropElement: HTMLDivElement;
  private sheetTituloElement: HTMLSpanElement;
  private sheetCloseButton: HTMLButtonElement;
  private idsAcessibilidade: { label: string; gatilho: string; texto: string; lista: string };
  private listeners = new ListenerBag();
  private _itens: ItemLista[] = [];
  private _itensViaDOM = false;
  private _value: string = '';
  private _defaultValue: string = '';
  private _defaultCapturado = false;
  /** Valor escolhido sozinho (1ª opção ou `selected`): é o que o reset do formulário restaura. */
  private _inicialAuto: string | null = null;
  private observer?: MutationObserver;
  private posicionamento: ListaFlutuantePosicionamento;
  private teclado: ListaFlutuanteTeclado;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowListaFlutuante(shadow);

    this.labelElement = shadow.querySelector('.ui-lista-flutuante__label')!;
    this.button = shadow.querySelector('.ui-lista-flutuante__gatilho')!;
    this.content = shadow.querySelector('.ui-lista-flutuante__conteudo')!;
    this.listElement = shadow.querySelector('.ui-lista-flutuante__lista')!;
    this.textoElement = shadow.querySelector('.ui-lista-flutuante__texto')!;
    this.backdropElement = shadow.querySelector('.ui-lista-flutuante__backdrop')!;
    this.sheetTituloElement = shadow.querySelector('.ui-lista-flutuante__sheet-titulo')!;
    this.sheetCloseButton = shadow.querySelector('.ui-lista-flutuante__sheet-close')!;

    // Associação rótulo ↔ botão nativo gerada internamente: o consumidor não gerencia IDs.
    // O nome acessível combina rótulo + valor atual ("Cidade, Curitiba"), como um <select> nativo.
    const base = gerarIdUnico('ui-select');
    this.idsAcessibilidade = {
      label: `${base}-label`,
      gatilho: `${base}-gatilho`,
      texto: `${base}-texto`,
      lista: `${base}-lista`
    };
    this.labelElement.id = this.idsAcessibilidade.label;
    this.button.id = this.idsAcessibilidade.gatilho;
    this.textoElement.id = this.idsAcessibilidade.texto;
    this.content.id = this.idsAcessibilidade.lista;
    this.button.setAttribute('aria-controls', this.idsAcessibilidade.lista);

    this.posicionamento = new ListaFlutuantePosicionamento(this, this.button, this.content);
    this.teclado = new ListaFlutuanteTeclado(this.listElement);
  }

  connectedCallback() {
    this.listeners.cleanup();
    this.listeners.add(this.button, 'click', this.toggleLista);
    this.listeners.add(this.button, 'keydown', this.handleKeyDown);
    this.listeners.add(this.content, 'keydown', this.handleListKeyDown);
    this.listeners.add(this.backdropElement, 'click', this.fechar);
    this.listeners.add(this.listElement, 'click', this.handleListClick);
    this.listeners.add(this.sheetCloseButton, 'click', (e: Event) => {
      e.stopPropagation();
      this.fechar();
    });
    this.listeners.add(document, 'click', this.handleClickFora);
    this.listeners.add(this.labelElement, 'click', this.focarGatilho);
    this.listeners.add(this, 'click', this.handleHostClick);
    // O atributo `value` acompanha a seleção: só a primeira conexão vê o valor inicial (o de formResetCallback)
    if (!this._defaultCapturado) {
      this._defaultValue = this.getAttribute('value') || '';
      this._defaultCapturado = true;
    }
    this.carregarItensFilhos();
    this.syncState();

    this.observer?.disconnect();
    this.observer = new MutationObserver(() => this.carregarItensFilhos());
    this.observer.observe(this, { childList: true, subtree: true });
  }

  public carregarItensFilhos() {
    const options = Array.from(this.querySelectorAll('option, ui-opcao, [role="option"], [data-opcao], [data-value]:not(input):not(select)'));
    if (options.length > 0) {
      this._itensViaDOM = true;
      const grupos = new Map<Element, number>();
      this._itens = options.map((opt, idx) => {
        // Como no <select> nativo, `value=""` é um valor vazio válido (ex.: "Herdar"), não um índice
        const idVal = opt.hasAttribute('value')
          ? opt.getAttribute('value')!
          : opt.getAttribute('data-value') || String(idx + 1);
        const item: ItemLista = {
          id: idVal,
          label: opt.textContent?.trim() || idVal || `Opção ${idx + 1}`
        };
        const grupo = opt.parentElement?.closest('optgroup');
        if (grupo && this.contains(grupo)) {
          if (!grupos.has(grupo)) grupos.set(grupo, grupos.size);
          item.grupo = grupo.getAttribute('label') ?? '';
          item.grupoId = grupos.get(grupo)!;
        }
        if (opt.hasAttribute('disabled') || grupo?.hasAttribute('disabled')) item.desabilitado = true;
        return item;
      });
      // `selected` define o valor inicial, salvo se o host já tem `value`
      const marcada = options.findIndex((opt) => opt.hasAttribute('selected'));
      if (marcada >= 0 && !this.hasAttribute('value')) {
        this._inicialAuto = this._itens[marcada].id;
        this.value = this._inicialAuto;
      } else {
        this.aplicarValorInicial();
      }
      this.renderizarLista();
      this.syncLabel();
    } else if (this._itensViaDOM) {
      this._itensViaDOM = false;
      this._itens = [];
      this.renderizarLista();
      this.syncLabel();
    }
  }

  /** Como o <select> nativo: sem `value`, sem `selected` e sem texto-padrão, vale a 1ª opção habilitada (sem eventos). */
  private aplicarValorInicial() {
    if (this.hasAttribute('value') || this.hasAttribute('texto-padrao') || this.hasAttribute('placeholder')) return;
    const primeira = this._itens.find((i) => !i.desabilitado);
    if (!primeira) return;
    this._inicialAuto = primeira.id;
    this.value = primeira.id;
  }

  private renderizarLista() {
    renderizarItensLista(this.listElement, this._itens, this._value, this.idsAcessibilidade.lista);
  }

  disconnectedCallback() {
    this.listeners.cleanup();
    if (this.observer) {
      this.observer.disconnect();
    }
    this.fechar();
  }

  attributeChangedCallback(name: string, _old: string | null, value: string | null) {
    if (name === 'aberta') {
      this.button.setAttribute('aria-expanded', String(value !== null));
    }
    if (name === 'texto-padrao' || name === 'placeholder' || name === 'label' || name === 'rotulo' || name === 'aria-label') {
      this.syncLabel();
    }
    if (name === 'obrigatorio' || name === 'required' || name === 'mensagem-validacao') {
      this.syncLabel();
      this.atualizarValidade();
    }
    if (name === 'value') {
      if (value === null) {
        if (this._value !== '') {
          this._value = '';
          this.internals.setFormValue('');
          this.syncLabel();
          atualizarEstadoSelecaoLista(this.listElement, '');
          this.atualizarValidade();
        }
      } else if (value !== this._value) {
        this.value = value;
      }
    }
    if (name === 'disabled') {
      this.button.disabled = this.disabled;
      if (this.disabled) this.fechar();
      this.atualizarValidade();
    }
    if (name === 'altura' || name === 'height' || name === 'tamanho' || name === 'size' || name === 'densidade') {
      aplicarAlturaControle(this);
    }
    if (ehAtributoDegrade(name)) {
      aplicarDegradeNoElemento(this, this.button);
      aplicarDegradeNoElemento(this, this.content);
    }
  }

  get value(): string {
    return this._value;
  }

  set value(val: string) {
    const novoValor = val == null ? '' : String(val);
    this._value = novoValor;
    this.setAttribute('value', novoValor);
    this.internals.setFormValue(novoValor);
    this.syncLabel();
    atualizarEstadoSelecaoLista(this.listElement, this._value);
    this.atualizarValidade();
  }

  get label(): string { return this.getAttribute('label') || this.getAttribute('rotulo') || ''; }
  set label(val: string) {
    if (val) this.setAttribute('label', val);
    else { this.removeAttribute('label'); this.removeAttribute('rotulo'); }
    this.syncLabel();
  }

  get disabled(): boolean {
    return this.hasAttribute('disabled') || this._formDisabled;
  }

  set disabled(val: boolean) {
    if (val) {
      this.setAttribute('disabled', '');
    } else {
      this.removeAttribute('disabled');
    }
    this.button.disabled = this.disabled;
  }

  get name(): string {
    return this.getAttribute('name') || '';
  }

  set name(val: string) {
    this.setAttribute('name', val);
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
      this.internals.setValidity({ customError: true }, this._customErrorMessage, this.button);
      return;
    }

    const isRequired = this.hasAttribute('obrigatorio') || this.hasAttribute('required');
    if (isRequired && (!this._value || this._value.trim() === '')) {
      const msg = this.getAttribute('mensagem-validacao') || 'Selecione um item da lista.';
      this.internals.setValidity({ valueMissing: true }, msg, this.button);
      return;
    }

    this.internals.setValidity({});
  }

  // === Ciclo de Vida Form-Associated Custom Elements (W3C FACE) ===
  public formDisabledCallback(disabled: boolean): void {
    this._formDisabled = disabled;
    this.button.disabled = this.disabled;
    if (this.disabled) {
      this.fechar();
    }
  }

  public formResetCallback(): void {
    this.value = this._defaultValue || this._inicialAuto || '';
  }

  public formStateRestoreCallback(state: any, _mode: 'restore' | 'autocomplete'): void {
    if (typeof state === 'string') {
      this.value = state;
    }
  }

  get itens(): ItemLista[] {
    return this._itens;
  }

  set itens(value: ItemLista[]) {
    this._itensViaDOM = false;
    this._itens = Array.isArray(value) ? value : [];
    this.aplicarValorInicial();
    this.renderizarLista();
    this.syncLabel();
  }

  private toggleLista = (e: MouseEvent) => {
    e.stopPropagation();
    if (this.disabled) return;
    if (this.hasAttribute('aberta')) {
      this.fechar();
    } else {
      this.abrir();
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.disabled) return;
    if (e.key === 'Escape' && this.hasAttribute('aberta')) {
      e.preventDefault();
      this.fechar();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.hasAttribute('aberta')) {
        this.abrir();
      } else {
        this.teclado.focarPrimeiroItem();
      }
    }
  };

  private handleListKeyDown = (e: KeyboardEvent) => {
    if (!this.hasAttribute('aberta')) return;
    // dentro de outro componente, o Esc fecha só a lista (não o painel em volta)
    if (e.key === 'Escape' && this.hasAttribute('interno')) e.stopPropagation();
    this.teclado.tratarKeydownLista(
      e,
      this._itens,
      (item) => this.selecionarItem(item),
      this.fechar,
      this.button
    );
  };

  /** Como no <select> nativo, `focus()` no elemento foca o controle. */
  public focus(opcoes?: FocusOptions): void {
    this.button.focus(opcoes);
  }

  public abrir() {
    if (this.disabled || this.hasAttribute('aberta')) return;
    this.setAttribute('aberta', '');
    this.posicionamento.posicionar();
    this.posicionamento.ativarAcompanhamento(this.fechar);
  }

  public fechar = () => {
    if (!this.hasAttribute('aberta')) return;
    this.removeAttribute('aberta');
    this.posicionamento.desativarAcompanhamento();
    this.teclado.resetarFoco();
  };

  private handleClickFora = (event: MouseEvent) => {
    if (!this.hasAttribute('aberta')) return;
    const composedPath = event.composedPath();
    if (!composedPath.includes(this) && !composedPath.includes(this.content)) {
      this.fechar();
    }
  };

  private syncLabel() {
    const labelAttr = this.getAttribute('label') || this.getAttribute('rotulo');
    if (labelAttr) {
      renderizarRotulo(this.labelElement, labelAttr, this.required, 'ui-lista-flutuante__asterisco');
      this.labelElement.style.display = 'block';
      this.sheetTituloElement.textContent = labelAttr;
      this.button.setAttribute('aria-labelledby', `${this.idsAcessibilidade.label} ${this.idsAcessibilidade.texto}`);
      this.content.setAttribute('aria-labelledby', this.idsAcessibilidade.label);
      this.button.removeAttribute('aria-label');
      this.content.removeAttribute('aria-label');
    } else {
      this.labelElement.style.display = 'none';
      this.sincronizarRotuloExterno();
      const textoPadrao = this.getAttribute('texto-padrao') || this.getAttribute('placeholder') || 'Opções';
      this.sheetTituloElement.textContent = textoPadrao;
    }

    const itemEncontrado = this._itens.find((i) => String(i.id) === String(this._value));
    if (itemEncontrado) {
      this.textoElement.textContent = itemEncontrado.label;
    } else {
      const textoPadrao = this.getAttribute('texto-padrao') || this.getAttribute('placeholder') || 'Opções';
      this.textoElement.textContent = textoPadrao;
    }
  }

  /** Sem o atributo `label`, usa o rótulo de fora do Shadow DOM (aria-label, <label for>, <label> envolvente). */
  private sincronizarRotuloExterno() {
    this.button.removeAttribute('aria-labelledby');
    this.content.removeAttribute('aria-labelledby');
    const rotuloExterno = obterRotuloExterno(this, this.internals);
    if (rotuloExterno) {
      this.button.setAttribute('aria-labelledby', `${this.idsAcessibilidade.gatilho} ${this.idsAcessibilidade.texto}`);
      this.button.setAttribute('aria-label', rotuloExterno);
      this.content.setAttribute('aria-label', rotuloExterno);
    } else {
      this.button.removeAttribute('aria-label');
      this.content.removeAttribute('aria-label');
    }
  }

  /** Clicar no rótulo foca o controle (comportamento do <select> nativo), sem abrir a lista. */
  private focarGatilho = () => {
    if (!this.disabled) this.button.focus();
  };

  private handleHostClick = (e: MouseEvent) => {
    if (cliqueVeioDeRotuloExterno(this, e)) this.focarGatilho();
  };

  private handleListClick = (e: MouseEvent) => {
    e.stopPropagation();
    const target = (e.target as HTMLElement)?.closest('li[data-id]');
    if (!target) return;
    const id = target.getAttribute('data-id');
    const item = this._itens.find((i) => String(i.id) === String(id));
    if (item && !item.desabilitado) {
      this.selecionarItem(item);
    }
  };

  protected syncState() {
    this.button.disabled = this.disabled;
    aplicarAlturaControle(this);
    aplicarDegradeNoElemento(this, this.button);
    aplicarDegradeNoElemento(this, this.content);
    if (this.hasAttribute('value')) {
      this._value = this.getAttribute('value') || '';
      this.internals.setFormValue(this._value);
    }
    this.syncLabel();
    this.atualizarValidade();
  }

  private selecionarItem(item: ItemLista) {
    // Escolhido pelo teclado, o item focado some ao fechar: o foco volta ao gatilho em vez de ir ao <body>
    const ativo = this.shadowRoot?.activeElement;
    const focoNaLista = !!ativo && this.content.contains(ativo);
    const interno = this.hasAttribute('interno');
    const mesmoValor = String(item.id) === this._value;
    this.value = item.id;
    this.fechar();
    if (focoNaLista) this.button.focus();
    if (interno && mesmoValor) return;

    this.dispatchEvent(
      new CustomEvent('ui-selecionar', {
        detail: item,
        bubbles: true,
        composed: !interno
      })
    );

    // Mesma ordem do <select> nativo: input antes de change
    this.dispatchEvent(
      new Event('input', {
        bubbles: true,
        composed: !interno
      })
    );

    this.dispatchEvent(
      new Event('change', {
        bubbles: true,
        composed: !interno
      })
    );
  }
}

export class UISelect extends UIListaFlutuante {}

definirCustomElement('ui-lista-flutuante', UIListaFlutuante);
definirCustomElement('ui-select', UISelect);
