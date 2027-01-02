import L from 'leaflet';
import { focoEmCampoDeTexto, focoEmControleAcionavel } from '../core/alvo-digitavel';
import type { Feicao, GeometriaFeicao, LatLonPar } from './feature_types';
import type { LadoOffset, ModoOffsetCalculo, OpcoesCalculoOffset } from './feature_algoritmos';
import { aceitaOffset, ladoEDistancia, previaOffset, type PreviaOffset } from './feature_offset';
import { offsetParalelo } from './feature_algoritmos';
import { formatarExtensao } from './feature_metricas';
import { criarCamadaCurva } from './curva_leaflet';
import { resolverVisual, type OpcaoVisual } from './feature_visuais';
import {
  CSS_BARRA_HUD, CSS_CAMPO_HUD, CSS_POSICAO_HUD, HUD_COR, acoplarHud, campoComUnidadeHud, chamarSeguro, cssBotaoHud, ligarHoverHud,
  segmentadoHud, separadorHud, type HudAcoplado, type OpcaoHud
} from './feature_hud';
import { corCad } from './cores_cad';

/*
 * Ferramenta Offset (estilo OFFSET do CAD), camada visual: escolher o objeto, ver o fantasma acompanhar o cursor e clicar
 * do lado desejado. Depois de cada offset volta a pedir um objeto, até Esc, Enter, botão direito ou "Sair".
 * Modos: "Distância" (a digitada; o cursor só escolhe o lado) e "Através" (o offset passa pelo cursor).
 * A conta fica em `feature_offset.ts`; criar a feição é de quem chama (`criar`).
 */

export const ID_HUD_OFFSET = 'cm-offset-hud';
export const CLASSE_OFFSET_ATIVO = 'cad-ferramenta-ativa';
const PANE = 'cad-desenho';
/** Cor da prévia (fantasma): laranja, para não se confundir com o objeto escolhido (ciano) sobre mapa ou satélite. */
const AVISO_MS = 2500;
const DISTANCIA_PADRAO_M = 10;

export type ModoOffset = 'distancia' | 'atraves';

export interface DependenciasOffset {
  map: L.Map;
  /** Objeto que aceita offset (linha, polígono de um anel; editável) na coordenada, ou `null`. */
  escolher: (coord: LatLonPar) => Feicao | null;
  /** Cria o offset; devolve a feição criada ou `null` se foi recusado. */
  criar: (origem: Feicao, lado: LadoOffset, metros: number, apagarOrigem: boolean) => Feicao | null;
  /** A ferramenta foi desligada (Esc, Enter, botão direito, "Sair", troca de ferramenta ou `desativar`). */
  aoDesativar: () => void;
  /**
   * Barra do offset (`#cm-offset-hud`): `'padrao'` (omitido) = a do kit; `'nenhum'` = sem barra; função = UI própria,
   * que recebe o controle e chama `definirModo`, `definirDistancia`, `definirApagarOrigem`, `definirMultiplo`, `desativar`.
   */
  hud?: OpcaoHud<ControleOffset>;
  /** A cada mudança do que a barra mostra (modo, distância, opções, objeto escolhido), com ou sem barra; `ativo: false` ao desligar. */
  aoEstado?: (estado: EstadoOffset) => void;
  /** Mensagem curta para o usuário (recusa). Sem isto, só a barra padrão a mostra. */
  aoAviso?: (texto: string) => void;
  /**
   * Rótulo que acompanha o cursor ("10,00 m · dir."): `'padrao'` (omitido) = o do kit; função = o elemento do app
   * (`null` = o padrão); `'nenhum'` = sem rótulo (o app lê `estado.rotulo` e desenha o seu).
   */
  rotulo?: OpcaoVisual<InfoRotuloOffset>;
  /**
   * Opções dinâmicas de cálculo geodésico/plano (`'elipsoide'` | `'plano'`, fuso UTM, altitude média).
   * Sem isto, usa `'elipsoide'` (SGL GRS80 oficial SIGEF).
   */
  opcoesCalculo?: () => OpcoesCalculoOffset;
}

/** Dados do rótulo do offset em andamento. */
export interface InfoRotuloOffset {
  /** Texto pronto, igual ao do rótulo padrão. */
  texto: string;
  distanciaM: number;
  lado: LadoOffset;
  /** Onde o rótulo está (cursor, ou o meio do objeto quando o cursor não está sobre o mapa). */
  coord: LatLonPar;
}

/** O que a barra do offset mostra, para quem desenha a própria UI. */
export interface EstadoOffset {
  ativo: boolean;
  modo: ModoOffset;
  /** Modo matemático em uso: `'elipsoide'` (SGL GRS80) ou `'plano'` (UTM / 2D). */
  modoCalculo: ModoOffsetCalculo;
  distanciaM: number;
  apagarOrigem: boolean;
  multiplo: boolean;
  /** Já há objeto escolhido (falta o lado). */
  temObjeto: boolean;
  /** Instrução do passo atual (igual à dica da barra padrão). */
  dica: string;
  /** Prévia do offset (distância, lado, texto e posição do rótulo); `null` sem prévia. */
  rotulo: InfoRotuloOffset | null;
}

const ESTADO_OFFSET_INATIVO: EstadoOffset = Object.freeze({
  ativo: false, modo: 'distancia', modoCalculo: 'elipsoide', distanciaM: DISTANCIA_PADRAO_M, apagarOrigem: false, multiplo: false, temObjeto: false, dica: '', rotulo: null
});

export class ControleOffset {
  private map: L.Map | null = null;
  private ativa = false;
  private escolhida: Feicao | null = null;
  private distancia = DISTANCIA_PADRAO_M;
  private modo: ModoOffset = 'distancia';
  private modoCalculoOverride: ModoOffsetCalculo | null = null;
  private apagarOrigem = false;
  private multiplo = false;
  private ultimoCursor: LatLonPar | null = null;
  private grupo: L.LayerGroup | null = null;
  private realce: L.Layer | null = null;
  private fantasma: L.Layer | null = null;
  private contorno: L.Layer | null = null;
  private rotulo: L.Marker | null = null;
  private rotuloInfo: InfoRotuloOffset | null = null;
  /** Barra padrão do kit (`null` com `hud: 'nenhum'` ou UI própria). */
  private hud: HTMLElement | null = null;
  private hudAcoplado: HudAcoplado | null = null;
  private campoDistancia: HTMLInputElement | null = null;
  private avisoTimer: ReturnType<typeof setTimeout> | null = null;
  private pendente: LatLonPar | null = null;
  private quadro = false;
  private hoverId: string | null = null;

  constructor(private dep: DependenciasOffset) {}

  public get ativo(): boolean {
    return this.ativa;
  }

  /** Objeto já escolhido (esperando o lado), se houver. */
  public get objeto(): Feicao | null {
    return this.escolhida;
  }

  public get modoAtual(): ModoOffset {
    return this.modo;
  }

  public get modoCalculoAtual(): ModoOffsetCalculo {
    return this.opcoesCalculoEfetivas().modo ?? 'elipsoide';
  }

  public definirModoCalculo(modo: ModoOffsetCalculo | null): void {
    if (modo !== null && modo !== 'elipsoide' && modo !== 'plano') return;
    this.modoCalculoOverride = modo;
    this.atualizarHud();
    this.redesenhar(this.ultimoCursor ?? undefined);
  }

  public notificarCalibracao(): void {
    this.atualizarHud();
    this.redesenhar(this.ultimoCursor ?? undefined);
  }

  private opcoesCalculoEfetivas(): OpcoesCalculoOffset {
    const base = this.dep.opcoesCalculo?.() ?? {};
    const modo = this.modoCalculoOverride ?? base.modo ?? 'elipsoide';
    return { ...base, modo };
  }

  public get distanciaAtual(): number {
    return this.distancia;
  }

  public get apagaOrigem(): boolean {
    return this.apagarOrigem;
  }

  /** Modo Múltiplo: o offset criado vira o objeto escolhido e cada clique gera o próximo a partir dele. */
  public get modoMultiplo(): boolean {
    return this.multiplo;
  }

  public definirMultiplo(ligado: boolean): void {
    this.multiplo = !!ligado;
    this.atualizarHud();
  }

  public definirDistancia(metros: number): void {
    if (!Number.isFinite(metros) || !(metros > 0)) return;
    this.distancia = metros;
    if (this.campoDistancia && document.activeElement !== this.campoDistancia) this.campoDistancia.value = String(metros);
    this.redesenhar(this.ultimoCursor ?? undefined);
  }

  public definirModo(modo: ModoOffset): void {
    if (modo !== 'distancia' && modo !== 'atraves') return;
    this.modo = modo;
    this.atualizarHud();
    this.redesenhar();
  }

  public definirApagarOrigem(apagar: boolean): void {
    this.apagarOrigem = !!apagar;
    this.atualizarHud();
  }

  /** Liga a ferramenta; `feicao` já escolhida (ex.: a seleção atual) pula o primeiro passo. */
  public ativar(opcoes: { feicao?: Feicao | null } = {}): void {
    if (this.ativa) this.desligar();
    const map = this.dep.map;
    this.map = map;
    this.ativa = true;
    if (!map.getPane(PANE)) map.createPane(PANE).style.zIndex = '8500';
    this.grupo = L.layerGroup().addTo(map);
    const c = map.getContainer();
    c.classList.add(CLASSE_OFFSET_ATIVO);
    c.style.cursor = 'crosshair';
    map.on('click', this.aoClicar);
    map.on('mousemove', this.aoMover);
    window.addEventListener('keydown', this.aoTecla);
    this.escolhida = opcoes.feicao && aceitaOffset(opcoes.feicao.geometria) ? opcoes.feicao : null;
    this.montarHud();
    this.redesenhar();
  }

  /** Desliga (idempotente). */
  public desativar(): void {
    if (!this.ativa) return;
    this.desligar();
    this.dep.aoDesativar();
  }

  /** Botão direito: volta ao passo anterior (como Esc). */
  public botaoDireito(): void {
    this.voltar();
  }

  private desligar(): void {
    const map = this.map;
    if (map) {
      map.off('click', this.aoClicar);
      map.off('mousemove', this.aoMover);
      const c = map.getContainer();
      c.classList.remove(CLASSE_OFFSET_ATIVO);
      c.style.cursor = '';
    }
    window.removeEventListener('keydown', this.aoTecla);
    this.grupo?.remove();
    this.grupo = null;
    this.realce = null;
    this.fantasma = null;
    this.contorno = null;
    this.rotulo = null;
    this.rotuloInfo = null;
    this.hudAcoplado?.remover();
    this.hudAcoplado = null;
    this.hud = null;
    chamarSeguro(this.dep.aoEstado, ESTADO_OFFSET_INATIVO);
    this.campoDistancia = null;
    if (this.avisoTimer) clearTimeout(this.avisoTimer);
    this.avisoTimer = null;
    this.escolhida = null;
    this.pendente = null;
    this.ultimoCursor = null;
    this.hoverId = null;
    this.ativa = false;
    this.map = null;
  }

  // ---- entrada ----

  private aoClicar = (e: L.LeafletMouseEvent): void => {
    if (e.originalEvent?.button !== undefined && e.originalEvent.button !== 0) return;
    this.clicarEm([e.latlng.lat, e.latlng.lng]);
  };

  private aoMover = (e: L.LeafletMouseEvent): void => {
    this.pendente = [e.latlng.lat, e.latlng.lng];
    this.ultimoCursor = this.pendente;
    if (this.quadro) return;
    this.quadro = true;
    let feito = false;
    const executar = (): void => {
      if (feito) return;
      feito = true;
      this.quadro = false;
      const c = this.pendente;
      this.pendente = null;
      if (c && this.ativa) this.moverPara(c);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(executar);
    setTimeout(executar, 50); // aba sem rAF: o fantasma não trava
  };

  /** Clique na coordenada: escolhe o objeto ou, com um escolhido, cria o offset do lado do clique. */
  public clicarEm(coord: LatLonPar): void {
    if (!this.ativa) return;
    if (!this.escolhida) {
      const f = this.dep.escolher(coord);
      if (!f || !aceitaOffset(f.geometria)) {
        this.avisar('Clique numa linha ou polígono editável.');
        return;
      }
      this.escolhida = f;
      this.hoverId = null;
      this.atualizarHud();
      this.redesenhar(coord);
      return;
    }
    const prev = this.previa(coord);
    if (!prev) {
      const temLado = !!ladoEDistancia(this.escolhida.geometria, coord, this.opcoesCalculoEfetivas());
      this.avisar(temLado
        ? 'Distância maior que o objeto: reduza a distância ou clique do lado de fora.'
        : this.modo === 'distancia' ? 'Clique de um dos lados do objeto.' : 'Clique fora do objeto, no ponto por onde o offset passa.');
      return;
    }
    const origem = this.escolhida;
    const criada = this.dep.criar(origem, prev.lado, prev.distancia, this.apagarOrigem);
    if (!criada) {
      this.avisar('Não foi possível gerar o offset (distância maior que o objeto, camada bloqueada ou geometria inválida).');
      return;
    }
    const medida = formatarExtensao(prev.distancia);
    if (this.multiplo && aceitaOffset(criada.geometria)) {
      this.trocarEscolhida(criada, coord);
      this.avisar(`Offset de ${medida} criado. Clique para o próximo ou Esc para parar.`);
      return;
    }
    this.soltar();
    this.avisar(`Offset de ${medida} criado. Escolha outro objeto ou Esc para sair.`);
  }

  /** Múltiplo: o offset recém-criado passa a ser o objeto de origem do próximo. */
  private trocarEscolhida(f: Feicao, cursor: LatLonPar): void {
    if (this.realce) this.grupo?.removeLayer(this.realce);
    this.realce = null;
    this.escolhida = f;
    this.hoverId = null;
    this.atualizarHud();
    this.redesenhar(cursor);
  }

  /** Cursor na coordenada: sem objeto, destaca o que está sob ele; com objeto, mostra o fantasma. */
  public moverPara(coord: LatLonPar): void {
    if (!this.ativa) return;
    this.ultimoCursor = coord;
    this.redesenhar(coord);
  }

  private aoTecla = (e: KeyboardEvent): void => {
    if (!this.ativa) return;
    const digitando = focoEmCampoDeTexto(e);
    if (e.key === 'Escape') {
      if (digitando) {
        (e.target as HTMLElement | null)?.blur?.();
      } else {
        this.voltar();
      }
      e.preventDefault();
      return;
    }
    if (this.escolhida && !digitando && !e.ctrlKey && !e.metaKey && !e.altKey && /^[0-9.,]$/.test(e.key) && this.campoDistancia) {
      // digitar a distância direto, sem clicar no campo: o número vai para o campo e o Enter cria o offset
      this.definirModo('distancia');
      const campo = this.campoDistancia;
      campo.focus();
      campo.value = e.key;
      campo.dispatchEvent(new Event('input'));
      e.preventDefault();
      return;
    }
    if (e.key === 'Enter') {
      if (digitando) {
        (e.target as HTMLElement | null)?.blur?.();
        e.preventDefault();
        return;
      }
      if (focoEmControleAcionavel(e)) return; // o Enter é do botão focado
      this.desativar();
      e.preventDefault();
    }
  };

  /** Esc / botão direito: solta o objeto escolhido; sem objeto, sai da ferramenta. */
  private voltar(): void {
    if (this.escolhida) {
      this.soltar();
    } else {
      this.desativar();
    }
  }

  /** Solta o objeto escolhido e volta a pedir um. */
  private soltar(): void {
    this.escolhida = null;
    this.hoverId = null;
    if (this.realce) this.grupo?.removeLayer(this.realce);
    this.realce = null;
    this.atualizarHud();
    this.redesenhar();
  }

  // ---- desenho ----

  private previa(coord: LatLonPar): PreviaOffset | null {
    if (!this.escolhida) return null;
    return previaOffset(this.escolhida.geometria, coord, this.modo === 'distancia' ? this.distancia : null, this.opcoesCalculoEfetivas());
  }

  /** Prévia sem cursor útil: modo Distância, lado direito, na distância digitada. */
  private previaPadrao(): PreviaOffset | null {
    if (!this.escolhida || this.modo !== 'distancia') return null;
    const geometria = offsetParalelo(this.escolhida.geometria, this.distancia, 'direita', this.opcoesCalculoEfetivas());
    return geometria ? { geometria, lado: 'direita', distancia: this.distancia } : null;
  }

  private pontoDoRotulo(g: GeometriaFeicao): LatLonPar {
    if (g.tipo === 'Circle') return g.centro;
    const pts = g.tipo === 'LineString' ? g.coordenadas : g.tipo === 'Polygon' ? g.aneis[0] : [];
    return pts[Math.floor(pts.length / 2)] ?? [0, 0];
  }

  private redesenhar(cursor?: LatLonPar): void {
    const grupo = this.grupo;
    if (!grupo) return;
    const limpar = (camada: L.Layer | null): null => {
      if (camada) grupo.removeLayer(camada);
      return null;
    };

    if (this.escolhida) {
      this.hoverId = null;
      if (!this.realce) {
        this.realce = this.desenhar(this.escolhida.geometria, { weight: 3, opacity: 1 });
        grupo.addLayer(this.realce);
      }
      this.fantasma = limpar(this.fantasma);
      this.contorno = limpar(this.contorno);
      this.rotulo = limpar(this.rotulo);
      this.rotuloInfo = null;
      // sem lado definido (objeto recém-escolhido, cursor sobre ele ou ainda parado): mostra o lado direito como sugestão
      const prev = (cursor ? this.previa(cursor) : null) ?? this.previaPadrao();
      if (prev) {
        // contorno claro por baixo + traço laranja grosso por cima: a prévia lê bem sobre mapa claro, escuro e satélite
        this.contorno = this.desenhar(prev.geometria, { weight: 7, opacity: 0.55, color: '#ffffff', fillOpacity: 0, dashArray: undefined });
        this.fantasma = this.desenhar(prev.geometria, { weight: 3, opacity: 1, dashArray: '8 5', color: corCad(this.map, 'offset-previa'), fillColor: corCad(this.map, 'offset-previa'), fillOpacity: 0.18 });
        grupo.addLayer(this.contorno);
        grupo.addLayer(this.fantasma);
        const coord = cursor ?? this.pontoDoRotulo(prev.geometria);
        this.rotuloInfo = { texto: `${formatarExtensao(prev.distancia)} · ${prev.lado === 'esquerda' ? 'esq.' : 'dir.'}`, distanciaM: prev.distancia, lado: prev.lado, coord };
        this.rotulo = this.criarRotulo(coord, this.rotuloInfo);
        if (this.rotulo) grupo.addLayer(this.rotulo);
      }
      this.avisarEstado();
      return;
    }

    this.fantasma = limpar(this.fantasma);
    this.contorno = limpar(this.contorno);
    this.rotulo = limpar(this.rotulo);
    this.rotuloInfo = null;
    const sob = cursor ? this.dep.escolher(cursor) : null;
    const id = sob && aceitaOffset(sob.geometria) ? `${sob.camadaId}\u0000${sob.id}` : null;
    if (id === this.hoverId) return;
    this.hoverId = id;
    this.realce = limpar(this.realce);
    if (sob && id) {
      this.realce = this.desenhar(sob.geometria, { weight: 3, opacity: 0.55 });
      grupo.addLayer(this.realce);
    }
  }

  private desenhar(g: GeometriaFeicao, extra: Partial<L.PathOptions>): L.Layer {
    const estilo: L.PathOptions = { pane: PANE, color: corCad(this.map, 'offset'), fillColor: corCad(this.map, 'offset'), fillOpacity: 0.08, interactive: false, ...extra };
    const curva = criarCamadaCurva(g, estilo);
    if (curva) return curva;
    if (g.tipo === 'Polygon') return L.polygon(g.aneis, estilo);
    if (g.tipo === 'LineString') return L.polyline(g.coordenadas, estilo);
    if (g.tipo === 'Circle') return L.circle(g.centro, { ...estilo, radius: g.raioMetros });
    const c = g.tipo === 'Point' ? g.coordenada : (g as { coordenada: LatLonPar }).coordenada;
    return L.circleMarker(c, { ...estilo, radius: 5 });
  }

  /** Avisa `aoEstado` (a prévia mudou com o cursor). */
  private avisarEstado(): void {
    if (this.dep.aoEstado && this.ativa) chamarSeguro(this.dep.aoEstado, this.estado);
  }

  private criarRotulo(pos: LatLonPar, info: InfoRotuloOffset): L.Marker | null {
    const v = resolverVisual(this.dep.rotulo, info);
    if (v === 'nenhum') return null;
    const div = v === 'padrao' ? document.createElement('div') : v;
    if (v !== 'padrao') {
      return L.marker(pos, { pane: PANE, interactive: false, keyboard: false, icon: L.divIcon({ className: 'custom-leaflet-marker', iconSize: undefined, html: div }) });
    }
    div.textContent = info.texto;
    div.style.cssText = `white-space:nowrap;font:600 11px var(--ui-fonte-base,sans-serif);color:${HUD_COR.texto};background:${HUD_COR.superficie};` +
      `border:1px solid ${HUD_COR.borda};padding:1px 6px;border-radius:4px;transform:translate(14px,14px)`;
    return L.marker(pos, {
      pane: PANE, interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'custom-leaflet-marker', iconSize: undefined, html: div })
    });
  }

  // ---- HUD ----

  /** O que a barra mostra agora (modo, distância, opções, passo). Inativo com a ferramenta desligada. */
  public get estado(): EstadoOffset {
    if (!this.ativa) return ESTADO_OFFSET_INATIVO;
    return {
      ativo: true,
      modo: this.modo,
      modoCalculo: this.modoCalculoAtual,
      distanciaM: this.distancia,
      apagarOrigem: this.apagarOrigem,
      multiplo: this.multiplo,
      temObjeto: !!this.escolhida,
      dica: !this.escolhida
        ? 'Clique no objeto a deslocar'
        : this.modo === 'distancia' ? 'Clique do lado desejado' : 'Clique no ponto por onde o offset passa',
      rotulo: this.rotuloInfo
    };
  }

  /** Acopla a barra conforme `dep.hud`: padrão do kit, nenhuma ou a UI do consumidor. */
  private montarHud(): void {
    const mapa = this.map;
    if (!mapa) return;
    this.hudAcoplado?.remover();
    const acoplado = acoplarHud(this.dep.hud, this, mapa.getContainer(), () => this.criarHudPadrao(), (el) => { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); });
    this.hudAcoplado = acoplado;
    this.hud = acoplado.padrao;
    this.atualizarHud();
  }

  private criarHudPadrao(): HTMLElement {
    const hud = document.createElement('div');
    hud.id = ID_HUD_OFFSET;
    hud.setAttribute('role', 'toolbar');
    hud.setAttribute('aria-label', 'Offset');
    hud.style.cssText = CSS_POSICAO_HUD + CSS_BARRA_HUD;

    const rotuloTexto = (t: string, forte = false): HTMLElement => {
      const s = document.createElement('span');
      s.textContent = t;
      s.style.cssText = `color:${forte ? HUD_COR.texto : HUD_COR.suave};${forte ? 'font-weight:600;' : ''}white-space:nowrap`;
      return s;
    };
    const botao = (id: string, texto: string, acao: () => void, destaque = false): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.campo = id;
      b.textContent = texto;
      b.style.cssText = cssBotaoHud(destaque);
      ligarHoverHud(b);
      b.addEventListener('click', acao);
      return b;
    };

    const campo = document.createElement('input');
    campo.type = 'number';
    campo.min = '0.01';
    campo.step = 'any';
    campo.value = String(this.distancia);
    campo.setAttribute('aria-label', 'Distância do offset em metros');
    campo.dataset.campo = 'distancia';
    campo.style.cssText = CSS_CAMPO_HUD + ';width:68px;text-align:right';
    campo.addEventListener('input', () => {
      const v = parseFloat(String(campo.value).replace(',', '.'));
      if (Number.isFinite(v) && v > 0) {
        this.distancia = v;
        this.redesenhar(this.ultimoCursor ?? undefined);
      }
    });
    campo.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        // Enter no campo: aplica a distância e cria o offset do lado em que o cursor está
        ev.preventDefault();
        campo.blur();
        if (this.escolhida && this.ultimoCursor) this.clicarEm(this.ultimoCursor);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        campo.blur();
      }
    });
    this.campoDistancia = campo;

    const aviso = document.createElement('span');
    aviso.dataset.campo = 'aviso';
    aviso.setAttribute('role', 'status');
    aviso.style.cssText = `color:${HUD_COR.destaque}`;
    const dica = rotuloTexto('');
    dica.dataset.campo = 'dica';

    hud.append(
      rotuloTexto('Offset', true),
      separadorHud(),
      segmentadoHud(
        botao('modo-distancia', 'Distância', () => this.definirModo('distancia')),
        botao('modo-atraves', 'Através', () => this.definirModo('atraves'))
      ),
      campoComUnidadeHud(campo, 'm'),
      botao('apagar', 'Apagar origem', () => this.definirApagarOrigem(!this.apagarOrigem)),
      botao('multiplo', 'Múltiplo', () => this.definirMultiplo(!this.multiplo)),
      separadorHud(),
      dica,
      aviso,
      botao('sair', 'Sair (Esc)', () => this.desativar())
    );
    L.DomEvent.disableClickPropagation(hud);
    L.DomEvent.disableScrollPropagation(hud);
    this.hud = hud;
    return hud;
  }

  private atualizarHud(): void {
    if (this.dep.aoEstado && this.ativa) chamarSeguro(this.dep.aoEstado, this.estado);
    const hud = this.hud;
    if (!hud) return;
    const marcar = (id: string, ligado: boolean): void => {
      const b = hud.querySelector<HTMLElement>(`[data-campo="${id}"]`);
      if (!b) return;
      b.setAttribute('aria-pressed', String(ligado));
      b.style.background = ligado ? 'rgba(255,255,255,.1)' : 'transparent';
      b.style.color = ligado ? HUD_COR.destaque : HUD_COR.suave;
    };
    marcar('modo-distancia', this.modo === 'distancia');
    marcar('modo-atraves', this.modo === 'atraves');
    marcar('apagar', this.apagarOrigem);
    marcar('multiplo', this.multiplo);
    if (this.campoDistancia) {
      this.campoDistancia.disabled = this.modo === 'atraves';
      this.campoDistancia.style.opacity = this.modo === 'atraves' ? '.45' : '1';
    }
    const dica = hud.querySelector('[data-campo="dica"]');
    if (dica) {
      dica.textContent = !this.escolhida
        ? 'Clique no objeto a deslocar'
        : this.modo === 'distancia' ? 'Clique do lado desejado' : 'Clique no ponto por onde o offset passa';
    }
  }

  public avisar(texto: string): void {
    chamarSeguro(this.dep.aoAviso, texto);
    const el = this.hud?.querySelector('[data-campo="aviso"]');
    if (!el) return;
    el.textContent = texto;
    if (this.avisoTimer) clearTimeout(this.avisoTimer);
    this.avisoTimer = setTimeout(() => {
      el.textContent = '';
      this.avisoTimer = null;
    }, AVISO_MS);
  }
}
