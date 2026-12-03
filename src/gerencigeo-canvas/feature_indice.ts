import type { Feicao } from './feature_types';
import { limitesDaGeometria } from './feature_metricas';
import type { Espaco } from './espaco/espaco_tipos';

/*
 * Índice espacial de feições: R-tree empacotada (STR) com inserção/atualização/remoção incrementais.
 *
 * A árvore principal é imutável e montada em lote (rápida de montar e de consultar). Mudanças pontuais
 * vão para um "delta" (itens novos + removidos) consultado junto; quando o delta cresce demais, a árvore
 * é remontada. Assim 100 mil feições se constroem em dezenas de ms e uma edição não custa uma remontagem.
 * Sem dependências externas (a biblioteca não tem dependências de runtime).
 */

/**
 * Envelope em graus: [oeste, sul, leste, norte] (x = lon, y = lat). No espaço plano os nomes são só rótulos dos eixos do
 * par: `minLat`/`maxLat` = eixo 0 (x em mm) e `minLon`/`maxLon` = eixo 1 (y em mm).
 */
export interface CaixaGeo {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

export interface ItemIndice extends CaixaGeo {
  id: string;
}

interface No extends CaixaGeo {
  folhas?: ItemIndice[];
  filhos?: No[];
}

const TAMANHO_NO = 16;
/** O delta só dispara remontagem acima disto (e de 10% do total). */
const LIMITE_DELTA_MIN = 256;

/** Envelope da feição; `espaco` só importa para o círculo (sem ele, o geográfico). */
export function caixaDaFeicao(f: Feicao, espaco?: Espaco): CaixaGeo {
  const [[minLat, minLon], [maxLat, maxLon]] = limitesDaGeometria(f.geometria, espaco);
  return { minLon, minLat, maxLon, maxLat };
}

export function caixasSeTocam(a: CaixaGeo, b: CaixaGeo): boolean {
  return a.minLon <= b.maxLon && a.maxLon >= b.minLon && a.minLat <= b.maxLat && a.maxLat >= b.minLat;
}

function uniao(itens: CaixaGeo[]): CaixaGeo {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const i of itens) {
    if (i.minLon < minLon) minLon = i.minLon;
    if (i.minLat < minLat) minLat = i.minLat;
    if (i.maxLon > maxLon) maxLon = i.maxLon;
    if (i.maxLat > maxLat) maxLat = i.maxLat;
  }
  return { minLon, minLat, maxLon, maxLat };
}

/**
 * Ordena pela chave calculada uma vez por item (e não duas vezes por comparação), com desempate pela posição: o mesmo
 * resultado de um `sort` estável pela chave.
 */
function ordenarPor<T>(itens: T[], inicio: number, fim: number, chave: (t: T) => number): T[] {
  const n = fim - inicio;
  const k = new Float64Array(n);
  const idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    k[i] = chave(itens[inicio + i]);
    idx[i] = i;
  }
  idx.sort((a, b) => k[a] - k[b] || a - b);
  const saida = new Array<T>(n);
  for (let i = 0; i < n; i++) saida[i] = itens[inicio + idx[i]];
  return saida;
}

const centroLon = (c: CaixaGeo): number => c.minLon + c.maxLon;
const centroLat = (c: CaixaGeo): number => c.minLat + c.maxLat;

/** Sort-Tile-Recursive: agrupa por fatias de longitude e, dentro delas, por latitude. */
function agrupar<T extends CaixaGeo>(itens: T[]): T[][] {
  const n = itens.length;
  const nos = Math.ceil(n / TAMANHO_NO);
  const fatias = Math.ceil(Math.sqrt(nos));
  const porFatia = fatias * TAMANHO_NO;
  const porLon = ordenarPor(itens, 0, n, centroLon);
  const grupos: T[][] = [];
  for (let i = 0; i < n; i += porFatia) {
    const fatia = ordenarPor(porLon, i, Math.min(n, i + porFatia), centroLat);
    for (let j = 0; j < fatia.length; j += TAMANHO_NO) grupos.push(fatia.slice(j, j + TAMANHO_NO));
  }
  return grupos;
}

function no(g: ItemIndice[] | No[], folhas: boolean): No {
  const u = uniao(g);
  return folhas
    ? { minLon: u.minLon, minLat: u.minLat, maxLon: u.maxLon, maxLat: u.maxLat, folhas: g as ItemIndice[] }
    : { minLon: u.minLon, minLat: u.minLat, maxLon: u.maxLon, maxLat: u.maxLat, filhos: g as No[] };
}

/** Montagem em lote (bulk load STR): uma ordenação por nível, sem inserção item a item. */
function montar(itens: ItemIndice[]): No | null {
  if (itens.length === 0) return null;
  let nivel: No[] = agrupar(itens).map((g) => no(g, true));
  while (nivel.length > 1) {
    nivel = agrupar(nivel).map((g) => no(g, false));
  }
  return nivel[0];
}

/** Item do índice direto dos limites (sem objeto intermediário nem spread: a carga cria um por feição). */
function itemDe(f: Feicao, espaco?: Espaco): ItemIndice {
  const [[minLat, minLon], [maxLat, maxLon]] = limitesDaGeometria(f.geometria, espaco);
  return { id: f.id, minLon, minLat, maxLon, maxLat };
}

export class IndiceEspacial {
  private raiz: No | null = null;
  /** Itens vivos: a fonte da verdade (a árvore pode conter itens já removidos/atualizados). */
  private itens = new Map<string, ItemIndice>();
  /** Itens que entraram ou mudaram depois da última montagem. */
  private delta = new Map<string, ItemIndice>();
  /** Ids que estão na árvore mas foram removidos ou substituídos. */
  private obsoletos = new Set<string>();
  /** Envelope em cache (`undefined` = recalcular). */
  private envelopeCache: CaixaGeo | null | undefined = undefined;

  /** `espaco` define o envelope do círculo (sem ele, o geográfico de sempre). */
  constructor(private readonly espaco?: Espaco) {}

  public get tamanho(): number {
    return this.itens.size;
  }

  public construir(feicoes: Feicao[]): void {
    this.itens.clear();
    for (const f of feicoes) {
      if (!f.excluida) this.itens.set(f.id, itemDe(f, this.espaco));
    }
    this.remontar();
  }

  public inserir(f: Feicao): void {
    this.atualizar(f);
  }

  /** Insere ou substitui; feição `excluida` sai do índice. */
  public atualizar(f: Feicao): void {
    if (f.excluida) {
      this.remover(f.id);
      return;
    }
    const item = itemDe(f, this.espaco);
    if (this.itens.has(f.id)) this.obsoletos.add(f.id);
    this.itens.set(f.id, item);
    this.delta.set(f.id, item);
    this.envelopeCache = undefined;
    this.compactarSeNecessario();
  }

  public remover(id: string): void {
    if (!this.itens.delete(id)) return;
    this.obsoletos.add(id);
    this.delta.delete(id);
    this.compactarSeNecessario();
  }

  public limpar(): void {
    this.itens.clear();
    this.remontar();
  }

  /** Ids das feições cujo envelope toca `caixa`. */
  public consultar(caixa: CaixaGeo): string[] {
    const achados: string[] = [];
    const pilha: No[] = this.raiz ? [this.raiz] : [];
    while (pilha.length > 0) {
      const no = pilha.pop()!;
      if (!caixasSeTocam(no, caixa)) continue;
      if (no.folhas) {
        for (const i of no.folhas) {
          if (!this.obsoletos.has(i.id) && caixasSeTocam(i, caixa)) achados.push(i.id);
        }
      } else if (no.filhos) {
        pilha.push(...no.filhos);
      }
    }
    for (const i of this.delta.values()) if (caixasSeTocam(i, caixa)) achados.push(i.id);
    return achados;
  }

  /**
   * Envelope de tudo que está indexado (`null` se vazio). Pode ser MAIOR que o real enquanto houver itens removidos na
   * árvore (até a próxima remontagem), nunca menor: serve para saber se uma caixa cobre a camada inteira.
   */
  public envelope(): CaixaGeo | null {
    if (this.envelopeCache !== undefined) return this.envelopeCache;
    const partes: CaixaGeo[] = [];
    if (this.raiz) partes.push(this.raiz);
    for (const i of this.delta.values()) partes.push(i);
    const u = partes.length > 0 ? uniao(partes) : null;
    this.envelopeCache = u && Number.isFinite(u.minLat) && Number.isFinite(u.maxLat) && Number.isFinite(u.minLon) && Number.isFinite(u.maxLon) ? u : null;
    return this.envelopeCache;
  }

  public intersecta(caixa: CaixaGeo): boolean {
    return this.consultar(caixa).length > 0;
  }

  /** Envelope da feição indexada, se houver. */
  public caixaDe(id: string): CaixaGeo | undefined {
    return this.itens.get(id);
  }

  private compactarSeNecessario(): void {
    const sujo = this.delta.size + this.obsoletos.size;
    if (sujo > Math.max(LIMITE_DELTA_MIN, this.itens.size * 0.1)) this.remontar();
  }

  private remontar(): void {
    this.envelopeCache = undefined;
    this.raiz = montar([...this.itens.values()]);
    this.delta.clear();
    this.obsoletos.clear();
  }
}
