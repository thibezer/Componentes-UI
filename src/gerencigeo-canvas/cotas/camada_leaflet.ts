/* Desenha uma cota no mapa Leaflet: projeta os pontos, traça em px (`geometria.ts`) e desprojeta. */

import L from 'leaflet';
import type { LatLonPar } from '../feature_types';
import { distanciaMetros } from '../feature_metricas';
import { ESPACO_GEOGRAFICO } from '../espaco';
import { metrosPorPixel } from '../espaco/mercator';
import { resolverEstiloCota, textoDaCota } from './estilo';
import { larguraTexto, tracarAngular, tracarLinear, type XY } from './geometria';
import type { Cota, EstiloCota } from './tipos';

export interface OpcoesDesenhoCota {
  pane: string;
  renderer: L.Renderer;
  /** Cor de destaque (cota selecionada). */
  destaque?: string;
  /** Altitude elipsoidal média (m) aplicada às medidas lineares `(R + h) / R`. */
  altitudeM?: number;
  aoClicar?: () => void;
}

/** Distância real medida (m) entre os dois pontos, na direção da cota linear (simétrica em `horizontal` e `vertical`). */
export function medidaLinear(cota: Cota, altitudeM = 0): number {
  const [a, b] = cota.pontos;
  if (cota.tipo === 'horizontal') {
    const latMedia = (a[0] + b[0]) / 2;
    return distanciaMetros([latMedia, a[1]], [latMedia, b[1]], altitudeM);
  }
  if (cota.tipo === 'vertical') return distanciaMetros(a, [b[0], a[1]], altitudeM);
  return distanciaMetros(a, b, altitudeM);
}

const VOLTA = 2 * Math.PI;
const positivoAng = (a: number): number => ((a % VOLTA) + VOLTA) % VOLTA;

/**
 * Ângulo real em graus no plano local GRS80 centrado em `vertice`, escolhendo o mesmo setor indicado por `posicao`.
 * Evita tanto o arredondamento em pixels do Leaflet quanto a distorção angular do Web Mercator.
 */
export function medidaAngularTerreno(
  vertice: LatLonPar,
  p1: LatLonPar,
  p2: LatLonPar,
  posicao: LatLonPar
): number | null {
  if (![vertice, p1, p2, posicao].every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) {
    return null;
  }
  const pl = ESPACO_GEOGRAFICO.planoLocal(vertice);
  const v1 = pl.paraXY(p1);
  const v2 = pl.paraXY(p2);
  const vp = pl.paraXY(posicao);
  if (Math.hypot(v1[0], v1[1]) < 1e-12 || Math.hypot(v2[0], v2[1]) < 1e-12) return null;
  const a1 = Math.atan2(v1[1], v1[0]);
  const a2 = Math.atan2(v2[1], v2[0]);
  const onde = Math.atan2(vp[1], vp[0]);
  let arco = positivoAng(a2 - a1);
  if (positivoAng(onde - a1) > arco) arco = VOLTA - arco;
  return arco < 1e-9 ? null : (arco * 180) / Math.PI;
}

/** Estilo com as medidas convertidas para px no local da cota (sem arredondamento prematuro; nunca zera em zoom baixo). */
function emPixels(map: L.Map, e: EstiloCota, local: LatLonPar): EstiloCota {
  if (e.unidade === 'px') return e;
  const mpp = metrosPorPixel(local[0], map.getZoom());
  const k = Number.isFinite(mpp) && mpp > 0 ? 1 / mpp : 0;
  return {
    ...e,
    distancia: e.distancia === null ? null : e.distancia * k,
    folgaChamada: e.folgaChamada * k, sobraChamada: e.sobraChamada * k, tamanhoSeta: e.tamanhoSeta * k,
    alturaTexto: e.alturaTexto * k, afastamentoTexto: e.afastamentoTexto * k
  };
}

export function desenharCota(map: L.Map, cota: Cota, geral: Partial<EstiloCota>, o: OpcoesDesenhoCota): L.LayerGroup | null {
  const estilo = resolverEstiloCota(geral, cota.estilo);
  const e = emPixels(map, estilo, cota.posicao);
  const px = (c: LatLonPar): XY => map.latLngToLayerPoint(c);
  const pts = cota.pontos.map(px);
  let texto: string;
  let t;
  if (cota.tipo === 'angular') {
    t = tracarAngular(pts[0], pts[1], pts[2], px(cota.posicao), e);
    if (!t) return null;
    const grausTerreno = medidaAngularTerreno(cota.pontos[0], cota.pontos[1], cota.pontos[2], cota.posicao);
    texto = textoDaCota(cota, grausTerreno ?? t.graus ?? 0, estilo);
  } else {
    texto = textoDaCota(cota, medidaLinear(cota, o.altitudeM ?? 0), estilo);
    t = tracarLinear(cota.tipo, pts[0], pts[1], px(cota.posicao), e, larguraTexto(texto, e.alturaTexto));
    if (!t) return null;
  }

  const ll = (p: XY): L.LatLng => map.layerPointToLatLng(L.point(p.x, p.y));
  const cor = o.destaque ?? estilo.cor;
  const base = { pane: o.pane, renderer: o.renderer, color: cor, weight: estilo.espessura, interactive: !!o.aoClicar, bubblingMouseEvents: false };
  const grupo = L.layerGroup();
  const juntar = (c: L.Layer): void => {
    if (o.aoClicar) c.on('click', o.aoClicar);
    grupo.addLayer(c);
  };
  for (const l of t.linhas) juntar(L.polyline(l.map(ll), base));
  for (const s of t.setas) juntar(L.polygon(s.map(ll), { ...base, weight: 0.5, fillColor: cor, fillOpacity: 1 }));
  for (const p of t.pontos) juntar(L.circleMarker(ll(p), { ...base, radius: e.tamanhoSeta / 4, fillColor: cor, fillOpacity: 1 }));

  // texto minúsculo demais (zoom afastado, unidade em metros) não é desenhado
  if (e.alturaTexto >= 3) {
    const div = document.createElement('div');
    div.dataset.cota = cota.id;
    div.textContent = texto;
    div.style.cssText = `position:absolute;white-space:nowrap;line-height:1;transform:translate(-50%,-50%) rotate(${t.texto.anguloGraus}deg);` +
      `font-family:var(--ui-fonte-base,sans-serif);font-size:${e.alturaTexto}px;pointer-events:none`;
    div.style.color = o.destaque ?? (estilo.corTexto || estilo.cor);
    grupo.addLayer(L.marker(ll(t.texto), {
      pane: o.pane, interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'custom-leaflet-marker cm-cota-texto', iconSize: [0, 0], html: div })
    }));
  }
  return grupo;
}
