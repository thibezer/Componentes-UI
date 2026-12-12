import estilos from './ui-stat.css?inline';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { escolherOpcao } from '../../core/opcoes';
import { gerarIdUnico } from '../../core/acessibilidade';
import { ATRIBUTOS_DEGRADE, aplicarDegradeNoElemento } from '../../core/degrade';

export type TendenciaStat = 'alta' | 'positivo' | 'baixa' | 'negativo' | 'neutro';
export type ElevacaoStat = 'baixa' | 'media' | 'alta';

const ELEVACOES = ['baixa', 'media', 'alta'] as const;

const HTML_INTERNO_STAT = `
  <div class="ui-stat" part="base" role="group">
    <div class="ui-stat__cabecalho" part="cabecalho">
      <span class="ui-stat__rotulo" part="rotulo"></span>
      <div class="ui-stat__icone-slot" part="icone"><slot name="icone"></slot></div>
    </div>
    <div class="ui-stat__conteudo" part="conteudo">
      <div class="ui-stat__valor" part="valor"></div>
      <div class="ui-stat__indicador" part="indicador" style="display: none;">
        <span class="ui-stat__seta" part="seta" aria-hidden="true"></span>
        <span class="ui-stat__variacao" part="variacao"></span>
      </div>
    </div>
    <div class="ui-stat__rodape" part="rodape">
      <span class="ui-stat__descricao" part="descricao" style="display: none;"></span>
      <slot name="grafico"></slot>
      <slot></slot>
    </div>
  </div>
`;

let _templateCache: HTMLTemplateElement | null = null;
let _sheetCache: CSSStyleSheet | null = null;

function montarShadowStat(shadow: ShadowRoot, cssText: string): void {
  const suportaAdopted =
    typeof CSSStyleSheet !== 'undefined' &&
    'adoptedStyleSheets' in shadow &&
    typeof CSSStyleSheet.prototype.replaceSync === 'function';

  if (suportaAdopted && typeof document !== 'undefined') {
    if (!_sheetCache) {
      _sheetCache = new CSSStyleSheet();
      _sheetCache.replaceSync(cssText);
    }
    if (!_templateCache) {
      _templateCache = document.createElement('template');
      _templateCache.innerHTML = HTML_INTERNO_STAT;
    }
    shadow.adoptedStyleSheets = [_sheetCache];
    shadow.appendChild(_templateCache.content.cloneNode(true));
    return;
  }

  shadow.innerHTML = `<style>${cssText}</style>${HTML_INTERNO_STAT}`;
}

/**
 * Cartão de métrica / KPI com tendência e slot para gráfico ou ação.
 *
 * @tag ui-stat
 *
 * @attr {string} rotulo - Título/rótulo da métrica (alias `label`).
 * @attr {string} valor - Valor principal em destaque (alias `value`).
 * @attr {string} variacao - Texto da variação/tendência, ex.: `+14.5%` (alias `trend`).
 * @attr {'alta'|'positivo'|'baixa'|'negativo'|'neutro'} tendencia - Direção semântica da variação (alias `direction`).
 * @attr {string} descricao - Texto auxiliar exibido no rodapé (alias `description`).
 * @attr {'baixa'|'media'|'alta'} elevacao - Intensidade da sombra do cartão (alias `elevation`).
 *
 * @prop {string} rotulo - Rótulo da métrica.
 * @prop {string} valor - Valor principal.
 * @prop {string} variacao - Texto de variação.
 * @prop {TendenciaStat} tendencia - Direção da tendência.
 * @prop {string} descricao - Descrição auxiliar.
 * @prop {ElevacaoStat} elevacao - Elevação visual do cartão.
 *
 * @slot - Conteúdo livre no rodapé do cartão.
 * @slot icone - Ícone exibido no cabeçalho ao lado do rótulo.
 * @slot grafico - Área reservada no rodapé para sparklines ou gráficos.
 *
 * @cssprop --ui-stat-fundo - Cor/gradiente de fundo do cartão.
 * @cssprop --ui-stat-padding - Espaçamento interno do cartão.
 * @cssprop --ui-stat-raio - Raio da borda do cartão.
 * @cssprop --ui-stat-tamanho-valor - Tamanho da fonte do valor principal.
 *
 * @csspart base - Contêiner principal do indicador.
 * @csspart cabecalho - Linha de título e ícone.
 * @csspart rotulo - Rótulo da métrica.
 * @csspart icone - Contêiner do slot de ícone.
 * @csspart conteudo - Bloco do valor e variação.
 * @csspart valor - Valor em destaque.
 * @csspart indicador - Selo de variação/tendência.
 * @csspart seta - Seta direcional do indicador.
 * @csspart variacao - Texto da variação no indicador.
 * @csspart rodape - Rodapé descritivo ou slot auxiliar.
 * @csspart descricao - Texto auxiliar do rodapé.
 */
export class UIStat extends SafeHTMLElement {
  static get observedAttributes() {
    return [
      'rotulo',
      'label',
      'valor',
      'value',
      'variacao',
      'trend',
      'tendencia',
      'direction',
      'descricao',
      'description',
      'elevacao',
      'elevation',
      ...ATRIBUTOS_DEGRADE
    ];
  }

  private statElement: HTMLDivElement;
  private rotuloElement: HTMLSpanElement;
  private valorElement: HTMLDivElement;
  private indicadorElement: HTMLDivElement;
  private setaElement: HTMLSpanElement;
  private variacaoElement: HTMLSpanElement;
  private descricaoElement: HTMLSpanElement;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowStat(shadow, estilos);

    this.statElement = shadow.querySelector('.ui-stat')!;
    this.rotuloElement = shadow.querySelector('.ui-stat__rotulo')!;
    this.rotuloElement.id = gerarIdUnico('ui-stat-rotulo');
    this.valorElement = shadow.querySelector('.ui-stat__valor')!;
    this.indicadorElement = shadow.querySelector('.ui-stat__indicador')!;
    this.setaElement = shadow.querySelector('.ui-stat__seta')!;
    this.variacaoElement = shadow.querySelector('.ui-stat__variacao')!;
    this.descricaoElement = shadow.querySelector('.ui-stat__descricao')!;
  }

  connectedCallback() {
    this.syncState();
  }

  attributeChangedCallback(_name: string, old: string | null, value: string | null) {
    if (old === value) return;
    this.syncState();
  }

  private definirAtributoTexto(attr: string, alias: string, val: unknown): void {
    this.removeAttribute(alias);
    if (val === null || val === undefined || val === '') {
      this.removeAttribute(attr);
      return;
    }
    this.setAttribute(attr, String(val));
  }

  get rotulo(): string {
    return this.getAttribute('rotulo') || this.getAttribute('label') || '';
  }

  set rotulo(val: string) {
    this.definirAtributoTexto('rotulo', 'label', val);
  }

  get valor(): string {
    return this.getAttribute('valor') || this.getAttribute('value') || '';
  }

  set valor(val: string) {
    this.definirAtributoTexto('valor', 'value', val);
  }

  get variacao(): string {
    return this.getAttribute('variacao') || this.getAttribute('trend') || '';
  }

  set variacao(val: string) {
    this.definirAtributoTexto('variacao', 'trend', val);
  }

  get tendencia(): TendenciaStat {
    const t = (this.getAttribute('tendencia') || this.getAttribute('direction') || 'positivo').toLowerCase();
    if (t === 'baixa' || t === 'negativo' || t === 'negative' || t === 'down') return 'baixa';
    if (t === 'neutro' || t === 'neutral' || t === 'estavel') return 'neutro';
    return 'alta';
  }

  set tendencia(val: TendenciaStat) {
    this.definirAtributoTexto('tendencia', 'direction', val);
  }

  get descricao(): string {
    return this.getAttribute('descricao') || this.getAttribute('description') || '';
  }

  set descricao(val: string) {
    this.definirAtributoTexto('descricao', 'description', val);
  }

  get elevacao(): ElevacaoStat {
    return escolherOpcao(this.getAttribute('elevacao') || this.getAttribute('elevation'), ELEVACOES, 'baixa');
  }

  set elevacao(val: ElevacaoStat) {
    this.definirAtributoTexto('elevacao', 'elevation', val);
  }

  private syncState() {
    const rotuloText = this.rotulo;
    const valorText = this.valor;
    const variacaoText = this.variacao;
    const tendenciaVal = this.tendencia;
    const descricaoText = this.descricao;
    const elevacao = this.elevacao;

    // Classes de elevação
    this.statElement.className = `ui-stat ui-stat--${elevacao}`;
    aplicarDegradeNoElemento(this, this.statElement);

    // O grupo é nomeado pelo rótulo; sem rótulo, não aponta para um elemento vazio
    if (rotuloText) this.statElement.setAttribute('aria-labelledby', this.rotuloElement.id);
    else this.statElement.removeAttribute('aria-labelledby');

    // Rótulo e Valor (seguro com textContent)
    this.rotuloElement.textContent = rotuloText;
    this.valorElement.textContent = valorText;

    // Indicador de Tendência e Variação
    if (variacaoText) {
      this.variacaoElement.textContent = variacaoText;
      this.indicadorElement.style.display = 'inline-flex';
      // imagem nomeada: aria-label em um div genérico não é anunciado
      this.indicadorElement.setAttribute('role', 'img');

      if (tendenciaVal === 'baixa') {
        this.indicadorElement.className = 'ui-stat__indicador ui-stat__indicador--negativo';
        this.setaElement.textContent = '↓';
        this.indicadorElement.setAttribute('aria-label', `Queda de ${variacaoText}`);
      } else if (tendenciaVal === 'neutro') {
        this.indicadorElement.className = 'ui-stat__indicador ui-stat__indicador--neutro';
        this.setaElement.textContent = '→';
        this.indicadorElement.setAttribute('aria-label', `Variação estável de ${variacaoText}`);
      } else {
        this.indicadorElement.className = 'ui-stat__indicador ui-stat__indicador--positivo';
        this.setaElement.textContent = '↑';
        this.indicadorElement.setAttribute('aria-label', `Aumento de ${variacaoText}`);
      }
    } else {
      this.indicadorElement.style.display = 'none';
    }

    // Descrição
    if (descricaoText) {
      this.descricaoElement.textContent = descricaoText;
      this.descricaoElement.style.display = 'block';
    } else {
      this.descricaoElement.style.display = 'none';
    }
  }
}

// Aliases W3C
export class UIKpi extends UIStat {}
export class UIMetrica extends UIStat {}

definirCustomElement('ui-stat', UIStat);
definirCustomElement('ui-kpi', UIKpi);
definirCustomElement('ui-metrica', UIMetrica);
