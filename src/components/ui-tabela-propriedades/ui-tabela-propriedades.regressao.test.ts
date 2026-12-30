import { describe, it, expect, beforeEach, vi } from 'vitest';
import './ui-tabela-propriedades';
import {
  UITabelaPropriedades,
  UIPainelPropriedades,
  UIPropriedades,
  CategoriaPropriedades,
  SeletorTipoItem,
  avaliarExpressaoMatematica
} from './ui-tabela-propriedades';
import type { UIListaFlutuante } from '../ui-lista-flutuante/ui-lista-flutuante';

const rotuloDe = (lista: UIListaFlutuante) => lista.itens.find((i) => i.id === lista.value)?.label;

function criarPainel(categorias: CategoriaPropriedades[]): UITabelaPropriedades {
  const painel = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
  document.body.appendChild(painel);
  painel.categorias = categorias;
  return painel;
}

const categoriasBase = (): CategoriaPropriedades[] => [{
  id: 'geral',
  titulo: 'Geral',
  propriedades: [
    { id: 'largura', rotulo: 'Largura', tipo: 'numero', valor: 10 },
    { id: 'altura', rotulo: 'Altura', tipo: 'numero', valor: 5 },
    { id: 'modo', rotulo: 'Modo', tipo: 'selecao', valor: 'a', opcoes: [{ id: 'a', rotulo: 'A' }, { id: 'b', rotulo: 'B' }] },
    { id: 'ativo', rotulo: 'Ativo', tipo: 'booleano', valor: false },
    { id: 'cor', rotulo: 'Cor', tipo: 'cor-cad', valor: 'ByLayer' },
    { id: 'nome', rotulo: 'Nome', tipo: 'texto', valor: 'x' }
  ]
}];

const linha = (p: UITabelaPropriedades, id: string) => p.shadowRoot!.querySelector(`[data-prop-id="${id}"]`) as HTMLElement;

describe('ui-tabela-propriedades — regressões', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('re-renderizar (filtro) destaca só as linhas realmente modificadas', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('filtro', '');
    const input = linha(painel, 'largura').querySelector('input')!;
    input.value = '20';
    input.dispatchEvent(new Event('change'));

    const filtro = painel.shadowRoot!.getElementById('filtro-input') as HTMLInputElement;
    filtro.value = 'a';
    filtro.dispatchEvent(new Event('input'));
    filtro.value = '';
    filtro.dispatchEvent(new Event('input'));

    const modificadas = Array.from(painel.shadowRoot!.querySelectorAll('.ui-prop__linha--modificada'))
      .map(el => el.getAttribute('data-prop-id'));
    expect(modificadas).toEqual(['largura']);
  });

  it('scrubber continua do valor atual a cada arrasto', () => {
    const painel = criarPainel(categoriasBase());
    const rotulo = linha(painel, 'altura').querySelector('.ui-prop__col-rotulo') as HTMLElement;
    rotulo.setPointerCapture = () => {};
    rotulo.hasPointerCapture = () => false;
    const arrastar = (dx: number) => {
      rotulo.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 100, pointerId: 1 }));
      rotulo.dispatchEvent(new PointerEvent('pointermove', { clientX: 100 + dx, pointerId: 1 }));
      rotulo.dispatchEvent(new PointerEvent('pointerup', { clientX: 100 + dx, pointerId: 1 }));
    };
    arrastar(100);
    expect(painel.obterValor('altura')).toBe(6);
    arrastar(100);
    expect(painel.obterValor('altura')).toBe(7);
    expect(linha(painel, 'altura').querySelector('input')!.value).toBe('7');
  });

  it('definirValor atualiza a tela de seleção, booleano e cor CAD', () => {
    const painel = criarPainel(categoriasBase());
    painel.definirValor('modo', 'b');
    painel.definirValor('ativo', true);
    painel.definirValor('cor', 'Red');

    expect((linha(painel, 'modo').querySelector('ui-lista-flutuante') as UIListaFlutuante).value).toBe('b');
    expect(linha(painel, 'ativo').querySelector('.ui-prop__booleano-rotulo')!.textContent).toBe('Sim');
    expect(linha(painel, 'ativo').querySelector('[role="checkbox"]')!.getAttribute('aria-checked')).toBe('true');
    expect((linha(painel, 'cor').querySelector('ui-lista-flutuante') as UIListaFlutuante).value).toBe('Red');
  });

  it('valores fora da lista aparecem como são (hex, ACI numérico, opção inexistente)', () => {
    const painel = criarPainel([{
      id: 'c', titulo: 'C', propriedades: [
        { id: 'hex', rotulo: 'Hex', tipo: 'cor-cad', valor: '#ff8800' },
        { id: 'aci', rotulo: 'ACI', tipo: 'cor-cad', valor: 1 },
        { id: 'sel', rotulo: 'Sel', tipo: 'selecao', valor: 'zzz', opcoes: [{ id: 'a', rotulo: 'A' }] }
      ]
    }]);
    const selHex = linha(painel, 'hex').querySelector('ui-lista-flutuante') as UIListaFlutuante;
    expect(selHex.value).toBe('#ff8800');
    expect(rotuloDe(selHex)).toBe('#ff8800');
    expect((linha(painel, 'aci').querySelector('ui-lista-flutuante') as UIListaFlutuante).value).toBe('Red');
    const sel = linha(painel, 'sel').querySelector('ui-lista-flutuante') as UIListaFlutuante;
    expect(sel.value).toBe('zzz');
    expect(painel.obterValor('aci')).toBe(1); // exibir não altera o dado
  });

  it('"Selecionar cor..." nunca fica selecionada e o seletor pode ser reaberto', () => {
    const painel = criarPainel(categoriasBase());
    const select = linha(painel, 'cor').querySelector('ui-lista-flutuante') as UIListaFlutuante;
    const picker = linha(painel, 'cor').querySelector('input[type="color"]') as HTMLInputElement;
    const abrir = vi.fn();
    picker.click = abrir;

    select.value = '__escolher';
    select.dispatchEvent(new Event('change'));
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(select.value).toBe('ByLayer'); // cancelar não deixa o select num estado falso

    picker.value = '#123456';
    picker.dispatchEvent(new Event('change'));
    expect(painel.obterValor('cor')).toBe('#123456');

    select.value = '__escolher';
    select.dispatchEvent(new Event('change'));
    expect(abrir).toHaveBeenCalledTimes(2);
    expect(select.value).toBe('#123456');
  });

  it('voltar ao valor original limpa o estado alterado', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('modo-aplicar', 'manual');
    const input = linha(painel, 'nome').querySelector('input')!;
    input.value = 'y';
    input.dispatchEvent(new Event('change'));
    expect(painel.isDirty).toBe(true);
    input.value = 'x';
    input.dispatchEvent(new Event('change'));
    expect(painel.isDirty).toBe(false);
    expect(linha(painel, 'nome').classList.contains('ui-prop__linha--modificada')).toBe(false);
    expect((painel.shadowRoot!.getElementById('btn-aplicar') as HTMLButtonElement).disabled).toBe(true);
  });

  it('definirValor com o mesmo valor não emite evento nem marca alteração', () => {
    const painel = criarPainel(categoriasBase());
    const espiao = vi.fn();
    painel.addEventListener('ui-propriedade-alterada', espiao);
    painel.definirValor('largura', 10);
    expect(espiao).not.toHaveBeenCalled();
    expect(painel.isDirty).toBe(false);
  });

  it('acoplar devolve o tamanho original e flutuar de novo volta à última posição', () => {
    const painel = criarPainel(categoriasBase());
    painel.style.width = '250px';
    painel.flutuante = true;
    expect(painel.style.width).toBe('300px');
    painel.style.left = '40px';
    painel.style.top = '50px';
    painel.style.width = '410px';

    painel.flutuante = false;
    expect(painel.style.width).toBe('250px');
    expect(painel.style.height).toBe('');
    expect(painel.style.left).toBe('');

    painel.flutuante = true;
    expect([painel.style.left, painel.style.top, painel.style.width]).toEqual(['40px', '50px', '410px']);
  });

  it('duplo clique no cabeçalho da categoria não gera alternância extra', () => {
    const painel = criarPainel(categoriasBase());
    const espiao = vi.fn();
    painel.addEventListener('ui-categoria-toggle', espiao);
    const header = painel.shadowRoot!.querySelector('.ui-prop__categoria-header') as HTMLElement;
    header.click();
    header.click();
    header.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(espiao).toHaveBeenCalledTimes(2);
    expect(header.getAttribute('aria-expanded')).toBe('true');
  });

  it('cabeçalho de categoria e booleano funcionam pelo teclado', () => {
    const painel = criarPainel(categoriasBase());
    const header = painel.shadowRoot!.querySelector('.ui-prop__categoria-header') as HTMLElement;
    expect(header.getAttribute('role')).toBe('button');
    expect(header.tabIndex).toBe(0);
    header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(header.getAttribute('aria-expanded')).toBe('false');

    const booleano = linha(painel, 'ativo').querySelector('[role="checkbox"]') as HTMLElement;
    expect(booleano.tabIndex).toBe(0);
    booleano.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(painel.obterValor('ativo')).toBe(true);
  });

  it('busca mostra resultados de categorias recolhidas', () => {
    const cats = categoriasBase();
    cats[0].aberto = false;
    const painel = criarPainel(cats);
    painel.setAttribute('filtro', '');
    const filtro = painel.shadowRoot!.getElementById('filtro-input') as HTMLInputElement;
    filtro.value = 'larg';
    filtro.dispatchEvent(new Event('input'));
    const cat = painel.shadowRoot!.querySelector('[data-cat-id="geral"]')!;
    expect(cat.classList.contains('ui-prop__categoria--aberta')).toBe(true);
    expect(cats[0].aberto).toBe(false); // estado do usuário preservado

    painel.removeAttribute('filtro'); // esconder o filtro limpa a busca
    expect(filtro.value).toBe('');
    expect(painel.shadowRoot!.querySelectorAll('.ui-prop__linha').length).toBe(6);
  });

  it('mudar o título não recria as linhas (preserva o campo em edição)', () => {
    const painel = criarPainel(categoriasBase());
    const antes = linha(painel, 'nome');
    painel.setAttribute('titulo', 'Outro');
    expect(linha(painel, 'nome')).toBe(antes);
    expect(painel.shadowRoot!.getElementById('header-titulo-texto')!.textContent).toBe('Outro');
  });

  it('ids com aspas não quebram os seletores', () => {
    const painel = criarPainel([{ id: 'c', titulo: 'C', propriedades: [{ id: 'a"b', rotulo: 'AB', tipo: 'texto', valor: '1' }] }]);
    expect(() => painel.definirValor('a"b', '2')).not.toThrow();
    expect((painel.shadowRoot!.querySelector('.ui-prop__linha input') as HTMLInputElement).value).toBe('2');
  });

  it('ícone SVG do tipo é higienizado', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('estilo-visual', 'revit');
    painel.tipos = [{
      id: 't1', rotulo: 'Parede',
      // <script> por último: o parser do happy-dom engole o que vem depois dele dentro de <svg>
      iconeSvg: '<svg onload="alert(1)"><a href="javascript:alert(3)"><rect/></a><use href="https://x.test/a.svg#i"/><path d="M0 0" onclick="x()"/><script>alert(2)</script></svg>'
    }];
    const mini = painel.shadowRoot!.querySelector('.ui-prop__tipo-miniatura')!;
    const html = mini.innerHTML;
    expect(mini.querySelector('svg')).toBeTruthy();
    expect(mini.querySelector('path')).toBeTruthy();
    expect(html).not.toMatch(/script|onload|onclick|javascript:|https:/i);
    expect(mini.querySelector('a')).toBeNull();
  });

  /* ---------- Novas melhorias de robustez e experiência do usuário ---------- */

  it('trata entradas hostis graciosamente sem lançar exceção (Regra #0)', () => {
    const painel = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
    document.body.appendChild(painel);

    // Array com null, objetos sem campos obrigatórios
    expect(() => {
      painel.categorias = [
        null as any,
        undefined as any,
        { id: 'invalida', titulo: null as any, propriedades: [null as any, { id: 'p_sem_rotulo', tipo: 'numero', valor: 42 } as any] }
      ];
    }).not.toThrow();

    expect(() => {
      painel.tipos = [null as any, { id: 't_ok', rotulo: 'Tipo OK' }];
    }).not.toThrow();

    expect(painel.obterValor('p_sem_rotulo')).toBe(42);
  });

  it('redefinirValor restaura o valor original de uma propriedade individual', () => {
    const painel = criarPainel(categoriasBase());
    painel.definirValor('largura', 99);
    expect(painel.obterValor('largura')).toBe(99);
    expect(painel.isDirty).toBe(true);

    painel.redefinirValor('largura');
    expect(painel.obterValor('largura')).toBe(10);
    expect(painel.isDirty).toBe(false);
    expect(linha(painel, 'largura').classList.contains('ui-prop__linha--modificada')).toBe(false);
  });

  it('aplica limites min e max em campos numéricos', () => {
    const painel = criarPainel([{
      id: 'limites',
      titulo: 'Limites',
      propriedades: [
        { id: 'opacidade', rotulo: 'Opacidade', tipo: 'numero', valor: 50, min: 0, max: 100 }
      ]
    }]);

    const input = linha(painel, 'opacidade').querySelector('input')!;
    input.value = '150';
    input.dispatchEvent(new Event('change'));
    expect(painel.obterValor('opacidade')).toBe(100);

    input.value = '-20';
    input.dispatchEvent(new Event('change'));
    expect(painel.obterValor('opacidade')).toBe(0);
  });

  it('suporta botão de limpar filtro e atalho Escape no campo de busca', () => {
    const painel = criarPainel(categoriasBase());
    painel.filtro = true;
    const shadow = painel.shadowRoot!;
    const filtroInput = shadow.getElementById('filtro-input') as HTMLInputElement;
    const btnLimpar = shadow.getElementById('btn-limpar-filtro') as HTMLButtonElement;

    filtroInput.value = 'larg';
    filtroInput.dispatchEvent(new Event('input'));
    expect(btnLimpar.style.display).toBe('inline-flex');

    btnLimpar.click();
    expect(filtroInput.value).toBe('');
    expect(btnLimpar.style.display).toBe('none');

    // Tecla Escape com texto
    filtroInput.value = 'alt';
    filtroInput.dispatchEvent(new Event('input'));
    expect(shadow.querySelectorAll('.ui-prop__linha').length).toBe(1);

    const ev = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    filtroInput.dispatchEvent(ev);
    expect(filtroInput.value).toBe('');
    expect(shadow.querySelectorAll('.ui-prop__linha').length).toBe(6);
  });

  it('busca encontra propriedades pelo título da categoria e exibe estado vazio se nada coincidir', () => {
    const painel = criarPainel(categoriasBase());
    painel.termoBusca = 'geral';
    // Categoria 'Geral' casou: todas as suas 6 propriedades são exibidas
    expect(painel.shadowRoot!.querySelectorAll('.ui-prop__linha').length).toBe(6);

    painel.termoBusca = 'termo_inexistente_xyz';
    const vazio = painel.shadowRoot!.querySelector('.ui-prop__vazio');
    expect(vazio).not.toBeNull();
    expect(vazio?.textContent).toContain('Nenhuma propriedade encontrada');
  });

  it('divisor splitter responde às setas do teclado para acessibilidade (WAI-ARIA)', () => {
    const painel = criarPainel(categoriasBase());
    const shadow = painel.shadowRoot!;
    const splitter = shadow.getElementById('splitter') as HTMLElement;
    expect(splitter.getAttribute('role')).toBe('separator');
    expect(splitter.getAttribute('aria-orientation')).toBe('vertical');

    const antes = painel.larguraRotulo;
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(painel.larguraRotulo).toBe(antes + 2);

    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(painel.larguraRotulo).toBe(antes);

    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(painel.larguraRotulo).toBe(20);

    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(painel.larguraRotulo).toBe(45);
  });

  it('registra classes e Custom Elements aliases com sucesso', () => {
    expect(customElements.get('ui-painel-propriedades')).toBeDefined();
    expect(customElements.get('ui-propriedades')).toBeDefined();

    const elAlias = document.createElement('ui-painel-propriedades');
    expect(elAlias).toBeInstanceOf(UIPainelPropriedades);
    expect(elAlias).toBeInstanceOf(UITabelaPropriedades);

    const elProp = document.createElement('ui-propriedades');
    expect(elProp).toBeInstanceOf(UIPropriedades);
    expect(elProp).toBeInstanceOf(UITabelaPropriedades);
  });
});

describe('avaliarExpressaoMatematica — regressões', () => {
  it('trigonometria em graus', () => {
    expect(avaliarExpressaoMatematica('sin(30)')).toBe(0.5);
    expect(avaliarExpressaoMatematica('cos(90)')).toBe(0);
    expect(avaliarExpressaoMatematica('tan(45)')).toBe(1);
    expect(avaliarExpressaoMatematica('atan(1)')).toBe(45);
    expect(avaliarExpressaoMatematica('asin(0.5)')).toBe(30);
  });

  it('rejeita função desconhecida e parêntese fechado a mais; fecha o que falta no fim', () => {
    expect(avaliarExpressaoMatematica('foo(3)')).toBeNull();
    expect(avaliarExpressaoMatematica('(2+3))')).toBeNull();
    expect(avaliarExpressaoMatematica('(2+3')).toBe(5);
    expect(avaliarExpressaoMatematica('sqrt(16')).toBe(4);
    expect(avaliarExpressaoMatematica('sqrt(16)')).toBe(4);
  });

  it('aceita prefixo de fórmula igual (=) estilo CAD / Revit', () => {
    expect(avaliarExpressaoMatematica('=10.5 * 2 + (4 / 2)')).toBe(23);
    expect(avaliarExpressaoMatematica('= 100 - 25')).toBe(75);
    expect(avaliarExpressaoMatematica('=sqrt(144)')).toBe(12);
  });

  it('avalia notação científica corretamente', () => {
    expect(avaliarExpressaoMatematica('1e3')).toBe(1000);
    expect(avaliarExpressaoMatematica('2.5e2 + 50')).toBe(300);
    expect(avaliarExpressaoMatematica('1e-2')).toBe(0.01);
  });

  it('calcula porcentagens contextuais e compostas com precisão', () => {
    expect(avaliarExpressaoMatematica('100 + 10%')).toBe(110);
    expect(avaliarExpressaoMatematica('100 - 20%')).toBe(80);
    expect(avaliarExpressaoMatematica('100 + 50 * 10%')).toBe(105);
    expect(avaliarExpressaoMatematica('50 * 20%')).toBe(10);
  });

  it('suporta funções matemáticas avançadas (min, max, pow, hypot, atan2, mod, trunc)', () => {
    expect(avaliarExpressaoMatematica('min(10; 20; 5)')).toBe(5);
    expect(avaliarExpressaoMatematica('max(10; 25; 15)')).toBe(25);
    expect(avaliarExpressaoMatematica('pow(2; 4)')).toBe(16);
    expect(avaliarExpressaoMatematica('hypot(3; 4)')).toBe(5);
    expect(avaliarExpressaoMatematica('atan2(1; 1)')).toBe(45);
    expect(avaliarExpressaoMatematica('mod(17; 5)')).toBe(2);
    expect(avaliarExpressaoMatematica('trunc(12.75)')).toBe(12);
  });
});

describe('ui-tabela-propriedades — regressões da revisão profunda', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  const sair = (input: HTMLInputElement) => {
    input.dispatchEvent(new Event('focus'));
    input.dispatchEvent(new Event('change'));
    input.dispatchEvent(new Event('blur'));
  };

  it('focar e sair de um número com mais casas que casasDecimais não altera o valor', () => {
    const painel = criarPainel([{ id: 'g', titulo: 'G', propriedades: [
      { id: 'x', rotulo: 'X', tipo: 'numero', valor: 1.23456, casasDecimais: 2 }
    ] }]);
    const espiao = vi.fn();
    painel.addEventListener('ui-propriedade-alterada', espiao);
    sair(linha(painel, 'x').querySelector('input')!);
    expect(painel.obterValor('x')).toBe(1.23456);
    expect(painel.dirty).toBe(false);
    expect(espiao).not.toHaveBeenCalled();
  });

  it('número guardado como texto ("10") não vira alteração só por passar pelo campo', () => {
    const painel = criarPainel([{ id: 'g', titulo: 'G', propriedades: [
      { id: 'x', rotulo: 'X', tipo: 'numero', valor: '10' }
    ] }]);
    sair(linha(painel, 'x').querySelector('input')!);
    expect(painel.obterValor('x')).toBe('10');
    expect(painel.dirty).toBe(false);
  });

  it('Enter pula os campos de categorias recolhidas', () => {
    const painel = criarPainel([
      { id: 'a', titulo: 'A', propriedades: [{ id: 'a1', rotulo: 'A1', tipo: 'texto', valor: '' }] },
      { id: 'b', titulo: 'B', aberto: false, propriedades: [{ id: 'b1', rotulo: 'B1', tipo: 'texto', valor: '' }] },
      { id: 'c', titulo: 'C', propriedades: [{ id: 'c1', rotulo: 'C1', tipo: 'texto', valor: '' }] }
    ]);
    const a1 = linha(painel, 'a1').querySelector('input')!;
    a1.focus();
    a1.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(painel.shadowRoot!.activeElement).toBe(linha(painel, 'c1').querySelector('input'));
  });

  it('categorias, propriedades e opções hostis não derrubam o painel nem o filtro', () => {
    const painel = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
    document.body.appendChild(painel);
    painel.setAttribute('filtro', '');
    expect(() => {
      painel.categorias = [
        null,
        { id: 'x', titulo: 'X', propriedades: null },
        { id: 'y', titulo: 'Y', propriedades: [null, { id: 'semRotulo', tipo: 'selecao', valor: 1, opcoes: 'lixo' }] }
      ] as unknown as CategoriaPropriedades[];
      const filtro = painel.shadowRoot!.getElementById('filtro-input') as HTMLInputElement;
      filtro.value = 'sem';
      filtro.dispatchEvent(new Event('input'));
    }).not.toThrow();
    expect(linha(painel, 'semRotulo')).toBeTruthy();
  });

  it('busca sem resultado mostra uma mensagem em vez de um painel em branco', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('filtro', '');
    const filtro = painel.shadowRoot!.getElementById('filtro-input') as HTMLInputElement;
    filtro.value = 'inexistente';
    filtro.dispatchEvent(new Event('input'));
    const vazio = painel.shadowRoot!.querySelector('.ui-prop__vazio');
    expect(vazio?.textContent).toContain('inexistente');
  });

  it('somente leitura mostra o rótulo da opção e Sim/Não, não o id cru', () => {
    const painel = criarPainel([{ id: 'g', titulo: 'G', propriedades: [
      { id: 'm', rotulo: 'Modo', tipo: 'selecao', valor: 'a', somenteLeitura: true, opcoes: [{ id: 'a', rotulo: 'Alfa' }] },
      { id: 'b', rotulo: 'Bloq', tipo: 'booleano', valor: true, somenteLeitura: true }
    ] }]);
    expect(linha(painel, 'm').querySelector('.ui-prop__valor-readonly')!.textContent).toBe('Alfa');
    expect(linha(painel, 'b').querySelector('.ui-prop__valor-readonly')!.textContent).toBe('Sim');
  });

  it('tipo de linha com ids numéricos devolve o número, não o texto', () => {
    const painel = criarPainel([{ id: 'g', titulo: 'G', propriedades: [
      { id: 'lt', rotulo: 'Linha', tipo: 'linetype', valor: 1, opcoes: [{ id: 1, rotulo: 'Contínua' }, { id: 2, rotulo: 'Tracejada' }] },
      { id: 'lw', rotulo: 'Espessura', tipo: 'lineweight', valor: 1, opcoes: [{ id: 1, rotulo: 'Fina' }, { id: 2, rotulo: 'Grossa' }] }
    ] }]);
    for (const id of ['lt', 'lw']) {
      const select = linha(painel, id).querySelector('ui-lista-flutuante') as UIListaFlutuante;
      select.value = '2';
      select.dispatchEvent(new Event('change'));
      expect(painel.obterValor(id)).toBe(2);
    }
  });

  it('seletor de tipos: rótulo acessível, entradas nulas ignoradas e tipo exibido refletido', () => {
    const painel = criarPainel(categoriasBase());
    expect(() => {
      painel.tipos = [null, { id: 'p', rotulo: 'Parede' }, { id: 'j', rotulo: 'Janela' }] as unknown as SeletorTipoItem[];
    }).not.toThrow();
    const select = painel.shadowRoot!.querySelector('.ui-prop__tipo-select') as UIListaFlutuante;
    expect(select.getAttribute('aria-label')).toBeTruthy();
    expect(select.itens.length).toBe(2);
    expect(painel.tipoSelecionado).toBe('p');
  });

  describe('persistência e memória de abas/categorias', () => {
    it('funciona independente da ordem de atributos/categorias antes ou depois de conectar ao DOM', () => {
      localStorage.setItem(
        'ui_tabela_propriedades_estado_ordem-props',
        JSON.stringify({ versao: 1, categorias: { geral: false } })
      );

      // Caso 1: categorias atribuídas ANTES de conectar ao DOM com atributos no HTML
      const p1 = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      p1.setAttribute('storage-key', 'ordem-props');
      p1.categorias = categoriasBase();
      document.body.appendChild(p1);
      expect(p1.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);

      // Caso 2: painel já conectado sem persistir="false" no HTML inicial
      document.body.innerHTML = '<ui-tabela-propriedades persistir="false" storage-key="ordem-props"></ui-tabela-propriedades>';
      const p2 = document.body.firstElementChild as UITabelaPropriedades;
      p2.categorias = categoriasBase();
      expect(p2.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);
    });

    it('trocar storage-key dinamicamente recarrega o estado salvo da nova chave', () => {
      localStorage.setItem('ui_tabela_propriedades_estado_chave-a', JSON.stringify({ versao: 1, categorias: { geral: false } }));
      localStorage.setItem('ui_tabela_propriedades_estado_chave-b', JSON.stringify({ versao: 1, categorias: { geral: true } }));

      const painel = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      painel.setAttribute('storage-key', 'chave-a');
      document.body.appendChild(painel);
      painel.categorias = categoriasBase();
      expect(painel.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);

      painel.setAttribute('storage-key', 'chave-b');
      expect(painel.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);
    });

    it('tolera objetos de categoria congelados (Object.freeze) e itens nulos ao alternar e expandir/recolher', () => {
      const congeladas = [
        Object.freeze({
          id: 'geral',
          titulo: 'Geral',
          aberto: true,
          propriedades: [{ id: 'nome', rotulo: 'Nome', tipo: 'texto', valor: 'x' }]
        }),
        null
      ] as unknown as CategoriaPropriedades[];

      const painel = criarPainel(congeladas);
      const btnExpandirTudo = painel.shadowRoot!.getElementById('btn-expandir-tudo') as HTMLButtonElement;

      expect(() => {
        painel.toggleCategoria('geral');
        btnExpandirTudo.click();
        btnExpandirTudo.click();
      }).not.toThrow();

      expect(painel.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
    });

    it('busca temporária abre categoria recolhida na tela sem corromper o estado salvo no storage', () => {
      const painel = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      painel.storageKey = 'busca-preserva-storage';
      painel.setAttribute('filtro', '');
      document.body.appendChild(painel);
      painel.categorias = categoriasBase();

      painel.toggleCategoria('geral');
      expect(JSON.parse(localStorage.getItem('ui_tabela_propriedades_estado_busca-preserva-storage')!).categorias).toEqual({ geral: false });

      const filtro = painel.shadowRoot!.getElementById('filtro-input') as HTMLInputElement;
      filtro.value = 'larg';
      filtro.dispatchEvent(new Event('input'));
      expect(painel.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);

      // Ao limpar o filtro e recarregar em outra instância, "geral" continua fechada
      filtro.value = '';
      filtro.dispatchEvent(new Event('input'));
      expect(painel.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
      expect(JSON.parse(localStorage.getItem('ui_tabela_propriedades_estado_busca-preserva-storage')!).categorias).toEqual({ geral: false });
    });

    it('localStorage corrompido não derruba o painel e é ignorado com degradação graciosa', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      localStorage.setItem('ui_tabela_propriedades_estado_corrompido-props', '{invalido');

      const painel = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      painel.storageKey = 'corrompido-props';
      expect(() => {
        document.body.appendChild(painel);
        painel.categorias = categoriasBase();
      }).not.toThrow();
      expect(painel.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);

      localStorage.setItem('ui_tabela_propriedades_estado_corrompido-props', JSON.stringify({ versao: 1, categorias: { geral: 'talvez' } }));
      const painel2 = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      painel2.storageKey = 'corrompido-props';
      document.body.appendChild(painel2);
      painel2.categorias = categoriasBase();
      expect(painel2.shadowRoot!.querySelector('[data-cat-id="geral"]')!.classList.contains('ui-prop__categoria--aberta')).toBe(true);

      warnSpy.mockRestore();
    });

    it('emite aviso ao conectar 2+ painéis persistentes sem id nem storage-key e limpa ao desconectar', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const p1 = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;
      const p2 = document.createElement('ui-tabela-propriedades') as UITabelaPropriedades;

      document.body.appendChild(p1);
      expect(warnSpy).not.toHaveBeenCalled();

      document.body.appendChild(p2);
      expect(warnSpy).toHaveBeenCalledTimes(1);

      p1.remove();
      p2.remove();
      warnSpy.mockClear();

      document.body.appendChild(p1);
      expect(warnSpy).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });
});

describe('ui-tabela-propriedades — revisão do painel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('valores = … atualiza só os campos que mudaram e preserva o campo em edição', () => {
    const painel = criarPainel(categoriasBase());
    const inputAltura = linha(painel, 'altura').querySelector('input')!;
    inputAltura.focus();
    const linhaAntes = linha(painel, 'largura');
    painel.valores = { largura: 42 };
    expect(linha(painel, 'largura')).toBe(linhaAntes); // linha não foi recriada
    expect((linhaAntes.querySelector('input') as HTMLInputElement).value).toBe('42');
    expect(linha(painel, 'altura').querySelector('input')).toBe(inputAltura);
    expect(painel.isDirty).toBe(false);
  });

  it('valores com chaves de protótipo não contaminam o objeto', () => {
    const painel = criarPainel(categoriasBase());
    painel.valores = JSON.parse('{"__proto__": {"hack": 1}, "largura": 11}');
    expect(painel.obterValor('hack')).toBeUndefined();
    expect(painel.obterValor('largura')).toBe(11);
  });

  it('definirValor de id inexistente é ignorado e não deixa o painel sujo', () => {
    const painel = criarPainel(categoriasBase());
    painel.definirValor('nao-existe', 5);
    expect(painel.isDirty).toBe(false);
  });

  it('-0 não conta como alteração de 0', () => {
    const painel = criarPainel([{ id: 'g', titulo: 'G', propriedades: [{ id: 'z', rotulo: 'Z', tipo: 'numero', valor: 0 }] }]);
    painel.definirValor('z', -0);
    expect(painel.isDirty).toBe(false);
  });

  it('sair do modo manual com edições pendentes aplica e emite ui-aplicar', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('modo-aplicar', 'manual');
    painel.definirValor('largura', 99, false);
    expect(painel.isDirty).toBe(true);
    const ouvinte = vi.fn();
    painel.addEventListener('ui-aplicar', ouvinte);
    painel.removeAttribute('modo-aplicar');
    expect(ouvinte).toHaveBeenCalledTimes(1);
    expect(painel.isDirty).toBe(false);
  });

  it('buscar por "symbol" não casa propriedades com valor misto', () => {
    const painel = criarPainel([{ id: 'g', titulo: 'G', propriedades: [{ id: 'm', rotulo: 'Mista', tipo: 'texto', valor: null, misto: true }] }]);
    painel.termoBusca = 'symbol';
    expect(linha(painel, 'm')).toBeNull();
  });

  it('durante a busca, clicar numa categoria persistida como fechada a fecha de fato quando visível aberta', () => {
    const painel = criarPainel([{ id: 'g', titulo: 'Geral', aberto: false, propriedades: [{ id: 'a', rotulo: 'Alpha', tipo: 'texto', valor: 'x' }] }]);
    painel.termoBusca = 'alpha';
    const cat = painel.shadowRoot!.querySelector('.ui-prop__categoria') as HTMLElement;
    expect(cat.classList.contains('ui-prop__categoria--aberta')).toBe(true);
    (cat.querySelector('.ui-prop__categoria-header') as HTMLElement).click();
    expect(painel.shadowRoot!.querySelector('.ui-prop__categoria')!.classList.contains('ui-prop__categoria--aberta')).toBe(false);
  });

  it('reatribuir o mesmo objeto de categoria mantém o padrão original para limpar()', () => {
    const cats = [{ id: 'g', titulo: 'G', aberto: true, propriedades: [{ id: 'a', rotulo: 'A', tipo: 'texto' as const, valor: 'x' }] }];
    const painel = criarPainel(cats);
    painel.toggleCategoria('g'); // fecha e muta cats[0].aberto
    painel.categorias = cats;
    painel.limparEstadoCategorias();
    expect(painel.obterEstadoCategorias().g).toBe(true);
  });

  it('textos personaliza mensagens fixas', () => {
    const painel = criarPainel([]);
    painel.textos = { vazio: 'Nothing here', aplicar: 'Apply', ajuda: 'Help' };
    expect(painel.shadowRoot!.querySelector('.ui-prop__vazio')!.textContent).toBe('Nothing here');
    expect(painel.shadowRoot!.getElementById('btn-aplicar')!.textContent).toBe('Apply');
    expect(painel.shadowRoot!.getElementById('link-ajuda')!.textContent).toBe('Help');
    painel.textos = { vazio: 42 as unknown as string };
    expect(painel.textos.vazio).toBe('Nenhuma propriedade disponível.');
  });

  it('atributo flutuante definido de fora ganha posição e tamanho', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('flutuante', '');
    expect(painel.style.position).toBe('fixed');
    expect(painel.style.top).toBe('70px');
    expect(painel.style.width).toBe('300px');
    painel.removeAttribute('flutuante');
    expect(painel.style.position).toBe('');
  });

  it('link de ajuda responde à tecla Espaço', () => {
    const painel = criarPainel(categoriasBase());
    const ouvinte = vi.fn();
    painel.addEventListener('ui-ajuda', ouvinte);
    painel.shadowRoot!.getElementById('link-ajuda')!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });

  it('CSS não usa resize nativo nem !important em sombra/raio/z-index do modo flutuante', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/components/ui-tabela-propriedades/ui-tabela-propriedades.css', 'utf-8');
    const bloco = css.slice(css.indexOf(':host([flutuante]) {'), css.indexOf('}', css.indexOf(':host([flutuante]) {')));
    expect(bloco).not.toMatch(/resize:\s*both/);
    expect(bloco).not.toMatch(/(box-shadow|border-radius|z-index)[^;]*!important/);
  });
});

describe('ui-tabela-propriedades — auditoria e robustez', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('editor de texto com valor null ou undefined não suja o painel ao focar/sair nem no Escape', () => {
    const painel = criarPainel([{
      id: 'g',
      titulo: 'Geral',
      propriedades: [
        { id: 'obs', rotulo: 'Obs', tipo: 'texto', valor: null },
        { id: 'nota', rotulo: 'Nota', tipo: 'texto', valor: undefined }
      ]
    }]);
    const spyAlterada = vi.fn();
    painel.addEventListener('ui-propriedade-alterada', spyAlterada);

    const inputObs = linha(painel, 'obs').querySelector('input') as HTMLInputElement;
    inputObs.dispatchEvent(new FocusEvent('focus'));
    inputObs.dispatchEvent(new FocusEvent('blur'));
    expect(painel.obterValor('obs')).toBeNull();
    expect(painel.isDirty).toBe(false);

    inputObs.value = 'rascunho';
    inputObs.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(painel.obterValor('obs')).toBeNull();
    expect(painel.isDirty).toBe(false);

    const inputNota = linha(painel, 'nota').querySelector('input') as HTMLInputElement;
    inputNota.dispatchEvent(new FocusEvent('focus'));
    inputNota.dispatchEvent(new FocusEvent('blur'));
    expect(painel.obterValor('nota')).toBeUndefined();
    expect(painel.isDirty).toBe(false);
    expect(spyAlterada).not.toHaveBeenCalled();
  });

  it('desconectar o painel durante arrasto flutuante ou de splitter limpa listeners e classes de arrasto', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('flutuante', '');
    painel.style.left = '100px';
    painel.style.top = '100px';

    const header = painel.shadowRoot!.getElementById('header') as HTMLElement;
    const splitter = painel.shadowRoot!.getElementById('splitter') as HTMLElement;

    header.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 10, clientY: 10, pointerId: 1, bubbles: true }));
    expect(painel.classList.contains('arrastando')).toBe(true);

    splitter.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 100, pointerId: 2, bubbles: true }));
    expect(splitter.classList.contains('ui-prop__splitter--ativo')).toBe(true);

    painel.remove();
    expect(painel.classList.contains('arrastando')).toBe(false);
    expect(splitter.classList.contains('ui-prop__splitter--ativo')).toBe(false);

    // Reconectar e disparar pointermove sem novo pointerdown não pode mover nem redimensionar
    document.body.appendChild(painel);
    const leftAntes = painel.style.left;
    const larguraAntes = painel.larguraRotuloPorcentagem;
    header.dispatchEvent(new PointerEvent('pointermove', { clientX: 250, clientY: 250, pointerId: 1 }));
    splitter.dispatchEvent(new PointerEvent('pointermove', { clientX: 10, pointerId: 2 }));
    expect(painel.style.left).toBe(leftAntes);
    expect(painel.larguraRotuloPorcentagem).toBe(larguraAntes);
  });

  it('bloqueia chaves de protótipo na renderização e preserva valores undefined ao re-renderizar', () => {
    const painel = criarPainel([{
      id: 'g',
      titulo: 'Geral',
      propriedades: [
        { id: '__proto__', rotulo: 'Proto', tipo: 'texto', valor: 'x' },
        { id: 'constructor', rotulo: 'Ctor', tipo: 'texto', valor: 'y' },
        { id: 'largura', rotulo: 'Largura', tipo: 'numero', valor: 10 }
      ]
    }]);

    expect(linha(painel, '__proto__')).toBeNull();
    expect(linha(painel, 'constructor')).toBeNull();
    expect(({} as Record<string, unknown>).hack).toBeUndefined();

    painel.valores = { largura: undefined };
    painel.termoBusca = 'larg';
    expect(painel.obterValor('largura')).toBeUndefined();
    expect(painel.isDirty).toBe(false);
    expect(linha(painel, 'largura').classList.contains('ui-prop__linha--modificada')).toBe(false);
  });

  it('editor de cor padrão limpa cor anterior da amostra ao mudar para valor não-CSS', () => {
    const painel = criarPainel([{
      id: 'estilo',
      titulo: 'Estilo',
      propriedades: [{ id: 'cor', rotulo: 'Cor', tipo: 'cor', valor: '#ff0000' }]
    }]);
    const amostra = linha(painel, 'cor').querySelector('.ui-prop__cor-amostra') as HTMLElement;
    expect(amostra.style.backgroundColor).not.toBe('');

    painel.definirValor('cor', 'ByLayer');
    expect(amostra.style.backgroundColor).toBe('');
  });

  it('Ctrl+Enter aplica no modo manual com valor pendente e sem aceitar autocomplete incompleto; Shift+Tab não aceita sugestão', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('modo-aplicar', 'manual');

    const spyAplicar = vi.fn();
    painel.addEventListener('ui-aplicar', spyAplicar);

    const inputNum = linha(painel, 'largura').querySelector('input') as HTMLInputElement;
    const inputAlt = linha(painel, 'altura').querySelector('input') as HTMLInputElement;

    // 1. Digita "m" para abrir autocomplete e pressiona Shift+Tab -> não aceita "max("
    inputNum.focus();
    inputNum.value = 'm';
    inputNum.setSelectionRange(1, 1);
    inputNum.dispatchEvent(new Event('input', { bubbles: true }));
    expect(painel.shadowRoot!.querySelector('.ui-prop__ac')).toBeTruthy();

    inputNum.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(inputNum.value).toBe('m');

    // 2. Ctrl+Enter com autocomplete aberto fecha lista sem inserir "max(" e mantém valor anterior ao reverter inválido
    inputNum.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    expect(painel.shadowRoot!.querySelector('.ui-prop__ac')).toBeNull();
    expect(inputNum.value).toBe('10');

    // 3. Digita 75 e pressiona Ctrl+Enter -> confirma 75, emite ui-aplicar e não move foco para o próximo campo
    inputNum.focus();
    inputNum.value = '75';
    inputNum.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    expect(spyAplicar).toHaveBeenCalledTimes(1);
    expect(spyAplicar.mock.calls[0][0].detail.alterados).toEqual({ largura: 75 });
    expect(painel.shadowRoot!.activeElement).not.toBe(inputAlt);
  });

  it('preserva passos numéricos finos no teclado e scrubber e permite arrastar splitter em contêiner estreito', () => {
    const painel = criarPainel([{
      id: 'precisao',
      titulo: 'Precisão',
      propriedades: [
        { id: 'fino', rotulo: 'Fino', tipo: 'numero', valor: 0, passo: 0.00001 },
        { id: 'scrub', rotulo: 'Scrub', tipo: 'numero', valor: 0, passo: 0.01 }
      ]
    }]);

    const inputFino = linha(painel, 'fino').querySelector('input') as HTMLInputElement;
    inputFino.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    expect(painel.obterValor('fino')).toBeCloseTo(0.00001, 8);

    const rotuloScrub = linha(painel, 'scrub').querySelector('.ui-prop__col-rotulo') as HTMLElement;
    rotuloScrub.setPointerCapture = () => {};
    rotuloScrub.hasPointerCapture = () => false;
    rotuloScrub.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 100, pointerId: 1 }));
    rotuloScrub.dispatchEvent(new PointerEvent('pointermove', { clientX: 120, pointerId: 1 }));
    rotuloScrub.dispatchEvent(new PointerEvent('pointerup', { clientX: 120, pointerId: 1 }));
    expect(painel.obterValor('scrub')).toBeCloseTo(0.002, 6);

    const corpo = painel.shadowRoot!.getElementById('corpo') as HTMLElement;
    const splitter = painel.shadowRoot!.getElementById('splitter') as HTMLElement;
    corpo.getBoundingClientRect = () => ({ left: 0, top: 0, right: 160, bottom: 300, width: 160, height: 300, x: 0, y: 0, toJSON: () => ({}) });
    splitter.setPointerCapture = () => {};
    splitter.hasPointerCapture = () => false;
    splitter.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 72, pointerId: 3 }));
    splitter.dispatchEvent(new PointerEvent('pointermove', { clientX: 40, pointerId: 3 }));
    splitter.dispatchEvent(new PointerEvent('pointerup', { clientX: 40, pointerId: 3 }));
    expect(painel.larguraRotuloPorcentagem).toBeCloseTo(25, 1);
  });

  it('avaliarExpressaoMatematica rejeita strings excessivamente longas com segurança', () => {
    const gigante = '1+'.repeat(2000) + '1';
    expect(avaliarExpressaoMatematica(gigante)).toBeNull();
  });

  it('termoBusca programático exibe botão limpar, id dinâmico atualiza storage-key e card Revit aceita teclado', () => {
    const painel = criarPainel(categoriasBase());
    painel.setAttribute('filtro', '');
    painel.termoBusca = 'larg';
    const btnLimpar = painel.shadowRoot!.getElementById('btn-limpar-filtro') as HTMLButtonElement;
    expect(btnLimpar.style.display).toBe('inline-flex');

    painel.id = 'painel-dinamico';
    expect(painel.obterChaveStorageAtual()).toBe('ui_tabela_propriedades_estado_painel-dinamico');

    painel.setAttribute('estilo-visual', 'revit');
    painel.tipos = [{ id: 't1', rotulo: 'Parede', subtipo: '20cm' }];
    const spyEditar = vi.fn();
    painel.addEventListener('ui-editar-tipo-clique', spyEditar);
    const card = painel.shadowRoot!.querySelector('.ui-prop__tipo-revit-card') as HTMLElement;
    expect(card.getAttribute('role')).toBe('button');
    expect(card.tabIndex).toBe(0);
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(spyEditar).toHaveBeenCalledTimes(1);
  });

  it('setters termoBusca e storageKey toleram valores não-string sem lançar exceção', () => {
    const painel = criarPainel(categoriasBase());
    expect(() => {
      (painel as unknown as { termoBusca: unknown }).termoBusca = 123;
      (painel as unknown as { termoBusca: unknown }).termoBusca = null;
      (painel as unknown as { storageKey: unknown }).storageKey = 456;
      (painel as unknown as { storageKey: unknown }).storageKey = { x: 1 };
    }).not.toThrow();
    expect(painel.termoBusca).toBe('');
    expect(painel.storageKey).toBeNull();
  });
});
