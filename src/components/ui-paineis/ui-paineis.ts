import estilos from './ui-paineis.css?inline';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { ListenerBag } from '../../core/listener-bag';
import { montarShadowPaineis } from './paineis-template';

/**
 * Painéis empilhados (`<ui-paineis>`), um visível por vez, com o tamanho sempre do maior deles:
 * trocar de aba não move nada ao redor. Os filhos diretos são os painéis, identificados por `data-painel`.
 * Os inativos ficam invisíveis e `inert` (fora do foco e do leitor de tela); um `inert` posto pela aplicação
 * é preservado. Não use `display: none` neles,
 * pois deixariam de contar no tamanho. Os botões das abas ficam por conta da aplicação.
 *
 * @tag ui-paineis
 *
 * @attr {string} ativo - Valor de `data-painel` do painel visível. Ausente ou desconhecido: o primeiro.
 * @prop {string} ativo - Mesmo que o atributo.
 *
 * @slot - Os painéis.
 */
export class UIPaineis extends SafeHTMLElement {
  static get observedAttributes() {
    return ['ativo'];
  }

  private slotElement: HTMLSlotElement;
  private ouvintes = new ListenerBag();
  private marcados = new Set<Element>();
  private inertesProprios = new Set<Element>();

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    montarShadowPaineis(shadow, estilos);
    this.slotElement = shadow.querySelector('slot')!;
  }

  connectedCallback() {
    this.ouvintes.cleanup();
    this.ouvintes.add(this.slotElement, 'slotchange', this.sincronizar);
    this.sincronizar();
  }

  disconnectedCallback() {
    this.ouvintes.cleanup();
  }

  attributeChangedCallback() {
    this.sincronizar();
  }

  get ativo(): string {
    return this.getAttribute('ativo') || '';
  }

  set ativo(val: string) {
    if (val) this.setAttribute('ativo', val);
    else this.removeAttribute('ativo');
  }

  private sincronizar = () => {
    const paineis = Array.from(this.children);
    const escolhido = paineis.find((p) => p.getAttribute('data-painel') === this.ativo) ?? paineis[0];

    this.marcados.forEach((painel) => {
      if (!paineis.includes(painel)) this.liberar(painel);
    });

    paineis.forEach((painel) => {
      const ativo = painel === escolhido;
      this.marcados.add(painel);
      painel.toggleAttribute('data-painel-ativo', ativo);

      if (ativo) this.soltarInert(painel);
      else if (!painel.hasAttribute('inert')) {
        painel.setAttribute('inert', '');
        this.inertesProprios.add(painel);
      }
    });
  };

  /** Só remove o `inert` que este componente colocou; o da aplicação é preservado. */
  private soltarInert(painel: Element) {
    if (this.inertesProprios.delete(painel)) painel.removeAttribute('inert');
  }

  private liberar(painel: Element) {
    this.soltarInert(painel);
    painel.removeAttribute('data-painel-ativo');
    this.marcados.delete(painel);
  }
}

definirCustomElement('ui-paineis', UIPaineis);
