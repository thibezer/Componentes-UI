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
