// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { MotorFormas } from '../src/gerencigeo-canvas/motor/motor-formas';
import { distSegmentoPx, metrosPorPixel, projetarSimplificado, projetarVertices, simplificarPx } from '../src/gerencigeo-canvas/motor/geometria-px';
import { LIMITE_MIUDA_PX, ZOOM_MAX_MIUDA, nivelDetalhe, projetarMercator } from '../src/gerencigeo-canvas/feature_lod';
import { IndiceEspacial } from '../src/gerencigeo-canvas/feature_indice';
import { PintorCanvas2D, type ContextoFormas2D } from '../src/gerencigeo-canvas/renderers/renderizador_formas';
import type { Feicao, LatLonPar } from '../src/gerencigeo-canvas/feature_types';
import type { ItemDesenho, ListaDesenho, Vista } from '../src/gerencigeo-canvas/motor/tipos';

/*
 * Simplificação e nível de detalhe por zoom no caminho canvas (desempenho com dezenas de milhares de formas):
 * projeção + poda radial + Douglas-Peucker numa passada, forma miúda como retângulo do envelope abaixo do zoom 16,
 * cache por zoom (os últimos visitados) e lista guardada quando a vista cobre a camada. A geometria ORIGINAL continua
 * sendo a do hit-test, da seleção, do snap e da edição.
 */

const mLat = 1 / 111320;
const mLon = 1 / (111320 * Math.cos((23.5 * Math.PI) / 180));
const CENTRO: LatLonPar = [-23.5, -46.6];

function vistaEm(zoom: number, centro: LatLonPar = CENTRO, w = 800, h = 600): Vista {
  const c = projetarMercator(centro[0], centro[1], zoom);
  const esq = c.x - w / 2;
  const topo = c.y - h / 2;
  const escala = 256 * 2 ** zoom;
  const lon = (x: number) => (x / escala) * 360 - 180;
  const lat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / escala))) * 180) / Math.PI;
  return {
    zoom, larguraPx: w, alturaPx: h, dpr: 1, origemPx: { x: esq, y: topo },
    caixa: { minLon: lon(esq), maxLon: lon(esq + w), maxLat: lat(topo), minLat: lat(topo + h) }
  };
}

/** Polígono "redondo" de `n` vértices e raio `raioM` metros. */
function redondo(id: string, lat: number, lon: number, raioM: number, n = 14): Feicao {
  const anel: LatLonPar[] = [];
  for (let v = 0; v < n; v++) {
    const a = (v / n) * Math.PI * 2;
    anel.push([lat + Math.sin(a) * raioM * mLat, lon + Math.cos(a) * raioM * mLon]);
  }
  return { id, camadaId: 'c', propriedades: {}, geometria: { tipo: 'Polygon', aneis: [anel] } };
}

function linha(id: string, lat: number, lon: number, passoM: number, n = 8): Feicao {
  const coords: LatLonPar[] = [];
  for (let v = 0; v < n; v++) coords.push([lat + (v % 2) * passoM * 0.3 * mLat, lon + v * passoM * mLon]);
  return { id, camadaId: 'c', propriedades: {}, geometria: { tipo: 'LineString', coordenadas: coords } };
}

function motorCom(fs: Feicao[]): MotorFormas {
  const m = new MotorFormas();
  m.definirCamada({ id: 'c', zIndex: 1, opacidade: 1, visivel: true, interativo: true, estilo: { corPrimaria: '#38bdf8', espessuraLinha: 1.5 } });
  m.definirFeicoes('c', fs);
  return m;
}

const itens = (l: ListaDesenho): ItemDesenho[] => l.camadas.flatMap((c) => c.itens);
const item = (l: ListaDesenho, id: string): ItemDesenho | undefined => itens(l).find((i) => i.id === id);

/** Maior distância (px) de um vértice da linha original à linha simplificada. */
function desvioMaximo(orig: Float64Array, simp: Float64Array, fechado: boolean): number {
  const n = simp.length >> 1;
  let pior = 0;
  for (let i = 0; i < orig.length; i += 2) {
    let melhor = Infinity;
    const segs = fechado ? n : n - 1;
    for (let s = 0; s < segs; s++) {
      const a = s * 2;
      const b = ((s + 1) % n) * 2;
      melhor = Math.min(melhor, distSegmentoPx(orig[i], orig[i + 1], simp[a], simp[a + 1], simp[b], simp[b + 1]));
    }
    pior = Math.max(pior, melhor);
  }
  return pior;
}

describe('projetarSimplificado: projeção + poda radial + Douglas-Peucker numa passada', () => {
  const anel = redondo('a', CENTRO[0], CENTRO[1], 400, 64).geometria as { aneis: LatLonPar[][] };
  const coords = anel.aneis[0];

  it('o desvio fica dentro da tolerância e nunca há mais vértices que no Douglas-Peucker sobre a projeção completa', () => {
    for (const zoom of [12, 14, 16]) {
      for (const fechado of [true, false]) {
        const completo = projetarVertices(coords, zoom);
        const dp = simplificarPx(completo, 1.2, fechado);
        const fundido = projetarSimplificado(coords, zoom, 1.2, fechado);
        expect(fundido.length).toBeLessThanOrEqual(dp.length);
        // poda radial + DP: cada etapa desvia até a tolerância
        expect(desvioMaximo(completo, fundido, fechado)).toBeLessThanOrEqual(2.4 + 1e-9);
      }
    }
  });

  it('linha aberta mantém o primeiro e o último vértice, mesmo com o fim colado no penúltimo', () => {
    const l: LatLonPar[] = [[0, 0], [0, 0.0001], [0, 0.0002], [0, 0.00020001]];
    const completo = projetarVertices(l, 15);
    const r = projetarSimplificado(l, 15, 1.2, false);
    expect([r[0], r[1]]).toEqual([completo[0], completo[1]]);
    expect([r[r.length - 2], r[r.length - 1]]).toEqual([completo[completo.length - 2], completo[completo.length - 1]]);
  });

  it('anel minúsculo nunca sai com menos de 3 vértices', () => {
    const mini = redondo('m', CENTRO[0], CENTRO[1], 1, 14).geometria as { aneis: LatLonPar[][] };
    const r = projetarSimplificado(mini.aneis[0], 12, 1.2, true);
    expect(r.length / 2).toBeGreaterThanOrEqual(3);
  });

  it('tolerância inválida só projeta; entrada hostil (NaN, vazia) não lança', () => {
    expect(Array.from(projetarSimplificado(coords, 14, 0, true))).toEqual(Array.from(projetarVertices(coords, 14)));
    expect(Array.from(projetarSimplificado(coords, 14, NaN, true))).toEqual(Array.from(projetarVertices(coords, 14)));
    expect(() => projetarSimplificado([], 14, 1.2, true)).not.toThrow();
    expect(() => projetarSimplificado([[NaN, NaN], [1, 1], [2, 2], [NaN, 3]], 14, 1.2, false)).not.toThrow();
  });
});

describe('nível de detalhe por zoom (marca, miúda, forma)', () => {
  it('nivelDetalhe: abaixo de 3 px marca; até LIMITE_MIUDA_PX miúda só abaixo do zoom 16; caixa inválida é forma', () => {
    const caixaDe = (m: number) => ({ minLat: CENTRO[0], maxLat: CENTRO[0] + m * mLat, minLon: CENTRO[1], maxLon: CENTRO[1] + m * mLon });
    // zoom 12 a -23,5°: ~35 m/px
    expect(nivelDetalhe(caixaDe(40), 12)).toBe('marca'); // ~1,6 px
    expect(nivelDetalhe(caixaDe(110), 12)).toBe('miuda'); // ~4,4 px
    expect(nivelDetalhe(caixaDe(600), 12)).toBe('forma');
    // a mesma diagonal em px no zoom de trabalho não vira miúda
    expect(nivelDetalhe(caixaDe(110 / 2 ** (ZOOM_MAX_MIUDA - 12)), ZOOM_MAX_MIUDA)).toBe('forma');
    expect(nivelDetalhe(undefined, 12)).toBe('forma');
    expect(nivelDetalhe({ minLat: NaN, maxLat: 1, minLon: 0, maxLon: 1 }, 12)).toBe('forma');
    expect(LIMITE_MIUDA_PX).toBeGreaterThan(3);
  });

  it('polígono miúdo vira `caixa` (envelope em px); no zoom 16 é o polígono inteiro, com todos os vértices', () => {
    const f = redondo('p', CENTRO[0], CENTRO[1], 45); // diagonal ~127 m: ~3,6 px em z12, ~58 px em z16
    const m = motorCom([f]);
    const z12 = item(m.listaDesenho(vistaEm(12)), 'p')!;
    expect(z12.forma).toBe('caixa');
    expect(z12.geometriaEmPx).toHaveLength(1);
    const [x0, y0, x1, y1] = Array.from(z12.geometriaEmPx[0]);
    expect(x1).toBeGreaterThan(x0);
    expect(y1).toBeGreaterThan(y0);
    expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(LIMITE_MIUDA_PX);
    expect(m.estatisticas('c')!.miudas).toBe(1);
    const z16 = item(m.listaDesenho(vistaEm(16)), 'p')!;
    expect(z16.forma).toBe('poligono');
    expect(z16.geometriaEmPx[0].length / 2).toBe(14); // ZOOM ≥ 16: nada de miúda; o anel de 14 vértices sobrevive ao DP
    expect(m.estatisticas('c')!.miudas).toBe(0);
  });

  it('linha miúda é simplificada mesmo com menos de 9 vértices; acima do limite fica inteira', () => {
    const l = linha('l', CENTRO[0], CENTRO[1], 12, 8); // ~84 m: ~2,4–3,5 px em z12 (miúda ou marca), longa em z16
    const m = motorCom([l]);
    m.definirQualidade({ limiteMarcaPx: 1 }); // força o nível miúdo para esta linha em z12
    const z12 = item(m.listaDesenho(vistaEm(12)), 'l')!;
    expect(z12.forma).toBe('linha');
    expect(z12.geometriaEmPx[0].length / 2).toBeLessThan(8);
    const z16 = item(m.listaDesenho(vistaEm(16)), 'l')!;
    expect(z16.geometriaEmPx[0].length / 2).toBe(8);
  });

  it('hit-test, consulta por caixa e seleção usam a geometria ORIGINAL; a sobreposição desenha a selecionada inteira', () => {
    const f = redondo('p', CENTRO[0], CENTRO[1], 45);
    const m = motorCom([f]);
    const v = vistaEm(12);
    expect(item(m.listaDesenho(v), 'p')!.forma).toBe('caixa');
    const achadas = m.consultarCaixa('c', { minLat: CENTRO[0] - 1e-4, maxLat: CENTRO[0] + 1e-4, minLon: CENTRO[1] - 1e-4, maxLon: CENTRO[1] + 1e-4 });
    expect(achadas).toEqual([f]); // o mesmo objeto, com os 14 vértices
    expect((m.feicao('c', 'p')!.geometria as { aneis: LatLonPar[][] }).aneis[0]).toHaveLength(14);
    m.selecionar('c', ['p']);
    const sob = m.listaSobreposicao('c', v)!;
    expect(sob.itens.map((i) => i.forma)).toEqual(['poligono']);
  });

  it('o pintor pinta a caixa com um fillRect alinhado ao pixel, alargado por meio traço, na cor do traço', () => {
    const chamadas: Array<[string, ...unknown[]]> = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_a, k: string) => (k in _a ? _a[k] : (...args: unknown[]) => { chamadas.push([k, ...args]); }),
      set: (a, k: string, v) => { a[k] = v; chamadas.push([`=${k}`, v]); return true; }
    }) as unknown as ContextoFormas2D;
    const pintor = new PintorCanvas2D({ camada: () => ({ ctx, largura: 100, altura: 100, dpr: 1 }), sobreposicao: () => null });
    const m = motorCom([redondo('p', CENTRO[0], CENTRO[1], 45)]);
    const v = vistaEm(12);
    const lista = m.listaDesenho(v);
    const st = pintor.desenhar(lista, v);
    expect(st.caixas).toBe(1);
    const rect = chamadas.filter(([k]) => k === 'fillRect');
    expect(rect).toHaveLength(1);
    expect(rect[0].slice(1).every((n) => Number.isInteger(n))).toBe(true);
    expect(chamadas.some(([k]) => k === 'stroke' || k === 'fill')).toBe(false); // nenhum caminho antisserrilhado
    expect(chamadas).toContainEqual(['=fillStyle', '#38bdf8']);
  });
});

describe('cache por zoom e lista guardada', () => {
  it('ir e voltar de zoom não reprojeta: a mesma geometria (mesmo array) e o LOD não é reavaliado', () => {
    const fs = [redondo('g', CENTRO[0], CENTRO[1], 900), redondo('m', CENTRO[0] + 0.01, CENTRO[1], 45)];
    const m = motorCom(fs);
    const g13 = item(m.listaDesenho(vistaEm(13)), 'g')!.geometriaEmPx[0];
    const lod = m.estatisticas('c')!.avaliacoesLOD;
    m.listaDesenho(vistaEm(14));
    m.listaDesenho(vistaEm(15));
    const depois = m.estatisticas('c')!.avaliacoesLOD;
    expect(item(m.listaDesenho(vistaEm(13)), 'g')!.geometriaEmPx[0]).toBe(g13);
    expect(m.estatisticas('c')!.avaliacoesLOD).toBe(depois); // z13 ainda está em cache
    expect(depois).toBeGreaterThan(lod);
  });

  it('só os zooms mais próximos do atual ficam em cache (5): o mais distante sai e é reprojetado', () => {
    const m = motorCom([redondo('g', CENTRO[0], CENTRO[1], 900)]);
    const g10 = item(m.listaDesenho(vistaEm(10)), 'g')!.geometriaEmPx[0];
    for (const z of [11, 12, 13, 14]) m.listaDesenho(vistaEm(z));
    expect(item(m.listaDesenho(vistaEm(10)), 'g')!.geometriaEmPx[0]).toBe(g10); // 10..14: cabem os cinco
    const g14 = item(m.listaDesenho(vistaEm(14)), 'g')!.geometriaEmPx[0];
    m.listaDesenho(vistaEm(15)); // cheio: sai o mais distante de 15 (o 10), não o visitado há mais tempo
    expect(item(m.listaDesenho(vistaEm(14)), 'g')!.geometriaEmPx[0]).toBe(g14);
    expect(item(m.listaDesenho(vistaEm(10)), 'g')!.geometriaEmPx[0]).not.toBe(g10);
  });

  it('feição alterada noutro zoom não volta com a geometria velha ao retornar a ele (cache de todos os zooms limpo)', () => {
    const a = redondo('a', CENTRO[0], CENTRO[1], 900);
    const m = motorCom([a]);
    const antes = Array.from(item(m.listaDesenho(vistaEm(13)), 'a')!.geometriaEmPx[0]);
    m.listaDesenho(vistaEm(14));
    const movida = redondo('a', CENTRO[0] + 0.002, CENTRO[1], 900);
    m.aplicarDelta('c', [movida], { base: [a], mudadas: [movida], removidas: [] });
    const depois = Array.from(item(m.listaDesenho(vistaEm(13)), 'a')!.geometriaEmPx[0]);
    expect(depois).not.toEqual(antes);
    expect(depois).toEqual(Array.from(item(motorCom([movida]).listaDesenho(vistaEm(13)), 'a')!.geometriaEmPx[0]));
  });

  it('vista que cobre a camada inteira devolve a mesma lista; seleção, destaque, estilo e dados a renovam', () => {
    const fs = Array.from({ length: 50 }, (_, i) => redondo(`p${i}`, CENTRO[0] + (i % 7) * 0.001, CENTRO[1] + Math.floor(i / 7) * 0.001, 45));
    const m = motorCom(fs);
    const v = vistaEm(12);
    const c1 = m.listaDesenho(v).camadas[0];
    expect(m.listaDesenho({ ...v, origemPx: { x: v.origemPx!.x + 5, y: v.origemPx!.y } }).camadas[0]).toBe(c1);
    m.selecionar('c', ['p1']);
    const c2 = m.listaDesenho(v).camadas[0];
    expect(c2).not.toBe(c1);
    expect(c2.itens.find((i) => i.id === 'p1')!.selecionada).toBe(true);
    m.destacar('c', ['p2']);
    const c3 = m.listaDesenho(v).camadas[0];
    expect(c3).not.toBe(c2);
    expect(c3.itens.find((i) => i.id === 'p2')!.destaque).toBe(true);
    m.definirCamada({ id: 'c', zIndex: 1, opacidade: 1, visivel: true, interativo: true, estilo: { corPrimaria: '#ff0000' } });
    const c4 = m.listaDesenho(v).camadas[0];
    expect(c4).not.toBe(c3);
    m.definirFeicoes('c', fs.slice(1));
    const c5 = m.listaDesenho(v).camadas[0];
    expect(c5.itens.some((i) => i.id === 'p0')).toBe(false);
    // vista parcial (não cobre a camada): nunca devolve a lista guardada
    const parcial = vistaEm(16, [CENTRO[0] + 0.003, CENTRO[1] + 0.003], 100, 100);
    expect(m.listaDesenho(parcial).camadas[0].itens.length).toBeLessThan(c5.itens.length);
  });

  it("a passada 'dom' sem candidatas não depende de varrer a camada e concorda com a lista completa", () => {
    const fs: Feicao[] = [
      ...Array.from({ length: 300 }, (_, i) => redondo(`p${i}`, CENTRO[0] + (i % 20) * 0.0005, CENTRO[1] + Math.floor(i / 20) * 0.0005, 30)),
      { id: 'tx', camadaId: 'c', propriedades: {}, geometria: { tipo: 'Text', coordenada: CENTRO, texto: 'oi' } } as unknown as Feicao,
      { ...redondo('rot', CENTRO[0], CENTRO[1] + 0.002, 30), estilo: { mostrarRotulo: true }, propriedades: { nome: 'R' } }
    ];
    const m = motorCom(fs);
    const v = vistaEm(15);
    const dom = itens(m.listaDesenho(v, { parte: 'dom' })).map((i) => i.id).sort();
    const tudo = itens(m.listaDesenho(v)).filter((i) => ['icone', 'texto', 'cluster', 'rotulo', 'curva'].includes(i.forma)).map((i) => i.id).sort();
    expect(dom).toEqual(tudo);
    expect(dom).toContain('tx');
  });
});

describe('índice: envelope', () => {
  it('cobre tudo o que está indexado e acompanha inserções; vazio = null', () => {
    const ix = new IndiceEspacial();
    expect(ix.envelope()).toBeNull();
    ix.construir([redondo('a', 0, 0, 100), redondo('b', 1, 1, 100)]);
    const e1 = ix.envelope()!;
    expect(e1.minLat).toBeLessThan(0);
    expect(e1.maxLat).toBeGreaterThan(1);
    ix.atualizar(redondo('c', 5, 5, 100));
    expect(ix.envelope()!.maxLat).toBeGreaterThan(5);
  });
});

describe('ponto com teto em metros (tamanhoIconeMaxM)', () => {
  const ponto = (estilo: Record<string, unknown>): Feicao =>
    ({ id: 't', camadaId: 'c', propriedades: {}, geometria: { tipo: 'Point', coordenada: CENTRO }, estilo } as Feicao);
  const raio = (m: MotorFormas, z: number): number => item(m.listaDesenho(vistaEm(z)), 't')!.raioPx;

  it('de perto mantém o tamanho em px; de longe encolhe junto com o desenho (não cobre a forma ao redor)', () => {
    const m = motorCom([ponto({ tamanhoIcone: 8, tamanhoIconeMaxM: 1 })]);
    expect(raio(m, 22)).toBeCloseTo(4, 6); // 1 m ocupa muitos px: vale o tamanho em px
    const longe = raio(m, 14);
    expect(longe).toBeLessThan(4);
    expect(longe).toBeCloseTo(0.5 / metrosPorPixel(CENTRO[0], 14), 6);
    expect(raio(m, 13)).toBeCloseTo(longe / 2, 6); // cache por zoom: cada zoom tem o seu raio
  });

  it('sem teto, ou com teto inválido, o ponto fica do mesmo tamanho em px em qualquer zoom', () => {
    for (const teto of [undefined, 0, -3, Number.NaN, Infinity, '2' as unknown as number]) {
      const m = motorCom([ponto({ tamanhoIcone: 8, tamanhoIconeMaxM: teto })]);
      expect(raio(m, 22)).toBeCloseTo(4, 6);
      expect(raio(m, 10)).toBeCloseTo(4, 6);
    }
  });
});
