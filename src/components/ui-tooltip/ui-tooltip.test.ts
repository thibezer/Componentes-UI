import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import './ui-tooltip';

describe('UITooltip', () => {
  let element: any;

  beforeEach(() => {
    element = document.createElement('ui-tooltip');
    document.body.appendChild(element);
  });

  afterEach(() => {
    if (document.body.contains(element)) document.body.removeChild(element);
  });

  it('deve registrar o custom element <ui-tooltip>', () => {
    expect(customElements.get('ui-tooltip')).toBeDefined();
  });

  it('deve renderizar o texto do tooltip com segurança contra XSS', () => {
    const xssPayload = '"><img src=x onerror="alert(1)">';
    element.setAttribute('texto', xssPayload);

    const textoSpan = element.shadowRoot.querySelector('.ui-tooltip__texto');
    expect(textoSpan.textContent).toBe(xssPayload);
    expect(textoSpan.querySelector('img')).toBeNull();
  });

  it('deve alternar estado de visibilidade ao chamar mostrar() e ocultar()', () => {
    element.setAttribute('texto', 'Dica explicativa');
    element.mostrar();
    expect(element.aberto).toBe(true);

    element.ocultar();
    expect(element.aberto).toBe(false);
  });

  it('com gatilho "clique", clicar dentro do conteúdo rico não fecha o balão', () => {
    element.setAttribute('gatilho', 'clique');
    element.innerHTML = '<button id="g">Abrir</button><div slot="conteudo"><input id="campo" /></div>';
    element.querySelector('#g').click();
    expect(element.aberto).toBe(true);

    element.querySelector('#campo').click();
    expect(element.aberto).toBe(true);

    element.querySelector('#g').click();
    expect(element.aberto).toBe(false);
  });

  it('popover rico (clique + conteúdo) vira diálogo, expõe aria-expanded e não copia o conteúdo para aria-description', () => {
    element.setAttribute('gatilho', 'clique');
    element.innerHTML = '<button id="g">Efeitos</button><div slot="conteudo"><label>Opacidade <input /></label></div>';
    const balao = element.shadowRoot.querySelector('.ui-tooltip__bubble');
    const gatilho = element.querySelector('#g');
    expect(balao.getAttribute('role')).toBe('dialog');
    expect(balao.getAttribute('aria-label')).toBe('Efeitos');
    expect(gatilho.hasAttribute('aria-description')).toBe(false);
    expect(gatilho.getAttribute('aria-expanded')).toBe('false');
    gatilho.click();
    expect(gatilho.getAttribute('aria-expanded')).toBe('true');
  });

  it('tooltip simples continua role="tooltip" sem aria-expanded', () => {
    element.setAttribute('texto', 'Dica');
    element.innerHTML = '<button id="g">Ok</button>';
    expect(element.shadowRoot.querySelector('.ui-tooltip__bubble').getAttribute('role')).toBe('tooltip');
    expect(element.querySelector('#g').hasAttribute('aria-expanded')).toBe(false);
    expect(element.querySelector('#g').getAttribute('aria-description')).toBe('Dica');
  });

  it('deve emitir eventos ui-abrir e ui-fechar com bubbles e composed na transição', () => {
    element.setAttribute('texto', 'Dica');
    const eventos: string[] = [];
    element.addEventListener('ui-abrir', (e: CustomEvent) => {
      expect(e.bubbles).toBe(true);
      expect(e.composed).toBe(true);
      eventos.push('abrir');
    });
    element.addEventListener('ui-fechar', (e: CustomEvent) => {
      expect(e.bubbles).toBe(true);
      expect(e.composed).toBe(true);
      eventos.push('fechar');
    });

    element.mostrar();
    element.mostrar(); // idempotente: não deve emitir novamente
    element.ocultar();
    element.ocultar(); // idempotente: não deve emitir novamente
    element.alternar();
    element.alternar();

    expect(eventos).toEqual(['abrir', 'fechar', 'abrir', 'fechar']);
  });

  it('deve sincronizar propriedades JS texto, posicao e gatilho', () => {
    element.texto = 'Nova dica';
    element.posicao = 'baixo';
    element.gatilho = 'clique';

    expect(element.getAttribute('texto')).toBe('Nova dica');
    expect(element.getAttribute('posicao')).toBe('baixo');
    expect(element.getAttribute('gatilho')).toBe('clique');
    expect(element.texto).toBe('Nova dica');
    expect(element.posicao).toBe('baixo');
    expect(element.gatilho).toBe('clique');
    expect(element.shadowRoot.querySelector('.ui-tooltip').className).toContain('ui-tooltip--baixo');
  });
});
