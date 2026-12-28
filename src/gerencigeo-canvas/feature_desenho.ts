import type { GeometriaFeicao, LatLonPar, NoCurva } from './feature_types';
import { amostrarCurva, espelhoDaAlca, temAlcas } from './feature_curvas';
import { gerarElipse, gerarEstrela, gerarPoligonoRegular } from './feature_formas';
import type { Espaco } from './espaco/espaco_tipos';
import { ESPACO_GEOGRAFICO } from './espaco/espaco_geografico';
import {
  descreverCampos, idsCamposDaFerramenta, pontoPorValores, sanearValores,
  type CampoEntrada, type IdCampoEntrada, type ValoresEntrada
} from './feature_entrada_valores';

/*
 * Máquina de estados das ferramentas de desenho (pura, sem Leaflet). A camada visual
 * (`feature_desenho_controle.ts`) só traduz mouse/teclado em chamadas desta classe.
 */

export const FERRAMENTAS = [
  'ponto', 'linha', 'poligono', 'retangulo', 'elipse', 'poligono-regular', 'estrela', 'circulo', 'texto', 'caneta',
  'medir-distancia', 'medir-area', 'dividir', 'offset', 'selecao-laco', 'conta-gotas', 'mover', 'girar', 'escalar', 'espelhar', 'aparar', 'estender', 'concordar', 'chanfrar', 'matriz', 'matriz-polar', 'hachura',
  'cota', 'cota-linear', 'cota-angular'
] as const;

export type Ferramenta = (typeof FERRAMENTAS)[number];

/** Raio mínimo (m) da ferramenta círculo; abaixo disso o clique é ignorado (como no motor antigo). */
export const RAIO_MINIMO_CIRCULO_M = 2;

/** Opções da sessão; todas opcionais, com os padrões de sempre (espaço geográfico, hexágono, estrela de 5 pontas). */
export interface OpcoesSessaoDesenho {
  /** Espaço das coordenadas (padrão: geográfico). Medidas e raio mínimo ficam na unidade dele. */
  espaco?: Espaco;
  /** Raio mínimo da ferramenta círculo, na unidade do espaço (padrão `RAIO_MINIMO_CIRCULO_M`). */
  raioMinimoCirculo?: number;
  /** Lados do polígono regular (inteiro de 3 a 360; padrão 6). */
  ladosPoligono?: number;
  /** Pontas da estrela (inteiro de 3 a 360; padrão 5). */
  pontasEstrela?: number;
  /** Raio interno da estrela sobre o externo, em (0, 1] (padrão 0,45). */
  proporcaoInternaEstrela?: number;
}

const inteiroEntre = (v: unknown, min: number, max: number, padrao: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : padrao;

export function ehFerramenta(v: unknown): v is Ferramenta {
  return typeof v === 'string' && (FERRAMENTAS as readonly string[]).includes(v);
}

/** Resultado de um clique: se a ferramenta fecha sozinha (ponto, retângulo, círculo...), vem a geometria. */
export interface ResultadoClique {
  concluida?: GeometriaFeicao;
  /** O clique foi recusado (círculo curto demais, cantos alinhados...): o motivo, para a camada visual mostrar. */
  aviso?: string;
}

/**
 * Âncora da caneta Bézier; a alça de saída é uma coordenada absoluta e a de entrada, por padrão, o espelho dela.
 * `entrada` só existe quando o usuário soltou a simetria (Shift) e puxou a alça de entrada sozinha.
 */
export interface AncoraBezier {
  ponto: LatLonPar;
  alca?: LatLonPar;
  entrada?: LatLonPar;
}

export type QualAlcaCaneta = 'entrada' | 'saida';

/** Alça de entrada efetiva da âncora (a própria ou o espelho da saída), se houver alguma alça. */
export function entradaDaAncora(a: AncoraBezier): LatLonPar | undefined {
  return a.entrada ?? (a.alca ? espelhoDaAlca(a.ponto, a.alca) : undefined);
}

/** Nós da curva a partir das âncoras da caneta: a alça de saída é a gravada e a de entrada, o espelho dela. */
export function nosDeAncoras(ancoras: readonly AncoraBezier[]): NoCurva[] {
  return ancoras.map((a) => {
    const no: NoCurva = { ponto: a.ponto };
    if (a.alca) {
      no.saida = a.alca;
      no.entrada = entradaDaAncora(a);
    } else if (a.entrada) {
      no.entrada = a.entrada;
    }
    return no;
  });
}

/** Vértices sobre a curva cúbica que passa pelas âncoras (sem alça = reta). Só apoio: o desenho usa os nós. */
export function amostrarBezier(ancoras: readonly AncoraBezier[]): LatLonPar[] {
  return amostrarCurva(nosDeAncoras(ancoras), false);
}

/**
 * Linha ou polígono da caneta. Com alguma alça, a geometria leva a curva (`curva`) além dos vértices de apoio;
 * sem nenhuma, é uma poligonal comum.
 */
function geometriaDaCaneta(nos: NoCurva[], area: boolean): GeometriaFeicao {
  const curvo = temAlcas(nos);
  if (area) {
    const anel = curvo ? amostrarCurva(nos, true) : nos.map((n) => n.ponto);
    return curvo ? { tipo: 'Polygon', aneis: [anel], curva: nos } : { tipo: 'Polygon', aneis: [anel] };
  }
  const linha = curvo ? amostrarCurva(nos, false) : nos.map((n) => n.ponto);
  return curvo ? { tipo: 'LineString', coordenadas: linha, curva: nos } : { tipo: 'LineString', coordenadas: linha };
}

const iguais = (a: LatLonPar, b: LatLonPar): boolean => a[0] === b[0] && a[1] === b[1];

export class SessaoDesenho {
  public readonly pontos: LatLonPar[] = [];
  public cursor: LatLonPar | null = null;
  public readonly ancoras: AncoraBezier[] = [];
  /** Valores digitados que travam o próximo ponto (o resto segue o cursor); ver `definirValores`. */
  private fixos: ValoresEntrada = {};
  /** Última posição do mouse, sem a influência dos valores digitados. */
  private cursorBruto: LatLonPar | null = null;
  private readonly espaco: Espaco;
  private readonly raioMinimo: number;
  private readonly lados: number;
  private readonly pontas: number;
  private readonly proporcaoInterna: number | undefined;

  constructor(public readonly ferramenta: Ferramenta, private fechar = false, opcoes: OpcoesSessaoDesenho = {}) {
    this.espaco = opcoes.espaco ?? ESPACO_GEOGRAFICO;
    const r = opcoes.raioMinimoCirculo;
    this.raioMinimo = typeof r === 'number' && Number.isFinite(r) && r >= 0 ? r : RAIO_MINIMO_CIRCULO_M;
    this.lados = inteiroEntre(opcoes.ladosPoligono, 3, 360, 6);
    this.pontas = inteiroEntre(opcoes.pontasEstrela, 3, 360, 5);
    this.proporcaoInterna = opcoes.proporcaoInternaEstrela;
  }

  /** Formas de dois cliques (centro + ponto da borda) cuja geometria vem de um gerador. */
  private formaDeDoisCliques(centro: LatLonPar, borda: LatLonPar): LatLonPar[] | null {
    if (this.ferramenta === 'elipse') return gerarElipse(centro, borda);
    if (this.ferramenta === 'poligono-regular') return gerarPoligonoRegular(centro, borda, this.lados, this.espaco);
    return gerarEstrela(centro, borda, this.pontas, this.espaco, this.proporcaoInterna);
  }

  /** Quantos vértices/âncoras já foram colocados. */
  public get nos(): number {
    return this.ferramenta === 'caneta' ? this.ancoras.length : this.pontos.length;
  }

  /** A ferramenta aceita vários cliques e termina com Enter/duplo clique? */
  public get ehSequencial(): boolean {
    return ['linha', 'poligono', 'caneta', 'medir-distancia', 'medir-area', 'dividir', 'selecao-laco'].includes(this.ferramenta);
  }

  private get ehArea(): boolean {
    return this.ferramenta === 'poligono' || this.ferramenta === 'medir-area' || this.ferramenta === 'selecao-laco'
      || (this.ferramenta === 'caneta' && this.fechar);
  }

  /** Um clique perto do primeiro vértice fecha a figura? (polígono, laço, medir área e caneta com 3+ vértices) */
  public get fechaNoPrimeiro(): boolean {
    return this.nos >= 3 && (this.ehArea || this.ferramenta === 'caneta');
  }

  /** Posição do primeiro vértice/âncora (alvo do fechamento), se houver. */
  public get primeiro(): LatLonPar | null {
    return (this.ferramenta === 'caneta' ? this.ancoras[0]?.ponto : this.pontos[0]) ?? null;
  }

  public get minimo(): number {
    return this.ehArea ? 3 : 2;
  }

  public get podeConcluir(): boolean {
    return this.ehSequencial && this.nos >= this.minimo;
  }

  public mover(c: LatLonPar): void {
    this.cursorBruto = c;
    this.cursor = this.comFixos(c);
  }

  // ---- valores digitados ----

  /** Ponto de referência das medidas digitadas: o último vértice/âncora (ou o centro/1º canto). `null` antes do primeiro ponto (aí se digita `x`/`y`). */
  public get ancoraEntrada(): LatLonPar | null {
    return (this.ferramenta === 'caneta' ? this.ancoras[this.ancoras.length - 1]?.ponto : this.pontos[this.pontos.length - 1]) ?? null;
  }

  private get idsEntrada(): readonly IdCampoEntrada[] {
    return idsCamposDaFerramenta(this.ferramenta, !!this.ancoraEntrada);
  }

  /** Há valor digitado travando o próximo ponto? */
  public get temValores(): boolean {
    return Object.keys(this.fixos).length > 0;
  }

  /** Campos que dá para digitar agora (vazio sem ponto de partida ou em ferramenta sem entrada numérica). */
  public camposEntrada(): CampoEntrada[] {
    return descreverCampos(this.espaco, this.ferramenta, this.ancoraEntrada, this.cursor, this.fixos);
  }

  /**
   * Trava valores no próximo ponto. Faz *merge*: `null`/`undefined` solta o campo (volta a seguir o cursor); ids inválidos,
   * não finitos e negativos onde não cabem são ignorados. Atualiza o cursor/prévia e devolve os campos.
   */
  public definirValores(valores: unknown): CampoEntrada[] {
    const ids = this.idsEntrada;
    if (ids.length === 0) return [];
    const novos = sanearValores(ids, valores, this.espaco);
    const proximos: ValoresEntrada = { ...this.fixos, ...novos };
    if (valores && typeof valores === 'object') {
      for (const id of ids) {
        const v = (valores as Record<string, unknown>)[id];
        if (v === null || v === undefined) delete proximos[id];
      }
    }
    this.fixos = proximos;
    this.cursor = this.comFixos(this.cursorBruto);
    return this.camposEntrada();
  }

  /** Solta todos os valores digitados (o próximo ponto volta a seguir o cursor). */
  public limparValores(): void {
    if (!this.temValores) return;
    this.fixos = {};
    this.cursor = this.cursorBruto;
  }

  /** Coloca o ponto dos valores digitados (o que não foi digitado vem do cursor). Sem ponto de partida, não faz nada. */
  public confirmarValores(): ResultadoClique {
    if (this.idsEntrada.length === 0) return {};
    const p = this.comFixos(this.cursorBruto ?? this.ancoraEntrada ?? [0, 0]);
    return p ? this.clicar(p) : {};
  }

  /** O ponto com os valores digitados aplicados; sem valores (ou sem ponto de partida), o próprio `c`. */
  private comFixos(c: LatLonPar | null): LatLonPar | null {
    const ancora = this.ancoraEntrada;
    if (!this.temValores) return c;
    return pontoPorValores(this.espaco, this.ferramenta, ancora, c, this.fixos) ?? c;
  }

  public clicar(c: LatLonPar): ResultadoClique {
    const antes = this.nos;
    const r = this.clicarPonto(this.comFixos(c) ?? c);
    // ponto colocado ou figura pronta: os valores digitados eram deste passo. Em aviso (recusa) ficam, para corrigir.
    if (r.concluida || this.nos !== antes) {
      this.fixos = {};
      this.cursor = this.cursorBruto;
    }
    return r;
  }

  private clicarPonto(c: LatLonPar): ResultadoClique {
    switch (this.ferramenta) {
      case 'ponto':
        return { concluida: { tipo: 'Point', coordenada: c } };
      case 'texto':
        // o texto vem de fora (campo de entrada); a geometria é só o ponto
        return { concluida: { tipo: 'Text', coordenada: c, texto: '' } };
      case 'retangulo':
        if (this.pontos.length === 0) {
          this.pontos.push(c);
          return {};
        }
        {
          const g = this.retangulo(this.pontos[0], c);
          if (g) return { concluida: g };
          return {
            aviso: this.espaco.tipo === 'plano'
              ? 'Os dois cantos precisam diferir na horizontal e na vertical.'
              : 'Os dois cantos precisam diferir em latitude e em longitude.'
          };
        }
      case 'circulo':
        if (this.pontos.length === 0) {
          this.pontos.push(c);
          return {};
        }
        {
          const raio = this.espaco.distancia(this.pontos[0], c);
          return raio >= this.raioMinimo
            ? { concluida: { tipo: 'Circle', centro: this.pontos[0], raioMetros: raio } }
            : { aviso: `Raio mínimo de ${this.raioMinimo} ${this.espaco.unidade}: clique mais longe do centro.` };
        }
      case 'elipse':
      case 'poligono-regular':
      case 'estrela': {
        if (this.pontos.length === 0) {
          this.pontos.push(c);
          return {};
        }
        const anel = this.formaDeDoisCliques(this.pontos[0], c);
        return anel ? { concluida: { tipo: 'Polygon', aneis: [anel] } } : { aviso: 'Clique num ponto diferente do centro.' };
      }
      case 'caneta':
        this.ancoras.push({ ponto: c });
        return {};
      case 'conta-gotas':
        return {};
      default:
        // linha, polígono, medições e divisão: ignora clique repetido no mesmo ponto (duplo clique)
        if (this.pontos.length > 0 && iguais(this.pontos[this.pontos.length - 1], c)) return {};
        this.pontos.push(c);
        return {};
    }
  }

  /** Caneta: arrastar logo após colocar a âncora define a alça de saída (a de entrada é o espelho). */
  public definirAlca(c: LatLonPar): void {
    const ultima = this.ancoras[this.ancoras.length - 1];
    if (this.ferramenta === 'caneta' && ultima) ultima.alca = c;
  }

  /**
   * Caneta: puxa uma alça de qualquer âncora já colocada. Com `simetrica` a oposta vira o espelho; sem ela
   * as duas ficam independentes (a oposta mantém onde estava).
   */
  public moverAlcaDaAncora(indice: number, qual: QualAlcaCaneta, c: LatLonPar, simetrica = true): void {
    const a = this.ancoras[indice];
    if (this.ferramenta !== 'caneta' || !a) return;
    if (simetrica) {
      a.alca = qual === 'saida' ? c : espelhoDaAlca(a.ponto, c);
      delete a.entrada;
      return;
    }
    const entradaAtual = entradaDaAncora(a);
    if (qual === 'saida') {
      a.alca = c;
      if (entradaAtual) a.entrada = entradaAtual;
    } else {
      a.alca ??= a.ponto;
      a.entrada = c;
    }
  }

  /** Desfaz o último vértice/âncora (Backspace). Devolve se algo foi desfeito. */
  public desfazer(): boolean {
    const lista = this.ferramenta === 'caneta' ? this.ancoras : this.pontos;
    if (lista.length === 0) return false;
    lista.pop();
    this.fixos = {};
    this.cursor = this.cursorBruto;
    return true;
  }

  /** Vértices da linha/anel em construção, incluindo a curva da caneta. */
  private vertices(): LatLonPar[] {
    return this.ferramenta === 'caneta' ? amostrarBezier(this.ancoras) : this.pontos;
  }

  private retangulo(a: LatLonPar, b: LatLonPar): GeometriaFeicao | null {
    if (a[0] === b[0] || a[1] === b[1]) return null;
    return { tipo: 'Polygon', aneis: [[[a[0], a[1]], [a[0], b[1]], [b[0], b[1]], [b[0], a[1]]]] };
  }

  /** Geometria provisória para desenhar enquanto o mouse se move (inclui o cursor). */
  public previa(): GeometriaFeicao | null {
    const cur = this.cursor;
    switch (this.ferramenta) {
      case 'retangulo':
        return this.pontos.length === 1 && cur ? this.retangulo(this.pontos[0], cur) : null;
      case 'circulo': {
        if (this.pontos.length !== 1 || !cur) return null;
        const raio = this.espaco.distancia(this.pontos[0], cur);
        return raio >= this.raioMinimo ? { tipo: 'Circle', centro: this.pontos[0], raioMetros: raio } : null;
      }
      case 'caneta': {
        if (this.ancoras.length === 0) return null;
        const nos = nosDeAncoras(cur ? [...this.ancoras, { ponto: cur }] : this.ancoras);
        if (nos.length < 2) return null;
        return geometriaDaCaneta(nos, this.ehArea && nos.length >= 3);
      }
      case 'elipse':
      case 'poligono-regular':
      case 'estrela': {
        if (this.pontos.length !== 1 || !cur) return null;
        const anel = this.formaDeDoisCliques(this.pontos[0], cur);
        return anel ? { tipo: 'Polygon', aneis: [anel] } : null;
      }
      case 'ponto':
      case 'texto':
      case 'conta-gotas':
        return null;
      default: {
        const v = cur ? [...this.pontos, cur] : [...this.pontos];
        if (v.length < 2) return null;
        return this.ehArea && v.length >= 3 ? { tipo: 'Polygon', aneis: [v] } : { tipo: 'LineString', coordenadas: v };
      }
    }
  }

  /** Fecha uma ferramenta sequencial (Enter ou duplo clique). `null` se ainda não há vértices suficientes. */
  public concluir(): GeometriaFeicao | null {
    if (!this.podeConcluir) return null;
    if (this.ferramenta === 'caneta') return geometriaDaCaneta(nosDeAncoras(this.ancoras), this.ehArea);
    const v = this.vertices();
    return this.ehArea ? { tipo: 'Polygon', aneis: [v] } : { tipo: 'LineString', coordenadas: v };
  }

  /** Fecha em polígono (clique no primeiro vértice). Na caneta vale mesmo sem a opção `fechar`. */
  public concluirFechando(): GeometriaFeicao | null {
    if (!this.fechaNoPrimeiro) return null;
    if (this.ferramenta === 'caneta') return geometriaDaCaneta(nosDeAncoras(this.ancoras), true);
    return { tipo: 'Polygon', aneis: [this.vertices()] };
  }

  /** Medida em andamento: comprimento (linha) ou comprimento do contorno (área), na unidade do espaço (m no geográfico). */
  public comprimentoMetros(): number {
    const v = this.cursor && this.nos > 0 ? [...this.vertices(), this.cursor] : this.vertices();
    return this.espaco.comprimento(v, false);
  }
}
