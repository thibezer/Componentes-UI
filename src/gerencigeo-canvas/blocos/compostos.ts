/*
 * Parâmetros compostos (L2, puro): Point, XY e Polar viram dois escalares + um `ControleBloco`. Sem dependências do esquema
 * (que o usa), então não há ciclo. Veja `controles.ts` para posição e arraste do ponto de controle.
 */
import type { ControleBloco } from './tipos';

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const simples = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Dois números de `[a, b]` ou `{ chaveA, chaveB }`; `null` se não forem. */
function doisNumeros(v: unknown, chaveA: string, chaveB: string): [number, number] | null {
  if (Array.isArray(v) && v.length === 2 && fin(v[0]) && fin(v[1])) return [v[0], v[1]];
  if (simples(v) && fin(v[chaveA]) && fin(v[chaveB])) return [v[chaveA] as number, v[chaveB] as number];
  return null;
}

/**
 * Troca cada parâmetro `ponto`/`xy`/`polar` pelos dois escalares e junta os controles. O resto passa sem mudança.
 * Erro de um composto vai para `erros` e o composto é descartado.
 */
export function expandirParametrosCompostos(brutos: readonly unknown[], erros: string[]): { lista: unknown[]; controles: ControleBloco[] } {
  const lista: unknown[] = [];
  const controles: ControleBloco[] = [];
  brutos.forEach((b, i) => {
    if (!simples(b) || (b.tipo !== 'ponto' && b.tipo !== 'xy' && b.tipo !== 'polar')) return void lista.push(b);
    const onde = `parametros[${i}]`;
    const id = typeof b.id === 'string' ? b.id : '';
    const comum: Record<string, unknown> = {};
    if (b.dica !== undefined) comum.dica = b.dica;
    const grupo = b.grupo ?? b.rotulo ?? id;
    const rotulo = typeof b.rotulo === 'string' && b.rotulo ? b.rotulo : id;
    if (b.tipo === 'polar') {
      const pad = doisNumeros(b.padrao, 'distancia', 'angulo');
      if (!pad) return void erros.push(`${onde}: padrao precisa ser { distancia, angulo } ou [distancia, angulo]`);
      lista.push({ ...comum, id: `${id}_dist`, tipo: 'linear', padrao: pad[0], rotulo: `${rotulo} (distância)`, grupo, min: b.min, max: b.max, passo: b.passo });
      lista.push({ ...comum, id: `${id}_ang`, tipo: 'rotacao', padrao: pad[1], rotulo: `${rotulo} (ângulo)`, grupo, min: b.anguloMin, max: b.anguloMax });
      controles.push({ id, tipo: 'polar', ids: [`${id}_dist`, `${id}_ang`], ...(typeof b.rotulo === 'string' && b.rotulo ? { rotulo: b.rotulo } : {}) });
      return;
    }
    const pad = doisNumeros(b.padrao, 'x', 'y');
    if (!pad) return void erros.push(`${onde}: padrao precisa ser { x, y } ou [x, y]`);
    lista.push({ ...comum, id: `${id}_x`, tipo: 'linear', padrao: pad[0], rotulo: `${rotulo} X`, grupo, min: b.min, max: b.max, passo: b.passo });
    lista.push({ ...comum, id: `${id}_y`, tipo: 'linear', padrao: pad[1], rotulo: `${rotulo} Y`, grupo, min: b.min, max: b.max, passo: b.passo });
    controles.push({ id, tipo: b.tipo, ids: [`${id}_x`, `${id}_y`], ...(typeof b.rotulo === 'string' && b.rotulo ? { rotulo: b.rotulo } : {}) });
  });
  return { lista, controles };
}
