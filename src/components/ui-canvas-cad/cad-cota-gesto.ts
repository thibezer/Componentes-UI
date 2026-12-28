/*
 * Ferramentas de cota pelo mouse (`cota`, `cota-linear`, `cota-angular`): cliques, snap, prévia e instrução.
 * Só a marcação; quem guarda e desenha as cotas é `cad-cotas.ts`.
 */

import L from 'leaflet';
import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';
import { ListenerBag } from '../../core/listener-bag';
import type { LatLonPar } from '../../gerencigeo-canvas/feature_types';
import type { Cota, TipoCota } from '../../gerencigeo-canvas/cotas';
import { BarraDicaGesto } from './cad-gesto-dicas';

export const FERRAMENTAS_DE_COTA = ['cota', 'cota-linear', 'cota-angular'] as const;
export type FerramentaCota = (typeof FERRAMENTAS_DE_COTA)[number];
export const ehFerramentaDeCota = (v: unknown): v is FerramentaCota => (FERRAMENTAS_DE_COTA as readonly unknown[]).includes(v);

const PASSOS: Record<FerramentaCota, readonly string[]> = {
  cota: ['Cota alinhada: 1º ponto', 'Cota alinhada: 2º ponto', 'Cota alinhada: posição da linha de cota'],
  'cota-linear': ['Cota linear: 1º ponto', 'Cota linear: 2º ponto', 'Cota linear: acima/abaixo = horizontal · ao lado = vertical'],
  'cota-angular': ['Cota angular: vértice', 'Cota angular: 1º lado', 'Cota angular: 2º lado', 'Cota angular: posição do arco']
};

export interface PortasGestoCota {
  obterMapa: () => L.Map | null;
  buscarSnap: (coord: LatLonPar, referencia?: LatLonPar) => LatLonPar | null;
  /** Desenha (ou, com `null`, apaga) a cota provisória. */
  previa: (cota: Omit<Cota, 'id'> | null) => void;
  criar: (cota: Omit<Cota, 'id'>) => void;
  hudPermitido: () => boolean;
  aoFerramenta: (ferramenta: FerramentaCota | null) => void;
}

/** A linear vira horizontal ou vertical conforme o lado, a partir do meio, onde a linha é posta. */
function tipoDaCota(ferramenta: FerramentaCota, pontos: readonly LatLonPar[], posicao: LatLonPar, map: L.Map): TipoCota {
  if (ferramenta === 'cota') return 'alinhada';
  if (ferramenta === 'cota-angular') return 'angular';
  const [a, b, p] = [pontos[0], pontos[1], posicao].map((c) => map.latLngToContainerPoint(c));
  return Math.abs(p.y - (a.y + b.y) / 2) >= Math.abs(p.x - (a.x + b.x) / 2) ? 'horizontal' : 'vertical';
}

export class GestoCota {
  private atual: FerramentaCota | null = null;
  private mapa: L.Map | null = null;
  private pontos: LatLonPar[] = [];
  private marcas: L.LayerGroup | null = null;
  private hud = new BarraDicaGesto();
  private ouvintes = new ListenerBag();
  private duploCliqueAntes = false;

  constructor(private p: PortasGestoCota) {}

  public get modo(): FerramentaCota | null {
    return this.atual;
  }

  public iniciar(ferramenta: FerramentaCota): boolean {
    const map = this.p.obterMapa();
    if (!map) return false;
    this.cancelar();
    this.atual = ferramenta;
    this.mapa = map;
    this.pontos = [];
    this.marcas = L.layerGroup().addTo(map);
    map.getContainer().style.cursor = 'crosshair';
    this.duploCliqueAntes = !!map.doubleClickZoom?.enabled?.();
    if (this.duploCliqueAntes) map.doubleClickZoom.disable();
    map.on('click', this.aoClicar);
    map.on('mousemove', this.aoMover);
    map.on('contextmenu', this.voltar);
    this.ouvintes.add<KeyboardEvent>(window, 'keydown', this.aoTecla);
    if (this.p.hudPermitido()) this.hud.montar(map.getContainer());
    this.instruir();
    this.p.aoFerramenta(ferramenta);
    return true;
  }

  /** Idempotente. */
  public cancelar(): void {
    const map = this.mapa;
    if (!this.atual || !map) return;
    this.atual = null;
    this.mapa = null;
    this.pontos = [];
    this.ouvintes.cleanup();
    map.off('click', this.aoClicar);
    map.off('mousemove', this.aoMover);
    map.off('contextmenu', this.voltar);
    try {
      map.getContainer().style.cursor = '';
      if (this.duploCliqueAntes) map.doubleClickZoom.enable();
      this.marcas?.remove();
    } catch { /* mapa já destruído */ }
    this.marcas = null;
    this.hud.remover();
    this.p.previa(null);
    this.p.aoFerramenta(null);
  }

  private get necessarios(): number {
    return this.atual === 'cota-angular' ? 3 : 2;
  }

  private instruir(): void {
    if (this.atual) this.hud.mostrar(`${PASSOS[this.atual][this.pontos.length]} · Esc encerra`);
  }

  /** Coordenada do evento, com snap nos pontos medidos (a posição da linha é livre). */
  private coordenada(e: L.LeafletMouseEvent): LatLonPar | null {
    const ll = e?.latlng;
    if (!ll || !Number.isFinite(ll.lat) || !Number.isFinite(ll.lng)) return null;
    const c: LatLonPar = [ll.lat, ll.lng];
    if (this.pontos.length >= this.necessarios) return c;
    return this.p.buscarSnap(c, this.pontos[this.pontos.length - 1]) ?? c;
  }

  private montarCota(posicao: LatLonPar): Omit<Cota, 'id'> {
    return { tipo: tipoDaCota(this.atual!, this.pontos, posicao, this.mapa!), pontos: [...this.pontos], posicao };
  }

  private desenharMarcas(): void {
    this.marcas?.clearLayers();
    for (const p of this.pontos) {
      this.marcas?.addLayer(L.circleMarker(p, { radius: 3, color: '#111', weight: 1, fillColor: '#facc15', fillOpacity: 1, interactive: false }));
    }
  }

  private aoClicar = (e: L.LeafletMouseEvent): void => {
    if (!this.atual || (e.originalEvent?.button ?? 0) !== 0) return;
    const c = this.coordenada(e);
    if (!c) return;
    if (this.pontos.length < this.necessarios) {
      const ultimo = this.pontos[this.pontos.length - 1];
      if (ultimo && ultimo[0] === c[0] && ultimo[1] === c[1]) return;
      this.pontos.push(c);
    } else {
      this.p.previa(null);
      this.p.criar(this.montarCota(c)); // a ferramenta segue ligada para a próxima cota
      this.pontos = [];
    }
    this.desenharMarcas();
    this.instruir();
  };

  private aoMover = (e: L.LeafletMouseEvent): void => {
    if (!this.atual || this.pontos.length < this.necessarios) return;
    const c = this.coordenada(e);
    if (c) this.p.previa(this.montarCota(c));
  };

  /** Botão direito: desfaz o último ponto; sem pontos, sai. */
  private voltar = (): void => {
    if (!this.pontos.length) return this.cancelar();
    this.pontos.pop();
    this.p.previa(null);
    this.desenharMarcas();
    this.instruir();
  };

  private aoTecla = (e: KeyboardEvent): void => {
    if (focoEmCampoDeTexto(e)) return;
    if (e.key === 'Escape') this.cancelar();
    else if (e.key === 'Backspace' && this.pontos.length) this.voltar();
    else return;
    e.preventDefault();
  };
}
