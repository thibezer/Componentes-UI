import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import './ui-icone';
import type { UIIcone } from './ui-icone';
import fs from 'fs';
import path from 'path';

describe('UIIcone', () => {
  let element: UIIcone;

  beforeEach(() => {
    element = document.createElement('ui-icone') as UIIcone;
    document.body.appendChild(element);
  });

  afterEach(() => {
    if (document.body.contains(element)) document.body.removeChild(element);
  });

  it('deve registrar o custom element <ui-icone>', () => {
    expect(customElements.get('ui-icone')).toBeDefined();
  });

  it('deve renderizar ícone nativo SVG conhecido e aceitar alias kebab-case', () => {
    element.setAttribute('nome', 'search');
    expect(element.shadowRoot?.querySelector('svg')).not.toBeNull();

    element.setAttribute('nome', 'eye-off');
    expect(element.shadowRoot?.querySelector('svg')).not.toBeNull();
  });

  it('deve prevenir injeção XSS através do atributo nome', () => {
    const xssPayload = '"><img src=x onerror="alert(1)">';
    element.setAttribute('nome', xssPayload);

    const img = element.shadowRoot?.querySelector('img');
    const script = element.shadowRoot?.querySelector('script');
    expect(img).toBeNull();
    expect(script).toBeNull();
  });

  it('deve higienizar SVG externo via atributo ou propriedade svg contra XSS', () => {
    const svgHostil =
      '<svg viewBox="0 0 24 24" onload="alert(1)"><circle cx="12" cy="12" r="5" onclick="alert(3)"/><script>alert(2)</script><foreignObject><div>xss</div></foreignObject></svg>';
    element.setAttribute('svg', svgHostil);

    const svg = element.shadowRoot?.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('onload')).toBeNull();
    expect(element.shadowRoot?.querySelector('script')).toBeNull();
    expect(element.shadowRoot?.querySelector('foreignObject')).toBeNull();

    const circle = svg?.querySelector('circle');
    expect(circle).not.toBeNull();
    expect(circle?.getAttribute('onclick')).toBeNull();

    element.svg = '<svg viewBox="0 0 10 10"><path d="M0 0h10v10z"></path></svg>';
    expect(element.shadowRoot?.querySelector('path')).not.toBeNull();

    element.svg = 'sem svg valido';
    expect(element.shadowRoot?.querySelector('svg')).toBeNull();
  });

  it('deve aplicar tamanhos padronizados via variável CSS e rejeitar valores inválidos', () => {
    element.setAttribute('tamanho', 'xs');
    expect(element.style.getPropertyValue('--ui-tamanho-icone')).toBe('14px');

    element.setAttribute('tamanho', 'lg');
    expect(element.style.getPropertyValue('--ui-tamanho-icone')).toBe('24px');

    element.setAttribute('tamanho', '36');
    expect(element.style.getPropertyValue('--ui-tamanho-icone')).toBe('36px');

    element.setAttribute('tamanho', '-10');
    expect(element.style.getPropertyValue('--ui-tamanho-icone')).toBe('20px');

    element.setAttribute('tamanho', 'Infinity');
    expect(element.style.getPropertyValue('--ui-tamanho-icone')).toBe('20px');

    element.setAttribute('tamanho', '20px; background: url(javascript:alert(1))');
    expect(element.style.getPropertyValue('--ui-tamanho-icone')).toBe('20px');
  });

  it('deve aplicar atributo cor/color customizado via variável CSS e não vazar cor semântica para --ui-cor-icone', () => {
    element.setAttribute('cor', '#00e08a');
    expect(element.style.getPropertyValue('--ui-cor-icone')).toBe('#00e08a');

    element.setAttribute('cor', 'primaria');
    expect(element.style.getPropertyValue('--ui-cor-icone')).toBe('');

    element.setAttribute('cor', 'red; background: url(https://evil.test)');
    expect(element.style.getPropertyValue('--ui-cor-icone')).toBe('');

    element.removeAttribute('cor');
    expect(element.style.getPropertyValue('--ui-cor-icone')).toBe('');
  });

  it('deve preservar o elemento slot e ignorar espaços em branco no slot ao renderizar nome', () => {
    element.setAttribute('nome', 'search');
    element.textContent = '   \n  ';
    expect(element.shadowRoot?.querySelector('slot')).not.toBeNull();
    expect(element.shadowRoot?.querySelector('svg')).not.toBeNull();

    const customSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    element.replaceChildren(customSvg);
    element.shadowRoot?.querySelector('slot')?.dispatchEvent(new Event('slotchange'));
    expect(element.shadowRoot?.querySelector('.ui-icone__svg svg')).toBeNull();

    element.removeAttribute('nome');
    expect(element.shadowRoot?.querySelector('slot')).not.toBeNull();
  });

  it('deve expor parts base e svg e atualizar acessibilidade dinamicamente', () => {
    const base = element.shadowRoot?.querySelector('[part="base"]');
    const svgPart = element.shadowRoot?.querySelector('[part="svg"]');
    expect(base).not.toBeNull();
    expect(svgPart).not.toBeNull();
    expect(base?.getAttribute('aria-hidden')).toBe('true');

    element.setAttribute('label', 'Buscar');
    expect(base?.hasAttribute('aria-hidden')).toBe(false);
    expect(base?.getAttribute('role')).toBe('img');
    expect(base?.getAttribute('aria-label')).toBe('Buscar');

    element.setAttribute('aria-label', 'Pesquisar registros');
    expect(base?.getAttribute('aria-label')).toBe('Pesquisar registros');

    element.removeAttribute('aria-label');
    element.removeAttribute('label');
    expect(base?.getAttribute('aria-hidden')).toBe('true');
    expect(base?.hasAttribute('role')).toBe(false);
  });

  it('deve suportar desconexão e reconexão idempotente sem duplicar listeners', () => {
    element.setAttribute('nome', 'check');
    document.body.removeChild(element);
    document.body.appendChild(element);
    element.setAttribute('nome', 'bell');
    expect(element.shadowRoot?.querySelector('svg')).not.toBeNull();
  });

  it('deve incluir shape-rendering: geometricPrecision e contain: layout style no CSS', () => {
    const css = fs.readFileSync(path.resolve(__dirname, './ui-icone.css'), 'utf-8');
    expect(css).toContain('shape-rendering: geometricPrecision;');
    expect(css).toContain('contain: layout style;');
  });
});
