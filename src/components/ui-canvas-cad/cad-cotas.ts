/*
 * Cotas do <ui-canvas-cad>: lista, estilo, seleção e desenho no mapa. São dados próprios (não são feições);
 * o app persiste o que vier no evento `cad-cotas-alteradas`. A marcação pelo mouse é de `cad-cota-gesto.ts`.
 */

import L from 'leaflet';
import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';
import { ListenerBag } from '../../core/listener-bag';
import type { Feicao } from '../../gerencigeo-canvas/feature_types';
import { acompanharFeicoes, desenharCota, resolverEstiloCota, sanearCota, sanearEstiloCota, vincularPontos, type Cota, type EstiloCota } from '../../gerencigeo-canvas/cotas';
import { GestoCota, type FerramentaCota, type PortasGestoCota } from './cad-cota-gesto';

const PANE = 'cad-cotas';
const COR_SELECAO = '#22d3ee';

/** Mudança nas cotas; o `inverso` de uma operação, aplicado por `aplicarPatch`, a desfaz. */
export interface PatchCotas {
  adicionar: Cota[];
  remover: string[];
}

export interface PortasCotas extends Pick<PortasGestoCota, 'obterMapa' | 'buscarSnap' | 'hudPermitido' | 'aoFerramenta'> {
  emitir: (evento: string, detalhe: unknown) => unknown;
  feicoes: () => Feicao[];
  buscarFeicao: (camadaId: string, id: string) => Feicao | undefined;
  /** As teclas valem para este canvas? (mouse sobre ele ou foco dentro) */
  atalhosValem: () => boolean;
  /** Altitude elipsoidal média (m) aplicada às medidas lineares das cotas. */
  altitudeM?: () => number;
}

export class CotasCad {
  private lista: Cota[] = [];
  private estilo: Partial<EstiloCota> = {};
  private selecionada: string | null = null;
  private mapa: L.Map | null = null;
  private grupo: L.LayerGroup | null = null;
  private provisoria: L.LayerGroup | null = null;
  private renderer: L.Renderer | null = null;
  private ouvintes = new ListenerBag();
  private sequencia = 0;
  private readonly gesto: GestoCota;

  constructor(private p: PortasCotas) {
    this.gesto = new GestoCota({
      obterMapa: () => this.p.obterMapa(),
      buscarSnap: (c, r) => this.p.buscarSnap(c, r),
      hudPermitido: () => this.p.hudPermitido(),
      aoFerramenta: (f) => this.p.aoFerramenta(f),
      previa: (cota) => this.previsualizar(cota),
      criar: (cota) => { this.adicionar(cota); }
    });
  }

  public get modo(): FerramentaCota | null {
    return this.gesto.modo;
  }

  public iniciar(ferramenta: FerramentaCota): boolean {
    this.selecionar(null);
    this.redesenhar();
    return this.gesto.iniciar(ferramenta);
  }

  public cancelar(): void {
    this.gesto.cancelar();
  }

  public obter(): Cota[] {
    return structuredClone(this.lista);
  }

  /** Substitui todas; entradas inválidas são ignoradas. Devolve quantas ficaram. */
  public definir(cotas: unknown): number {
    const antes = this.lista;
    const ids = new Set<string>();
    this.lista = (Array.isArray(cotas) ? cotas : []).flatMap((c) => {
      const s = sanearCota(c, this.novoId());
      if (!s || ids.has(s.id)) return [];
      ids.add(s.id);
      return [s];
    });
    this.selecionada = null;
    this.mudou('definidas', null, { adicionar: antes, remover: this.lista.filter((c) => !antes.some((a) => a.id === c.id)).map((c) => c.id) });
    this.sincronizar(); // cotas salvas podem estar atrás das feições carregadas
    return this.lista.length;
  }

  /** Acrescenta (ou substitui a de mesmo `id`). `null` se inválida. */
  public adicionar(cota: unknown): Cota | null {
    const s = sanearCota(cota, this.novoId());
    if (!s) return null;
    s.vinculos ??= vincularPontos(s.pontos, this.p.feicoes());
    const i = this.lista.findIndex((c) => c.id === s.id);
    const anterior = this.lista[i];
    if (anterior) this.lista[i] = s;
    else this.lista.push(s);
    this.mudou(anterior ? 'atualizada' : 'criada', s.id, anterior ? { adicionar: [anterior], remover: [] } : { adicionar: [], remover: [s.id] });
    this.sincronizar();
    return structuredClone(this.lista.find((c) => c.id === s.id) ?? s);
  }

  public remover(id: string): boolean {
    const i = this.lista.findIndex((c) => c.id === id);
    if (i < 0) return false;
    const [removida] = this.lista.splice(i, 1);
    if (this.selecionada === id) this.selecionada = null;
    this.mudou('removida', id, { adicionar: [removida], remover: [] });
    return true;
  }

  /** Aplica um patch (o `inverso` do evento desfaz; o inverso dele refaz). Devolve o patch oposto, ou `null`. */
  public aplicarPatch(patch: unknown): PatchCotas | null {
    const p = patch as Partial<PatchCotas> | null;
    if (!p || !Array.isArray(p.adicionar) || !Array.isArray(p.remover)) return null;
    const oposto: PatchCotas = { adicionar: [], remover: [] };
    for (const id of p.remover) {
      const i = this.lista.findIndex((c) => c.id === id);
      if (i >= 0) oposto.adicionar.push(...this.lista.splice(i, 1));
    }
    for (const bruta of p.adicionar) {
      const s = sanearCota(bruta, this.novoId());
      if (!s) continue;
      const i = this.lista.findIndex((c) => c.id === s.id);
      if (i >= 0) {
        oposto.adicionar.push(this.lista[i]);
        this.lista[i] = s;
      } else {
        oposto.remover.push(s.id);
        this.lista.push(s);
      }
    }
    if (!this.lista.some((c) => c.id === this.selecionada)) this.selecionada = null;
    this.mudou('desfeita', null, oposto);
    this.sincronizar();
    return structuredClone(oposto);
  }

  /** Chamado depois de cada mudança nas feições: as cotas ligadas a vértices vão junto. */
  public sincronizar(): void {
    let mudou = false;
    this.lista = this.lista.map((c) => {
      try {
        const nova = acompanharFeicoes(c, this.p.buscarFeicao);
        if (!nova) return c;
        mudou = true;
        return nova;
      } catch {
        return c;
      }
    });
    // sem `inverso`: desfazer a mudança na feição já traz a cota de volta
    if (mudou) this.mudou('acompanhou', null);
  }

  /** Mescla no estilo geral; trocar a `unidade` descarta as medidas anteriores (px não valem em metros). */
  public definirEstilo(estilo: unknown): EstiloCota {
    const novo = sanearEstiloCota(estilo);
    const trocou = novo.unidade && novo.unidade !== (this.estilo.unidade ?? 'px');
    this.estilo = trocou ? { cor: this.estilo.cor, ...novo } : { ...this.estilo, ...novo };
    if (this.estilo.cor === undefined) delete this.estilo.cor;
    this.redesenhar();
    return this.obterEstilo();
  }

  public obterEstilo(): EstiloCota {
    return resolverEstiloCota(this.estilo);
  }

  public selecionar(id: string | null): void {
    const novo = id && this.lista.some((c) => c.id === id) ? id : null;
    if (novo === this.selecionada) return;
    this.selecionada = novo;
    this.p.emitir('cad-cota-selecionada', { id: novo });
    this.redesenhar();
  }

  /** Redesenha no mapa atual (também o liga, depois de criado ou recriado). */
  public redesenhar = (): void => {
    const map = this.p.obterMapa();
    if (map !== this.mapa) this.ligar(map);
    if (!map || !this.grupo || !this.renderer) return;
    this.grupo.clearLayers();
    for (const c of this.lista) {
      try {
        const camada = desenharCota(map, c, this.estilo, {
          pane: PANE, renderer: this.renderer,
          destaque: c.id === this.selecionada ? COR_SELECAO : undefined,
          altitudeM: this.p.altitudeM?.() ?? 0,
          aoClicar: () => { if (!this.gesto.modo) this.selecionar(c.id); }
        });
        if (camada) this.grupo.addLayer(camada);
      } catch { /* mapa ainda sem centro/zoom: o próximo `zoomend` desenha */ }
    }
  };

  public destruir(): void {
    this.gesto.cancelar();
    this.ligar(null);
  }

  private ligar(map: L.Map | null): void {
    this.ouvintes.cleanup();
    this.mapa?.off('zoomend viewreset load', this.redesenhar);
    this.mapa?.off('click', this.desselecionar);
    try {
      this.grupo?.remove();
      this.provisoria?.remove();
    } catch { /* mapa já destruído */ }
    this.mapa = map;
    this.grupo = this.provisoria = this.renderer = null;
    if (!map) return;
    if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = '450';
    this.renderer = L.svg({ pane: PANE }); // SVG: não cobre o canvas das feições
    this.grupo = L.layerGroup().addTo(map);
    this.provisoria = L.layerGroup().addTo(map);
    map.on('zoomend viewreset load', this.redesenhar);
    map.on('click', this.desselecionar);
    this.ouvintes.add<KeyboardEvent>(window, 'keydown', this.aoTecla);
  }

  private previsualizar(cota: Omit<Cota, 'id'> | null): void {
    this.provisoria?.clearLayers();
    if (!cota || !this.mapa || !this.renderer) return;
    const camada = desenharCota(this.mapa, { ...cota, id: 'previa' }, this.estilo, { pane: PANE, renderer: this.renderer, altitudeM: this.p.altitudeM?.() ?? 0 });
    if (camada) this.provisoria?.addLayer(camada);
  }

  private desselecionar = (): void => {
    this.selecionar(null);
  };

  private aoTecla = (e: KeyboardEvent): void => {
    if (!this.selecionada || this.gesto.modo || focoEmCampoDeTexto(e) || !this.p.atalhosValem()) return;
    if (e.key === 'Delete') this.remover(this.selecionada);
    else if (e.key === 'Escape') this.selecionar(null);
    else return;
    e.preventDefault();
  };

  private mudou(acao: 'definidas' | 'criada' | 'atualizada' | 'removida' | 'desfeita' | 'acompanhou', id: string | null, inverso?: PatchCotas): void {
    this.redesenhar();
    this.p.emitir('cad-cotas-alteradas', { acao, id, cotas: this.obter(), inverso: inverso && structuredClone(inverso) });
  }

  private novoId(): string {
    return `cota-${Date.now().toString(36)}-${(++this.sequencia).toString(36)}`;
  }
}
