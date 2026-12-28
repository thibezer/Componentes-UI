import { describe, it, expect } from 'vitest';
import { importarDxf, importarDxfAsync, exportarDxf, decodificarDxf } from './index';
import { latLonParaUtmExato } from '../espaco/utm';
import type { Feicao } from '../feature_types';

const dxf = (...pares: Array<[number, string | number]>) => pares.map(([c, v]) => `${c}\n${v}`).join('\n') + '\n';
const secao = (nome: string, ...pares: Array<[number, string | number]>) =>
  [[0, 'SECTION'], [2, nome], ...pares, [0, 'ENDSEC']] as Array<[number, string | number]>;
const arquivo = (...entidades: Array<[number, string | number]>) => dxf(...secao('ENTITIES', ...entidades), [0, 'EOF']);

const UTM = { tipo: 'utm', fuso: 22, hemisferio: 'S' } as const;
const todas = (r: ReturnType<typeof importarDxf>): Feicao[] => r.camadas.flatMap((c) => c.feicoes);
const feicao = (id: string, camadaId: string, geometria: Feicao['geometria']): Feicao => ({ id, camadaId, geometria, propriedades: {} });

describe('importarDxf', () => {
  it('lê linha, polilinha fechada, círculo, texto e ponto, separados por camada', () => {
    const r = importarDxf(arquivo(
      [0, 'LINE'], [8, 'eixo'], [10, 500000], [20, 7400000], [11, 500010], [21, 7400000],
      [0, 'LWPOLYLINE'], [8, 'lote'], [70, 1], [10, 500000], [20, 7400000], [10, 500010], [20, 7400000], [10, 500010], [20, 7400010],
      [0, 'CIRCLE'], [8, 'lote'], [10, 500005], [20, 7400005], [40, 2.5],
      [0, 'TEXT'], [8, 'nomes'], [10, 500001], [20, 7400001], [1, 'Lote %%c1 \\U+00C1'],
      [0, 'POINT'], [8, 'nomes'], [10, 500002], [20, 7400002]
    ), { sistema: UTM });
    expect(r.erro).toBeUndefined();
    expect(r.camadas.map((c) => c.nome)).toEqual(['eixo', 'lote', 'nomes']);
    const g = todas(r).map((f) => f.geometria);
    expect(g.map((x) => x.tipo)).toEqual(['LineString', 'Polygon', 'Circle', 'Text', 'Point']);
    expect(g[2]).toMatchObject({ raioMetros: 2.5 });
    expect(g[3]).toMatchObject({ texto: 'Lote Ø1 Á' });
  });

  it('amostra arco, bulge e spline', () => {
    const r = importarDxf(arquivo(
      [0, 'ARC'], [10, 500000], [20, 7400000], [40, 10], [50, 0], [51, 90],
      [0, 'LWPOLYLINE'], [70, 0], [10, 500000], [20, 7400000], [42, 1], [10, 500010], [20, 7400000],
      [0, 'SPLINE'], [71, 2], [40, 0], [40, 0], [40, 0], [40, 1], [40, 1], [40, 1], [10, 500000], [20, 7400000], [10, 500005], [20, 7400010], [10, 500010], [20, 7400000]
    ), { sistema: UTM });
    const linhas = todas(r).map((f) => (f.geometria as { coordenadas: unknown[] }).coordenadas);
    expect(linhas).toHaveLength(3);
    linhas.forEach((l) => expect(l.length).toBeGreaterThan(8));
  });

  it('expande blocos (INSERT) com escala e rotação, sem travar em bloco recursivo', () => {
    const texto = dxf(
      ...secao('BLOCKS',
        [0, 'BLOCK'], [2, 'B'], [10, 0], [20, 0],
        [0, 'LINE'], [8, '0'], [10, 0], [20, 0], [11, 1], [21, 0],
        [0, 'INSERT'], [2, 'B'], [10, 0], [20, 0],
        [0, 'ENDBLK']),
      ...secao('ENTITIES', [0, 'INSERT'], [8, 'mob'], [2, 'B'], [10, 10], [20, 20], [41, 2], [42, 2], [50, 90]),
      [0, 'EOF']
    );
    const r = importarDxf(texto, { sistema: { tipo: 'geografico' } });
    const f = todas(r)[0];
    expect(f.camadaId).toBe('mob');
    const c = (f.geometria as { coordenadas: [number, number][] }).coordenadas;
    expect(c[0][1]).toBeCloseTo(10, 6);
    expect(c[1][0]).toBeCloseTo(22, 6);
  });

  it('sistema local aplica $INSUNITS (mm) a partir da origem', () => {
    const texto = dxf(
      ...secao('HEADER', [9, '$INSUNITS'], [70, 4]),
      ...secao('ENTITIES', [0, 'LINE'], [10, 0], [20, 0], [11, 0], [21, 111320000]),
      [0, 'EOF']
    );
    const r = importarDxf(texto, { sistema: { tipo: 'local', origem: [-23, -51] } });
    const c = (todas(r)[0].geometria as { coordenadas: [number, number][] }).coordenadas;
    expect(c[1][0] - c[0][0]).toBeCloseTo(1, 1);
    expect(c[1][1]).toBeCloseTo(-51, 9);
  });

  it('entrada hostil não lança: vazio, lixo, binário, sem sistema, números inválidos', () => {
    for (const v of [null, undefined, 42, '', 'qualquer coisa', 'AutoCAD Binary DXF\r\n\x1a']) {
      const r = importarDxf(v as never, { sistema: UTM });
      expect(r.camadas).toEqual([]);
      expect(r.erro).toBeTruthy();
    }
    expect(importarDxf(arquivo(), undefined as never).erro).toBe('sistema-obrigatorio');
    const r = importarDxf(arquivo(
      [0, 'LINE'], [10, 'abc'], [20, 0], [11, 1], [21, 1],
      [0, 'CIRCLE'], [10, 500000], [20, 7400000], [40, -1],
      [0, 'HATCH'], [8, 'x']
    ), { sistema: UTM });
    expect(todas(r)).toEqual([]);
    expect(r.ignoradas).toMatchObject({ LINE: 1, CIRCLE: 1, HATCH: 1 });
  });

  it('respeita o limite de feições', () => {
    const pontos = Array.from({ length: 20 }, (_, i) => [[0, 'POINT'], [10, 500000 + i], [20, 7400000]] as Array<[number, string | number]>).flat();
    const r = importarDxf(arquivo(...pontos), { sistema: UTM, limiteFeicoes: 5 });
    expect(todas(r)).toHaveLength(5);
    expect(r.truncado).toBe(true);
  });
});

describe('exportarDxf', () => {
  const origem: Feicao[] = [
    feicao('a', 'Divisa Sul', { tipo: 'LineString', coordenadas: [[-23.4, -51.9], [-23.401, -51.901]] }),
    feicao('b', 'área', { tipo: 'Polygon', aneis: [[[-23.4, -51.9], [-23.4, -51.899], [-23.399, -51.899]]] }),
    feicao('c', 'área', { tipo: 'Circle', centro: [-23.4, -51.9], raioMetros: 12 }),
    feicao('d', 'área', { tipo: 'Text', coordenada: [-23.4, -51.9], texto: 'Gleba Á\nnova' }),
    feicao('e', 'área', { tipo: 'Point', coordenada: [-23.4, -51.9] })
  ];

  it('ida e volta em UTM preserva geometria, camada e texto', () => {
    const e = exportarDxf(origem);
    expect(e.sistema).toEqual({ tipo: 'utm', fuso: 22, hemisferio: 'S' });
    expect(e.exportadas).toBe(5);
    expect(e.texto).toContain('AC1009');
    const utm = latLonParaUtmExato(-23.4, -51.9, 22)!;
    expect(e.texto).toContain(utm.este.toFixed(3).slice(0, 8));
    const r = importarDxf(e.texto, { sistema: e.sistema! });
    expect(r.camadas.map((c) => c.nome)).toEqual(['Divisa_Sul', 'area']);
    const g = todas(r).map((f) => f.geometria);
    expect(g.map((x) => x.tipo)).toEqual(['LineString', 'Polygon', 'Circle', 'Text', 'Point']);
    const p = g[4] as { coordenada: [number, number] };
    expect(p.coordenada[0]).toBeCloseTo(-23.4, 7);
    expect(p.coordenada[1]).toBeCloseTo(-51.9, 7);
    expect(g[3]).toMatchObject({ texto: 'Gleba Á nova' });
  });

  it('cor do traço vira ACI e volta', () => {
    const e = exportarDxf([{ ...origem[0], estilo: { corTraco: '#ff0000' } }]);
    expect(todas(importarDxf(e.texto, { sistema: e.sistema! }))[0].estilo).toMatchObject({ corTraco: '#ff0000' });
  });

  it('ignora entradas inválidas e excluídas', () => {
    const e = exportarDxf([null, 'x', { id: 'z' }, { ...origem[0], excluida: true }, feicao('n', 'c', { tipo: 'Point', coordenada: [NaN, 0] })] as never);
    expect(e.exportadas).toBe(0);
    expect(e.recusadas.length).toBe(4);
    expect(e.texto.trimEnd().endsWith('EOF')).toBe(true);
    expect(exportarDxf(undefined as never).exportadas).toBe(0);
  });
});

describe('trazido do conectemapas', () => {
  const linha = (x: number, y: number): Array<[number, string | number]> => [[0, 'LINE'], [8, 'q'], [10, x], [20, y], [30, 12.5], [11, x + 10], [21, y]];
  const primeiro = (r: ReturnType<typeof importarDxf>) => (todas(r)[0].geometria as { coordenadas: [number, number][] }).coordenadas[0];

  it('SAD69 UTM vira SIRGAS 2000 (referência: proj4) e volta', () => {
    for (const [fuso, x, y, lon, lat] of [[22, 500000, 7400000, -51.00048856987985, -23.510589595810952], [23, 650000, 7500000, -43.54112588849304, -22.60063962761604]]) {
      const sistema = { tipo: 'utm', fuso, hemisferio: 'S', datum: 'SAD69' } as const;
      const r = importarDxf(arquivo(...linha(x, y)), { sistema });
      expect(primeiro(r)[0]).toBeCloseTo(lat, 7);
      expect(primeiro(r)[1]).toBeCloseTo(lon, 7);
      const volta = exportarDxf(todas(r), { sistema });
      expect(volta.texto).toContain(String(x).slice(0, 5));
      expect(primeiro(importarDxf(volta.texto, { sistema }))[0]).toBeCloseTo(lat, 7);
    }
  });

  it('avisa DWG, desenho sem georreferência, camada desligada e guarda a altura', () => {
    expect(importarDxf(new TextEncoder().encode('AC1032\0\0'), { sistema: UTM })).toMatchObject({ erro: 'dwg-nao-suportado', versaoDwg: 'AC1032' });
    expect(importarDxf(arquivo(...linha(10, 10)), { sistema: UTM }).erro).toBe('coordenadas-fora-do-sistema');
    const texto = dxf(
      ...secao('TABLES', [0, 'LAYER'], [2, 'q'], [70, 0], [62, -3]),
      ...secao('ENTITIES', ...linha(500000, 7400000)), [0, 'EOF']
    );
    const r = importarDxf(texto, { sistema: UTM });
    expect(r.camadas[0].visivel).toBe(false);
    expect(todas(r)[0].propriedades.elevacao).toBe(12.5);
    expect(exportarDxf(todas(r), { sistema: UTM }).texto).toContain('12.5');
  });

  it('a versão assíncrona devolve o mesmo resultado', async () => {
    const texto = arquivo(...Array.from({ length: 1200 }, (_, i) => linha(500000 + i, 7400000)).flat());
    const r = await importarDxfAsync(texto, { sistema: UTM });
    expect(r).toEqual(importarDxf(texto, { sistema: UTM }));
    expect(r.total).toBe(1200);
  });
});

describe('decodificarDxf', () => {
  it('aceita UTF-8 e Windows-1252', () => {
    expect(decodificarDxf(new TextEncoder().encode('Á'))).toBe('Á');
    expect(decodificarDxf(new Uint8Array([0xc1]))).toBe('Á');
    expect(decodificarDxf(null as never)).toBe('');
  });
});
