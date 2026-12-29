import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/prancha';
import type { UIEditorPrancha } from '../src/components/ui-editor-prancha';
import { BarraFerramentas, interpretarFerramentas, posicaoDoEditar } from '../src/components/ui-canvas-cad/cad-ferramentas-barra';

const ler = (p: string) => readFileSync(resolve(__dirname, '../src/components', p), 'utf8');

afterEach(() => { document.body.innerHTML = ''; });

function editor(atributos: Record<string, string> = {}): UIEditorPrancha {
  const ed = document.createElement('ui-editor-prancha') as UIEditorPrancha;
  for (const [k, v] of Object.entries(atributos)) ed.setAttribute(k, v);
  document.body.appendChild(ed);
  return ed;
}
const teclar = (ed: UIEditorPrancha, key: string): void => {
  ed.prancha.shadowRoot!.getElementById('viewport')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
};
const idsDaPaleta = (ed: UIEditorPrancha): string[] => {
  const lista = (ed.shadowRoot!.getElementById('paleta') as unknown as { ferramentas: Array<{ id: string; filhos?: Array<{ id: string }> }> }).ferramentas;
  return lista.flatMap((i) => (i.filhos ? i.filhos.map((f) => f.id) : [i.id]));
};

describe('editor de prancha: mostrar e ocultar', () => {
  it('expõe ::part() na paleta, nos painéis e nos botões', () => {
    const raiz = editor().shadowRoot!;
    for (const id of ['paleta', 'camadas', 'propriedades', 'cancelar', 'concluir']) {
      expect(raiz.getElementById(id)!.getAttribute('part'), id).toBe(id);
    }
  });

  it('a folha esconde cada peça pelo atributo', () => {
    const css = ler('ui-editor-prancha/ui-editor-prancha.css');
    for (const a of ['sem-paleta', 'sem-camadas', 'sem-propriedades', 'sem-barra', 'sem-acoes']) expect(css).toContain(`:host([${a}])`);
  });

  it('sem barra e com a lateral em gaveta, o botão "Propriedades" continua acessível', () => {
    const barra = (ed: UIEditorPrancha) => ed.shadowRoot!.getElementById('barra')!;
    expect(barra(editor({ 'sem-barra': '', lateral: 'fixa' })).hidden).toBe(true);
    expect(barra(editor({ 'sem-barra': '', lateral: 'gaveta' })).hidden).toBe(false);
    expect(barra(editor({ 'sem-barra': '', lateral: 'gaveta', 'sem-camadas': '', 'sem-propriedades': '' })).hidden).toBe(true);
  });

  it('ferramentas= limita a paleta e os atalhos de teclado', () => {
    const ed = editor({ ferramentas: 'selecao retangulo texto xyz' });
    expect(idsDaPaleta(ed)).toEqual(['selecao', 'texto', 'retangulo']);
    teclar(ed, 'l'); // elipse: fora da lista
    expect(ed.prancha.ferramenta).toBe('selecao');
    teclar(ed, 'm');
    expect(ed.prancha.ferramenta).toBe('retangulo');
    ed.setAttribute('ferramentas', 'elipse');
    expect(ed.prancha.ferramenta).toBe('elipse'); // a ativa saiu da lista: vai para a primeira permitida
    ed.removeAttribute('ferramentas');
    expect(idsDaPaleta(ed).length).toBeGreaterThan(10);
    teclar(ed, 'h');
    expect(ed.prancha.ferramenta).toBe('mao');
  });
});

describe('barra de desenho do CAD', () => {
  const montar = (valor: string, rotulos?: unknown) => {
    const raiz = document.createElement('div');
    document.body.appendChild(raiz);
    const barra = new BarraFerramentas({ raiz, aoEscolher: vi.fn(), aoEditar: vi.fn() });
    barra.definirRotulos(rotulos);
    barra.montar(interpretarFerramentas(valor), true, posicaoDoEditar(valor));
    return { raiz, barra, botoes: () => [...raiz.querySelectorAll('button')] };
  };

  it('segue a ordem escrita no atributo, inclusive o "editar"', () => {
    expect(interpretarFerramentas('poligono, linha poligono')).toEqual(['poligono', 'linha']);
    expect(montar('offset editar ponto').botoes().map((b) => b.textContent)).toEqual(['Offset', 'Editar', 'Ponto']);
    expect(montar('ponto linha').botoes().map((b) => b.textContent)).toEqual(['Ponto', 'Linha', 'Editar']);
  });

  it('rotulos trocam texto e ícone; SVG é higienizado e entrada inválida não quebra', () => {
    const { botoes } = montar('ponto linha', {
      ponto: { texto: 'Marco' },
      linha: { texto: '', icone: '<svg onload="x()"><path d="M0 0h1"/><script>x()</script></svg>' },
      editar: 7
    });
    const [ponto, linha, editar] = botoes();
    expect(ponto.textContent).toBe('Marco');
    expect(linha.querySelector('svg path')).not.toBeNull();
    expect(linha.innerHTML).not.toMatch(/script|onload/);
    expect(linha.getAttribute('aria-label')).toBe('Linha');
    expect(editar.textContent).toBe('Editar');
    expect(() => montar('ponto', 'lixo')).not.toThrow();
  });

  it('o painel de camadas abre ao lado da barra, não por baixo', () => {
    expect(ler('ui-canvas-cad/ui-canvas-cad.css')).toContain('left: calc(12px + var(--_cad-barra-largura, 0px))');
    const { raiz, barra } = montar('ponto');
    Object.defineProperty(raiz.querySelector('.cad-draw-toolbar')!, 'offsetWidth', { value: 70, configurable: true });
    barra.medir();
    expect(raiz.style.getPropertyValue('--_cad-barra-largura')).toBe('78px');
    barra.desmontar();
    expect(raiz.style.getPropertyValue('--_cad-barra-largura')).toBe('');
  });

  it('o componente expõe rotulosFerramentas', () => {
    const c = document.createElement('ui-canvas-cad') as HTMLElement & { rotulosFerramentas: unknown };
    c.rotulosFerramentas = { ponto: { texto: 'Marco' } };
    expect(c.rotulosFerramentas).toEqual({ ponto: { texto: 'Marco' } });
  });
});
