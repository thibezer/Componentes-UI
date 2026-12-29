/*
 * Cores que o CAD desenha sobre o mapa. O app troca cada uma pela variável CSS `--ui-cad-<nome>` no `<ui-canvas-cad>`
 * (ou em qualquer ancestral); sem ela vale o padrão daqui. Elementos DOM usam `varCad` (acompanham o CSS na hora);
 * camadas vetoriais e canvas não entendem `var()` e leem o valor com `corCad` ao desenhar.
 */

import type L from 'leaflet';
import { corSegura } from './motor/estilo';

export const CORES_CAD = {
  selecao: '#38bdf8',
  snap: '#22d3ee',
  vertice: '#0d99ff',
  desenho: '#22d3ee',
  offset: '#22d3ee',
  'offset-previa': '#f59e0b',
  mover: '#e65100',
  'selecao-janela': '#06b6d4',
  'selecao-cruzamento': '#10b981',
  'selecao-subtrair': '#ef4444'
} as const;

export type CorCad = keyof typeof CORES_CAD;

export const varCad = (nome: CorCad): string => `var(--ui-cad-${nome},${CORES_CAD[nome]})`;

export function corCad(mapa: L.Map | null | undefined, nome: CorCad): string {
  const padrao = CORES_CAD[nome];
  try {
    const el = mapa?.getContainer?.();
    if (!el || typeof getComputedStyle !== 'function') return padrao;
    return corSegura(getComputedStyle(el).getPropertyValue(`--ui-cad-${nome}`).trim() || undefined, padrao);
  } catch {
    return padrao;
  }
}
