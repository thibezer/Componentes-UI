import type { ScaleMode } from '../../gerencigeo-canvas/types';
import { ehConvencaoAngulo, ehDatumGeodesico, ehFormatoCoordenadaHud, type CalibracaoEspacial } from '../../gerencigeo-canvas/espaco/calibracao';
import { lerFusoUtm } from './cad-hud-coordenadas';
import type { UICanvasCAD } from './ui-canvas-cad';
import type { GerenciadorBroadcastConfig } from './cad-broadcast';
import type { GerenciGeoMapaController } from '../../gerencigeo-canvas/mapa_controller';

export interface ContextoAtributosCAD {
  host: UICanvasCAD;
  controller: GerenciGeoMapaController;
  mapContainer: HTMLDivElement | null;
  broadcastConfig: GerenciadorBroadcastConfig;
  setLayerOpacity: (id: string, op: number) => void;
  setLayerScaleMode: (id: string, mode: ScaleMode) => void;
  atualizarZonaProjecao: (zona: number | undefined) => void;
  atualizarCalibracao?: (parcial: Partial<CalibracaoEspacial>) => void;
}

export function sincronizarAtributoCAD(
  ctx: ContextoAtributosCAD,
  name: string,
  oldVal: string,
  newVal: string
): void {
  if (oldVal === newVal) return;

  if (name === 'sat-opacity') {
    const op = parseFloat(newVal);
    if (!isNaN(op)) ctx.setLayerOpacity('satelite', op);
  } else if (name === 'scale-mode') {
    if (newVal === 'world' || newVal === 'screen') {
      const camadas = ctx.controller.layerManager?.getLayers?.();
      if (Array.isArray(camadas)) {
        for (const c of camadas) ctx.setLayerScaleMode(c.id, newVal);
      } else {
        ctx.setLayerScaleMode('perimetro', newVal);
        ctx.setLayerScaleMode('vertices', newVal);
      }
      ctx.controller.setGraphicScale?.({ scaleModeGlobal: newVal });
    }
  } else if (name === 'modo-sequencial') {
    ctx.host.modoSequencial = newVal !== null && newVal !== 'false';
  } else if (name === 'chave-grupo') {
    ctx.host.chaveGrupo = newVal || undefined;
  } else if (name === 'zona-projecao' || name === 'fuso') {
    const vazioOuAuto = newVal === null || newVal.trim() === '' || newVal.trim().toLowerCase() === 'auto';
    if (vazioOuAuto) {
      ctx.atualizarZonaProjecao(undefined);
      ctx.controller.context.fusoUtm = 'auto';
      if (name === 'fuso' && ctx.host.hasAttribute('zona-projecao')) ctx.host.removeAttribute('zona-projecao');
      if (name === 'zona-projecao' && ctx.host.hasAttribute('fuso')) ctx.host.removeAttribute('fuso');
      ctx.atualizarCalibracao?.({ fusoUtm: 'auto' });
      return;
    }
    const parsed = lerFusoUtm(newVal);
    if (parsed !== null) {
      ctx.atualizarZonaProjecao(parsed);
      if (name === 'fuso' && ctx.host.getAttribute('zona-projecao') !== newVal) {
        ctx.host.setAttribute('zona-projecao', newVal);
      } else if (name === 'zona-projecao' && ctx.host.hasAttribute('fuso') && ctx.host.getAttribute('fuso') !== newVal) {
        ctx.host.setAttribute('fuso', newVal);
      }
      ctx.controller.zonaProjecao = parsed;
      ctx.controller.context.zonaProjecao = parsed;
      ctx.controller.context.fusoUtm = parsed;
      ctx.atualizarCalibracao?.({ fusoUtm: parsed });
    }
  } else if (name === 'datum') {
    if (ehDatumGeodesico(newVal)) ctx.atualizarCalibracao?.({ datum: newVal });
    else if (newVal === null || newVal === '') ctx.atualizarCalibracao?.({ datum: 'SIRGAS2000' });
  } else if (name === 'convencao-angulo') {
    if (ehConvencaoAngulo(newVal)) ctx.atualizarCalibracao?.({ convencaoAngulo: newVal });
    else if (newVal === null || newVal === '') ctx.atualizarCalibracao?.({ convencaoAngulo: 'matematico' });
  } else if (name === 'formato-hud') {
    if (ehFormatoCoordenadaHud(newVal)) ctx.atualizarCalibracao?.({ formatoHud: newVal });
    else if (newVal === null || newVal === '') ctx.atualizarCalibracao?.({ formatoHud: 'utm-geo' });
  } else if (name === 'tolerancia-snap') {
    const v = newVal === null || newVal === '' ? 10 : Number(newVal);
    if (Number.isFinite(v)) ctx.atualizarCalibracao?.({ toleranciaSnapPx: v });
  } else if (name === 'tolerancia-hit') {
    const v = newVal === null || newVal === '' ? 8 : Number(newVal);
    if (Number.isFinite(v)) ctx.atualizarCalibracao?.({ toleranciaHitPx: v });
  } else if (name === 'grade-utm-passo') {
    if (newVal === null || newVal.trim() === '' || newVal.trim().toLowerCase() === 'auto') {
      ctx.atualizarCalibracao?.({ gradeUtmPassoM: null });
    } else {
      const v = Number(newVal);
      if (Number.isFinite(v) && v > 0) ctx.atualizarCalibracao?.({ gradeUtmPassoM: v });
    }
  } else if (name === 'canal-configuracao') {
    ctx.broadcastConfig.conectar(newVal);
  } else if (name === 'modo-offset') {
    if (newVal === 'elipsoide' || newVal === 'plano') {
      ctx.host.modoOffset = newVal;
    } else if (newVal === null) {
      ctx.host.modoOffset = 'elipsoide';
    }
  } else if (name === 'altitude-offset') {
    const alt = parseFloat(newVal);
    ctx.host.altitudeOffset = Number.isFinite(alt) ? alt : 0;
  } else if (name === 'crosshair') {
    const isCrosshair = newVal !== null && newVal !== 'false';
    if (ctx.mapContainer) ctx.mapContainer.style.cursor = isCrosshair ? 'crosshair' : '';
    const map = ctx.controller.getMap();
    if (map) {
      const c = map.getContainer();
      if (c) c.style.cursor = isCrosshair ? 'crosshair' : '';
    }
    ctx.controller.core.config.crosshair = isCrosshair;
  }
}
