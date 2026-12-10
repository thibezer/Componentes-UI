import type { Par } from '../feature_types';
import type { TipoCanto } from './tipos';

/*
 * Concordância de cantos de um anel (L2, puro). O anel vem com a região à ESQUERDA de quem o percorre (o padrão das
 * booleanas do kit: externo anti-horário, furos horários), então um canto reentrante (côncavo) é uma virada à direita.
 * Trocar um vértice por um arco tangente aos dois lados, com o centro na bissetriz, acrescenta área num canto côncavo e
 * tira num convexo. Os pontos de tangência nunca passam do lado: com dois cantos no mesmo lado, os dois encolhem juntos.
 */

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Virada mínima (rad) para um vértice contar como canto: abaixo disso é praticamente reto. */
const VIRADA_MINIMA = (2 * Math.PI) / 180;

export interface PedidoCanto {
  raio: number;
  canto: TipoCanto;
}

export interface CantoAplicado {
  /** Índice do vértice no anel de entrada. */
  indice: number;
  ponto: Par;
  concavo: boolean;
  raioPedido: number;
  raio: number;
  canto: TipoCanto;
}

/**
 * Decide o que fazer com cada canto: `null` = deixar como está. Recebe o índice, o vértice e se ele é côncavo.
 */
export type EscolherCanto = (indice: number, ponto: Par, concavo: boolean) => PedidoCanto | null;

/** Tira vértices repetidos em sequência, não finitos e o fechamento repetido. */
export function limparAnel(anel: ReadonlyArray<Par>): Par[] {
  const saida: Par[] = [];
  for (const p of anel) {
    if (!Array.isArray(p) || !fin(p[0]) || !fin(p[1])) continue;
    const u = saida[saida.length - 1];
    if (!u || Math.hypot(p[0] - u[0], p[1] - u[1]) > 1e-9) saida.push([p[0], p[1]]);
  }
  while (saida.length > 1) {
    const a = saida[0];
    const b = saida[saida.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9) break;
    saida.pop();
  }
  return saida;
}

/**
 * Concorda (arco) ou chanfra os cantos escolhidos. `passoRad` é o passo angular do arco. Nunca lança: com anel inválido
 * devolve o anel limpo e nenhum canto.
 */
export function concordarAnel(anel: ReadonlyArray<Par>, escolher: EscolherCanto, passoRad = (5 * Math.PI) / 180): { anel: Par[]; cantos: CantoAplicado[] } {
  const p = limparAnel(anel);
  const n = p.length;
  if (n < 3) return { anel: p, cantos: [] };
  const passo = fin(passoRad) && passoRad > 0 ? Math.min(Math.PI / 4, Math.max(Math.PI / 180, passoRad)) : (5 * Math.PI) / 180;

  // 1) o que cada vértice pede: tangente t = r / tan(phi/2), phi = ângulo entre os dois lados no vértice
  const pedidos: Array<{ pedido: PedidoCanto; concavo: boolean; u1: Par; u2: Par; phi: number; t: number } | null> = new Array(n).fill(null);
  const lados: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const b = p[(i + 1) % n];
    lados[i] = Math.hypot(b[0] - p[i][0], b[1] - p[i][1]);
  }
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n];
    const v = p[i];
    const b = p[(i + 1) % n];
    const la = lados[(i - 1 + n) % n];
    const lb = lados[i];
    if (!(la > 1e-9) || !(lb > 1e-9)) continue;
    const u1: Par = [(a[0] - v[0]) / la, (a[1] - v[1]) / la];
    const u2: Par = [(b[0] - v[0]) / lb, (b[1] - v[1]) / lb];
    const cos = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
    const phi = Math.acos(cos);
    if (Math.PI - phi < VIRADA_MINIMA || phi < 1e-6) continue; // reto, ou espinho degenerado
    // virada à direita (região à esquerda) = reentrante
    const cruz = (v[0] - a[0]) * (b[1] - v[1]) - (v[1] - a[1]) * (b[0] - v[0]);
    const concavo = cruz < 0;
    let pedido: PedidoCanto | null = null;
    try {
      pedido = escolher(i, [v[0], v[1]], concavo);
    } catch {
      pedido = null;
    }
    if (!pedido || pedido.canto === 'vivo' || !fin(pedido.raio) || !(pedido.raio > 0)) continue;
    const t = pedido.raio / Math.tan(phi / 2);
    if (!fin(t) || !(t > 0)) continue;
    pedidos[i] = { pedido, concavo, u1, u2, phi, t };
  }

  // 2) encolhe as tangentes para caberem nos lados (dois cantos no mesmo lado dividem o comprimento)
  const fator: number[] = new Array(n).fill(1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ti = pedidos[i]?.t ?? 0;
    const tj = pedidos[j]?.t ?? 0;
    const soma = ti + tj;
    const limite = lados[i] * 0.999;
    if (soma > limite && soma > 0) {
      const f = limite / soma;
      if (pedidos[i]) fator[i] = Math.min(fator[i], f);
      if (pedidos[j]) fator[j] = Math.min(fator[j], f);
    }
  }

  // 3) monta o anel novo
  const saida: Par[] = [];
  const cantos: CantoAplicado[] = [];
  for (let i = 0; i < n; i++) {
    const v = p[i];
    const ped = pedidos[i];
    if (!ped) {
      saida.push([v[0], v[1]]);
      continue;
    }
    const t = ped.t * fator[i];
    const raio = t * Math.tan(ped.phi / 2);
    const t1: Par = [v[0] + ped.u1[0] * t, v[1] + ped.u1[1] * t];
    const t2: Par = [v[0] + ped.u2[0] * t, v[1] + ped.u2[1] * t];
    if (!(t > 1e-6)) {
      saida.push([v[0], v[1]]);
      continue;
    }
    saida.push(t1);
    if (ped.pedido.canto === 'arco') {
      const bx = ped.u1[0] + ped.u2[0];
      const by = ped.u1[1] + ped.u2[1];
      const bl = Math.hypot(bx, by);
      const dc = raio / Math.sin(ped.phi / 2);
      if (bl > 1e-12 && fin(dc)) {
        const c: Par = [v[0] + (bx / bl) * dc, v[1] + (by / bl) * dc];
        const a1 = Math.atan2(t1[1] - c[1], t1[0] - c[0]);
        const a2 = Math.atan2(t2[1] - c[1], t2[0] - c[0]);
        let d = a2 - a1;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d <= -Math.PI) d += 2 * Math.PI;
        const partes = Math.max(2, Math.ceil(Math.abs(d) / passo));
        for (let k = 1; k < partes; k++) {
          const ang = a1 + (d * k) / partes;
          saida.push([c[0] + raio * Math.cos(ang), c[1] + raio * Math.sin(ang)]);
        }
      }
    }
    saida.push(t2);
    cantos.push({ indice: i, ponto: [v[0], v[1]], concavo: ped.concavo, raioPedido: ped.pedido.raio, raio, canto: ped.pedido.canto });
  }
  return { anel: limparAnel(saida), cantos };
}
