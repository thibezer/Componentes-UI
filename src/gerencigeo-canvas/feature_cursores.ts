import L from 'leaflet';
import type { LatLonPar } from './feature_types';
import { resolverVisual, type OpcaoVisual } from './feature_visuais';

/*
 * Cursores de outros operadores (colaboração). Nome e cor vêm da rede, então: o nome entra por
 * textContent e a cor só passa se for #hex.
 */

const PANE = 'cad-cursores';
const COR_HEX = /^#[0-9a-f]{3,8}$/i;
const COR_PADRAO = '#94a3b8';

export interface UsuarioRemoto {
  id: string;
  nome?: string;
  cor?: string;
}

export function corHexSegura(cor: unknown): string {
  return typeof cor === 'string' && COR_HEX.test(cor.trim()) ? cor.trim() : COR_PADRAO;
}

const SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" style="display:block;filter:drop-shadow(0 1px 1px rgba(0,0,0,.6))">' +
  '<path d="M3 2 L3 19 L8 14.5 L11.5 22 L14.5 20.5 L11 13.5 L18 13 Z" fill="currentColor" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>';

/** Cursor de um operador remoto: o que o app precisa para desenhar o seu. */
export interface CursorRemoto {
  usuario: UsuarioRemoto;
  coord: LatLonPar;
}

export interface OpcoesCursores {
  /** Visual do cursor: `'padrao'` = seta com nome; função = o elemento do app (`null` = padrão); `'nenhum'` = o app desenha a partir de `aoMudar`. */
  visual?: () => OpcaoVisual<UsuarioRemoto> | undefined;
  /** Cursor apareceu/mexeu (`coord`) ou saiu (`null`), com ou sem visual do kit. */
  aoMudar?: (usuario: UsuarioRemoto, coord: LatLonPar | null) => void;
}

function montarIcone(usuario: UsuarioRemoto, visual?: OpcaoVisual<UsuarioRemoto>): L.DivIcon | null {
  const v = resolverVisual(visual, usuario);
  if (v === 'nenhum') return null;
  if (v !== 'padrao') {
    v.style.pointerEvents = 'none';
    return L.divIcon({ className: 'custom-leaflet-marker cad-cursor-remoto', iconSize: [0, 0], html: v });
  }
  const raiz = document.createElement('div');
  raiz.style.cssText = `color:${corHexSegura(usuario.cor)};position:relative;pointer-events:none`;
  raiz.innerHTML = SVG; // constante do código, sem dado externo
  const nome = document.createElement('span');
  nome.textContent = String(usuario.nome ?? usuario.id);
  nome.style.cssText =
    `position:absolute;left:16px;top:14px;white-space:nowrap;font:600 11px sans-serif;color:#fff;background:${corHexSegura(usuario.cor)};` +
    'padding:1px 5px;border-radius:3px;max-width:160px;overflow:hidden;text-overflow:ellipsis';
  raiz.appendChild(nome);
  return L.divIcon({ className: 'custom-leaflet-marker cad-cursor-remoto', iconSize: [18, 18], iconAnchor: [3, 2], html: raiz });
}

export class CursoresRemotos {
  private marcadores = new Map<string, { marker: L.Marker | null; assinatura: string; usuario: UsuarioRemoto; coord: LatLonPar }>();

  constructor(private obterMapa: () => L.Map | null, private opcoes: OpcoesCursores = {}) {}

  /** Cursores conhecidos (com ou sem marcador do kit). */
  public lista(): CursorRemoto[] {
    return [...this.marcadores.values()].map((m) => ({ usuario: m.usuario, coord: [m.coord[0], m.coord[1]] as LatLonPar }));
  }

  /** O visual mudou (`definirVisuais`): refaz o marcador de cada cursor. */
  public redesenhar(): void {
    const atuais = this.lista();
    for (const m of this.marcadores.values()) m.marker?.remove();
    this.marcadores.clear();
    for (const c of atuais) this.atualizar(c.usuario, c.coord, false);
  }

  private notificar(usuario: UsuarioRemoto, coord: LatLonPar | null): void {
    try { this.opcoes.aoMudar?.(usuario, coord); } catch { /* callback do consumidor */ }
  }

  public get quantidade(): number {
    return this.marcadores.size;
  }

  public atualizar(usuario: UsuarioRemoto, coord: LatLonPar, avisar = true): boolean {
    const map = this.obterMapa();
    if (!map || !usuario || usuario.id === undefined || usuario.id === null || usuario.id === '') return false;
    if (!Number.isFinite(coord?.[0]) || !Number.isFinite(coord?.[1])) return false;
    const id = String(usuario.id);
    const assinatura = `${usuario.nome ?? ''}\u0000${corHexSegura(usuario.cor)}`;

    const visual = this.opcoes.visual?.();
    const atual = this.marcadores.get(id);
    if (atual) {
      atual.usuario = usuario;
      atual.coord = coord;
      atual.marker?.setLatLng(coord);
      if (atual.assinatura !== assinatura) {
        const icone = montarIcone(usuario, visual);
        if (icone && atual.marker) atual.marker.setIcon(icone);
        atual.assinatura = assinatura;
      }
      if (avisar) this.notificar(usuario, coord);
      return true;
    }
    if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = '9500';
    const icone = montarIcone(usuario, visual);
    const marker = icone ? L.marker(coord, { icon: icone, pane: PANE, interactive: false, keyboard: false }).addTo(map) : null;
    this.marcadores.set(id, { marker, assinatura, usuario, coord });
    if (avisar) this.notificar(usuario, coord);
    return true;
  }

  public remover(id: string): boolean {
    const m = this.marcadores.get(String(id));
    if (!m) return false;
    m.marker?.remove();
    this.marcadores.delete(String(id));
    this.notificar(m.usuario, null);
    return true;
  }

  public limpar(): void {
    const saindo = [...this.marcadores.values()];
    for (const m of saindo) m.marker?.remove();
    this.marcadores.clear();
    for (const m of saindo) this.notificar(m.usuario, null);
  }
}
