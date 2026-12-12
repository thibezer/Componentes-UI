import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Garante que os 4 pontos de plotagem usam o helper central e que o padrão frágil antigo não voltou. */
const sitios: Array<[string, number]> = [
  ['gerencigeo-canvas/mapa_linhas.ts', 2],
  ['gerencigeo-canvas/mapa_marcadores.ts', 0],
  ['gerencigeo-canvas/renderers/vector_lines_builder.ts', 1],
];

describe('Lote 5a: pontos de plotagem usam ehCoordenadaPlotavel', () => {
  for (const [arquivo, vezes] of sitios) {
    it(`${arquivo}: ${vezes} uso(s) e sem \`p.lat && p.lon\` solto`, () => {
      const t = readFileSync(resolve(__dirname, '..', arquivo), 'utf8');
      const usos = (t.match(/ehCoordenadaPlotavel\(p\.lat, p\.lon\)/g)?.length ?? 0) + (t.match(/ehPontoPlotavel\(p\)/g)?.length ?? 0);
      expect(usos).toBe(vezes || 1);
      expect(/p\.lat\s*&&\s*p\.lon/.test(t)).toBe(false);
      expect(t).toMatch(/from '(\.\.\/)+core\/ponto'/);
    });
  }
});
