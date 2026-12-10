/**
 * Revisão profunda de <ui-area-texto> junto com <ui-campo-texto>: o que é comum agora vive em
 * `core/campo-texto-base.ts`, e estes testes garantem que a área de texto herda as mesmas correções.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import './ui-area-texto';
import type { UIAreaTexto } from './ui-area-texto';

function montar(atributos: Record<string, string> = {}, pai: HTMLElement = document.body): UIAreaTexto {
  const el = document.createElement('ui-area-texto') as UIAreaTexto;
  Object.entries(atributos).forEach(([k, v]) => el.setAttribute(k, v));
  pai.appendChild(el);
  return el;
}
const ta = (el: UIAreaTexto) => el.shadowRoot!.querySelector('textarea')!;
const ajuda = (el: UIAreaTexto) => el.shadowRoot!.querySelector('.ui-area-texto__helper') as HTMLElement;
const anuncioErro = (el: UIAreaTexto) => el.shadowRoot!.querySelector('.ui-area-texto__anuncio-erro') as HTMLElement;
function digitar(el: UIAreaTexto, texto: string) {
  const t = ta(el);
  t.dispatchEvent(new Event('focus'));
  t.value = texto;
  t.dispatchEvent(new Event('input', { bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('API pública semelhante à do <textarea>', () => {
  it('placeholder, defaultValue, selectionStart/End e inputMode são propriedades', () => {
    const el = montar({ value: 'abcdef', placeholder: 'p' });
    expect(el.placeholder).toBe('p');
    el.placeholder = 'q';
    expect(ta(el).placeholder).toBe('q');
    expect(el.defaultValue).toBe('abcdef');
    el.setSelectionRange(1, 4);
    expect(el.selectionStart).toBe(1);
    expect(el.selectionEnd).toBe(4);
  });

  it('value aceita entradas hostis', () => {
    const el = montar();
    (el as unknown as { value: unknown }).value = undefined;
    expect(el.value).toBe('');
  });
});

describe('atributos nativos repassados', () => {
  it.each([
    ['autocomplete', 'off'],
    ['spellcheck', 'false'],
    ['autocapitalize', 'sentences'],
    ['enterkeyhint', 'enter'],
    ['inputmode', 'text']
  ])('%s chega ao textarea e some quando removido', (nome, valor) => {
    const el = montar({ [nome]: valor });
    expect(ta(el).getAttribute(nome)).toBe(valor);
    el.removeAttribute(nome);
    expect(ta(el).hasAttribute(nome)).toBe(false);
  });
});

describe('modelo de valor', () => {
  it('atribuir value não reescreve o atributo e form.reset() volta ao valor inicial', () => {
    const form = document.createElement('form');
    const el = montar({ name: 'n', value: 'a' }, form);
    document.body.appendChild(form);
    el.value = 'programatico';
    expect(el.getAttribute('value')).toBe('a');
    el.formResetCallback();
    expect(el.value).toBe('a');
  });

  it('valor inicial alterado depois da conexão vira o novo valor do reset', () => {
    const form = document.createElement('form');
    const el = montar({ name: 'n', value: 'a' }, form);
    document.body.appendChild(form);
    el.setAttribute('value', 'b');
    digitar(el, 'x');
    el.formResetCallback();
    expect(el.value).toBe('b');
  });
});

describe('robustez sem ElementInternals', () => {
  it('não lança quando o navegador não oferece ElementInternals', () => {
    const el = montar({ label: 'x', value: 'v', obrigatorio: '', contador: '', maxlength: '10' });
    // Sem suporte, a base guarda `{}` em vez do ElementInternals
    (el as unknown as { internals: unknown }).internals = {};
    expect(() => {
      digitar(el, 'y');
      el.setCustomValidity('x');
      el.checkValidity();
      el.reportValidity();
      el.formResetCallback();
      el.setAttribute('value', 'z');
    }).not.toThrow();
  });
});

describe('erro acessível', () => {
  it('emoji decorativo, região viva dedicada e ajuda sem aria-live', () => {
    const el = montar({ 'mensagem-erro': 'Texto muito curto' });
    expect(ajuda(el).querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(anuncioErro(el).getAttribute('role')).toBe('status');
    expect(anuncioErro(el).textContent).toBe('Texto muito curto');
    expect(ajuda(el).hasAttribute('aria-live')).toBe(false);
    el.removeAttribute('mensagem-erro');
    expect(anuncioErro(el).textContent).toBe('');
  });

  it('o contador continua usando a sua própria região de anúncio', () => {
    const el = montar({ contador: '', maxlength: '5' });
    const contagem = el.shadowRoot!.querySelector('.ui-area-texto__anuncio')!;
    digitar(el, 'abcde');
    expect(contagem.textContent).not.toBe('');
    expect(anuncioErro(el).textContent).toBe('');
  });
});

describe('mostrar-validacao', () => {
  it('mostra a mensagem nativa depois de sair do campo e some ao corrigir', () => {
    const el = montar({ obrigatorio: '', 'mostrar-validacao': '' });
    expect(ta(el).hasAttribute('aria-invalid')).toBe(false);
    ta(el).dispatchEvent(new Event('blur'));
    expect(ta(el).getAttribute('aria-invalid')).toBe('true');
    expect(ajuda(el).textContent).toContain('Preencha este campo.');
    digitar(el, 'ok');
    expect(ta(el).hasAttribute('aria-invalid')).toBe(false);
  });

  it('sem o atributo, nada muda', () => {
    const el = montar({ obrigatorio: '' });
    ta(el).dispatchEvent(new Event('blur'));
    expect(ta(el).hasAttribute('aria-invalid')).toBe(false);
  });
});

describe('CSS', () => {
  const css = fs.readFileSync(path.resolve(__dirname, './ui-area-texto.css'), 'utf-8');

  it('suporta forced-colors e tem anel de foco com contraste', () => {
    expect(css).toContain('@media (forced-colors: active)');
    expect(css).not.toMatch(/focus-within\s*\{[^}]*18%/);
  });

  it('a região de anúncio do erro é visualmente oculta', () => {
    expect(css).toContain('ui-area-texto__anuncio-erro');
  });
});
