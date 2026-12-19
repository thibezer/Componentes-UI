/*
 * Colisão de retângulos orientados (SAT) com grade espacial. Cada rótulo é um retângulo girado; o índice só testa os
 * vizinhos da mesma célula, então milhares de rótulos custam O(n) e não O(n²).
 */

export interface RetanguloOrientado {
  x: number;
  y: number;
  /** Largura e altura (já com a folga). */
  w: number;
  h: number;
  /** Radianos. */
  ang: number;
}

interface Preparado {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  c: number;
  s: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function preparar(r: RetanguloOrientado): Preparado | null {
  if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || !Number.isFinite(r.w) || !Number.isFinite(r.h) || !Number.isFinite(r.ang)) return null;
  const c = Math.cos(r.ang);
  const s = Math.sin(r.ang);
  const hw = Math.max(0, r.w) / 2;
  const hh = Math.max(0, r.h) / 2;
  const ex = Math.abs(c) * hw + Math.abs(s) * hh;
  const ey = Math.abs(s) * hw + Math.abs(c) * hh;
  return { cx: r.x, cy: r.y, hw, hh, c, s, minX: r.x - ex, minY: r.y - ey, maxX: r.x + ex, maxY: r.y + ey };
}

/** Projeção de a e b no eixo (ux, uy): separados se a distância entre os centros passa da soma dos raios. */
function separadosNoEixo(a: Preparado, b: Preparado, dx: number, dy: number, ux: number, uy: number): boolean {
  const ra = a.hw * Math.abs(a.c * ux + a.s * uy) + a.hh * Math.abs(-a.s * ux + a.c * uy);
  const rb = b.hw * Math.abs(b.c * ux + b.s * uy) + b.hh * Math.abs(-b.s * ux + b.c * uy);
  return Math.abs(dx * ux + dy * uy) >= ra + rb;
}

/** Os dois retângulos orientados se sobrepõem? (separação por eixos dos dois; sem alocar: roda por par de vizinhos) */
function sobrepoem(a: Preparado, b: Preparado): boolean {
  if (a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY) return false;
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  if (separadosNoEixo(a, b, dx, dy, a.c, a.s) || separadosNoEixo(a, b, dx, dy, -a.s, a.c)) return false;
  return !(separadosNoEixo(a, b, dx, dy, b.c, b.s) || separadosNoEixo(a, b, dx, dy, -b.s, b.c));
}

export class IndiceColisao {
  private readonly celulas = new Map<number, Preparado[]>();
  private readonly lado: number;

  constructor(ladoCelula = 64) {
    this.lado = Number.isFinite(ladoCelula) && ladoCelula >= 8 ? ladoCelula : 64;
  }

  /** Chama `fn` para cada célula coberta (sem montar lista). Retângulo absurdo: não indexa (Regra #0). Se `fn` devolve true, para. */
  private percorrer(p: Preparado, fn: (k: number) => boolean | void): void {
    const x0 = Math.floor(p.minX / this.lado);
    const x1 = Math.floor(p.maxX / this.lado);
    const y0 = Math.floor(p.minY / this.lado);
    const y1 = Math.floor(p.maxY / this.lado);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4096) return;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (fn(y * 100003 + x) === true) return;
  }

  /** Há algo ocupando este espaço? */
  public ocupado(r: RetanguloOrientado): boolean {
    const p = preparar(r);
    if (!p) return true;
    let achou = false;
    this.percorrer(p, (k) => {
      const lista = this.celulas.get(k);
      if (lista) for (const o of lista) if (sobrepoem(p, o)) return (achou = true);
      return false;
    });
    return achou;
  }

  /** Reserva o espaço (sem checar). Retângulo inválido é ignorado. */
  public reservar(r: RetanguloOrientado): void {
    const p = preparar(r);
    if (!p) return;
    this.percorrer(p, (k) => {
      const lista = this.celulas.get(k);
      if (lista) lista.push(p);
      else this.celulas.set(k, [p]);
    });
  }

  /** Reserva só se estiver livre. Devolve se reservou. */
  public tentar(r: RetanguloOrientado): boolean {
    if (this.ocupado(r)) return false;
    this.reservar(r);
    return true;
  }
}
