import L from 'leaflet';
import type { Feicao, LatLonPar } from './feature_types';
import { distanciaMetros } from './feature_metricas';
import { pontoDaBordaDoCirculo } from './feature_edicao_ops';

/*
 * Alça de escala: um quadradinho na borda de uma feição selecionada que, arrastado, muda o "raio" dela (em metros).
 * O kit NÃO altera a geometria: mostra um círculo de prévia durante o arraste e, ao soltar, avisa o consumidor
 * (`cad-feicao-escalada`), que refaz a feição no tamanho novo (uma planta, um símbolo, um gabarito...).
 * Habilita-se por feição com `estilo.alcaEscala = { centro, raioM, minM?, maxM? }`.
 */

const COR = '#0d99ff';
const RAIO_MIN_PADRAO_M = 0.05;
const RAIO_MAX_PADRAO_M = 5000;
/** Mais alças que isto na tela só atrapalham (seleção em massa): nenhuma é mostrada. */
export const MAX_ALCAS_ESCALA = 12;

export interface DetalheEscala {
  camadaId: string;
  id: string;
  centro: LatLonPar;
  raioM: number;
}

export interface DependenciasAlcaEscala {
  obterMapa: () => L.Map | null;
  emitir: (evento: string, detalhe: unknown) => void;
}

export interface ConfigAlcaEscala {
  centro: LatLonPar;
  raioM: number;
  minM: number;
  maxM: number;
}

const finito = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Lê `estilo.alcaEscala` de forma defensiva (o dado vem do consumidor). `null` = feição sem alça. */
export function configAlcaEscala(f: Feicao): ConfigAlcaEscala | null {
  const a = (f.estilo as { alcaEscala?: unknown } | undefined)?.alcaEscala as Record<string, unknown> | undefined;
  if (!a || typeof a !== 'object') return null;
  const c = a.centro;
  if (!Array.isArray(c) || c.length < 2 || !finito(c[0]) || !finito(c[1]) || Math.abs(c[0]) > 90 || Math.abs(c[1]) > 180) return null;
  if (!finito(a.raioM) || a.raioM <= 0) return null;
  const minM = finito(a.minM) && a.minM > 0 ? a.minM : RAIO_MIN_PADRAO_M;
  const maxM = finito(a.maxM) && a.maxM >= minM ? a.maxM : Math.max(RAIO_MAX_PADRAO_M, minM);
  return { centro: [c[0], c[1]], raioM: Math.min(maxM, Math.max(minM, a.raioM)), minM, maxM };
}

export class AlcaEscala {
  private grupo: L.LayerGroup | null = null;
  private assinatura = '';
  private arrastando = false;

  constructor(private readonly deps: DependenciasAlcaEscala) {}

  /** Quantas alças estão na tela (para testes). */
  public get quantidade(): number {
    return this.grupo ? this.grupo.getLayers().filter((l) => l instanceof L.Marker).length : 0;
  }

  /** Refaz as alças para a seleção atual. Chamada a cada mudança de seleção ou de dados. */
  public atualizar(selecionadas: Feicao[]): void {
    if (this.arrastando) return; // não destrói a alça em uso
    const alvos = (Array.isArray(selecionadas) ? selecionadas : [])
      .filter((f) => f && !f.excluida && !f.oculta && !f.bloqueada)
      .map((f) => ({ f, cfg: configAlcaEscala(f) }))
      .filter((x): x is { f: Feicao; cfg: ConfigAlcaEscala } => x.cfg !== null);
    const assin = alvos.length > MAX_ALCAS_ESCALA ? '' : alvos.map(({ f, cfg }) => `${f.camadaId}|${f.id}|${cfg.centro}|${cfg.raioM}|${cfg.minM}|${cfg.maxM}`).join(';');
    if (assin === this.assinatura) return;
    this.assinatura = assin;
    this.limpar();
    const mapa = this.deps.obterMapa();
    if (!mapa || assin === '') return;
    this.grupo = L.layerGroup().addTo(mapa);
    for (const { f, cfg } of alvos) this.criar(mapa, f, cfg);
  }

  public destruir(): void {
    this.limpar();
    this.assinatura = '';
  }

  /** Para os testes/API: arrasta a alça da feição até a distância `raioM` e solta. */
  public arrastarAte(camadaId: string, id: string, raioM: number): boolean {
    const m = this.grupo?.getLayers().find((l) => l instanceof L.Marker && (l as L.Marker & { _alvo?: string })._alvo === `${camadaId}|${id}`) as (L.Marker & { _soltar?: (r: number) => void }) | undefined;
    if (!m?._soltar) return false;
    m._soltar(raioM);
    return true;
  }

  private limpar(): void {
    if (this.grupo) {
      this.grupo.clearLayers();
      this.grupo.remove();
      this.grupo = null;
    }
  }

  private criar(mapa: L.Map, f: Feicao, cfg: ConfigAlcaEscala): void {
    const grupo = this.grupo!;
    const previa = L.circle(cfg.centro, { radius: cfg.raioM, color: COR, weight: 1.5, dashArray: '5 4', fill: false, interactive: false });
    const icone = L.divIcon({
      className: 'cad-alca-escala',
      iconSize: [12, 12],
      iconAnchor: [6, 6],
      html: `<div title="Arraste para escalar" style="width:12px;height:12px;box-sizing:border-box;background:#fff;border:2px solid ${COR};border-radius:2px;box-shadow:0 1px 3px rgba(0,0,0,.45);cursor:ew-resize"></div>`
    });
    const marcador = L.marker(pontoDaBordaDoCirculo(cfg.centro, cfg.raioM) as L.LatLngTuple, { icon: icone, draggable: true, keyboard: false, zIndexOffset: 2000 }) as L.Marker & { _alvo?: string; _soltar?: (r: number) => void };
    marcador._alvo = `${f.camadaId}|${f.id}`;

    const limitar = (r: number) => Math.min(cfg.maxM, Math.max(cfg.minM, r));
    const distanciaAtual = () => {
      const p = marcador.getLatLng();
      return limitar(distanciaMetros(cfg.centro, [p.lat, p.lng]));
    };
    const finalizar = (raioM: number) => {
      this.arrastando = false;
      previa.remove();
      marcador.setLatLng(pontoDaBordaDoCirculo(cfg.centro, raioM) as L.LatLngTuple);
      if (Math.abs(raioM - cfg.raioM) < 1e-6) return;
      const detalhe: DetalheEscala = { camadaId: f.camadaId, id: f.id, centro: cfg.centro, raioM };
      this.deps.emitir('cad-feicao-escalada', detalhe);
    };

    // o gesto é só da alça: clique/pressão não chegam ao mapa (senão desmarcariam a feição ou iniciariam a seleção em caixa)
    const isolar = (ev: L.LeafletMouseEvent) => { if (ev.originalEvent) L.DomEvent.stopPropagation(ev.originalEvent); };
    marcador.on('click', isolar);
    marcador.on('mousedown', isolar);
    marcador.on('dblclick', isolar);
    marcador.on('contextmenu', isolar);
    marcador.on('dragstart', () => {
      this.arrastando = true;
      previa.addTo(mapa);
    });
    marcador.on('drag', () => previa.setRadius(distanciaAtual()));
    marcador.on('dragend', () => finalizar(distanciaAtual()));
    marcador._soltar = (r: number) => {
      this.arrastando = true;
      finalizar(limitar(Number(r)));
    };
    marcador.addTo(grupo);
  }
}
