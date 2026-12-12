import { describe, it, expect, beforeEach } from 'vitest';
import './ui-segmented';
import { UISegmented } from './ui-segmented';

const opcoes = [
  { valor: 'a', rotulo: 'A' },
  { valor: 'b', rotulo: 'B' }
];

function criar(attrs: Record<string, string> = {}): UISegmented {
  const el = document.createElement('ui-segmented') as UISegmented;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.opcoes = opcoes;
  document.body.appendChild(el);
  return el;
}

describe('<ui-segmented> - regressões de dimensionamento', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('tamanho hostil nunca vira classe CSS arbitrária (cai em md)', () => {
    const el = criar({ tamanho: 'x" onclick="alert(1) injetada' });
    const base = el.shadowRoot!.querySelector('.ui-segmented')!;
    expect(base.className).toBe('ui-segmented ui-segmented--md');
  });

  it('densidade e sinônimos escolhem o tamanho visual', () => {
    expect(criar({ densidade: 'compacta' }).shadowRoot!.querySelector('.ui-segmented')!.classList.contains('ui-segmented--sm')).toBe(true);
    document.body.innerHTML = '';
    expect(criar({ size: 'lg' }).shadowRoot!.querySelector('.ui-segmented')!.classList.contains('ui-segmented--lg')).toBe(true);
  });

  it('segue o contrato --ui-campo-altura: tamanho e altura escrevem a variável no host', () => {
    const el = criar({ tamanho: 'lg' });
    expect(el.style.getPropertyValue('--ui-campo-altura')).toBe('var(--ui-altura-lg, 42px)');
    el.setAttribute('altura', '40');
    expect(el.style.getPropertyValue('--ui-campo-altura')).toBe('40px');
    el.removeAttribute('altura');
    el.removeAttribute('tamanho');
    expect(el.style.getPropertyValue('--ui-campo-altura')).toBe('');
  });

  it('sem atributo de tamanho não escreve a variável (herda da ui-linha / token)', () => {
    const el = criar();
    expect(el.style.getPropertyValue('--ui-campo-altura')).toBe('');
  });

  it('reconectar não duplica opções nem perde o tamanho', () => {
    const el = criar({ tamanho: 'sm' });
    el.remove();
    document.body.appendChild(el);
    expect(el.shadowRoot!.querySelectorAll('.ui-segmented__item').length).toBe(2);
    expect(el.style.getPropertyValue('--ui-campo-altura')).toBe('var(--ui-altura-sm, 26px)');
  });
});

describe('<ui-segmented> - regressões de foco, disabled, slots e entradas hostis', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('alterar valor programaticamente ou resetar formulário não rouba o foco de outro elemento', () => {
    const outroInput = document.createElement('input');
    document.body.appendChild(outroInput);
    outroInput.focus();
    expect(document.activeElement).toBe(outroInput);

    const el = criar({ valor: 'a' });
    expect(document.activeElement).toBe(outroInput);

    el.valor = 'b';
    expect(el.valor).toBe('b');
    expect(document.activeElement).toBe(outroInput);

    el.formResetCallback();
    expect(el.valor).toBe('a');
    expect(document.activeElement).toBe(outroInput);
  });

  it('syncState preserva o estado disabled individual de cada opção', () => {
    const el = document.createElement('ui-segmented') as UISegmented;
    el.opcoes = [
      { valor: 'a', rotulo: 'A' },
      { valor: 'b', rotulo: 'B', disabled: true },
      { valor: 'c', rotulo: 'C' }
    ];
    document.body.appendChild(el);

    const botoes = () => Array.from(el.shadowRoot!.querySelectorAll('.ui-segmented__item')) as HTMLButtonElement[];
    expect(botoes().map((b) => b.disabled)).toEqual([false, true, false]);

    // Mudar atributo que dispara syncState() não deve reabilitar a opção B
    el.setAttribute('tamanho', 'lg');
    expect(botoes().map((b) => b.disabled)).toEqual([false, true, false]);

    // Desabilitar e reabilitar o componente inteiro deve restaurar o disabled individual de B
    el.disabled = true;
    expect(botoes().map((b) => b.disabled)).toEqual([true, true, true]);
    el.disabled = false;
    expect(botoes().map((b) => b.disabled)).toEqual([false, true, false]);
  });

  it('sem seleção inicial mantém o primeiro botão habilitado acessível via Tab e ArrowLeft vai para o último', () => {
    const el = document.createElement('ui-segmented') as UISegmented;
    el.setAttribute('sem-selecao-inicial', '');
    el.opcoes = [
      { valor: 'a', rotulo: 'A', disabled: true },
      { valor: 'b', rotulo: 'B' },
      { valor: 'c', rotulo: 'C' }
    ];
    document.body.appendChild(el);

    const botoes = Array.from(el.shadowRoot!.querySelectorAll('.ui-segmented__item')) as HTMLButtonElement[];
    expect(botoes.map((b) => b.tabIndex)).toEqual([-1, 0, -1]);

    const container = el.shadowRoot!.querySelector('.ui-segmented') as HTMLElement;
    container.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(el.valor).toBe('c');
  });

  it('entradas hostis em opcoes e valor nunca lançam exceção', () => {
    const el = document.createElement('ui-segmented') as UISegmented;
    document.body.appendChild(el);

    expect(() => {
      el.opcoes = null as unknown as [];
      el.opcoes = [null, undefined, { valor: 'ok', rotulo: 'OK' }] as unknown as [];
      el.valor = null as unknown as string;
      el.selecionarIndice(NaN);
      el.selecionarIndice(-1);
      el.selecionarIndice(999);
    }).not.toThrow();

    expect(el.shadowRoot!.querySelectorAll('.ui-segmented__item').length).toBe(1);
    expect(el.valor).toBe('');
  });

  it('alterações dinâmicas nos filhos do slot atualizam as opções renderizadas', async () => {
    const el = document.createElement('ui-segmented') as UISegmented;
    el.innerHTML = '<span valor="1">Um</span><span valor="2">Dois</span>';
    document.body.appendChild(el);
    expect(el.shadowRoot!.querySelectorAll('.ui-segmented__item').length).toBe(2);

    const terceiro = document.createElement('span');
    terceiro.setAttribute('valor', '3');
    terceiro.textContent = 'Três';
    el.appendChild(terceiro);

    // slotchange é assíncrono em alguns ambientes DOM
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));

    expect(el.shadowRoot!.querySelectorAll('.ui-segmented__item').length).toBe(3);
  });
});
