/**
 * Modelo do editor de blocos (L4, puro, sem DOM): o rascunho da definição JSON, a seleção, as operações de edição e o
 * histórico de desfazer/refazer. Toda a lógica que não precisa de tela fica aqui, para testar sem montar o componente.
 * O rascunho pode estar inválido enquanto se edita; `validar()` chama o motor (`validarDefinicao`). Nunca lança.
 */
import { LIMITES_DEFINICAO, validarDefinicao, type ResultadoValidacao } from '../../gerencigeo-canvas/blocos';
import { TIPOS_ACAO, TIPOS_ELEMENTO, TIPOS_PARAMETRO } from './editor-bloco-campos';
import type { DefinicaoRascunho, SecaoLista, SelecaoEditor } from './tipos';

const MAX_HISTORICO = 100;
const MAX_BYTES = 4_000_000;
const PROIBIDAS = new Set(['__proto__', 'constructor', 'prototype']);
const LIMITE_SECAO: Record<SecaoLista, number> = {
  parametros: LIMITES_DEFINICAO.parametros, elementos: LIMITES_DEFINICAO.elementos, acoes: LIMITES_DEFINICAO.acoes
};

type Obj = Record<string, unknown>;
const simples = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Cópia profunda só de dados JSON; `null` se não for serializável (circular, BigInt, grande demais). */
function clonar(v: unknown): unknown | null {
  try {
    const t = JSON.stringify(v);
    if (typeof t !== 'string' || t.length > MAX_BYTES) return null;
    return JSON.parse(t, (k, val) => (PROIBIDAS.has(k) ? undefined : val)) as unknown;
  } catch {
    return null;
  }
}

export function definicaoVazia(): DefinicaoRascunho {
  return {
    nome: 'novo-bloco', versao: 1, unidade: 'm', guia: 'ponto', pontoBase: [0, 0],
    comportamento: { escalaUniforme: true, permitirExplodir: true },
    parametros: [], elementos: [], acoes: []
  };
}

export class ModeloEditorBloco {
  private rascunho: DefinicaoRascunho = definicaoVazia();
  private passado: string[] = [];
  private futuro: string[] = [];
  private ultimaChave: string | null = null;
  public selecao: SelecaoEditor = { secao: 'geral', indice: 0 };

  constructor(inicial?: unknown) {
    if (inicial !== undefined) this.carregar(inicial);
  }

  /** Cópia do rascunho atual. */
  public get definicao(): DefinicaoRascunho {
    return clonar(this.rascunho) as DefinicaoRascunho;
  }

  public get podeDesfazer(): boolean {
    return this.passado.length > 0;
  }

  public get podeRefazer(): boolean {
    return this.futuro.length > 0;
  }

  /** Troca o rascunho (e zera o histórico). Recusa o que não for objeto JSON simples. */
  public carregar(bruta: unknown): boolean {
    const c = clonar(bruta);
    if (!simples(c)) return false;
    const novo = c as DefinicaoRascunho;
    for (const s of ['parametros', 'elementos', 'acoes'] as const) if (!Array.isArray(novo[s])) novo[s] = [];
    this.rascunho = novo;
    this.passado = [];
    this.futuro = [];
    this.ultimaChave = null;
    this.selecao = { secao: 'geral', indice: 0 };
    return true;
  }

  public validar(): ResultadoValidacao {
    return validarDefinicao(this.rascunho);
  }

  public lista(secao: SecaoLista): Obj[] {
    const l = this.rascunho[secao];
    return Array.isArray(l) ? (l.filter(simples) as Obj[]) : [];
  }

  /**
   * Índice no rascunho do `indice`-ésimo item válido da seção (a tela e a API só enxergam objetos; `null`, números e
   * textos soltos no array ficam de fora). `-1` se não existir.
   */
  private bruto(secao: SecaoLista, indice: number): number {
    const l = this.rascunho[secao];
    if (!Array.isArray(l) || !Number.isInteger(indice) || indice < 0) return -1;
    let n = -1;
    for (let i = 0; i < l.length; i++) if (simples(l[i]) && ++n === indice) return i;
    return -1;
  }

  /** O item da seleção atual (`null` em Geral ou fora da lista). */
  public itemSelecionado(): Obj | null {
    const s = this.selecao;
    return s.secao === 'geral' ? null : (this.lista(s.secao)[s.indice] ?? null);
  }

  // ---- histórico ----

  private registrar(chave: string | null, antes?: string): void {
    // edições seguidas do mesmo campo (digitar) entram como um passo só
    if (chave !== null && chave === this.ultimaChave) return;
    this.passado.push(antes ?? JSON.stringify(this.rascunho));
    if (this.passado.length > MAX_HISTORICO) this.passado.shift();
    this.futuro = [];
    this.ultimaChave = chave;
  }

  public desfazer(): boolean {
    const anterior = this.passado.pop();
    if (anterior === undefined) return false;
    this.futuro.push(JSON.stringify(this.rascunho));
    this.rascunho = JSON.parse(anterior) as DefinicaoRascunho;
    this.ultimaChave = null;
    this.ajustarSelecao();
    return true;
  }

  public refazer(): boolean {
    const proximo = this.futuro.pop();
    if (proximo === undefined) return false;
    this.passado.push(JSON.stringify(this.rascunho));
    this.rascunho = JSON.parse(proximo) as DefinicaoRascunho;
    this.ultimaChave = null;
    this.ajustarSelecao();
    return true;
  }

  private ajustarSelecao(): void {
    const s = this.selecao;
    if (s.secao === 'geral') return;
    const n = this.lista(s.secao).length;
    this.selecao = n === 0 ? { secao: 'geral', indice: 0 } : { secao: s.secao, indice: Math.min(s.indice, n - 1) };
  }

  // ---- edição ----

  public selecionar(secao: SelecaoEditor['secao'], indice = 0): boolean {
    if (secao === 'geral') {
      this.selecao = { secao, indice: 0 };
      return true;
    }
    if (!Number.isInteger(indice) || indice < 0 || indice >= this.lista(secao).length) return false;
    this.selecao = { secao, indice };
    return true;
  }

  private idLivre(secao: SecaoLista, base: string): string {
    const usados = new Set(this.lista(secao).map((i) => i.id));
    for (let n = 1; n < 100000; n++) if (!usados.has(`${base}${n}`)) return `${base}${n}`;
    return `${base}x`;
  }

  /** Acrescenta um item novo (com padrões razoáveis) e o seleciona. Devolve o índice, ou -1 se não coube. */
  public adicionar(secao: SecaoLista, tipo: string): number {
    const l = this.rascunho[secao];
    if (!Array.isArray(l) || l.length >= LIMITE_SECAO[secao]) return -1;
    const antes = JSON.stringify(this.rascunho); // o modelo de `consulta` mexe na tabela: o desfazer precisa do estado anterior
    const item = this.modelo(secao, tipo);
    if (!item) return -1;
    this.registrar(null, antes);
    l.push(item);
    this.selecao = { secao, indice: l.length - 1 };
    return l.length - 1;
  }

  private modelo(secao: SecaoLista, tipo: string): Obj | null {
    const els = this.lista('elementos').map((e) => e.id).filter((i): i is string => typeof i === 'string');
    const ps = this.lista('parametros');
    const primeiroParam = (t: string): string => String(ps.find((p) => p.tipo === t)?.id ?? '');
    if (secao === 'parametros') {
      if (!(TIPOS_PARAMETRO as readonly string[]).includes(tipo)) return null;
      const id = this.idLivre('parametros', tipo === 'linear' ? 'valor' : tipo);
      switch (tipo) {
        case 'linear': return { id, tipo, padrao: 1 };
        case 'rotacao': return { id, tipo, padrao: 0 };
        case 'inverter': return { id, tipo, padrao: false };
        case 'visibilidade': return { id, tipo, estados: ['a', 'b'], padrao: 'a' };
        case 'consulta': {
          if (!Array.isArray(this.rascunho.tabela) || this.rascunho.tabela.length === 0) this.rascunho.tabela = [{ id: 'v1', valores: {} }];
          return { id, tipo, padrao: String((this.rascunho.tabela as Obj[])[0]?.id ?? 'v1') };
        }
        case 'texto': return { id, tipo, padrao: '' };
        case 'polar': return { id, tipo, padrao: { distancia: 1, angulo: 0 } };
        default: return { id, tipo, padrao: [0, 0] };
      }
    }
    if (secao === 'elementos') {
      if (!(TIPOS_ELEMENTO as readonly string[]).includes(tipo)) return null;
      const id = this.idLivre('elementos', 'el');
      const g: unknown = tipo === 'Point' ? { tipo, coordenada: [0, 0] }
        : tipo === 'LineString' ? { tipo, coordenadas: [[0, 0], [0, 5]] }
          : tipo === 'Polygon' ? { tipo, aneis: [[[0, 0], [4, 0], [4, 4], [0, 4]]] }
            : tipo === 'Circle' ? { tipo, centro: [0, 0], raioMetros: 1 }
              : tipo === 'Text' ? { tipo, coordenada: [0, 0], texto: 'texto' }
                : tipo;
      return { id, geometria: g };
    }
    if (!(TIPOS_ACAO as readonly string[]).includes(tipo)) return null;
    const e1 = els[0] ?? '';
    const lin = primeiroParam('linear');
    switch (tipo) {
      case 'mover': return { tipo, elementos: e1 ? [e1] : [], parametro: lin, direcao: [1, 0] };
      case 'escalar': return { tipo, elementos: e1 ? [e1] : [], parametro: lin };
      case 'girar': return { tipo, elementos: e1 ? [e1] : [], parametro: primeiroParam('rotacao') };
      case 'inverter': return { tipo, elementos: e1 ? [e1] : [], parametro: primeiroParam('inverter'), eixo: 'vertical' };
      case 'matriz': return { tipo, elemento: e1, modo: 'retangular', contagem: 3, passo: 2 };
      case 'deslocar-paralelo': return { tipo, de: '@guia', distancia: 2, lados: ['esquerda'], gera: '' };
      case 'dividir': return { tipo, de: '@guia', partes: 2, gera: '' };
      case 'corredor': return { tipo, de: '@guia', largura: 6, gera: '' };
      case 'esticar': return { tipo, elementos: e1 ? [e1] : [], janela: [0, 0, 1, 1], dx: 1 };
      default: return { tipo, elementos: e1 ? [e1] : [], janela: [0, 0, 1, 1], angulo: 0 };
    }
  }

  public remover(secao: SecaoLista, indice: number): boolean {
    const l = this.rascunho[secao];
    const b = this.bruto(secao, indice);
    if (!Array.isArray(l) || b < 0) return false;
    this.registrar(null);
    l.splice(b, 1);
    this.ajustarSelecao();
    return true;
  }

  /** Sobe (-1) ou desce (+1) o item; a seleção o acompanha. */
  public mover(secao: SecaoLista, indice: number, delta: -1 | 1): boolean {
    const l = this.rascunho[secao];
    const b = this.bruto(secao, indice);
    const j = this.bruto(secao, indice + delta);
    if (!Array.isArray(l) || b < 0 || j < 0) return false;
    this.registrar(null);
    [l[b], l[j]] = [l[j], l[b]];
    if (this.selecao.secao === secao && this.selecao.indice === indice) this.selecao = { secao, indice: j };
    return true;
  }

  /** Duplica o item (id novo) logo abaixo e o seleciona. */
  public duplicar(secao: SecaoLista, indice: number): number {
    const l = this.rascunho[secao];
    const b = this.bruto(secao, indice);
    if (!Array.isArray(l) || b < 0 || l.length >= LIMITE_SECAO[secao]) return -1;
    const copia = clonar(l[b]) as Obj;
    if (typeof copia.id === 'string') copia.id = this.idLivre(secao, `${copia.id}_`);
    this.registrar(null);
    l.splice(b + 1, 0, copia);
    this.selecao = { secao, indice: indice + 1 };
    return indice + 1;
  }

  /**
   * Muda um campo do item (ou de Geral). `valor === undefined` remove a chave. `chave` aceita ponto (`politicas.selecao`).
   * `agrupar` junta digitações seguidas do mesmo campo num passo do histórico.
   */
  public definirCampo(secao: SecaoLista | 'geral', indice: number, chave: string, valor: unknown, agrupar = false): boolean {
    if (typeof chave !== 'string' || !chave) return false;
    const partes = chave.split('.');
    if (partes.some((p) => !p || PROIBIDAS.has(p))) return false;
    let alvo: Obj | undefined;
    if (secao === 'geral') alvo = this.rascunho;
    else {
      const l = this.rascunho[secao];
      const b = this.bruto(secao, indice);
      alvo = Array.isArray(l) && b >= 0 ? (l[b] as Obj) : undefined;
    }
    if (!alvo) return false;
    const v = valor === undefined ? undefined : clonar(valor);
    if (valor !== undefined && v === null && valor !== null) return false;
    // mesmo valor que já está lá (ex.: o `change` logo após digitar): nada muda, não vira passo do histórico
    let atual: unknown = alvo;
    for (const p of partes) atual = simples(atual) ? atual[p] : undefined;
    if (JSON.stringify(atual) === JSON.stringify(v)) return false;
    this.registrar(agrupar ? `${secao}:${indice}:${chave}` : null);
    let o: Obj = alvo;
    for (let i = 0; i < partes.length - 1; i++) {
      if (!simples(o[partes[i]])) o[partes[i]] = {};
      o = o[partes[i]] as Obj;
    }
    const k = partes[partes.length - 1];
    if (v === undefined) delete o[k];
    else o[k] = v;
    return true;
  }

  /**
   * Troca o `id` de um parâmetro ou elemento e acerta as referências nas ações (`elementos`, `elemento`, `de`, `gera`,
   * `parametro`) e nos `estado`s. Fórmulas e textos não são reescritos: a validação aponta o que sobrar.
   */
  public renomear(secao: 'parametros' | 'elementos', indice: number, novoId: string): boolean {
    const l = this.lista(secao);
    const item = l[indice];
    if (!item || typeof item.id !== 'string' || typeof novoId !== 'string') return false;
    const novo = novoId.trim();
    if (!novo || novo === item.id || l.some((i, k) => k !== indice && i.id === novo)) return false;
    const antigo = item.id;
    this.registrar(null);
    item.id = novo;
    if (secao === 'elementos') {
      for (const a of this.lista('acoes')) {
        if (Array.isArray(a.elementos)) a.elementos = a.elementos.map((x) => (x === antigo ? novo : x));
        for (const k of ['elemento', 'de', 'gera']) if (a[k] === antigo) a[k] = novo;
      }
    } else {
      for (const a of this.lista('acoes')) if (a.parametro === antigo) a.parametro = novo;
    }
    return true;
  }
}
