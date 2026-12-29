import { partesDaLinha, type Feicao, type LatLonPar } from './feature_types';
import type { PontoPx, Projetor } from './feature_caixa';
import {
  nosDe,
  pontoMedio,
  pontoMedioDoSegmento,
  pontosDaBordaDoCirculo,
  segmentosDoEditor,
  verticesDe
} from './feature_edicao_ops';

/*
 * Snap (imã) sobre as feições candidatas. Puro: recebe as candidatas (vindas do índice espacial) e um
 * projetor lat/lon -> px; quem chama decide de onde elas vêm.
 * Prioridade: vertice > intersecao > centro > quadrante > meio > aresta (o mais perto dentro da tolerância, em cada nível).
 */

export type TipoSnap =
  | 'vertice'
  | 'intersecao'
  | 'centro'
  | 'centroGeometrico'
  | 'quadrante'
  | 'perpendicular'
  | 'tangente'
  | 'meio'
  | 'aresta';

export const TIPOS_SNAP: readonly TipoSnap[] = [
  'vertice',
  'intersecao',
  'centro',
  'centroGeometrico',
  'quadrante',
  'perpendicular',
  'tangente',
  'meio',
  'aresta'
];

export interface ResultadoSnap {
  tipo: TipoSnap;
  coordenada: LatLonPar;
  feicaoId: string;
  camadaId: string;
  /** Distância (px) entre o cursor e o ponto de snap. */
  distanciaPx: number;
}

export interface OpcoesSnap {
  toleranciaPx?: number;
  /** Ponto de origem do segmento atual (ex.: último vértice desenhado), necessário para `perpendicular` e `tangente`. */
  referencia?: LatLonPar | null;
  vertice?: boolean;
  intersecao?: boolean;
  centro?: boolean;
  centroGeometrico?: boolean;
  quadrante?: boolean;
  perpendicular?: boolean;
  tangente?: boolean;
  meio?: boolean;
  aresta?: boolean;
}

export type TiposSnapAtivos = Required<Omit<OpcoesSnap, 'toleranciaPx' | 'referencia'>>;

export const TIPOS_SNAP_PADRAO: TiposSnapAtivos = {
  vertice: true,
  intersecao: true,
  centro: true,
  centroGeometrico: false,
  quadrante: true,
  perpendicular: true,
  tangente: true,
  meio: true,
  aresta: true
};

export interface ExcluirSnap {
  feicaoId: string;
  camadaId?: string;
  /** Vértice em arrasto: ele e os segmentos que o tocam não atraem. */
  vertice?: number;
}

export const TOLERANCIA_SNAP_PX = 10;

const dist = (a: PontoPx, b: PontoPx): number => Math.hypot(a.x - b.x, a.y - b.y);

function projetarNoSegmento(p: PontoPx, a: PontoPx, b: PontoPx): { t: number; d: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const c = dx * dx + dy * dy;
  const t = c === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / c));
  return { t, d: Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)) };
}

function centroidePoligono(pts: LatLonPar[]): LatLonPar | null {
  const n = pts.length;
  if (n < 3) return null;
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) return null;
    const cruz = x0 * y1 - x1 * y0;
    area2 += cruz;
    cx += (x0 + x1) * cruz;
    cy += (y0 + y1) * cruz;
  }
  if (Math.abs(area2) > 1e-12) {
    return [cx / (3 * area2), cy / (3 * area2)];
  }
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  return [sx / n, sy / n];
}

interface SegmentoSnap {
  feicaoId: string;
  camadaId: string;
  trechoId: number;
  indiceA: number;
  indiceB: number;
  aGeo: LatLonPar;
  bGeo: LatLonPar;
  aPx: PontoPx;
  bPx: PontoPx;
}

function intersecaoSegmentosPx(s1: SegmentoSnap, s2: SegmentoSnap): { t: number; px: PontoPx } | null {
  const x1 = s1.aPx.x;
  const y1 = s1.aPx.y;
  const x2 = s1.bPx.x;
  const y2 = s1.bPx.y;
  const x3 = s2.aPx.x;
  const y3 = s2.aPx.y;
  const x4 = s2.bPx.x;
  const y4 = s2.bPx.y;
  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) <= 1e-9) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, px: { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) } };
}

function segmentoPertoDoCursor(cursor: PontoPx, a: PontoPx, b: PontoPx, tol: number): boolean {
  const minX = Math.min(a.x, b.x) - tol;
  const maxX = Math.max(a.x, b.x) + tol;
  const minY = Math.min(a.y, b.y) - tol;
  const maxY = Math.max(a.y, b.y) + tol;
  return cursor.x >= minX && cursor.x <= maxX && cursor.y >= minY && cursor.y <= maxY;
}

function segmentosSaoAdjacentes(s1: SegmentoSnap, s2: SegmentoSnap): boolean {
  if (s1.feicaoId !== s2.feicaoId || s1.camadaId !== s2.camadaId || s1.trechoId !== s2.trechoId) return false;
  return s1.indiceA === s2.indiceA || s1.indiceA === s2.indiceB || s1.indiceB === s2.indiceA || s1.indiceB === s2.indiceB;
}

interface DadosCirculoPx {
  centro: LatLonPar;
  cPx: PontoPx;
  rPx: number;
  dLonPorPx: number;
  dLatPorPx: number;
  quadrantes: LatLonPar[];
}

function dadosCirculoPx(centro: LatLonPar, raioMetros: number, projetar: Projetor): DadosCirculoPx | null {
  if (!Number.isFinite(raioMetros) || raioMetros <= 0) return null;
  const quadrantes = pontosDaBordaDoCirculo(centro, raioMetros);
  const cPx = projetar(centro);
  const leste = quadrantes[0];
  const norte = quadrantes[1];
  const lestePx = projetar(leste);
  const nortePx = projetar(norte);
  const rPx = (dist(cPx, lestePx) + dist(cPx, nortePx)) / 2;
  const dxLestePx = lestePx.x - cPx.x;
  const dyNortePx = nortePx.y - cPx.y;
  if (!Number.isFinite(rPx) || rPx <= 0 || Math.abs(dxLestePx) <= 1e-9 || Math.abs(dyNortePx) <= 1e-9) return null;
  return {
    centro,
    cPx,
    rPx,
    dLonPorPx: (leste[1] - centro[1]) / dxLestePx,
    dLatPorPx: (norte[0] - centro[0]) / dyNortePx,
    quadrantes
  };
}

function pontoCirculoPorDirecao(dc: DadosCirculoPx, ux: number, uy: number): LatLonPar {
  return [
    dc.centro[0] + uy * dc.rPx * dc.dLatPorPx,
    dc.centro[1] + ux * dc.rPx * dc.dLonPorPx
  ];
}

function projetarPerpendicularNoSegmento(refPx: PontoPx, aPx: PontoPx, bPx: PontoPx): { t: number; px: PontoPx } | null {
  const dx = bPx.x - aPx.x;
  const dy = bPx.y - aPx.y;
  const c = dx * dx + dy * dy;
  if (c <= 1e-12) return null;
  const t = ((refPx.x - aPx.x) * dx + (refPx.y - aPx.y) * dy) / c;
  if (t < 0 || t > 1) return null;
  return { t, px: { x: aPx.x + t * dx, y: aPx.y + t * dy } };
}

export function buscarSnap(
  cursor: PontoPx,
  candidatas: Feicao[],
  projetar: Projetor,
  opcoes: OpcoesSnap = {},
  excluir?: ExcluirSnap
): ResultadoSnap | null {
  const tol = opcoes.toleranciaPx ?? TOLERANCIA_SNAP_PX;
  const usaVertice = opcoes.vertice !== false;
  const usaIntersecao = opcoes.intersecao !== false;
  const usaCentro = opcoes.centro !== false;
  const usaCentroGeometrico = opcoes.centroGeometrico === true;
  const usaQuadrante = opcoes.quadrante !== false;
  const ref = opcoes.referencia;
  const refPx = ref && Number.isFinite(ref[0]) && Number.isFinite(ref[1]) ? projetar(ref) : null;
  const usaPerpendicular = opcoes.perpendicular !== false && refPx !== null;
  const usaTangente = opcoes.tangente !== false && refPx !== null;
  const usaMeio = opcoes.meio !== false;
  const usaAresta = opcoes.aresta !== false;

  const melhores: Partial<Record<TipoSnap, ResultadoSnap>> = {};
  const segmentosIntersecao: SegmentoSnap[] = [];
  let proximoTrechoId = 0;

  const propor = (novo: ResultadoSnap): void => {
    if (novo.distanciaPx > tol) return;
    const atual = melhores[novo.tipo];
    if (!atual || novo.distanciaPx < atual.distanciaPx) {
      melhores[novo.tipo] = novo;
    }
  };

  for (const f of candidatas ?? []) {
    if (!f || f.excluida || f.oculta || !f.geometria) continue;
    const propria = !!excluir && excluir.feicaoId === f.id && (excluir.camadaId === undefined || excluir.camadaId === f.camadaId);
    const g = f.geometria;
    const base = { feicaoId: f.id, camadaId: f.camadaId };

    if (g.tipo === 'Point' || g.tipo === 'Text') {
      if (!usaVertice || propria) continue;
      const d = dist(cursor, projetar(g.coordenada));
      propor({ tipo: 'vertice', coordenada: g.coordenada, distanciaPx: d, ...base });
      continue;
    }

    if (g.tipo === 'Circle') {
      if (propria) continue;
      if (usaCentro) {
        const d = dist(cursor, projetar(g.centro));
        propor({ tipo: 'centro', coordenada: g.centro, distanciaPx: d, ...base });
      }
      const dc = (usaQuadrante || usaAresta || usaPerpendicular || usaTangente)
        ? dadosCirculoPx(g.centro, g.raioMetros, projetar)
        : null;
      if (!dc) continue;
      if (usaQuadrante) {
        for (const q of dc.quadrantes) {
          propor({ tipo: 'quadrante', coordenada: q, distanciaPx: dist(cursor, projetar(q)), ...base });
        }
      }
      if (usaPerpendicular && refPx) {
        const dRef = dist(refPx, dc.cPx);
        if (dRef > 1e-6) {
          const ux = (refPx.x - dc.cPx.x) / dRef;
          const uy = (refPx.y - dc.cPx.y) / dRef;
          for (const sinal of [1, -1] as const) {
            const coord = pontoCirculoPorDirecao(dc, sinal * ux, sinal * uy);
            propor({ tipo: 'perpendicular', coordenada: coord, distanciaPx: dist(cursor, projetar(coord)), ...base });
          }
        }
      }
      if (usaTangente && refPx) {
        const dRef = dist(refPx, dc.cPx);
        if (dRef > dc.rPx) {
          const theta = Math.atan2(refPx.y - dc.cPx.y, refPx.x - dc.cPx.x);
          const alpha = Math.acos(dc.rPx / dRef);
          for (const ang of [theta + alpha, theta - alpha]) {
            const coord = pontoCirculoPorDirecao(dc, Math.cos(ang), Math.sin(ang));
            propor({ tipo: 'tangente', coordenada: coord, distanciaPx: dist(cursor, projetar(coord)), ...base });
          }
        }
      }
      if (usaAresta) {
        const dCentro = dist(cursor, dc.cPx);
        if (dCentro > 1e-6 && Math.abs(dCentro - dc.rPx) <= tol) {
          const coord = pontoCirculoPorDirecao(dc, (cursor.x - dc.cPx.x) / dCentro, (cursor.y - dc.cPx.y) / dCentro);
          propor({ tipo: 'aresta', coordenada: coord, distanciaPx: dist(cursor, projetar(coord)), ...base });
        }
      }
      continue;
    }

    // curva em edição: o índice arrastado é de um nó, não dos vértices de apoio, e a própria curva não atrai
    if (propria && (g.tipo === 'LineString' || g.tipo === 'Polygon') && g.curva) continue;

    // curva de outra feição: "vertice" é o nó e "meio" é o meio do trecho curvo (o mesmo que o editor oferece);
    // os vértices de apoio amostrados servem à aresta e interseção, que acompanham o traçado
    const nos = g.tipo === 'LineString' || g.tipo === 'Polygon' ? nosDe(g) : null;
    if (nos) {
      if (usaVertice) {
        for (const no of nos) {
          const d = dist(cursor, projetar(no.ponto));
          propor({ tipo: 'vertice', coordenada: no.ponto, distanciaPx: d, ...base });
        }
      }
      if (usaMeio) {
        for (const [i, j] of segmentosDoEditor(g)) {
          const m = pontoMedioDoSegmento(g, i, j);
          const d = dist(cursor, projetar(m));
          propor({ tipo: 'meio', coordenada: m, distanciaPx: d, ...base });
        }
      }
      if (usaAresta || usaIntersecao || usaPerpendicular || (usaCentroGeometrico && g.tipo === 'Polygon')) {
        const apoio = verticesDe(g);
        if (usaCentroGeometrico && g.tipo === 'Polygon') {
          const c = centroidePoligono(apoio);
          if (c) propor({ tipo: 'centroGeometrico', coordenada: c, distanciaPx: dist(cursor, projetar(c)), ...base });
        }
        if (usaAresta || usaIntersecao || usaPerpendicular) {
          const px = apoio.map(projetar);
          const totalPares = g.tipo === 'Polygon' && apoio.length > 2 ? apoio.length : apoio.length - 1;
          const trechoId = proximoTrechoId++;
          for (let k = 0; k < totalPares; k++) {
            const i = k;
            const j = (k + 1) % apoio.length;
            if (usaIntersecao && segmentoPertoDoCursor(cursor, px[i], px[j], tol)) {
              segmentosIntersecao.push({
                ...base, trechoId, indiceA: i, indiceB: j,
                aGeo: apoio[i], bGeo: apoio[j], aPx: px[i], bPx: px[j]
              });
            }
            if (usaPerpendicular && refPx) {
              const perp = projetarPerpendicularNoSegmento(refPx, px[i], px[j]);
              if (perp) {
                const d = dist(cursor, perp.px);
                if (d <= tol) {
                  const c: LatLonPar = [apoio[i][0] + perp.t * (apoio[j][0] - apoio[i][0]), apoio[i][1] + perp.t * (apoio[j][1] - apoio[i][1])];
                  propor({ tipo: 'perpendicular', coordenada: c, distanciaPx: d, ...base });
                }
              }
            }
            if (usaAresta) {
              const { t, d } = projetarNoSegmento(cursor, px[i], px[j]);
              if (d <= tol) {
                const c: LatLonPar = [apoio[i][0] + t * (apoio[j][0] - apoio[i][0]), apoio[i][1] + t * (apoio[j][1] - apoio[i][1])];
                propor({ tipo: 'aresta', coordenada: c, distanciaPx: d, ...base });
              }
            }
          }
        }
      }
      continue;
    }

    // trechos: cada parte de uma linha (vértices de todas as partes atraem; o último de uma parte não liga ao primeiro da
    // seguinte) ou o anel externo do polígono (fechado). O vértice em arrasto só existe na edição, que é de uma parte só.
    const trechos: Array<{ pts: LatLonPar[]; fechado: boolean }> =
      g.tipo === 'LineString' ? partesDaLinha(g).map((pts) => ({ pts, fechado: false })) : [{ pts: verticesDe(g), fechado: g.tipo === 'Polygon' }];
    const arrastado = propria ? excluir!.vertice : undefined;

    if (usaCentroGeometrico && !propria && g.tipo === 'Polygon' && trechos[0]) {
      const c = centroidePoligono(trechos[0].pts);
      if (c) propor({ tipo: 'centroGeometrico', coordenada: c, distanciaPx: dist(cursor, projetar(c)), ...base });
    }

    for (const { pts, fechado } of trechos) {
      const px = pts.map(projetar);
      if (usaVertice) {
        for (let i = 0; i < pts.length; i++) {
          if (i === arrastado) continue;
          const d = dist(cursor, px[i]);
          propor({ tipo: 'vertice', coordenada: pts[i], distanciaPx: d, ...base });
        }
      }

      if (!usaMeio && !usaAresta && !usaIntersecao && !usaPerpendicular) continue;
      const totalPares = fechado && pts.length > 2 ? pts.length : pts.length - 1;
      const trechoId = proximoTrechoId++;
      for (let k = 0; k < totalPares; k++) {
        const i = k;
        const j = (k + 1) % pts.length;
        if (arrastado !== undefined && (i === arrastado || j === arrastado)) continue;
        if (propria && arrastado === undefined) continue;
        if (usaMeio) {
          const m = pontoMedio(pts[i], pts[j]);
          const d = dist(cursor, projetar(m));
          propor({ tipo: 'meio', coordenada: m, distanciaPx: d, ...base });
        }
        if (usaIntersecao && segmentoPertoDoCursor(cursor, px[i], px[j], tol)) {
          segmentosIntersecao.push({
            ...base, trechoId, indiceA: i, indiceB: j,
            aGeo: pts[i], bGeo: pts[j], aPx: px[i], bPx: px[j]
          });
        }
        if (usaPerpendicular && refPx) {
          const perp = projetarPerpendicularNoSegmento(refPx, px[i], px[j]);
          if (perp) {
            const d = dist(cursor, perp.px);
            if (d <= tol) {
              const c: LatLonPar = [pts[i][0] + perp.t * (pts[j][0] - pts[i][0]), pts[i][1] + perp.t * (pts[j][1] - pts[i][1])];
              propor({ tipo: 'perpendicular', coordenada: c, distanciaPx: d, ...base });
            }
          }
        }
        if (usaAresta) {
          const { t, d } = projetarNoSegmento(cursor, px[i], px[j]);
          if (d <= tol) {
            const c: LatLonPar = [pts[i][0] + t * (pts[j][0] - pts[i][0]), pts[i][1] + t * (pts[j][1] - pts[i][1])];
            propor({ tipo: 'aresta', coordenada: c, distanciaPx: d, ...base });
          }
        }
      }
    }
  }

  if (usaIntersecao && segmentosIntersecao.length >= 2) {
    for (let i = 0; i < segmentosIntersecao.length - 1; i++) {
      const s1 = segmentosIntersecao[i];
      for (let j = i + 1; j < segmentosIntersecao.length; j++) {
        const s2 = segmentosIntersecao[j];
        if (segmentosSaoAdjacentes(s1, s2)) continue;
        const hit = intersecaoSegmentosPx(s1, s2);
        if (!hit) continue;
        const d = dist(cursor, hit.px);
        if (d <= tol) {
          const c: LatLonPar = [
            s1.aGeo[0] + hit.t * (s1.bGeo[0] - s1.aGeo[0]),
            s1.aGeo[1] + hit.t * (s1.bGeo[1] - s1.aGeo[1])
          ];
          propor({ tipo: 'intersecao', coordenada: c, distanciaPx: d, feicaoId: s1.feicaoId, camadaId: s1.camadaId });
        }
      }
    }
  }

  for (const tipo of TIPOS_SNAP) {
    const r = melhores[tipo];
    if (r) return r;
  }
  return null;
}

const SVG_ATTRS = 'width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="var(--ui-cad-snap,#22d3ee)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block"';

const ICONES_SNAP: Record<TipoSnap, string> = {
  vertice: `<svg ${SVG_ATTRS}><rect x="3" y="3" width="12" height="12" rx="1"/></svg>`,
  intersecao: `<svg ${SVG_ATTRS}><path d="M3 3l12 12M15 3L3 15"/></svg>`,
  centro: `<svg ${SVG_ATTRS}><circle cx="9" cy="9" r="6"/><circle cx="9" cy="9" r="1.5" fill="var(--ui-cad-snap,#22d3ee)" stroke="none"/></svg>`,
  centroGeometrico: `<svg ${SVG_ATTRS}><rect x="2.5" y="2.5" width="13" height="13" rx="1"/><rect x="6.5" y="6.5" width="5" height="5" rx="0.5"/></svg>`,
  quadrante: `<svg ${SVG_ATTRS}><polygon points="9,2 16,9 9,16 2,9"/></svg>`,
  perpendicular: `<svg ${SVG_ATTRS}><path d="M9 3v11M3 14h12M9 10h4v4"/></svg>`,
  tangente: `<svg ${SVG_ATTRS}><circle cx="9" cy="10.5" r="5"/><path d="M3 4.5h12"/></svg>`,
  meio: `<svg ${SVG_ATTRS}><polygon points="9,3 15.5,14.5 2.5,14.5"/></svg>`,
  aresta: `<svg ${SVG_ATTRS}><polygon points="3,3 15,3 3,15 15,15"/></svg>`
};

/** Ícone SVG (18x18) diferenciado por tipo de snap para o marcador do Leaflet. */
export function htmlMarcadorSnap(tipo: TipoSnap): string {
  return ICONES_SNAP[tipo] ?? ICONES_SNAP.vertice;
}
