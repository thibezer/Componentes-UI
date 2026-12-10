/*
 * Medidas da guia (L2, puro): as variáveis `@...` que as fórmulas dos blocos podem usar. São calculadas no referencial local
 * (metros), então valem igual no espaço geográfico e no plano. Nunca lançam.
 */
import type { GeometriaFeicao, Par } from '../feature_types';
import type { TipoGuia } from './tipos';

/** Variáveis disponíveis em cada tipo de guia (para validar as definições). */
export const VARIAVEIS_DA_GUIA: Readonly<Record<TipoGuia, readonly string[]>> = Object.freeze({
  ponto: [],
  linha: ['@comprimento', '@vertices'],
  poligono: ['@area', '@perimetro', '@frente', '@profundidade', '@angulo', '@vertices']
});

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

function aberto(anel: readonly Par[]): Par[] {
  const n = anel.length;
  return n > 1 && anel[0][0] === anel[n - 1][0] && anel[0][1] === anel[n - 1][1] ? anel.slice(0, n - 1) : anel.slice();
}

function areaAnel(a: readonly Par[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const [x1, y1] = a[i];
    const [x2, y2] = a[(i + 1) % a.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

/** Direção unitária `[ux, uy]` do maior lado do anel (ou `[1, 0]` se degenerado). */
export function direcaoMaiorLado(anel: readonly Par[]): Par {
  let melhor = -1;
  let u: Par = [1, 0];
  for (let i = 0; i < anel.length; i++) {
    const p = anel[i];
    const q = anel[(i + 1) % anel.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len > melhor) {
      melhor = len;
      u = len > 0 ? [(q[0] - p[0]) / len, (q[1] - p[1]) / len] : [1, 0];
    }
  }
  return u;
}

/**
 * Variáveis da guia, no referencial local em metros:
 * - linha: `@comprimento` (soma dos trechos), `@vertices`;
 * - polígono: `@area` (anel externo menos os furos), `@perimetro` (anel externo), `@frente` (1º lado, do 1º ao 2º vértice),
 *   `@profundidade` (maior distância dos vértices à reta da frente), `@angulo` (direção do maior lado em graus,
 *   anti-horário do leste), `@vertices`.
 * O que não puder ser medido (guia degenerada) fica de fora, e a fórmula que o usar cai no valor padrão.
 */
export function variaveisDaGuia(tipo: TipoGuia, guia: GeometriaFeicao): Record<string, number> {
  const v: Record<string, number> = {};
  try {
    if (tipo === 'linha' && guia.tipo === 'LineString') {
      let c = 0;
      for (let i = 1; i < guia.coordenadas.length; i++) {
        c += Math.hypot(guia.coordenadas[i][0] - guia.coordenadas[i - 1][0], guia.coordenadas[i][1] - guia.coordenadas[i - 1][1]);
      }
      v['@comprimento'] = c;
      v['@vertices'] = guia.coordenadas.length;
    } else if (tipo === 'poligono' && guia.tipo === 'Polygon' && guia.aneis[0]) {
      const anel = aberto(guia.aneis[0]);
      let area = areaAnel(anel);
      for (let k = 1; k < guia.aneis.length; k++) area -= areaAnel(aberto(guia.aneis[k]));
      v['@area'] = Math.max(0, area);
      let per = 0;
      for (let i = 0; i < anel.length; i++) {
        const p = anel[i];
        const q = anel[(i + 1) % anel.length];
        per += Math.hypot(q[0] - p[0], q[1] - p[1]);
      }
      v['@perimetro'] = per;
      v['@vertices'] = anel.length;
      // frente = o 1º lado que não seja degenerado
      for (let i = 0; i < anel.length; i++) {
        const p = anel[i];
        const q = anel[(i + 1) % anel.length];
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (!(len > 1e-9)) continue;
        v['@frente'] = len;
        const ux = (q[0] - p[0]) / len;
        const uy = (q[1] - p[1]) / len;
        let prof = 0;
        for (const r of anel) prof = Math.max(prof, Math.abs(ux * (r[1] - p[1]) - uy * (r[0] - p[0])));
        v['@profundidade'] = prof;
        break;
      }
      if (anel.length >= 2) {
        const u = direcaoMaiorLado(anel);
        // só expõe @angulo se houver ao menos um lado não degenerado
        for (let i = 0; i < anel.length; i++) {
          const p = anel[i];
          const q = anel[(i + 1) % anel.length];
          if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-9) {
            v['@angulo'] = Math.atan2(u[1], u[0]) * (180 / Math.PI);
            break;
          }
        }
      }
    }
  } catch {
    /* guia hostil: devolve o que deu */
  }
  for (const k of Object.keys(v)) if (!fin(v[k])) delete v[k];
  return v;
}
