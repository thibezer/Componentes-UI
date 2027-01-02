import { partesDaLinha, type Feicao, type GeometriaFeicao, type LatLonPar } from './feature_types';
import type { Espaco } from './espaco/espaco_tipos';
import { ELIPSOIDE_GRS80, RAIO_MEDIO_GRS80 } from './espaco/datum';

/* Medidas geodésicas das feições no elipsoide GRS80 (SIRGAS 2000 / WGS-84). */

const SEMIEIXO_A = ELIPSOIDE_GRS80.a;
const ACHATAMENTO = ELIPSOIDE_GRS80.f;
const E2 = ACHATAMENTO * (2 - ACHATAMENTO);
const rad = (g: number): number => (g * Math.PI) / 180;

/** Fator linear de elevação do terreno `(R + h) / R` em relação ao elipsoide GRS80. */
export function fatorAltitude(altitudeM = 0): number {
  return Number.isFinite(altitudeM) && altitudeM !== 0 ? (RAIO_MEDIO_GRS80 + altitudeM) / RAIO_MEDIO_GRS80 : 1;
}

/** Raios de curvatura do meridiano (M) e do primeiro vertical (N) na latitude (graus). */
function raiosCurvatura(latGraus: number): { M: number; N: number } {
  const s = Math.sin(rad(latGraus));
  const w = 1 - E2 * s * s;
  return { N: SEMIEIXO_A / Math.sqrt(w), M: (SEMIEIXO_A * (1 - E2)) / (w * Math.sqrt(w)) };
}

/** Metros por grau de latitude e de longitude na latitude dada (escala local do elipsoide). */
export function metrosPorGrau(latGraus: number): { lat: number; lng: number } {
  const { M, N } = raiosCurvatura(latGraus);
  return { lat: rad(1) * M, lng: rad(1) * N * Math.cos(rad(latGraus)) };
}

/** Fallback esférico (Haversine sobre raio médio GRS80) para pares quase antipodais onde Vincenty não converge. */
function distanciaEsfericaFallback(a: LatLonPar, b: LatLonPar): number {
  const f1 = rad(a[0]), f2 = rad(b[0]);
  const df = rad(b[0] - a[0]);
  const dl = rad(b[1] - a[1]);
  const h = Math.sin(df / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  return 2 * RAIO_MEDIO_GRS80 * Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h)));
}

/** Distância geodésica inversa de Vincenty (usada quando os pontos estão distantes). */
function vincenty(a: LatLonPar, b: LatLonPar): number {
  const B = SEMIEIXO_A * (1 - ACHATAMENTO);
  const f = ACHATAMENTO;
  const L = rad(b[1] - a[1]);
  const U1 = Math.atan((1 - f) * Math.tan(rad(a[0])));
  const U2 = Math.atan((1 - f) * Math.tan(rad(b[0])));
  const sU1 = Math.sin(U1), cU1 = Math.cos(U1), sU2 = Math.sin(U2), cU2 = Math.cos(U2);
  let lambda = L;
  let sinS = 0, cosS = 0, sigma = 0, cos2A = 0, cos2Sm = 0;
  let convergiu = false;
  for (let i = 0; i < 100; i++) {
    const sl = Math.sin(lambda), cl = Math.cos(lambda);
    sinS = Math.hypot(cU2 * sl, cU1 * sU2 - sU1 * cU2 * cl);
    if (sinS === 0) return 0;
    cosS = sU1 * sU2 + cU1 * cU2 * cl;
    sigma = Math.atan2(sinS, cosS);
    const sinA = (cU1 * cU2 * sl) / sinS;
    cos2A = 1 - sinA * sinA;
    cos2Sm = cos2A === 0 ? 0 : cosS - (2 * sU1 * sU2) / cos2A;
    const C = (f / 16) * cos2A * (4 + f * (4 - 3 * cos2A));
    const anterior = lambda;
    lambda = L + (1 - C) * f * sinA * (sigma + C * sinS * (cos2Sm + C * cosS * (-1 + 2 * cos2Sm * cos2Sm)));
    if (Math.abs(lambda - anterior) < 1e-12) { convergiu = true; break; }
  }
  if (!convergiu) return distanciaEsfericaFallback(a, b);
  const u2 = (cos2A * (SEMIEIXO_A * SEMIEIXO_A - B * B)) / (B * B);
  const k1 = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
  const k2 = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const dSigma = k2 * sinS * (cos2Sm + (k2 / 4) * (cosS * (-1 + 2 * cos2Sm * cos2Sm)
    - (k2 / 6) * cos2Sm * (-3 + 4 * sinS * sinS) * (-3 + 4 * cos2Sm * cos2Sm)));
  return B * k1 * (sigma - dSigma);
}

/**
 * Distância em metros no elipsoide. Até ~11 km (0,1°) usa a escala local do elipsoide (M e N na
 * latitude média, erro < 2e-7); acima disso, Vincenty (com fallback esférico em pares quase antipodais).
 * Quando `altitudeM` é informado, escala pela altitude do terreno `(R + h) / R`.
 */
export function distanciaMetros(a: LatLonPar, b: LatLonPar, altitudeM = 0): number {
  if (!Number.isFinite(a[0]) || !Number.isFinite(a[1]) || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) return NaN;
  const dLat = b[0] - a[0];
  const dLon = b[1] - a[1];
  const base = Math.abs(dLat) < 0.1 && Math.abs(dLon) < 0.1
    ? (() => {
        const { M, N } = raiosCurvatura((a[0] + b[0]) / 2);
        const dy = rad(dLat) * M;
        const dx = rad(dLon) * N * Math.cos(rad((a[0] + b[0]) / 2));
        return Math.hypot(dx, dy);
      })()
    : vincenty(a, b);
  return base * fatorAltitude(altitudeM);
}

export function comprimentoMetros(pts: LatLonPar[], fechado = false, altitudeM = 0): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += distanciaMetros(pts[i - 1], pts[i], altitudeM);
  if (fechado && pts.length > 2) total += distanciaMetros(pts[pts.length - 1], pts[0], altitudeM);
  return total;
}

/** Normaliza diferença de longitude para `[-180, 180]` (cruzamento do antimeridiano). */
function deltaLonCurto(lonA: number, lonB: number): number {
  let d = lonB - lonA;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Área (m²) de um anel no elipsoide: Σ Δλ · sen(φ[i]) · M·N / 2, com M·N na latitude média do anel.
 * Desdobra cruzamentos do antimeridiano e ignora vértice final repetido.
 */
function areaAnelMetros2(anelBruto: LatLonPar[], altitudeM = 0): number {
  let n = anelBruto.length;
  if (n > 3 && anelBruto[0][0] === anelBruto[n - 1][0] && anelBruto[0][1] === anelBruto[n - 1][1]) {
    n -= 1;
  }
  if (n < 3) return 0;
  let soma = 0;
  let latMedia = 0;
  for (let i = 0; i < n; i++) {
    const anterior = anelBruto[(i - 1 + n) % n];
    const atual = anelBruto[i];
    const proximo = anelBruto[(i + 1) % n];
    const dLon = deltaLonCurto(anterior[1], atual[1]) + deltaLonCurto(atual[1], proximo[1]);
    soma += rad(dLon) * Math.sin(rad(atual[0]));
    latMedia += atual[0];
  }
  const { M, N } = raiosCurvatura(latMedia / n);
  const k = fatorAltitude(altitudeM);
  const area = Math.abs((soma * M * N) / 2) * k * k;
  return Number.isFinite(area) ? area : 0;
}

/** Área (m²) do polígono, descontando os furos. */
export function areaMetros2(aneis: LatLonPar[][], altitudeM = 0): number {
  const [externo, ...furos] = aneis;
  if (!externo) return 0;
  return Math.max(0, areaAnelMetros2(externo, altitudeM) - furos.reduce((s, f) => s + areaAnelMetros2(f, altitudeM), 0));
}

const nfHa = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const nfM = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatarArea(m2: number): string {
  return `${nfHa.format(m2 / 10000)} ha`;
}

export function formatarExtensao(m: number): string {
  return m >= 1000 ? `${nfM.format(m / 1000)} km` : `${nfM.format(m)} m`;
}

/** Área na unidade do espaço (m² sem `espaco`, o geográfico). */
export function areaDaGeometria(g: GeometriaFeicao, espaco?: Espaco, altitudeM = 0): number | null {
  if (g.tipo === 'Polygon') return espaco ? espaco.area(g.aneis) : areaMetros2(g.aneis, altitudeM);
  if (g.tipo === 'Circle') return Number.isFinite(g.raioMetros) && g.raioMetros > 0 ? Math.PI * g.raioMetros ** 2 : 0;
  return null;
}

/** Extensão na unidade do espaço (m sem `espaco`, o geográfico). */
export function extensaoDaGeometria(g: GeometriaFeicao, espaco?: Espaco, altitudeM = 0): number | null {
  const comprimento = (pts: LatLonPar[], fechado = false): number => (espaco ? espaco.comprimento(pts, fechado) : comprimentoMetros(pts, fechado, altitudeM));
  // multiparte: a extensão é a soma das partes
  if (g.tipo === 'LineString') return partesDaLinha(g).reduce((s, p) => s + comprimento(p), 0);
  if (g.tipo === 'Polygon') return comprimento(g.aneis[0] ?? [], true);
  if (g.tipo === 'Circle') return Number.isFinite(g.raioMetros) && g.raioMetros > 0 ? 2 * Math.PI * g.raioMetros : 0;
  return null;
}

/**
 * Texto do rótulo permanente. `campo` pode ser `area`, `extensao`, `id` ou qualquer chave de
 * `propriedades` (name, category, description...). Sem campo: nome, senão id.
 */
export function textoRotulo(f: Feicao, campo?: string, altitudeM = 0): string {
  const chave = campo ?? 'name';
  if (chave === 'area') {
    const a = areaDaGeometria(f.geometria, undefined, altitudeM);
    return a === null ? '' : formatarArea(a);
  }
  if (chave === 'extensao') {
    const e = extensaoDaGeometria(f.geometria, undefined, altitudeM);
    return e === null ? '' : formatarExtensao(e);
  }
  if (chave === 'id') return f.id;
  const v = f.propriedades?.[chave];
  if (v !== undefined && v !== null && v !== '') return String(v);
  return campo ? '' : f.id;
}

/**
 * Cantos opostos do círculo no espaço geográfico, na escala elipsoidal GRS80 (`metrosPorGrau`)
 * alinhada com `pontosDaBordaDoCirculo` e `pontoDeMedidaDoRaio` (garante que as 4 alças e o snap
 * de quadrante nunca escapem do envelope no índice espacial).
 */
export function extremosDoCirculoGeografico(centro: LatLonPar, raioMetros: number): [LatLonPar, LatLonPar] {
  const { lat: mLat, lng: mLng } = metrosPorGrau(centro[0]);
  const r = Math.abs(raioMetros);
  const dLat = r / mLat;
  const dLon = r / Math.max(mLng, mLat * 0.01);
  return [[centro[0] - dLat, centro[1] - dLon], [centro[0] + dLat, centro[1] + dLon]];
}

/**
 * Envelope [[mín0, mín1], [máx0, máx1]] da geometria: [[sul, oeste], [norte, leste]] no geográfico, [[xMín, yMín], [xMáx,
 * yMáx]] no plano. Só o círculo depende do espaço (sem `espaco`, o geográfico).
 */
export function limitesDaGeometria(g: GeometriaFeicao, espaco?: Espaco): [LatLonPar, LatLonPar] {
  // Um laço só, sem arrays intermediários (o índice espacial chama isto para cada feição na carga). Mesma semântica do
  // `Math.min(...)`/`Math.max(...)`: sem vértices = [Infinity, -Infinity]; um valor não numérico contamina com NaN.
  let minLat = Infinity;
  let minLon = Infinity;
  let maxLat = -Infinity;
  let maxLon = -Infinity;
  let nanLat = false;
  let nanLon = false;
  const visitar = (pts: ReadonlyArray<LatLonPar>): void => {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const la = Number(p[0]);
      const lo = Number(p[1]);
      if (la !== la) nanLat = true;
      else {
        if (la < minLat) minLat = la;
        if (la > maxLat) maxLat = la;
      }
      if (lo !== lo) nanLon = true;
      else {
        if (lo < minLon) minLon = lo;
        if (lo > maxLon) maxLon = lo;
      }
    }
  };
  switch (g.tipo) {
    case 'Point':
    case 'Text': visitar([g.coordenada]); break;
    case 'LineString': for (const parte of partesDaLinha(g)) visitar(parte); break;
    case 'Polygon': for (const anel of g.aneis) visitar(anel); break;
    case 'Circle':
      visitar(espaco ? espaco.extremosDoCirculo(g.centro, g.raioMetros) : extremosDoCirculoGeografico(g.centro, g.raioMetros));
      break;
  }
  if (nanLat) minLat = maxLat = NaN;
  if (nanLon) minLon = maxLon = NaN;
  return [[minLat, minLon], [maxLat, maxLon]];
}
