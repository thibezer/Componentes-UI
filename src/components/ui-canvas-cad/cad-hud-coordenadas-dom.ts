/**
 * Utilitário DOM para conversão precisa de coordenadas de mouse (compensa CSS transform: scale, zoom e bordas)
 * e controlador do HUD de coordenadas/zoom do <ui-canvas-cad> (sem stale rAF).
 */
import L from 'leaflet';
import type { CalibracaoEspacial } from '../../gerencigeo-canvas/espaco/calibracao';
import {
  TEXTOS_HUD_VAZIO, textoZoomHud, textosHudCoordenadas, type TextosHudCoordenadas
} from './cad-hud-coordenadas';

/**
 * Converte `(clientX, clientY)` para px relativos ao contêiner compensando CSS `transform: scale`,
 * `zoom` e bordas (`clientLeft`/`clientTop`).
 */
export function pontoClienteParaContainer(container: HTMLElement, clientX: number, clientY: number): L.Point {
  const rect = container.getBoundingClientRect();
  const scaleX = container.offsetWidth > 0 ? rect.width / container.offsetWidth : 1;
  const scaleY = container.offsetHeight > 0 ? rect.height / container.offsetHeight : 1;
  const sx = Number.isFinite(scaleX) && scaleX > 0 ? scaleX : 1;
  const sy = Number.isFinite(scaleY) && scaleY > 0 ? scaleY : 1;
  const x = (clientX - rect.left) / sx - (container.clientLeft || 0);
  const y = (clientY - rect.top) / sy - (container.clientTop || 0);
  return L.point(x, y);
}

export interface PortasHudCoordenadasDom {
  shadow: ShadowRoot;
  obterMapa: () => L.Map | null;
  obterContainer: () => HTMLDivElement | null;
  obterCalibracao: () => CalibracaoEspacial;
  hudOculto: () => boolean;
}

export class ControladorHudCoordenadasDom {
  private agendado = false;
  private cursorFora = true;
  private ultimoCliente: { x: number; y: number } | null = null;
  private ultimaLatLon: { lat: number; lng: number } | null = null;
  private rafId: number | null = null;

  constructor(private p: PortasHudCoordenadasDom) {}

  public aoMoverMouse(e: MouseEvent): void {
    this.cursorFora = false;
    // Sempre grava a última posição: se um quadro rAF já está pendente, ele lerá a posição mais recente (sem stale rAF)
    this.ultimoCliente = { x: e.clientX, y: e.clientY };
    if (this.p.hudOculto() || this.agendado) return;
    this.agendado = true;
    const atualizar = (): void => {
      this.agendado = false;
      this.rafId = null;
      if (this.cursorFora || !this.ultimoCliente) return;
      this.atualizarPorCliente(this.ultimoCliente.x, this.ultimoCliente.y);
    };
    if (typeof requestAnimationFrame === 'function') this.rafId = requestAnimationFrame(atualizar);
    else setTimeout(atualizar, 16);
  }

  public aoSairMouse(): void {
    this.cursorFora = true;
    this.ultimaLatLon = null;
    this.escrever(TEXTOS_HUD_VAZIO);
  }

  /** Repinta imediatamente o HUD usando a última posição conhecida (ex.: quando o app altera fuso/datum/formato). */
  public atualizarAgora(): void {
    if (this.p.hudOculto()) return;
    if (this.cursorFora || !this.ultimaLatLon) return;
    const cal = this.p.obterCalibracao();
    const textos = textosHudCoordenadas(
      this.ultimaLatLon.lat,
      this.ultimaLatLon.lng,
      cal.fusoUtm === 'auto' ? undefined : cal.fusoUtm,
      {
        datum: cal.datum,
        formato: cal.formatoHud,
        casasUtm: cal.casasUtm,
        casasGeo: cal.casasGeo,
        altitudeM: cal.altitudeReferenciaM
      }
    );
    if (textos) this.escrever(textos);
  }

  public atualizarZoom(): void {
    const el = this.p.shadow.getElementById('cad-coord-zoom');
    if (el) el.textContent = textoZoomHud(this.p.obterMapa()?.getZoom());
  }

  public conectarZoom(): void {
    const map = this.p.obterMapa();
    if (!map) return;
    map.on('zoomend', () => this.atualizarZoom());
    this.atualizarZoom();
  }

  public destruir(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.agendado = false;
  }

  private atualizarPorCliente(clientX: number, clientY: number): void {
    const map = this.p.obterMapa();
    const container = this.p.obterContainer();
    if (!map || !container) return;
    const pt = pontoClienteParaContainer(container, clientX, clientY);
    const latlng = map.containerPointToLatLng(pt);
    if (!latlng || !Number.isFinite(latlng.lat) || !Number.isFinite(latlng.lng)) return;
    this.ultimaLatLon = { lat: latlng.lat, lng: latlng.lng };
    this.atualizarAgora();
  }

  private escrever(textos: Readonly<TextosHudCoordenadas>): void {
    const hudFuso = this.p.shadow.getElementById('cad-coord-fuso');
    const hudUtm = this.p.shadow.getElementById('cad-coord-utm');
    const hudGeo = this.p.shadow.getElementById('cad-coord-geo');
    if (hudFuso) hudFuso.textContent = textos.fuso;
    if (hudUtm) {
      hudUtm.textContent = textos.utm;
      hudUtm.style.display = textos.utm ? '' : 'none';
    }
    if (hudGeo) {
      hudGeo.textContent = textos.geo;
      hudGeo.style.display = textos.geo ? '' : 'none';
    }
  }
}
