import { describe, it, expect, vi } from 'vitest';
import { UICanvasCAD } from './ui-canvas-cad';
import type { LatLonPar } from '../../gerencigeo-canvas/feature_types';

const linha = (id: string, ...coordinates: LatLonPar[]) => ({ id, geometria: { tipo: 'LineString', coordenadas: coordinates } });

async function montar() {
  const el = new UICanvasCAD();
  document.body.appendChild(el);
  await new Promise((r) => setTimeout(r, 30));
  el.definirFeicoes('c', [linha('a', [-23, -51], [-23, -50.99]), linha('corte', [-23.001, -50.995], [-22.999, -50.995])]);
  return el;
}
const coords = (el: UICanvasCAD, id: string) =>
  (el.obterFeicoes('c').find((f) => f.id === id)!.geometria as { coordenadas: LatLonPar[] }).coordenadas;

describe('<ui-canvas-cad> transformar e ajustar', () => {
  it('gira com evento e patch inverso', async () => {
    const el = await montar();
    const ouvir = vi.fn();
    el.addEventListener('cad-feicao-transformada', ouvir);
    const r = el.girarFeicoes([{ camadaId: 'c', id: 'a' }], 90);
    expect(r.ok).toBe(true);
    expect(ouvir).toHaveBeenCalledTimes(1);
    expect(coords(el, 'a')[0][1]).toBeCloseTo(-50.995, 5);
    if (r.ok) el.desfazerBloco(r.inverso);
    expect(coords(el, 'a')[0]).toEqual([-23, -51]);
    el.remove();
  });

  it('espelhar com cópia mantém o original', async () => {
    const el = await montar();
    el.espelharFeicoes([{ camadaId: 'c', id: 'a' }], [-23.01, -51], [-23.01, -50.9], { copiar: true });
    expect(el.obterFeicoes('c')).toHaveLength(3);
    el.remove();
  });

  it('apara no meio do caminho (vira um trecho) e estende de volta', async () => {
    const el = await montar();
    expect(el.apararFeicao('c', 'a', [-23, -50.992]).ok).toBe(true);
    expect(coords(el, 'a')[1][1]).toBeCloseTo(-50.995, 7);
    el.adicionarFeicao('c', linha('longe', [-23.001, -50.98], [-22.999, -50.98]));
    expect(el.estenderFeicao('c', 'a', [-23, -50.995]).ok).toBe(true);
    expect(coords(el, 'a')[1][1]).toBeCloseTo(-50.98, 7);
    expect(el.apararFeicao('c', 'longe', [-23, -50.98]).ok).toBe(true);
    el.remove();
  });

  it('liga e desliga as ferramentas de mouse', async () => {
    const el = await montar();
    expect(el.definirFerramenta('girar')).toMatchObject({ ok: false, motivo: 'sem-selecao' });
    expect(el.definirFerramenta('aparar').ok).toBe(true);
    expect(el.ferramentaAtiva).toBe('aparar');
    el.definirFerramenta(null);
    expect(el.ferramentaAtiva).toBeNull();
    el.selecionarFeicao('c', 'a');
    expect(el.definirFerramenta('escalar').ok).toBe(true);
    expect(el.ferramentaAtiva).toBe('escalar');
    el.remove();
  });

  it('entrada ruim não lança nem altera', async () => {
    const el = await montar();
    expect(el.escalarFeicoes([{ camadaId: 'c', id: 'a' }], -1).ok).toBe(false);
    expect(el.girarFeicoes(null as never, 10).ok).toBe(false);
    expect(el.apararFeicao('c', 'nao-existe', [0, 0]).ok).toBe(false);
    expect(el.estenderFeicao('c', 'a', null as never).ok).toBe(false);
    expect(coords(el, 'a')).toEqual([[-23, -51], [-23, -50.99]]);
    el.remove();
  });
});

describe('<ui-canvas-cad> concordância e chanfro', () => {
  const a = { camadaId: 'c', id: 'a', clique: [-23, -50.998] as LatLonPar };
  const b = { camadaId: 'c', id: 'corte', clique: [-22.9995, -50.995] as LatLonPar };

  it('chanfra duas linhas, cria a ligação e desfaz tudo de uma vez', async () => {
    const el = await montar();
    const r = el.chanfrarFeicoes(a, b, 10);
    expect(r.ok).toBe(true);
    expect(el.obterFeicoes('c')).toHaveLength(3);
    expect(coords(el, 'a')[1][1]).toBeLessThan(-50.995);
    if (r.ok) el.desfazerBloco(r.inverso);
    expect(el.obterFeicoes('c')).toHaveLength(2);
    expect(coords(el, 'a')).toEqual([[-23, -51], [-23, -50.99]]);
    el.remove();
  });

  it('linha de comando define a medida e liga a ferramenta', async () => {
    const el = await montar();
    expect(el.digitarComando('f 8').ok).toBe(true);
    expect(el.ferramentaAtiva).toBe('concordar');
    expect(el.digitarComando('12').ok).toBe(true);
    expect(el.digitarComando('cha 2;3').ok).toBe(true);
    expect(el.ferramentaAtiva).toBe('chanfrar');
    expect(el.digitarComando('f -1').ok).toBe(false);
    expect(el.concordarFeicoes(a, null as never, 5).ok).toBe(false);
    expect(el.concordarFeicoes(a, b, 1e9).ok).toBe(false);
    expect(coords(el, 'a')).toEqual([[-23, -51], [-23, -50.99]]);
    el.remove();
  });
});

describe('<ui-canvas-cad> matriz', () => {
  it('copia em grade, desfaz de uma vez e aceita linha de comando', async () => {
    const el = await montar();
    const refs = [{ camadaId: 'c', id: 'a' }];
    const r = el.matrizFeicoes(refs, { tipo: 'retangular', linhas: 2, colunas: 3, dx: 1500, dy: 100 });
    expect(r.ok).toBe(true);
    expect(el.obterFeicoes('c')).toHaveLength(7);
    if (r.ok) el.desfazerBloco(r.inverso);
    expect(el.obterFeicoes('c')).toHaveLength(2);
    expect(el.matrizFeicoes(refs, null as never).ok).toBe(false);
    el.selecionarFeicao('c', 'a');
    expect(el.digitarComando('ar 2;2;5;5').ok).toBe(true);
    expect(el.ferramentaAtiva).toBe('matriz');
    expect(el.digitarComando('arp 8').ok).toBe(true);
    expect(el.ferramentaAtiva).toBe('matriz-polar');
    expect(el.digitarComando('ar 0').ok).toBe(false);
    el.remove();
  });
});

describe('<ui-canvas-cad> hachura', () => {
  it('aplica só nas áreas, tira com null e desfaz', async () => {
    const el = await montar();
    el.adicionarFeicao('c', { id: 'q', geometria: { tipo: 'Polygon', aneis: [[[-23, -51], [-23, -50.999], [-22.999, -50.999]]] } });
    const estilo = () => el.obterFeicoes('c').find((f) => f.id === 'q')!.estilo;
    const refs = [{ camadaId: 'c', id: 'q' }, { camadaId: 'c', id: 'a' }];
    const r = el.hachurarFeicoes(refs, { angulo: 30, espacamento: 10 });
    expect(r.ok && r.refs).toHaveLength(1);
    expect(estilo()?.hachura).toEqual({ angulo: 30, espacamento: 10 });
    expect(el.hachurarFeicoes(refs, null).ok).toBe(true);
    expect(estilo()?.hachura).toBeNull();
    if (r.ok) el.desfazerBloco(r.inverso);
    expect(estilo()?.hachura).toBeUndefined();
    expect(el.hachurarFeicoes([{ camadaId: 'c', id: 'a' }], {}).ok).toBe(false);
    expect(el.hachurarFeicoes(refs, 'x' as never).ok).toBe(false);
    expect(el.hachurarFeicoes(refs, [] as never).ok).toBe(false);
    expect(el.digitarComando('h 60;12;1').ok).toBe(true);
    expect(el.ferramentaAtiva).toBe('hachura');
    el.remove();
  });
});
