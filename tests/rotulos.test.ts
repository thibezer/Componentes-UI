import { describe, expect, it } from 'vitest';
import {
  IndiceColisao, ancoraArea, ancorasLinha, ancorasPonto, estiloRotuloDe, normalizarAngulo, posicionarRotulos, textoParaRotulo,
  type EntradaRotulo
} from '../src/gerencigeo-canvas/rotulos';

const f = (...n: number[]): Float64Array => Float64Array.from(n);
const medir = (t: string): number => t.length * 6;
const cfg = { origemX: 0, origemY: 0, larguraPx: 800, alturaPx: 600, zoom: 15, medir };
const entrada = (id: string, tipo: EntradaRotulo['tipo'], partes: Float64Array[], texto = 'Rua Alfa', extra: Partial<EntradaRotulo['estilo']> = {}, raioPx = 0): EntradaRotulo =>
  ({ id, texto, tipo, partes, raioPx, estilo: { ...estiloRotuloDe(undefined), ...extra } });

describe('rótulos: ângulo e linha', () => {
  it('nunca fica de cabeça para baixo', () => {
    expect(normalizarAngulo(Math.PI)).toBeCloseTo(0);
    expect(normalizarAngulo(Math.PI * 0.75)).toBeCloseTo(-Math.PI / 4);
    expect(normalizarAngulo(-Math.PI * 0.75)).toBeCloseTo(Math.PI / 4);
    expect(normalizarAngulo(NaN)).toBe(0);
  });

  it('linha: texto no meio, no sentido do traço (e legível se o traço vai para a esquerda)', () => {
    const [a] = ancorasLinha([f(0, 0, 200, 0)], 0, 0, 48, 14);
    expect(a.x).toBeCloseTo(100);
    expect(a.angulo).toBeCloseTo(0);
    const [b] = ancorasLinha([f(200, 100, 0, 0)], 0, 0, 48, 14);
    expect(Math.abs(b.angulo)).toBeLessThanOrEqual(Math.PI / 2);
    expect(b.angulo).toBeCloseTo(Math.atan2(100, 200));
  });

  it('linha curta demais para o texto não ganha rótulo', () => {
    expect(ancorasLinha([f(0, 0, 20, 0)], 0, 0, 48, 14)).toEqual([]);
  });

  it('linha: horizontal quando alinhar é falso', () => {
    const [a] = ancorasLinha([f(0, 0, 200, 200)], 0, 0, 48, 14, false);
    expect(a.angulo).toBe(0);
  });

  it('entrada hostil não lança', () => {
    expect(ancorasLinha([f(NaN, NaN, Infinity, 1)], 0, 0, 48, 14)).toEqual([]);
    expect(ancorasLinha([], 0, 0, 48, 14)).toEqual([]);
    expect(ancorasLinha([f(0, 0, 100, 0)], 0, 0, NaN, 14)).toEqual([]);
  });
});

describe('rótulos: área e ponto', () => {
  it('área em "L": o rótulo cai dentro do polígono, não no centro da caixa', () => {
    // L: braço vertical largo à esquerda, braço horizontal fino embaixo
    const L = f(0, 0, 100, 0, 100, 20, 40, 20, 40, 200, 0, 200);
    const a = ancoraArea([L], 0, 0, 20, 10)!;
    expect(a).not.toBeNull();
    expect(a.x).toBeLessThan(40); // no braço largo, não em (50, 100) que é vazio
    expect(a.angulo).toBe(0);
  });

  it('área pequena demais para o texto não ganha rótulo', () => {
    expect(ancoraArea([f(0, 0, 30, 0, 30, 30, 0, 30)], 0, 0, 80, 14)).toBeNull();
  });

  it('área degenerada ou com NaN não lança', () => {
    expect(ancoraArea([f(0, 0, 10, 10)], 0, 0, 10, 10)).toBeNull();
    expect(ancoraArea([f(0, 0, NaN, 0, 5, 5)], 0, 0, 10, 10)).toBeNull();
    expect(ancoraArea([], 0, 0, 10, 10)).toBeNull();
  });

  it('furo: o rótulo não cai no buraco', () => {
    const externo = f(0, 0, 200, 0, 200, 200, 0, 200);
    const furo = f(60, 60, 140, 60, 140, 140, 60, 140);
    const a = ancoraArea([externo, furo], 0, 0, 30, 10)!;
    expect(a).not.toBeNull();
    const dentroDoFuro = a.x > 60 && a.x < 140 && a.y > 60 && a.y < 140;
    expect(dentroDoFuro).toBe(false);
  });

  it('ponto: candidatas começam à direita e respeitam a posição pedida', () => {
    const auto = ancorasPonto(100, 100, 4, 40, 14, 'auto');
    expect(auto[0].x).toBeGreaterThan(100);
    expect(ancorasPonto(100, 100, 4, 40, 14, 'acima')[0].y).toBeLessThan(100);
    expect(ancorasPonto(100, 100, 4, 40, 14, 'centro')).toEqual([{ x: 100, y: 100, angulo: 0 }]);
    expect(ancorasPonto(NaN, 1, 4, 40, 14, 'auto')).toEqual([]);
  });
});

describe('rótulos: colisão', () => {
  it('retângulos que se tocam colidem; girados que só têm as caixas sobrepostas não', () => {
    const idx = new IndiceColisao();
    expect(idx.tentar({ x: 50, y: 50, w: 40, h: 10, ang: 0 })).toBe(true);
    expect(idx.tentar({ x: 60, y: 52, w: 40, h: 10, ang: 0 })).toBe(false);
    expect(idx.tentar({ x: 50, y: 80, w: 40, h: 10, ang: 0 })).toBe(true);
    // faixa diagonal longa e fina: a caixa envolvente cobre (50,50) mas o retângulo girado passa longe
    const idx2 = new IndiceColisao();
    idx2.reservar({ x: 100, y: 100, w: 200, h: 4, ang: Math.PI / 4 });
    expect(idx2.ocupado({ x: 160, y: 60, w: 20, h: 10, ang: 0 })).toBe(false);
    expect(idx2.ocupado({ x: 100, y: 100, w: 20, h: 10, ang: 0 })).toBe(true);
  });

  it('retângulo inválido conta como ocupado e não é reservado', () => {
    const idx = new IndiceColisao();
    expect(idx.ocupado({ x: NaN, y: 0, w: 1, h: 1, ang: 0 })).toBe(true);
    idx.reservar({ x: NaN, y: 0, w: 1, h: 1, ang: 0 });
    expect(idx.tentar({ x: 0, y: 0, w: 1, h: 1, ang: 0 })).toBe(true);
  });
});

describe('rótulos: layout', () => {
  it('maior prioridade ganha o espaço; o outro é omitido', () => {
    const a = entrada('a', 'area', [f(0, 0, 200, 0, 200, 100, 0, 100)], 'Gleba A', { prioridade: 0 });
    const b = entrada('b', 'area', [f(0, 0, 200, 0, 200, 100, 0, 100)], 'Gleba B', { prioridade: 5 });
    const r = posicionarRotulos([a, b], cfg);
    expect(r.map((x) => x.entrada.id)).toEqual(['b']);
  });

  it('rótulo de ponto desvia do símbolo de outro ponto', () => {
    const p1 = entrada('p1', 'ponto', [f(100, 100)], 'Torre 1', {}, 4);
    const p2 = entrada('p2', 'ponto', [f(135, 100)], 'Torre 2', {}, 4);
    const r = posicionarRotulos([p1, p2], cfg);
    expect(r.length).toBe(2);
    const [r1, r2] = r;
    expect(Math.abs(r1.x - r2.x) > 36 || Math.abs(r1.y - r2.y) > 14).toBe(true);
  });

  it('respeita zoomMin, texto vazio, limite e entrada hostil', () => {
    const z = entrada('z', 'ponto', [f(10, 10)], 'X', { zoomMin: 18 });
    const vazio = entrada('v', 'ponto', [f(10, 10)], '');
    const ruim = entrada('r', 'linha', [f(NaN, NaN, NaN, NaN)], 'Rua');
    expect(posicionarRotulos([z, vazio, ruim], cfg)).toEqual([]);
    const muitos = Array.from({ length: 50 }, (_, i) => entrada(`m${i}`, 'ponto', [f(10 + i * 100, 10)], 'Ponto'));
    expect(posicionarRotulos(muitos, { ...cfg, limite: 3 }).length).toBeLessThanOrEqual(3);
    expect(posicionarRotulos([entrada('q', 'ponto', [f(10, 10)])], { ...cfg, larguraPx: NaN })).toEqual([]);
  });

  it('é determinístico e subtrai a origem da vista', () => {
    const l = entrada('l', 'linha', [f(1000, 1000, 1200, 1000)]);
    const a = posicionarRotulos([l], { ...cfg, origemX: 900, origemY: 900 });
    const b = posicionarRotulos([l], { ...cfg, origemX: 900, origemY: 900 });
    expect(a).toEqual(b);
    expect(a[0].x).toBeCloseTo(200);
    expect(a[0].y).toBeCloseTo(100);
  });

  it('descarta rótulo fora do quadro', () => {
    expect(posicionarRotulos([entrada('f', 'ponto', [f(5000, 5000)])], cfg)).toEqual([]);
  });
});

describe('rótulos: texto e estilo', () => {
  it('texto vira uma linha e tem teto de tamanho', () => {
    expect(textoParaRotulo('  Rua\n  Alfa ')).toBe('Rua Alfa');
    expect(textoParaRotulo('x'.repeat(500)).length).toBe(80);
    expect(textoParaRotulo(null)).toBe('');
    expect(textoParaRotulo(42)).toBe('42');
  });

  it('estilo hostil cai no padrão (cor com injeção, números absurdos, posição desconhecida)', () => {
    const e = estiloRotuloDe({ corRotulo: 'red; background:url(x)', tamanhoRotulo: 1e9, larguraHaloRotulo: NaN, posicaoRotulo: 'cima' as never, zoomMinRotulo: -3 });
    expect(e.cor).toBe('#1a1a1a');
    expect(e.tamanhoPx).toBe(72);
    expect(e.larguraHaloPx).toBe(3);
    expect(e.posicao).toBe('auto');
    expect(e.zoomMin).toBe(0);
    expect(estiloRotuloDe({ corRotulo: '#c00', corHaloRotulo: 'rgba(0,0,0,0.5)' }).corHalo).toBe('rgba(0,0,0,0.5)');
  });
});

describe('rótulos: desempenho (regressão)', () => {
  const est = estiloRotuloDe(undefined);
  const f = (...n: number[]) => new Float64Array(n);
  const cfgD = { origemX: 0, origemY: 0, larguraPx: 800, alturaPx: 600, zoom: 15, medir: () => 40 };

  it('feições fora do quadro não gastam o teto de rótulos tentados', () => {
    const fora = Array.from({ length: 50 }, (_, i) => ({ id: `o${i}`, texto: 'Fora', tipo: 'ponto' as const, partes: [f(9000 + i, 9000)], raioPx: 3, estilo: est }));
    const dentro = { id: 'd', texto: 'Dentro', tipo: 'ponto' as const, partes: [f(100, 100)], raioPx: 3, estilo: est };
    const r = posicionarRotulos([...fora, dentro], { ...cfgD, limite: 1 });
    expect(r.map((x) => x.entrada.id)).toEqual(['d']);
  });

  it('o medidor reaproveita larguras entre quadros', async () => {
    const { criarMedidor } = await import('../src/gerencigeo-canvas/rotulos');
    let chamadas = 0;
    const ctx = { font: '', measureText: () => { chamadas++; return { width: 10 }; } } as never;
    criarMedidor(ctx)('Cache unico xyz', est);
    criarMedidor(ctx)('Cache unico xyz', est);
    expect(chamadas).toBe(1);
  });

  it('colisão: retângulos girados continuam detectados sem alocar eixos', () => {
    const i = new IndiceColisao();
    i.reservar({ x: 50, y: 50, w: 60, h: 10, ang: Math.PI / 4 });
    expect(i.ocupado({ x: 55, y: 55, w: 20, h: 10, ang: 0 })).toBe(true);
    expect(i.ocupado({ x: 200, y: 200, w: 20, h: 10, ang: 0 })).toBe(false);
  });
});
