import { describe, it, expect, vi } from 'vitest';
import { UICanvasCAD } from './ui-canvas-cad';
import type { LatLonPar } from '../../gerencigeo-canvas/feature_types';

async function montar() {
  const el = new UICanvasCAD();
  document.body.appendChild(el);
  await new Promise((r) => setTimeout(r, 30));
  el.getMap()!.setView([-23, -51], 18, { animate: false });
  return el;
}
const cota = { id: 'c1', tipo: 'alinhada' as const, pontos: [[-23, -51], [-23, -50.999]] as LatLonPar[], posicao: [-22.9998, -50.9995] as LatLonPar };
const textos = (el: UICanvasCAD) => [...el.shadowRoot!.querySelectorAll('[data-cota]')].map((n) => n.textContent);
const clicar = (el: UICanvasCAD, lat: number, lng: number) => {
  const map = el.getMap()!;
  const latlng = { lat, lng } as never;
  map.fire('click', { latlng, containerPoint: map.latLngToContainerPoint(latlng) });
};

describe('<ui-canvas-cad> cotas', () => {
  it('cria pela API, desenha, aplica o estilo e remove, com eventos', async () => {
    const el = await montar();
    const ouvir = vi.fn();
    el.addEventListener('cad-cotas-alteradas', ouvir);
    expect(el.adicionarCota(cota)?.id).toBe('c1');
    expect(textos(el)[0]).toMatch(/^102,\d\d m$/);
    el.definirEstiloCota({ casas: 0, sufixo: '' });
    expect(textos(el)[0]).toMatch(/^10[23]$/);
    expect(el.definirCotas([cota, { tipo: 'x' } as never])).toBe(1);
    expect(el.removerCota('c1')).toBe(true);
    expect(textos(el)).toEqual([]);
    expect(ouvir).toHaveBeenCalledTimes(3);
    el.remove();
  });

  it('marca pelo mouse as três ferramentas e sai com Esc', async () => {
    const el = await montar();
    el.definirSnap(false);
    el.definirFerramenta('cota');
    expect(el.ferramentaAtiva).toBe('cota');
    clicar(el, -23, -51);
    clicar(el, -23, -50.999);
    clicar(el, -22.9998, -50.9995);
    el.definirFerramenta('cota-linear');
    clicar(el, -23, -51);
    clicar(el, -22.999, -50.999);
    clicar(el, -22.9985, -50.9995);
    el.definirFerramenta('cota-angular');
    for (const p of [[-23, -51], [-23, -50.999], [-22.999, -51], [-22.9995, -50.9995]]) clicar(el, p[0], p[1]);
    expect(el.obterCotas().map((c) => c.tipo)).toEqual(['alinhada', 'horizontal', 'angular']);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.ferramentaAtiva).toBeNull();
    expect(el.shadowRoot!.querySelector('#cm-gesto-hud')).toBeNull();
    el.remove();
  });

  it('ligar outra ferramenta encerra a cota; comando dal liga', async () => {
    const el = await montar();
    el.digitarComando('dal');
    expect(el.ferramentaAtiva).toBe('cota');
    el.definirFerramenta('medir-distancia');
    expect(el.ferramentaAtiva).toBe('medir-distancia');
    el.remove();
  });
});

describe('<ui-canvas-cad> cota associativa e desfazer', () => {
  const linha = { id: 'l', geometria: { tipo: 'LineString', coordenadas: [[-23, -51], [-23, -50.999]] } };
  const comLinha = async () => {
    const el = await montar();
    el.definirFeicoes('c', [linha]);
    el.adicionarCota(cota);
    return el;
  };

  it('acompanha a feição movida e volta quando a mudança é desfeita', async () => {
    const el = await comLinha();
    expect(el.obterCotas()[0].vinculos?.map((v) => v?.indice)).toEqual([0, 1]);
    const r = el.moverFeicoes([{ camadaId: 'c', id: 'l' }], 10, 20);
    const movida = el.obterCotas()[0];
    expect(movida.pontos[0][0]).toBeGreaterThan(-23);
    expect(movida.posicao[0] - movida.pontos[0][0]).toBeCloseTo(cota.posicao[0] - cota.pontos[0][0], 7);
    if (r.ok) el.desfazerBloco(r.inverso);
    expect(el.obterCotas()[0].pontos).toEqual(cota.pontos);
    expect(el.obterCotas()[0].posicao[0]).toBeCloseTo(cota.posicao[0], 7);
    el.remove();
  });

  it('gira junto, mantendo o afastamento', async () => {
    const el = await comLinha();
    el.girarFeicoes([{ camadaId: 'c', id: 'l' }], 90);
    const c = el.obterCotas()[0];
    expect(c.pontos[0][1]).toBeCloseTo(-50.9995, 5);
    expect(Math.abs(c.posicao[1] - c.pontos[0][1])).toBeGreaterThan(0.00015);
    el.remove();
  });

  it('feição removida não apaga a cota, que volta a acompanhar depois', async () => {
    const el = await comLinha();
    el.removerFeicao('c', 'l');
    expect(el.obterCotas()[0].pontos).toEqual(cota.pontos);
    el.definirFeicoes('c', [{ id: 'l', geometria: { tipo: 'LineString', coordenadas: [[-23, -51], [-23, -50.998]] } }]);
    expect(el.obterCotas()[0].pontos[1]).toEqual([-23, -50.998]);
    el.remove();
  });

  it('criar e apagar cota se desfazem e refazem pelo patch do evento', async () => {
    const el = await montar();
    let inverso: Parameters<UICanvasCAD['desfazerCotas']>[0];
    el.addEventListener('cad-cotas-alteradas', (e) => { inverso = (e as CustomEvent).detail.inverso; });
    el.adicionarCota(cota);
    const refazer = el.desfazerCotas(inverso!)!;
    expect(el.obterCotas()).toHaveLength(0);
    el.desfazerCotas(refazer);
    expect(el.obterCotas()).toHaveLength(1);
    el.removerCota('c1');
    el.desfazerCotas(inverso!);
    expect(el.obterCotas()[0].id).toBe('c1');
    expect(el.desfazerCotas(null as never)).toBeNull();
    el.remove();
  });
});
