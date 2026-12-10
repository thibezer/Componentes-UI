/**
 * Revisão profunda de <ui-campo-texto> (Camada C do AGENTS.md): cada teste nasceu de um defeito
 * encontrado na leitura do código e falhava antes da correção.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import './ui-campo-texto';
import type { UICampoTexto } from './ui-campo-texto';

function montar(atributos: Record<string, string> = {}, pai: HTMLElement = document.body): UICampoTexto {
  const el = document.createElement('ui-campo-texto') as UICampoTexto;
  Object.entries(atributos).forEach(([k, v]) => el.setAttribute(k, v));
  pai.appendChild(el);
  return el;
}
const input = (el: UICampoTexto) => el.shadowRoot!.querySelector('input')!;
const icone = (el: UICampoTexto) => el.shadowRoot!.querySelector('.ui-campo-texto__icone--direita') as HTMLElement;
const ajuda = (el: UICampoTexto) => el.shadowRoot!.querySelector('.ui-campo-texto__helper') as HTMLElement;
const anuncioErro = (el: UICampoTexto) => el.shadowRoot!.querySelector('.ui-campo-texto__anuncio-erro') as HTMLElement;
function digitar(el: UICampoTexto, texto: string) {
  const i = input(el);
  i.dispatchEvent(new Event('focus'));
  i.value = texto;
  i.dispatchEvent(new Event('input', { bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('senha', () => {
  it('type="password" (sem o atributo tipo) alterna a visibilidade ao clicar no ícone', () => {
    const el = montar({ type: 'password' });
    expect(input(el).type).toBe('password');
    icone(el).click();
    expect(input(el).type).toBe('text');
    icone(el).click();
    expect(input(el).type).toBe('password');
  });

  it('alternar-senha em campo que não é senha não vira botão nem muda o tipo', () => {
    const el = montar({ tipo: 'text', 'alternar-senha': '' });
    expect(icone(el).getAttribute('role')).toBeNull();
    icone(el).click();
    expect(input(el).type).toBe('text');
  });

  it('o aria-label do botão acompanha o estado depois de alternar', () => {
    const el = montar({ tipo: 'password' });
    expect(icone(el).getAttribute('aria-label')).toBe('Exibir senha');
    el.alternarVisibilidadeSenha();
    expect(icone(el).getAttribute('aria-label')).toBe('Ocultar senha');
  });

  it('ui-toggle-senha informa o novo estado', () => {
    const el = montar({ tipo: 'password' });
    const espiao = vi.fn();
    el.addEventListener('ui-toggle-senha', espiao);
    el.alternarVisibilidadeSenha();
    el.alternarVisibilidadeSenha();
    expect(espiao.mock.calls.map((c) => c[0].detail.visivel)).toEqual([true, false]);
  });

  it('senha sem ícone fornecido ganha um ícone padrão (svg) que troca ao alternar', () => {
    const el = montar({ tipo: 'password' });
    const padrao = () => el.shadowRoot!.querySelector('.ui-campo-texto__icone-padrao') as HTMLElement;
    expect(padrao().querySelector('svg')).not.toBeNull();
    expect(padrao().hidden).toBe(false);
    const antes = padrao().innerHTML;
    el.alternarVisibilidadeSenha();
    expect(padrao().innerHTML).not.toBe(antes);
  });

  it('campo comum não tem ícone padrão visível', () => {
    const el = montar();
    const padrao = el.shadowRoot!.querySelector('.ui-campo-texto__icone-padrao') as HTMLElement;
    expect(padrao.hidden).toBe(true);
    expect(padrao.childElementCount).toBe(0);
  });

  it('deixar de ser senha com o texto visível volta ao estado normal e remasca ao voltar a senha', () => {
    const el = montar({ tipo: 'password' });
    el.alternarVisibilidadeSenha();
    el.setAttribute('tipo', 'text');
    expect(input(el).type).toBe('text');
    el.setAttribute('tipo', 'password');
    expect(input(el).type).toBe('password');
  });

  it('o ícone de senha acionado por teclado (Enter e Espaço) alterna', () => {
    const el = montar({ tipo: 'password' });
    icone(el).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(input(el).type).toBe('text');
    icone(el).dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(input(el).type).toBe('password');
  });
});

describe('API pública semelhante à do <input>', () => {
  it('atribuir type não lança e muda o tipo do input interno', () => {
    const el = montar();
    expect(() => {
      el.type = 'email';
    }).not.toThrow();
    expect(input(el).type).toBe('email');
    expect(el.type).toBe('email');
  });

  it('type respeita um atributo tipo já existente', () => {
    const el = montar({ tipo: 'tel' });
    el.type = 'url';
    expect(el.type).toBe('url');
  });

  it('placeholder, readOnly, defaultValue e autocomplete são propriedades', () => {
    const el = montar({ placeholder: 'a', value: 'x' });
    expect(el.placeholder).toBe('a');
    el.placeholder = 'b';
    expect(input(el).placeholder).toBe('b');
    el.readOnly = true;
    expect(input(el).readOnly).toBe(true);
    expect(el.defaultValue).toBe('x');
    el.autocomplete = 'email';
    expect(input(el).getAttribute('autocomplete')).toBe('email');
  });

  it('select(), setSelectionRange e selectionStart/End delegam ao input', () => {
    const el = montar({ value: 'abcdef' });
    el.setSelectionRange(1, 3);
    expect(el.selectionStart).toBe(1);
    expect(el.selectionEnd).toBe(3);
    expect(() => el.select()).not.toThrow();
  });

  it('seleção em tipo que não suporta (number) nunca lança', () => {
    const el = montar({ tipo: 'number' });
    expect(() => el.setSelectionRange(0, 1)).not.toThrow();
    expect(() => el.selectionStart).not.toThrow();
  });

  it('valueAsNumber lê o número do campo number e é NaN em texto', () => {
    const el = montar({ tipo: 'number' });
    digitar(el, '12');
    expect(el.valueAsNumber).toBe(12);
    const texto = montar();
    expect(Number.isNaN(texto.valueAsNumber)).toBe(true);
  });

  it('value aceita entradas hostis sem lançar', () => {
    const el = montar();
    expect(() => {
      (el as unknown as { value: unknown }).value = null;
    }).not.toThrow();
    expect(el.value).toBe('');
    (el as unknown as { value: unknown }).value = 42;
    expect(el.value).toBe('42');
  });

  it('labels expõe os <label> externos associados', () => {
    const rotulo = document.createElement('label');
    rotulo.htmlFor = 'meu-campo';
    rotulo.textContent = 'Nome';
    document.body.appendChild(rotulo);
    const el = montar({ id: 'meu-campo' });
    expect(el.labels).toBeDefined();
  });
});

describe('atributos nativos repassados ao input interno', () => {
  it.each([
    ['autocomplete', 'email'],
    ['inputmode', 'numeric'],
    ['enterkeyhint', 'send'],
    ['spellcheck', 'false'],
    ['autocapitalize', 'none']
  ])('%s chega ao input e some quando removido', (nome, valor) => {
    const el = montar({ [nome]: valor });
    expect(input(el).getAttribute(nome)).toBe(valor);
    el.removeAttribute(nome);
    expect(input(el).hasAttribute(nome)).toBe(false);
  });

  it('name é repassado ao input interno (ajuda o preenchimento automático)', () => {
    const el = montar({ name: 'cpf' });
    expect(input(el).name).toBe('cpf');
  });
});

describe('modelo de valor (atributo = valor inicial, propriedade = valor atual)', () => {
  it('atribuir value não reescreve o atributo value', () => {
    const el = montar({ value: 'inicial' });
    el.value = 'novo';
    expect(el.getAttribute('value')).toBe('inicial');
    expect(el.value).toBe('novo');
  });

  it('form.reset() volta ao valor do atributo, mesmo alterado depois da conexão', () => {
    const form = document.createElement('form');
    const el = montar({ name: 'n', value: 'a' }, form);
    document.body.appendChild(form);
    el.setAttribute('value', 'b');
    digitar(el, 'digitado');
    el.formResetCallback();
    expect(el.value).toBe('b');
  });

  it('form.reset() após atribuir value por código volta ao valor do atributo', () => {
    const form = document.createElement('form');
    const el = montar({ name: 'n', value: 'a' }, form);
    document.body.appendChild(form);
    el.value = 'programatico';
    el.formResetCallback();
    expect(el.value).toBe('a');
    expect(new FormData(form).get('n')).toBe('a');
  });

  it('campo number: valor do atributo inválido não deixa o campo inválido depois de o usuário digitar um número', () => {
    const el = montar({ tipo: 'number', value: 'abc' });
    digitar(el, '5');
    expect(el.checkValidity()).toBe(true);
  });

  it('formStateRestore restaura o valor sem mexer no valor inicial', () => {
    const el = montar({ value: 'a' });
    el.formStateRestoreCallback('restaurado', 'restore');
    expect(el.value).toBe('restaurado');
    expect(el.defaultValue).toBe('a');
  });
});

describe('robustez sem ElementInternals', () => {
  it('não lança quando o navegador não oferece ElementInternals', () => {
    const el = montar({ label: 'x', value: 'v', obrigatorio: '' });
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

describe('erro e ajuda acessíveis', () => {
  it('o emoji de aviso é decorativo e a mensagem fica legível', () => {
    const el = montar({ 'mensagem-erro': 'CPF inválido' });
    const decorativo = ajuda(el).querySelector('[aria-hidden="true"]');
    expect(decorativo).not.toBeNull();
    expect(ajuda(el).textContent).toContain('CPF inválido');
    const lido = Array.from(ajuda(el).childNodes)
      .filter((n) => !(n instanceof Element && n.getAttribute('aria-hidden') === 'true'))
      .map((n) => n.textContent)
      .join('')
      .trim();
    expect(lido).toBe('CPF inválido');
  });

  it('uma região viva sempre presente anuncia o erro e é esvaziada ao corrigir', () => {
    const el = montar();
    expect(anuncioErro(el).getAttribute('role')).toBe('status');
    el.setAttribute('mensagem-erro', 'Obrigatório');
    expect(anuncioErro(el).textContent).toBe('Obrigatório');
    el.removeAttribute('mensagem-erro');
    expect(anuncioErro(el).textContent).toBe('');
  });

  it('a ajuda deixa de ser região viva (o anúncio vem da região dedicada)', () => {
    const el = montar();
    expect(ajuda(el).hasAttribute('aria-live')).toBe(false);
  });

  it('mensagem-erro com HTML continua texto também na região viva', () => {
    const el = montar({ 'mensagem-erro': '<img src=x onerror=1>' });
    expect(el.shadowRoot!.querySelector('img')).toBeNull();
  });
});

describe('mostrar-validacao (mensagem nativa visível, opt-in)', () => {
  it('sem o atributo, campo obrigatório vazio não mostra erro ao sair', () => {
    const el = montar({ obrigatorio: '' });
    input(el).dispatchEvent(new Event('blur'));
    expect(input(el).hasAttribute('aria-invalid')).toBe(false);
  });

  it('com o atributo, mostra a mensagem só depois de sair do campo', () => {
    const el = montar({ obrigatorio: '', 'mostrar-validacao': '' });
    expect(input(el).hasAttribute('aria-invalid')).toBe(false);
    input(el).dispatchEvent(new Event('focus'));
    input(el).dispatchEvent(new Event('blur'));
    expect(input(el).getAttribute('aria-invalid')).toBe('true');
    expect(ajuda(el).textContent).toContain('Preencha este campo.');
  });

  it('some quando o usuário corrige o valor', () => {
    const el = montar({ obrigatorio: '', 'mostrar-validacao': '' });
    input(el).dispatchEvent(new Event('blur'));
    digitar(el, 'ok');
    expect(input(el).hasAttribute('aria-invalid')).toBe(false);
  });

  it('um envio inválido do formulário também revela a mensagem', () => {
    const form = document.createElement('form');
    const el = montar({ obrigatorio: '', 'mostrar-validacao': '', name: 'x' }, form);
    document.body.appendChild(form);
    el.dispatchEvent(new Event('invalid'));
    expect(input(el).getAttribute('aria-invalid')).toBe('true');
  });

  it('mensagem-erro explícita tem prioridade sobre a nativa', () => {
    const el = montar({ obrigatorio: '', 'mostrar-validacao': '', 'mensagem-erro': 'Minha mensagem' });
    expect(ajuda(el).textContent).toContain('Minha mensagem');
  });
});

describe('preenchimento automático sem temporizador', () => {
  it('conectar não agenda sincronização por setTimeout', () => {
    vi.useFakeTimers();
    const el = montar();
    const sync = vi.spyOn(el as unknown as { syncState: () => void }, 'syncState');
    vi.advanceTimersByTime(1000);
    expect(sync).not.toHaveBeenCalled();
  });

  it('animationstart do autofill ressincroniza o rótulo flutuante', () => {
    const el = montar({ label: 'E-mail', 'label-flutuante': '' });
    const rotulo = el.shadowRoot!.querySelector('.ui-campo-texto__label')!;
    expect(rotulo.classList.contains('ui-campo-texto__label--ativa')).toBe(false);
    input(el).value = 'preenchido@x.com';
    input(el).dispatchEvent(new Event('animationstart'));
    expect(rotulo.classList.contains('ui-campo-texto__label--ativa')).toBe(true);
  });
});

describe('CSS', () => {
  const css = fs.readFileSync(path.resolve(__dirname, './ui-campo-texto.css'), 'utf-8');

  it('suporta modo de alto contraste (forced-colors) com contorno visível no foco', () => {
    expect(css).toContain('@media (forced-colors: active)');
  });

  it('o anel de foco tem contraste (não só 18% de opacidade)', () => {
    expect(css).not.toMatch(/ui-campo-texto__wrapper--foco\s*\{[^}]*18%/);
  });

  it('o recorte do rótulo flutuante usa o mesmo fundo do campo focado', () => {
    expect(css).toMatch(/label--ativa\s*\{[^}]*--ui-fundo-card/);
  });

  it('a redução de movimento não cancela a animação usada para detectar autofill', () => {
    expect(css).not.toMatch(/animation:\s*none\s*!important/);
    expect(css).toContain('ui-campo-autofill');
  });

  it('erro, foco e mobile não dependem de !important', () => {
    expect(css).not.toMatch(/wrapper--erro[^}]*!important/);
    expect(css).not.toMatch(/font-size:\s*16px\s*!important/);
  });

  it('o tamanho da fonte do input usa token', () => {
    expect(css).toMatch(/\.ui-campo-texto__input\s*\{[^}]*font-size:\s*var\(--ui-/);
  });

  it('o alvo do ícone clicável tem pelo menos 24px (WCAG 2.5.8)', () => {
    expect(css).toMatch(/icone--clicavel\s*\{[^}]*min-width:\s*24px/);
  });
});
