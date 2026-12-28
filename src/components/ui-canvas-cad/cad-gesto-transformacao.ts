/* Que transformação os pontos marcados no gesto pedem (puro, sem mapa nem DOM). */

import type { LatLonPar } from '../../gerencigeo-canvas/feature_types';
import { anguloDoGesto, fatorDoGesto } from '../../gerencigeo-canvas/blocos/gesto';
import type { Transformacao } from '../../gerencigeo-canvas/feature_transformacoes';

/** Shift trava a direção em múltiplos de 45° (0°, 45°, 90°...), como na edição de vértices. */
export const PASSO_ORTOGONAL_GRAUS = 45;

/**
 * `ref` é o centro (ou o 1º ponto do eixo), `segundo` a referência de `girar`/`escalar` e `cursor` o ponto atual.
 * `null` enquanto faltam pontos ou o gesto é degenerado.
 */
export function pedidoDoGesto(
  modo: 'girar' | 'escalar' | 'espelhar', ref: LatLonPar | null, segundo: LatLonPar | null, cursor: LatLonPar, shift: boolean
): Exclude<Transformacao, { tipo: 'mover' }> | null {
  if (!ref) return null;
  if (modo === 'espelhar') return { tipo: 'espelhar', a: ref, b: cursor };
  if (!segundo) return null;
  if (modo === 'escalar') {
    const fator = fatorDoGesto(ref, segundo, cursor);
    return fator ? { tipo: 'escalar', centro: ref, fator } : null;
  }
  const graus = anguloDoGesto(ref, segundo, cursor);
  if (graus === null) return null;
  return { tipo: 'girar', centro: ref, graus: shift ? Math.round(graus / PASSO_ORTOGONAL_GRAUS) * PASSO_ORTOGONAL_GRAUS : graus };
}
