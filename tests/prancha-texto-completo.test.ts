import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  caixaDoTexto, definirMedidorTexto, limitesNaFolha, quebrarLinhasTexto
} from '../src/gerencigeo-canvas/prancha/elemento_geometria';
import { criarTexto } from '../src/gerencigeo-canvas/prancha/elemento_criacao';
import { planejarElemento } from '../src/gerencigeo-canvas/prancha/pintura_plano';
import { desenharElementos } from '../src/gerencigeo-canvas/prancha/pintura_canvas';
import { comPropriedade, valorDaPropriedade } from '../src/gerencigeo-canvas/prancha/propriedades';
import { categoriasDePropriedades } from '../src/components/ui-canvas-prancha/prancha-painel-propriedades';
import type { DetalheTextoEdicaoSolicitadaPrancha } from '../src/components/ui-canvas-prancha/tipos';
import type { ElementoGrafico } from '../src/gerencigeo-canvas/prancha/tipos';
import { ContextoGravador } from './prancha-contextos';
import { montar } from './prancha-componente-util';

function textoCom(
  id: string,
  pos: [number, number],
  texto: string,
  tamanho: number,
  extraGeo: Partial<Extract<ElementoGrafico['geometria'], { tipo: 'texto' }>> = {},
  extraEl: Partial<ElementoGrafico> = {}
): ElementoGrafico {
  const base = criarTexto({ id, aparencia: extraEl.aparencia }, pos, texto, tamanho)!;
  return {
    ...base,
    ...extraEl,
    geometria: { ...base.geometria, ...extraGeo } as ElementoGrafico['geometria']
  };
}

afterEach(() => {
  definirMedidorTexto(null);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('quebrarLinhasTexto, contorno e traço em texto', () => {
  it('divide por \\n sem larguraMax e faz word-wrap quando larguraMax > 0', () => {
    expect(quebrarLinhasTexto('a\nb\n\nc', 'sans-serif', 10)).toEqual(['a', 'b', '', 'c']);
    // estimativa: cada char = 0.55 * 10 = 5.5 mm; larguraMax = 25 mm -> cabem até 4 chars por linha
    expect(quebrarLinhasTexto('um dois tres', 'sans-serif', 10, 25)).toEqual(['um', 'dois', 'tres']);
  });

  it('quebra palavra isolada por caractere quando excede larguraMax', () => {
    // 5.5 mm/char, larguraMax = 12 mm -> 2 chars por linha
    expect(quebrarLinhasTexto('abcdef', 'sans-serif', 10, 12)).toEqual(['ab', 'cd', 'ef']);
    // mesmo com larguraMax menor que 1 char, nunca entra em loop infinito
    expect(quebrarLinhasTexto('abc', 'sans-serif', 10, 1)).toEqual(['a', 'b', 'c']);
  });

  it('caixaDoTexto e limitesNaFolha usam quebrarLinhasTexto quando largura > 0', () => {
    const g = { tipo: 'texto' as const, texto: 'um dois tres', tamanho: 10, largura: 25 };
    const caixa = caixaDoTexto(g)!;
    expect(caixa.largura).toBe(25);
    // 3 linhas * 10 * 1.2 = 36 mm
    expect(caixa.altura).toBeCloseTo(36, 9);

    const el = textoCom('t1', [10, 20], 'um dois tres', 10, { largura: 25 });
    expect(limitesNaFolha(el)!.altura).toBeCloseTo(36, 9);
  });

  it('planejarElemento e desenharElementos respeitam quebra e pintam traço com strokeText', () => {
    const el = textoCom(
      't-traco',
      [10, 20],
      'um dois',
      10,
      { largura: 25 },
      { aparencia: { preenchimento: null, traco: { cor: '#ff0000', espessura: 0.5 } } }
    );

    const plano = planejarElemento(el)!;
    expect(plano.texto).not.toBeNull();
    expect(plano.texto!.linhas).toEqual(['um', 'dois']);
    expect(plano.texto!.preencher).toBe(false);
    expect(plano.texto!.traco).toEqual({ cor: '#ff0000', largura: 0.5, opacidade: 1 });

    const ctx = new ContextoGravador();
    const strokeText = vi.fn();
    (ctx as unknown as { strokeText: typeof strokeText }).strokeText = strokeText;
    const est = desenharElementos(ctx, [el]);
    expect(est.textos).toBe(1);
    expect(ctx.chamadas.filter(([n]) => n === 'fillText')).toHaveLength(0);
    expect(strokeText).toHaveBeenCalledTimes(2);
    expect(strokeText).toHaveBeenNthCalledWith(1, 'um', 0, 0);
    expect(strokeText).toHaveBeenNthCalledWith(2, 'dois', 0, 12);
  });
});

describe('propriedades de texto no modelo e painel', () => {
  it('valorDaPropriedade, comPropriedade e desativação de largura <= 0 ou vazia', () => {
    const el = textoCom('t', [0, 0], 'Olá', 10, { fonte: 'Inter', alinhamento: 'centro', largura: 40 });
    expect(valorDaPropriedade(el, 'texto.conteudo')).toBe('Olá');
    expect(valorDaPropriedade(el, 'texto.fonte')).toBe('Inter');
    expect(valorDaPropriedade(el, 'texto.tamanho')).toBe(10);
    expect(valorDaPropriedade(el, 'texto.alinhamento')).toBe('centro');
    expect(valorDaPropriedade(el, 'texto.largura')).toBe(40);

    const e1 = comPropriedade(el, 'texto.conteudo', 'Novo')!;
    expect(e1.geometria.tipo === 'texto' && e1.geometria.texto).toBe('Novo');
    const e2 = comPropriedade(e1, 'texto.fonte', 'monospace')!;
    expect(e2.geometria.tipo === 'texto' && e2.geometria.fonte).toBe('monospace');
    const e3 = comPropriedade(e2, 'texto.tamanho', 14)!;
    expect(e3.geometria.tipo === 'texto' && e3.geometria.tamanho).toBe(14);
    const e4 = comPropriedade(e3, 'texto.alinhamento', 'direita')!;
    expect(e4.geometria.tipo === 'texto' && e4.geometria.alinhamento).toBe('direita');

    // largura <= 0 ou vazia remove largura
    const semLargura0 = comPropriedade(e4, 'texto.largura', 0)!;
    expect(semLargura0.geometria.tipo === 'texto' && semLargura0.geometria.largura).toBeUndefined();
    const semLarguraVazia = comPropriedade(e4, 'texto.largura', '')!;
    expect(semLarguraVazia.geometria.tipo === 'texto' && semLarguraVazia.geometria.largura).toBeUndefined();
    expect(comPropriedade(e4, 'texto.tamanho', 0)).toBeNull();
  });

  it('categoriasDePropriedades inclui categoria Texto e aplicarPropriedade atualiza seleção', () => {
    const { el } = montar();
    const txt = textoCom('t1', [30, 40], 'Original', 8, { largura: 50 });
    el.definirElementos([txt]);
    el.selecionarElementos(['t1']);

    const cats = el.categoriasDePropriedades();
    const catTexto = cats.find((c) => c.id === 'texto');
    expect(catTexto).toBeDefined();
    expect(catTexto!.aberto).toBe(true);
    expect(catTexto!.propriedades.map((p) => p.id)).toEqual([
      'texto.conteudo', 'texto.fonte', 'texto.tamanho', 'texto.alinhamento', 'texto.largura'
    ]);

    expect(el.aplicarPropriedade('texto.conteudo', 'Editado')).toBe(true);
    expect(el.aplicarPropriedade('texto.tamanho', 12)).toBe(true);
    expect(el.aplicarPropriedade('texto.largura', 0)).toBe(true);

    const atualizado = el.obterElemento('t1')!;
    expect(atualizado.geometria.tipo === 'texto' && atualizado.geometria.texto).toBe('Editado');
    expect(atualizado.geometria.tipo === 'texto' && atualizado.geometria.tamanho).toBe(12);
    expect(atualizado.geometria.tipo === 'texto' && atualizado.geometria.largura).toBeUndefined();

    // categoriasDePropriedades puro
    expect(categoriasDePropriedades([atualizado]).some((c) => c.id === 'texto')).toBe(true);
  });
});

describe('edição inline de texto no canvas', () => {
  it('duplo clique em texto abre textarea inline, Enter confirma com Undo/Redo e Escape cancela', () => {
    const m = montar();
    const txt = textoCom('t1', [40, 50], 'Texto longo para clique', 10, { largura: 60 });
    m.el.definirElementos([txt]);

    // ponto bem no meio da caixa do texto
    m.clicar([60, 48]);
    expect(m.el.selecao).toEqual(['t1']);
    m.clicar([60, 48]);

    const ta = m.el.shadowRoot!.getElementById('editor-texto') as HTMLTextAreaElement;
    expect(ta.hidden).toBe(false);
    expect(ta.value).toBe('Texto longo para clique');
    expect(m.el.ferramenta).toBe('selecao');

    ta.value = 'Alterado no canvas';
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }));
    expect(ta.hidden).toBe(true);
    expect((m.el.obterElemento('t1')!.geometria as { texto: string }).texto).toBe('Alterado no canvas');

    // Undo/Redo funciona
    expect(m.el.desfazer()).toBe(true);
    expect((m.el.obterElemento('t1')!.geometria as { texto: string }).texto).toBe('Texto longo para clique');
    expect(m.el.refazer()).toBe(true);
    expect((m.el.obterElemento('t1')!.geometria as { texto: string }).texto).toBe('Alterado no canvas');

    // Segundo duplo clique + Escape cancela sem alterar
    m.clicar([60, 48]);
    m.clicar([60, 48]);
    expect(ta.hidden).toBe(false);
    ta.value = 'Descartado';
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
    expect(ta.hidden).toBe(true);
    expect((m.el.obterElemento('t1')!.geometria as { texto: string }).texto).toBe('Alterado no canvas');
  });

  it('cancelar prancha-texto-edicao-solicitada impede textarea nativo e permite concluir via detalhe', () => {
    const m = montar();
    const txt = textoCom('t1', [40, 50], 'Antes de editar', 10, { largura: 60 });
    m.el.definirElementos([txt]);

    let detalheCapturado: DetalheTextoEdicaoSolicitadaPrancha | null = null;
    m.el.addEventListener('prancha-texto-edicao-solicitada', (e) => {
      e.preventDefault();
      detalheCapturado = (e as CustomEvent<DetalheTextoEdicaoSolicitadaPrancha>).detail;
    });

    m.clicar([60, 48]);
    m.clicar([60, 48]);

    const ta = m.el.shadowRoot!.getElementById('editor-texto') as HTMLTextAreaElement;
    expect(ta.hidden).toBe(true);
    expect(detalheCapturado).not.toBeNull();
    expect(detalheCapturado!.id).toBe('t1');
    expect(detalheCapturado!.texto).toBe('Antes de editar');

    detalheCapturado!.concluir('Via Host');
    expect((m.el.obterElemento('t1')!.geometria as { texto: string }).texto).toBe('Via Host');
  });

  it('recusa edição de texto em somenteLeitura ou elemento bloqueado', () => {
    const m = montar();
    const txt = textoCom('t1', [40, 50], 'Travado', 10, {}, { bloqueado: true });
    m.el.definirElementos([txt]);
    expect(m.el.iniciarEdicaoTexto('t1')).toBe(false);
    expect(m.ev('prancha-recusa')).toContainEqual({ acao: 'editar-texto', motivo: 'bloqueado', id: 't1' });

    m.el.setAttribute('somente-leitura', '');
    expect(m.el.iniciarEdicaoTexto('t1')).toBe(false);
    expect(m.ev('prancha-recusa')).toContainEqual({ acao: 'editar-texto', motivo: 'somente-leitura', id: 't1' });
  });
});
