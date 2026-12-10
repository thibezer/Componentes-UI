import { criarTemplateAreaTexto, ATRIBUTOS_OBSERVADOS_AREA_TEXTO } from './area-texto-template';
import { calcularContador } from './area-texto-contador';
import { ajustarAlturaAutomatica, limparAlturaAutomatica } from './area-texto-altura';
import type {
  DetalheEnviarAreaTexto,
  NivelContador,
  RedimensionamentoAreaTexto
} from './tipos';
import { CampoTextoBase } from '../../core/campo-texto-base';
import { definirCustomElement } from '../../core/ssr-safe';
import { renderizarRotulo } from '../../core/rotulo';
import { escolherInteiro, escolherOpcao, inteiroOuNulo } from '../../core/opcoes';

const REDIMENSIONAMENTOS: readonly RedimensionamentoAreaTexto[] = ['nenhum', 'vertical', 'horizontal', 'ambos'];
const RESIZE_CSS: Record<RedimensionamentoAreaTexto, string> = {
  nenhum: 'none',
  vertical: 'vertical',
  horizontal: 'horizontal',
  ambos: 'both'
};
const NIVEIS_CONTADOR: readonly NivelContador[] = ['normal', 'aviso', 'excedido'];

const LINHAS_PADRAO = 4;
const LINHAS_MAXIMO = 50;
const LINHAS_MAX_AUTO = 200;

/**
 * Área de texto de várias linhas (descrições, observações, laudos) com rótulo, ajuda/erro, contador de
 * caracteres e altura automática. Participa de `<form>` (FACE).
 *
 * @element ui-area-texto
 *
 * @attr {string} label - Rótulo visível (sempre texto puro).
 * @attr {string} placeholder - Texto de apoio quando vazio.
 * @attr {string} value - Valor inicial (também restaurado por `form.reset()`).
 * @attr {boolean} obrigatorio - Campo obrigatório (alias `required`).
 * @attr {number} minlength - Mínimo de caracteres.
 * @attr {number} maxlength - Máximo de caracteres; também é o limite do contador.
 * @attr {string} helper-text - Texto de ajuda abaixo do campo.
 * @attr {boolean} erro - Marca o campo como inválido.
 * @attr {string} mensagem-erro - Mensagem exibida junto com `erro`.
 * @attr {string} mensagem-validacao - Substitui as mensagens de validação nativas.
 * @attr {boolean} disabled - Desabilita o campo.
 * @attr {boolean} readonly - Somente leitura (continua focável e selecionável).
 * @attr {number} linhas - Linhas visíveis (1–50, padrão 4).
 * @attr {boolean} auto-altura - O campo cresce com o conteúdo.
 * @attr {number} linhas-max - Com `auto-altura`, limite de linhas antes de rolar.
 * @attr {string} redimensionar - `nenhum` | `vertical` (padrão) | `horizontal` | `ambos`.
 * @attr {boolean} contador - Exibe o contador de caracteres.
 * @attr {boolean} mostrar-validacao - Mostra a mensagem de validação nativa depois que o usuário sai do campo ou que o envio do formulário falha.
 *
 * @fires ui-input - A cada edição. `detail: { value }`.
 * @fires ui-change - Ao confirmar a edição (blur). `detail: { value }`.
 * @fires ui-enviar - Ctrl/Cmd + Enter. `detail: { value }`. Enter comum insere quebra de linha.
 * @fires input - Evento nativo, reemitido no host.
 * @fires change - Evento nativo, reemitido no host.
 *
 * @csspart rotulo - Rótulo.
 * @csspart campo - Invólucro com borda.
 * @csspart input - O `<textarea>` interno.
 * @csspart rodape - Linha de ajuda e contador.
 * @csspart ajuda - Texto de ajuda ou erro.
 * @csspart contador - Contador de caracteres.
 */
/**
 * @attr {'linha'|'sublinhado'|'underline'} variante - Só a linha inferior, sem preenchimento nem borda lateral.
 */
export class UIAreaTexto extends CampoTextoBase<HTMLTextAreaElement> {
  static get observedAttributes() {
    return ATRIBUTOS_OBSERVADOS_AREA_TEXTO;
  }

  protected readonly prefixo = 'ui-area-texto';

  private contadorElement: HTMLSpanElement;
  private anuncioElement: HTMLSpanElement;
  private _nivelAnunciado: NivelContador = 'normal';

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open', delegatesFocus: true });
    shadow.innerHTML = criarTemplateAreaTexto();

    this.registrarElementos(
      {
        controle: shadow.querySelector('.ui-area-texto__input')!,
        rotulo: shadow.querySelector('.ui-area-texto__label')!,
        wrapper: shadow.querySelector('.ui-area-texto__wrapper')!,
        ajuda: shadow.querySelector('.ui-area-texto__helper')!,
        anuncioErro: shadow.querySelector('.ui-area-texto__anuncio-erro')!
      },
      'ui-area'
    );
    this.contadorElement = shadow.querySelector('.ui-area-texto__contador')!;
    this.anuncioElement = shadow.querySelector('.ui-area-texto__anuncio')!;
  }

  protected override aoConectar() {
    this.listeners.add(this.controle, 'keydown', this.handleKeyDown);
    this.listeners.add(typeof window !== 'undefined' ? window : null, 'resize', this.handleResize);
  }

  /** Apaga o texto programaticamente (sem disparar eventos de edição). */
  public limpar(): void {
    this.value = '';
  }

  get type(): string {
    return 'textarea';
  }

  protected syncState() {
    if (!this.controle) return;
    const ta = this.controle;
    const autoAltura = this.hasAttribute('auto-altura');

    ta.setAttribute('rows', String(escolherInteiro(this.getAttribute('linhas'), 1, LINHAS_MAXIMO, LINHAS_PADRAO)));
    ta.placeholder = this.getAttribute('placeholder') ?? '';

    this.sincronizarRotulo();
    this.sincronizarBase();
    this.sincronizarContador();
    this.sincronizarAltura(autoAltura);
  }

  private sincronizarRotulo() {
    const texto = this.getAttribute('label');
    if (texto) {
      renderizarRotulo(this.rotuloEl, texto, this.required, 'ui-area-texto__asterisco');
      this.rotuloEl.style.display = 'flex';
    } else {
      this.rotuloEl.style.display = 'none';
    }
  }

  private sincronizarContador() {
    if (!this.hasAttribute('contador')) {
      this.contadorElement.hidden = true;
      this.anuncioElement.textContent = '';
      this._nivelAnunciado = 'normal';
      return;
    }

    const limite = inteiroOuNulo(this.getAttribute('maxlength') ?? this.getAttribute('max-length'), 1);
    const estado = calcularContador(this.controle.value.length, limite);
    this.contadorElement.hidden = false;
    this.contadorElement.textContent = estado.texto;
    for (const nivel of NIVEIS_CONTADOR) {
      this.contadorElement.classList.toggle(`ui-area-texto__contador--${nivel}`, nivel === estado.nivel);
    }

    // Leitores de tela são avisados só quando o nível muda, não a cada tecla
    if (estado.nivel !== this._nivelAnunciado) {
      this._nivelAnunciado = estado.nivel;
      this.anuncioElement.textContent = estado.anuncio;
    }
  }

  private sincronizarAltura(autoAltura: boolean) {
    const ta = this.controle;
    const redimensionar = autoAltura
      ? 'nenhum'
      : escolherOpcao(this.getAttribute('redimensionar'), REDIMENSIONAMENTOS, 'vertical');
    ta.style.resize = RESIZE_CSS[redimensionar];

    const linhasMax = autoAltura ? inteiroOuNulo(this.getAttribute('linhas-max'), 1) : null;
    if (linhasMax !== null) this.style.setProperty('--ui-area-linhas-max', String(Math.min(linhasMax, LINHAS_MAX_AUTO)));
    else this.style.removeProperty('--ui-area-linhas-max');

    if (autoAltura) ajustarAlturaAutomatica(ta, this.wrapperEl);
    else limparAlturaAutomatica(ta, this.wrapperEl);
  }

  /** Ctrl/Cmd + Enter pede o envio sem submeter o `<form>`; Enter comum continua inserindo quebra de linha. */
  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.isComposing || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey)) return;
    if (this.disabled || this.readOnly) return;
    e.preventDefault();
    this.dispatchEvent(
      new CustomEvent<DetalheEnviarAreaTexto>('ui-enviar', {
        detail: { value: this.controle.value },
        bubbles: true,
        composed: true
      })
    );
  };

  private handleResize = () => {
    if (this.hasAttribute('auto-altura')) ajustarAlturaAutomatica(this.controle, this.wrapperEl);
  };
}

/** Alias semântico: `<ui-textarea>` é idêntico a `<ui-area-texto>`. */
export class UITextarea extends UIAreaTexto {}

definirCustomElement('ui-area-texto', UIAreaTexto);
definirCustomElement('ui-textarea', UITextarea);
