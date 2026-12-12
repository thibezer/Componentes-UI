import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EPSILON, TOLERANCIA_PX } from './tolerancias';

/** Lê `const NOME = valor;` direto do arquivo-fonte do módulo (sem importar, pois várias não são exportadas). */
function valorNoFonte(arquivo: string, nome: string): number {
  const texto = readFileSync(resolve(__dirname, '..', arquivo), 'utf8');
  const m = new RegExp(`const ${nome}\\s*=\\s*([0-9.eE+-]+)\\s*;`).exec(texto);
  if (!m) throw new Error(`constante ${nome} não encontrada em ${arquivo}`);
  return Number(m[1]);
}

describe('catálogo de tolerâncias bate com os módulos (anti-divergência)', () => {
  const casos: Array<[string, string, number]> = [
    ['gerencigeo-canvas/feature_snap.ts', 'TOLERANCIA_SNAP_PX', TOLERANCIA_PX.snap],
    ['gerencigeo-canvas/renderers/feicoes_canvas_renderer.ts', 'TOLERANCIA_CLIQUE_PX', TOLERANCIA_PX.cliqueFeicao],
    ['gerencigeo-canvas/layer_hit_test.ts', 'TOLERANCIA_LINHA_PX', TOLERANCIA_PX.linha],
    ['gerencigeo-canvas/layer_hit_test.ts', 'TOLERANCIA_PONTO_PX', TOLERANCIA_PX.ponto],
    ['gerencigeo-canvas/feature_amostra.ts', 'TOLERANCIA_AMOSTRA_PX', TOLERANCIA_PX.amostra],
    ['gerencigeo-canvas/feature_editor_vertices.ts', 'TOLERANCIA_MOLDE_PX', TOLERANCIA_PX.molde],
    ['gerencigeo-canvas/feature_simplificacao.ts', 'TOLERANCIA_PX', TOLERANCIA_PX.simplificacao],
    ['gerencigeo-canvas/motor/motor-formas.ts', 'TOLERANCIA_PX', TOLERANCIA_PX.motorFormas],
    ['components/ui-canvas-prancha/prancha-interacao.ts', 'TOLERANCIA_GUIA_PX', TOLERANCIA_PX.guiaPrancha],
    ['components/ui-editor-prancha/editor-modos.ts', 'TOLERANCIA_TRANSBORDO_PX', TOLERANCIA_PX.transbordoPrancha],
    ['gerencigeo-canvas/blocos/corredor.ts', 'EPS', EPSILON.geometria],
    ['gerencigeo-canvas/feature_offset_curva.ts', 'EPS', EPSILON.geometria],
    ['gerencigeo-canvas/rede-corredores/eixos.ts', 'EPS', EPSILON.geometria],
    ['gerencigeo-canvas/feature_curvas.ts', 'TOLERANCIA_ALINHAMENTO', EPSILON.alinhamentoCurva],
    ['gerencigeo-canvas/espaco/espaco_matriz.ts', 'EPSILON_DETERMINANTE', EPSILON.determinante],
  ];

  for (const [arquivo, nome, esperado] of casos) {
    it(`${nome} em ${arquivo} = ${esperado}`, () => {
      expect(valorNoFonte(arquivo, nome)).toBe(esperado);
    });
  }

  it('todos os valores são finitos e positivos', () => {
    for (const v of [...Object.values(TOLERANCIA_PX), ...Object.values(EPSILON)]) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThan(0);
    }
  });
});
