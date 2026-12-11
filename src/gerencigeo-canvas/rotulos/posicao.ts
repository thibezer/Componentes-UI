/*
 * Onde pôr o rótulo de cada tipo de geometria (funções puras, em px do canvas):
 * - linha: no meio do traço, girado no sentido dele (como o AutoCAD/QGIS), só onde o trecho comporta o texto;
 * - área: no ponto mais interior do polígono (polo de inacessibilidade, que cai dentro mesmo em "L" ou "U"), horizontal;
 * - ponto: ao lado do símbolo, em várias posições candidatas.
 */

export interface Ancora {
  x: number;
  y: number;
  /** Radianos em (-π/2, π/2]. */
  angulo: number;
}

const finito = (n: number): boolean => Number.isFinite(n);

/** Traz o ângulo para (-π/2, π/2]: o texto nunca de cabeça para baixo. */
export function normalizarAngulo(a: number): number {
  if (!finito(a)) return 0;
  let r = a % Math.PI;
  if (r > Math.PI / 2) r -= Math.PI;
  else if (r <= -Math.PI / 2) r += Math.PI;
  return r;
}

interface Trecho {
  xs: number[];
  ys: number[];
  /** Comprimento acumulado até cada vértice. */
  acum: number[];
  total: number;
}

function trechoDe(parte: Float64Array, ox: number, oy: number): Trecho | null {
  const n = Math.floor(parte.length / 2);
  const xs: number[] = [];
  const ys: number[] = [];
  const acum: number[] = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const x = parte[i * 2] - ox;
    const y = parte[i * 2 + 1] - oy;
    if (!finito(x) || !finito(y)) continue;
    if (xs.length > 0) {
      const d = Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]);
      if (d === 0) continue;
      total += d;
    }
    xs.push(x);
    ys.push(y);
    acum.push(total);
  }
  return xs.length >= 2 && total > 0 ? { xs, ys, acum, total } : null;
}

/** Ponto a `d` px do início do trecho (limitado às pontas). */
function pontoEm(t: Trecho, d: number): [number, number] {
  if (d <= 0) return [t.xs[0], t.ys[0]];
  if (d >= t.total) return [t.xs[t.xs.length - 1], t.ys[t.ys.length - 1]];
  let lo = 0;
  let hi = t.acum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (t.acum[m] <= d) lo = m;
    else hi = m;
  }
  const seg = t.acum[hi] - t.acum[lo];
  const f = seg > 0 ? (d - t.acum[lo]) / seg : 0;
  return [t.xs[lo] + (t.xs[hi] - t.xs[lo]) * f, t.ys[lo] + (t.ys[hi] - t.ys[lo]) * f];
}

/** Maior afastamento (px) dos vértices do trecho [d0, d1] em relação à corda que liga as pontas. */
function desvioDaCorda(t: Trecho, d0: number, d1: number): number {
  const [ax, ay] = pontoEm(t, d0);
  const [bx, by] = pontoEm(t, d1);
  const dx = bx - ax;
  const dy = by - ay;
  const c = Math.hypot(dx, dy);
  if (c === 0) return Number.POSITIVE_INFINITY;
  let max = 0;
  for (let i = 0; i < t.acum.length; i++) {
    if (t.acum[i] <= d0 || t.acum[i] >= d1) continue;
    max = Math.max(max, Math.abs((t.xs[i] - ax) * dy - (t.ys[i] - ay) * dx) / c);
  }
  return max;
}

/**
 * Âncoras para um rótulo de `largura` × `altura` ao longo da linha, da melhor para a pior: o trecho reto mais próximo
 * do meio vem primeiro. Vazio se nenhum trecho comporta o texto (a linha é curta demais). Considera a maior parte.
 */
export function ancorasLinha(partes: ReadonlyArray<Float64Array>, ox: number, oy: number, largura: number, altura: number, alinhar = true): Ancora[] {
  let melhor: Trecho | null = null;
  for (const p of partes) {
    const t = trechoDe(p, ox, oy);
    if (t && (!melhor || t.total > melhor.total)) melhor = t;
  }
  if (!melhor || !finito(largura) || largura <= 0 || melhor.total < largura) return [];
  const t = melhor;
  const folga = t.total - largura;
  const saida: Ancora[] = [];
  // posições do centro do texto: meio, depois alternando para os lados
  for (const f of [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95]) {
    const centro = largura / 2 + folga * f;
    const d0 = centro - largura / 2;
    const d1 = centro + largura / 2;
    if (alinhar && desvioDaCorda(t, d0, d1) > Math.max(altura * 0.9, 4)) continue; // curva demais: o texto sairia da linha
    const [ax, ay] = pontoEm(t, d0);
    const [bx, by] = pontoEm(t, d1);
    const [cx, cy] = pontoEm(t, centro);
    saida.push({ x: cx, y: cy, angulo: alinhar ? normalizarAngulo(Math.atan2(by - ay, bx - ax)) : 0 });
  }
  if (saida.length === 0 && !alinhar) return [];
  if (saida.length === 0) {
    // todos os trechos são curvos: usa o do meio mesmo (o texto corta a curva, como no QGIS sem curvar)
    const d0 = folga / 2;
    const [ax, ay] = pontoEm(t, d0);
    const [bx, by] = pontoEm(t, d0 + largura);
    const [cx, cy] = pontoEm(t, d0 + largura / 2);
    saida.push({ x: cx, y: cy, angulo: normalizarAngulo(Math.atan2(by - ay, bx - ax)) });
  }
  return saida;
}

// ------------------------------------------------------------------ áreas

/** Distância assinada do ponto ao contorno dos anéis (positiva dentro, considerando furos pela regra par-ímpar). */
function distanciaAoPoligono(x: number, y: number, aneis: ReadonlyArray<Float64Array>, ox: number, oy: number): number {
  let dentro = false;
  let minD2 = Number.POSITIVE_INFINITY;
  for (const a of aneis) {
    const n = Math.floor(a.length / 2);
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = a[i * 2] - ox;
      const ay = a[i * 2 + 1] - oy;
      const bx = a[j * 2] - ox;
      const by = a[j * 2 + 1] - oy;
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) dentro = !dentro;
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy;
      let t = l2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t - x;
      const py = ay + dy * t - y;
      const d2 = px * px + py * py;
      if (d2 < minD2) minD2 = d2;
    }
  }
  const d = Math.sqrt(minD2);
  return dentro ? d : -d;
}

export interface PoloArea {
  x: number;
  y: number;
  /** Raio do maior círculo inscrito, em px. */
  raio: number;
}

/**
 * Polo de inacessibilidade (o ponto mais longe da borda): busca em grade que refina só as células promissoras.
 * Precisão de 1 px; teto de células para nunca travar o quadro (Regra #0). Nulo se o polígono é degenerado.
 */
export function poloDaArea(aneis: ReadonlyArray<Float64Array>, ox: number, oy: number): PoloArea | null {
  const externo = aneis[0];
  if (!externo || externo.length < 6) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < externo.length; i += 2) {
    const x = externo[i] - ox;
    const y = externo[i + 1] - oy;
    if (!finito(x) || !finito(y)) return null;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const lado = Math.min(w, h);
  if (!(lado > 0)) return null;
  interface Celula { x: number; y: number; h: number; d: number; max: number }
  const nova = (x: number, y: number, meio: number): Celula => {
    const d = distanciaAoPoligono(x, y, aneis, ox, oy);
    return { x, y, h: meio, d, max: d + meio * Math.SQRT2 };
  };
  const fila: Celula[] = [];
  const meio0 = lado / 2;
  for (let x = minX; x < maxX; x += lado) for (let y = minY; y < maxY; y += lado) fila.push(nova(x + meio0, y + meio0, meio0));
  let melhor = nova(minX + w / 2, minY + h / 2, 0);
  for (const c of fila) if (c.d > melhor.d) melhor = c;
  let passos = 0;
  while (fila.length > 0 && passos++ < 2500) {
    let iMax = 0;
    for (let i = 1; i < fila.length; i++) if (fila[i].max > fila[iMax].max) iMax = i;
    const c = fila[iMax];
    fila[iMax] = fila[fila.length - 1];
    fila.pop();
    if (c.d > melhor.d) melhor = c;
    if (c.max - melhor.d <= 1) continue;
    const m = c.h / 2;
    fila.push(nova(c.x - m, c.y - m, m), nova(c.x + m, c.y - m, m), nova(c.x - m, c.y + m, m), nova(c.x + m, c.y + m, m));
  }
  return melhor.d > 0 ? { x: melhor.x, y: melhor.y, raio: melhor.d } : null;
}

/** Largura (px) do trecho horizontal de dentro do polígono que contém `x` na altura `y`. */
export function larguraHorizontalDentro(aneis: ReadonlyArray<Float64Array>, ox: number, oy: number, x: number, y: number): number {
  const cortes: number[] = [];
  for (const a of aneis) {
    const n = Math.floor(a.length / 2);
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = a[i * 2] - ox;
      const ay = a[i * 2 + 1] - oy;
      const bx = a[j * 2] - ox;
      const by = a[j * 2 + 1] - oy;
      if ((ay > y) !== (by > y)) cortes.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
  }
  cortes.sort((p, q) => p - q);
  for (let i = 0; i + 1 < cortes.length; i += 2) if (x >= cortes[i] && x <= cortes[i + 1]) return cortes[i + 1] - cortes[i];
  return 0;
}

/**
 * Âncora de uma área para um texto de `largura` × `altura`: o polo, se o texto cabe na horizontal e na vertical. Nulo
 * se não cabe (QGIS e AutoCAD também não escrevem um rótulo maior que a gleba).
 */
export function ancoraArea(aneis: ReadonlyArray<Float64Array>, ox: number, oy: number, largura: number, altura: number): Ancora | null {
  const polo = poloEmCache(aneis);
  if (!polo) return null;
  if (polo.raio * 2 < altura) return null;
  const x = polo.x - ox;
  const y = polo.y - oy;
  if (larguraHorizontalDentro(aneis, ox, oy, x, y) < largura) return null;
  return { x, y, angulo: 0 };
}

/**
 * O polo só depende da geometria (em px de mundo), não da origem da vista: o pan reaproveita o cálculo. A chave é o array
 * do anel externo, que o motor mantém por zoom e feição.
 */
const polosEmCache = new WeakMap<Float64Array, PoloArea | null>();

function poloEmCache(aneis: ReadonlyArray<Float64Array>): PoloArea | null {
  const chave = aneis[0];
  if (!chave) return null;
  if (polosEmCache.has(chave)) return polosEmCache.get(chave) ?? null;
  const polo = poloDaArea(aneis, 0, 0);
  polosEmCache.set(chave, polo);
  return polo;
}

/** Círculo: o rótulo vai no centro se couber no diâmetro. */
export function ancoraCirculo(cx: number, cy: number, raioPx: number, largura: number, altura: number): Ancora | null {
  if (!finito(cx) || !finito(cy) || !finito(raioPx)) return null;
  const meiaCorda = Math.sqrt(Math.max(0, raioPx * raioPx - (altura / 2) ** 2));
  return meiaCorda * 2 >= largura ? { x: cx, y: cy, angulo: 0 } : null;
}

// ------------------------------------------------------------------ pontos

/**
 * Posições do centro do texto em volta de um ponto, da preferida para a menos: o símbolo (de meia-largura `raio`) e
 * uma folga separam os dois.
 */
export function ancorasPonto(
  x: number, y: number, raio: number, largura: number, altura: number,
  posicao: 'auto' | 'centro' | 'acima' | 'abaixo' | 'esquerda' | 'direita'
): Ancora[] {
  if (!finito(x) || !finito(y)) return [];
  const gap = (finito(raio) && raio > 0 ? raio : 3) + 3;
  const dx = gap + largura / 2;
  const dy = gap + altura / 2;
  const A = (ax: number, ay: number): Ancora => ({ x: x + ax, y: y + ay, angulo: 0 });
  switch (posicao) {
    case 'centro': return [A(0, 0)];
    case 'acima': return [A(0, -dy)];
    case 'abaixo': return [A(0, dy)];
    case 'esquerda': return [A(-dx, 0)];
    case 'direita': return [A(dx, 0)];
    default:
      return [A(dx, 0), A(-dx, 0), A(0, -dy), A(0, dy), A(dx * 0.75, -dy * 0.75), A(dx * 0.75, dy * 0.75), A(-dx * 0.75, -dy * 0.75), A(-dx * 0.75, dy * 0.75)];
  }
}
