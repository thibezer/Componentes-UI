/*
 * Esquema dos blocos (L2, puro): validação da definição e saneamento dos valores dos parâmetros.
 * A definição vem de fora (o app a lê do banco, de um arquivo...): é entrada hostil. `validarDefinicao` nunca lança e só
 * devolve a definição se ela estiver íntegra (ids únicos, referências existentes, ações coerentes); `sanearParametros`
 * nunca lança e sempre devolve valores utilizáveis (padrão no lugar do que for inválido).
 */
import type { GeometriaFeicao, Par } from '../feature_types';
import { avaliarExpr, deslocamentosDeIndice, marcadoresDoTexto, NOMES_RESERVADOS } from './formula';
import { VARIAVEIS_DA_GUIA } from './medidas';
import { sanearValores } from './marcas';
import { expandirParametrosCompostos } from './compostos';
import { ehUnidadeBloco, UNIDADES_BLOCO } from './unidade';
import type {
  AcaoBloco, ControleBloco, DefinicaoBloco, ElementoBloco, Expr, LinhaTabela, ParametroBloco, ResultadoValidacao, TipoGuia, ValoresParametros
} from './tipos';

export const LIMITES_DEFINICAO = Object.freeze({
  parametros: 100, elementos: 200, acoes: 200, tabela: 1000, estados: 100, vertices: 20000, texto: 200, expressao: 1024
});

const ID = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const GUIAS: readonly TipoGuia[] = ['ponto', 'linha', 'poligono'];
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const simples = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function par(v: unknown): Par | null {
  return Array.isArray(v) && v.length >= 2 && fin(v[0]) && fin(v[1]) ? [v[0], v[1]] : null;
}

function pares(v: unknown, minimo: number): Par[] | null {
  if (!Array.isArray(v) || v.length < minimo || v.length > LIMITES_DEFINICAO.vertices) return null;
  const saida: Par[] = [];
  for (const p of v) {
    const c = par(p);
    if (!c) return null;
    saida.push(c);
  }
  return saida;
}

/** Geometria local de um elemento (coordenadas em metros, x leste / y norte; (0, 0) é válido). `null` se inválida. */
export function validarGeometriaLocal(g: unknown): GeometriaFeicao | null {
  if (!simples(g)) return null;
  switch (g.tipo) {
    case 'Point': {
      const c = par(g.coordenada);
      return c ? { tipo: 'Point', coordenada: c } : null;
    }
    case 'Text': {
      const c = par(g.coordenada);
      return c && typeof g.texto === 'string' && g.texto ? { tipo: 'Text', coordenada: c, texto: g.texto } : null;
    }
    case 'Circle': {
      const c = par(g.centro);
      return c && fin(g.raioMetros) && g.raioMetros > 0 ? { tipo: 'Circle', centro: c, raioMetros: g.raioMetros } : null;
    }
    case 'LineString': {
      const pts = pares(g.coordenadas, 2);
      return pts ? { tipo: 'LineString', coordenadas: pts } : null;
    }
    case 'Polygon': {
      if (!Array.isArray(g.aneis) || g.aneis.length < 1 || g.aneis.length > 64) return null;
      const aneis: Par[][] = [];
      for (const a of g.aneis) {
        const pts = pares(a, 3);
        if (!pts) return null;
        aneis.push(pts);
      }
      return { tipo: 'Polygon', aneis };
    }
    default:
      return null;
  }
}

function clonarPlano(v: unknown): Record<string, unknown> | undefined | null {
  if (v === undefined) return undefined;
  if (!simples(v)) return null;
  try {
    return JSON.parse(JSON.stringify(v)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function textoCurto(v: unknown, max: number = LIMITES_DEFINICAO.texto): string | undefined {
  return typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : undefined;
}

const MAX_TEXTO_PARAMETRO = 500;
const TEXTO_PADRAO_MAX = 120;

/** Texto de parâmetro saneado: sem caracteres de controle, aparado e limitado a `max`. */
function textoDoParametro(v: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function exprValida(v: unknown): v is Expr {
  return (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && !!v.trim() && v.length <= LIMITES_DEFINICAO.expressao);
}

/** Valida e copia a definição vinda de fora. Nunca lança. */
export function validarDefinicao(bruta: unknown): ResultadoValidacao {
  const erros: string[] = [];
  try {
    return validar(bruta, erros);
  } catch (e) {
    erros.push(`erro inesperado ao validar: ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false, erros };
  }
}

function validar(bruta: unknown, erros: string[]): ResultadoValidacao {
  if (!simples(bruta)) return { ok: false, erros: ['a definição precisa ser um objeto'] };
  const r = bruta;

  const nome = typeof r.nome === 'string' ? r.nome.trim() : '';
  if (!nome || nome.length > 120) erros.push('nome: obrigatório, até 120 caracteres');
  const versao = r.versao === undefined ? 1 : r.versao;
  if (typeof versao !== 'number' || !Number.isInteger(versao) || versao < 1) erros.push('versao: inteiro maior ou igual a 1');
  if (r.unidade !== undefined && !ehUnidadeBloco(r.unidade)) erros.push(`unidade: ${UNIDADES_BLOCO.join(', ')}`);
  const pontoBase = r.pontoBase === undefined ? ([0, 0] as Par) : par(r.pontoBase);
  if (!pontoBase) erros.push('pontoBase: par [x, y] finito');
  const guia = (r.guia === undefined ? 'ponto' : r.guia) as TipoGuia;
  if (!GUIAS.includes(guia)) erros.push('guia: "ponto", "linha" ou "poligono"');
  const comp = simples(r.comportamento) ? r.comportamento : {};
  const politicas = simples(r.politicas) ? r.politicas : {};
  if (politicas.selecao !== undefined && politicas.selecao !== 'grupo' && politicas.selecao !== 'membro') erros.push('politicas.selecao: "grupo" ou "membro"');
  if (politicas.exclusaoMembro !== undefined && politicas.exclusaoMembro !== 'recusar' && politicas.exclusaoMembro !== 'permitir') erros.push('politicas.exclusaoMembro: "recusar" ou "permitir"');

  // ---- tabela (antes dos parâmetros: a consulta aponta para ela) ----
  const tabela: LinhaTabela[] = [];
  if (r.tabela !== undefined) {
    if (!Array.isArray(r.tabela) || r.tabela.length > LIMITES_DEFINICAO.tabela) erros.push(`tabela: lista de até ${LIMITES_DEFINICAO.tabela} linhas`);
    else {
      const vistos = new Set<string>();
      r.tabela.forEach((l: unknown, i: number) => {
        const id = simples(l) ? textoCurto(l.id) : undefined;
        const valores = simples(l) ? sanearValores(l.valores) : undefined;
        if (!id || !valores) return void erros.push(`tabela[${i}]: precisa de id e valores`);
        if (vistos.has(id)) return void erros.push(`tabela[${i}]: id repetido "${id}"`);
        vistos.add(id);
        const linha: LinhaTabela = { id, valores };
        const rot = simples(l) ? textoCurto(l.rotulo) : undefined;
        if (rot) linha.rotulo = rot;
        tabela.push(linha);
      });
    }
  }

  // ---- parâmetros ----
  const parametros: ParametroBloco[] = [];
  const porId = new Map<string, ParametroBloco>();
  let controles: ControleBloco[] = [];
  if (!Array.isArray(r.parametros ?? [])) erros.push('parametros: lista');
  else if ((r.parametros as unknown[] | undefined ?? []).length > LIMITES_DEFINICAO.parametros) erros.push(`parametros: no máximo ${LIMITES_DEFINICAO.parametros}`);
  else {
    // Point, XY e Polar viram dois escalares + um controle; o resto segue igual
    const exp = expandirParametrosCompostos((r.parametros as unknown[] | undefined) ?? [], erros);
    controles = exp.controles;
    if (exp.lista.length > LIMITES_DEFINICAO.parametros) erros.push(`parametros: no máximo ${LIMITES_DEFINICAO.parametros} (contando os escalares dos compostos)`);
    exp.lista.forEach((bp, i) => {
      const onde = `parametros[${i}]`;
      if (!simples(bp)) return void erros.push(`${onde}: objeto`);
      const id = typeof bp.id === 'string' ? bp.id : '';
      if (!ID.test(id)) return void erros.push(`${onde}: id inválido "${String(bp.id)}" (letras, números e _; não começa por número)`);
      if (NOMES_RESERVADOS.has(id.toLowerCase())) return void erros.push(`${onde}: "${id}" é nome reservado das fórmulas`);
      if (porId.has(id)) return void erros.push(`${onde}: id repetido "${id}"`);
      const comum = { id, rotulo: textoCurto(bp.rotulo), grupo: textoCurto(bp.grupo), dica: textoCurto(bp.dica) };
      const limpar = <T extends object>(o: T): T => {
        for (const k of Object.keys(o) as Array<keyof T>) if (o[k] === undefined) delete o[k];
        return o;
      };
      let p: ParametroBloco | null = null;
      if (bp.tipo === 'linear' || bp.tipo === 'rotacao') {
        const padrao = bp.padrao;
        const min = bp.min === undefined ? undefined : bp.min;
        const max = bp.max === undefined ? undefined : bp.max;
        if (!fin(padrao)) erros.push(`${onde}: padrao numérico obrigatório`);
        else if ((min !== undefined && !fin(min)) || (max !== undefined && !fin(max))) erros.push(`${onde}: min/max numéricos`);
        else if (fin(min) && fin(max) && min > max) erros.push(`${onde}: min maior que max`);
        else if ((fin(min) && padrao < min) || (fin(max) && padrao > max)) erros.push(`${onde}: padrao fora de min/max`);
        else if (bp.passo !== undefined && (!fin(bp.passo) || bp.passo <= 0)) erros.push(`${onde}: passo positivo`);
        else if (bp.tipo === 'linear' && bp.formula !== undefined && !exprValida(bp.formula)) erros.push(`${onde}: formula inválida`);
        else {
          p = limpar({
            ...comum, tipo: bp.tipo, padrao, min: min as number | undefined, max: max as number | undefined,
            passo: bp.passo as number | undefined,
            ...(bp.tipo === 'linear' ? { unidade: textoCurto(bp.unidade, 20), formula: typeof bp.formula === 'string' ? bp.formula : undefined } : {})
          }) as ParametroBloco;
        }
      } else if (bp.tipo === 'inverter') {
        if (bp.padrao !== undefined && typeof bp.padrao !== 'boolean') erros.push(`${onde}: padrao booleano`);
        else p = limpar({ ...comum, tipo: 'inverter' as const, padrao: bp.padrao === true });
      } else if (bp.tipo === 'visibilidade') {
        const estados = Array.isArray(bp.estados) ? bp.estados.map((e) => textoCurto(e)).filter((e): e is string => !!e) : [];
        if (estados.length === 0 || estados.length !== (bp.estados as unknown[]).length || new Set(estados).size !== estados.length || estados.length > LIMITES_DEFINICAO.estados) {
          erros.push(`${onde}: estados (lista de textos únicos, de 1 a ${LIMITES_DEFINICAO.estados})`);
        } else {
          const padrao = bp.padrao === undefined ? estados[0] : bp.padrao;
          if (typeof padrao !== 'string' || !estados.includes(padrao)) erros.push(`${onde}: padrao precisa ser um dos estados`);
          else p = limpar({ ...comum, tipo: 'visibilidade' as const, estados, padrao });
        }
      } else if (bp.tipo === 'consulta') {
        if (tabela.length === 0) erros.push(`${onde}: consulta precisa de "tabela"`);
        else {
          const padrao = bp.padrao === undefined ? tabela[0].id : bp.padrao;
          if (typeof padrao !== 'string' || !tabela.some((l) => l.id === padrao)) erros.push(`${onde}: padrao precisa ser o id de uma linha da tabela`);
          else p = limpar({ ...comum, tipo: 'consulta' as const, padrao });
        }
      } else if (bp.tipo === 'texto') {
        const max = bp.maxCaracteres === undefined ? TEXTO_PADRAO_MAX : bp.maxCaracteres;
        if (typeof max !== 'number' || !Number.isInteger(max) || max < 1 || max > MAX_TEXTO_PARAMETRO) {
          erros.push(`${onde}: maxCaracteres inteiro de 1 a ${MAX_TEXTO_PARAMETRO}`);
        } else {
          const padrao = bp.padrao === undefined ? '' : bp.padrao;
          if (typeof padrao !== 'string' || padrao.length > max) erros.push(`${onde}: padrao precisa ser um texto de até ${max} caracteres`);
          else p = limpar({ ...comum, tipo: 'texto' as const, padrao: textoDoParametro(padrao, max), maxCaracteres: bp.maxCaracteres === undefined ? undefined : max });
        }
      } else erros.push(`${onde}: tipo desconhecido "${String(bp.tipo)}"`);
      if (p) {
        parametros.push(p);
        porId.set(id, p);
      }
    });
  }

  // controles já expandidos (definição que passou por aqui antes): precisam citar escalares existentes
  if (r.controles !== undefined) {
    if (!Array.isArray(r.controles) || r.controles.length > LIMITES_DEFINICAO.parametros) erros.push('controles: lista');
    else {
      const vistos = new Set(controles.map((c) => c.id));
      r.controles.forEach((bc: unknown, i: number) => {
        const onde = `controles[${i}]`;
        if (!simples(bc)) return void erros.push(`${onde}: objeto`);
        const cid = typeof bc.id === 'string' ? bc.id : '';
        const ids = Array.isArray(bc.ids) && bc.ids.length === 2 && bc.ids.every((x) => typeof x === 'string') ? (bc.ids as [string, string]) : null;
        const tipoOk = bc.tipo === 'ponto' || bc.tipo === 'xy' || bc.tipo === 'polar';
        if (!ID.test(cid) || !ids || !tipoOk || !ids.every((x) => porId.get(x)?.tipo === 'linear' || porId.get(x)?.tipo === 'rotacao')) {
          return void erros.push(`${onde}: controle precisa de id, tipo ponto/xy/polar e ids de dois parâmetros numéricos existentes`);
        }
        if (vistos.has(cid)) return void erros.push(`${onde}: id repetido "${cid}"`);
        vistos.add(cid);
        const c: ControleBloco = { id: cid, tipo: bc.tipo as ControleBloco['tipo'], ids };
        const rot = textoCurto(bc.rotulo);
        if (rot) c.rotulo = rot;
        controles.push(c);
      });
    }
  }

  // as linhas da tabela só podem citar parâmetros existentes, com valor do tipo certo
  for (const linha of tabela) {
    for (const [k, v] of Object.entries(linha.valores)) {
      const p = porId.get(k);
      const onde = `tabela["${linha.id}"].${k}`;
      if (!p) erros.push(`${onde}: parâmetro inexistente`);
      else if (p.tipo === 'consulta') erros.push(`${onde}: uma consulta não pode ser sobrescrita pela tabela`);
      else if (p.tipo === 'linear' && p.formula !== undefined) erros.push(`${onde}: parâmetro calculado por fórmula`);
      else if ((p.tipo === 'linear' || p.tipo === 'rotacao') && !fin(v)) erros.push(`${onde}: número`);
      else if (p.tipo === 'inverter' && typeof v !== 'boolean') erros.push(`${onde}: booleano`);
      else if (p.tipo === 'visibilidade' && (typeof v !== 'string' || !p.estados.includes(v))) erros.push(`${onde}: um dos estados`);
      else if (p.tipo === 'texto' && (typeof v !== 'string' || v.length > (p.maxCaracteres ?? TEXTO_PADRAO_MAX))) erros.push(`${onde}: texto dentro de maxCaracteres`);
    }
  }

  // ---- elementos ----
  const estadosTodos = new Set<string>();
  for (const p of parametros) if (p.tipo === 'visibilidade') p.estados.forEach((e) => estadosTodos.add(e));
  const elementos: ElementoBloco[] = [];
  const elPorId = new Map<string, ElementoBloco>();
  const bruE = Array.isArray(r.elementos ?? []) ? ((r.elementos as unknown[] | undefined) ?? []) : null;
  if (!bruE) erros.push('elementos: lista');
  else if (bruE.length > LIMITES_DEFINICAO.elementos) erros.push(`elementos: no máximo ${LIMITES_DEFINICAO.elementos}`);
  else {
    bruE.forEach((be, i) => {
      const onde = `elementos[${i}]`;
      if (!simples(be)) return void erros.push(`${onde}: objeto`);
      const id = typeof be.id === 'string' ? be.id : '';
      if (!ID.test(id) || id === 'mestre') return void erros.push(`${onde}: id inválido "${String(be.id)}" ("mestre" é reservado)`);
      if (elPorId.has(id)) return void erros.push(`${onde}: id repetido "${id}"`);
      let geometria: ElementoBloco['geometria'] | null;
      if (be.geometria === '@guia' || be.geometria === '@acao') geometria = be.geometria;
      else geometria = validarGeometriaLocal(be.geometria);
      if (!geometria) return void erros.push(`${onde}: geometria inválida`);
      const estilo = clonarPlano(be.estilo);
      const propriedades = clonarPlano(be.propriedades);
      if (estilo === null || propriedades === null) return void erros.push(`${onde}: estilo/propriedades precisam ser objetos simples`);
      let estado: string[] | undefined;
      if (be.estado !== undefined) {
        const brutoEstado: unknown = be.estado;
        const lista = Array.isArray(brutoEstado) ? brutoEstado.filter((e): e is string => typeof e === 'string') : null;
        if (!lista || lista.length === 0 || lista.length !== (brutoEstado as unknown[]).length || lista.some((e) => !estadosTodos.has(e))) {
          return void erros.push(`${onde}: estado precisa listar estados de um parâmetro de visibilidade`);
        }
        estado = lista;
      }
      const el: ElementoBloco = { id, geometria };
      if (typeof be.camadaId === 'string' && be.camadaId) el.camadaId = be.camadaId;
      const nomeEl = textoCurto(be.nome);
      if (nomeEl) el.nome = nomeEl;
      if (estilo) el.estilo = estilo;
      if (propriedades) el.propriedades = propriedades;
      if (be.bloqueada === true) el.bloqueada = true;
      if (estado) el.estado = estado;
      if (be.auxiliar !== undefined && typeof be.auxiliar !== 'boolean') return void erros.push(`${onde}: auxiliar precisa ser booleano`);
      if (be.auxiliar === true) el.auxiliar = true;
      if (be.fixo !== undefined && typeof be.fixo !== 'boolean') return void erros.push(`${onde}: fixo precisa ser booleano`);
      if (be.fixo === true) el.fixo = true;
      elementos.push(el);
      elPorId.set(id, el);
    });
  }

  // ---- ações ----
  const acoes: AcaoBloco[] = [];
  const geradores = new Map<string, number>();
  const brutasA = Array.isArray(r.acoes ?? []) ? ((r.acoes as unknown[] | undefined) ?? []) : null;
  if (!brutasA) erros.push('acoes: lista');
  else if (brutasA.length > LIMITES_DEFINICAO.acoes) erros.push(`acoes: no máximo ${LIMITES_DEFINICAO.acoes}`);
  else {
    brutasA.forEach((ba, i) => {
      const onde = `acoes[${i}]`;
      if (!simples(ba)) return void erros.push(`${onde}: objeto`);
      const lista = (v: unknown): string[] | null =>
        Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && elPorId.has(x)) ? (v as string[]) : null;
      const paramDe = (tipo: ParametroBloco['tipo']): string | null =>
        typeof ba.parametro === 'string' && porId.get(ba.parametro)?.tipo === tipo ? ba.parametro : null;
      const gera = (v: unknown): string | null => {
        if (typeof v !== 'string' || elPorId.get(v)?.geometria !== '@acao') return null;
        geradores.set(v, (geradores.get(v) ?? 0) + 1);
        return v;
      };
      const base = ba.base === undefined ? undefined : par(ba.base);
      if (base === null) return void erros.push(`${onde}: base precisa ser [x, y]`);
      switch (ba.tipo) {
        case 'mover': {
          const els = lista(ba.elementos);
          const parametro = paramDe('linear');
          const direcao = par(ba.direcao);
          if (!els || !parametro || !direcao) return void erros.push(`${onde} (mover): elementos existentes, parametro linear e direcao [x, y]`);
          acoes.push({ tipo: 'mover', elementos: els, parametro, direcao });
          break;
        }
        case 'escalar': {
          const els = lista(ba.elementos);
          const parametro = paramDe('linear');
          if (!els || !parametro) return void erros.push(`${onde} (escalar): elementos existentes e parametro linear`);
          acoes.push(base ? { tipo: 'escalar', elementos: els, parametro, base } : { tipo: 'escalar', elementos: els, parametro });
          break;
        }
        case 'girar': {
          const els = lista(ba.elementos);
          const parametro = paramDe('rotacao');
          if (!els || !parametro) return void erros.push(`${onde} (girar): elementos existentes e parametro de rotacao`);
          acoes.push(base ? { tipo: 'girar', elementos: els, parametro, base } : { tipo: 'girar', elementos: els, parametro });
          break;
        }
        case 'inverter': {
          const els = lista(ba.elementos);
          const parametro = paramDe('inverter');
          if (!els || !parametro || (ba.eixo !== 'horizontal' && ba.eixo !== 'vertical')) {
            return void erros.push(`${onde} (inverter): elementos existentes, parametro "inverter" e eixo "horizontal"/"vertical"`);
          }
          acoes.push(base ? { tipo: 'inverter', elementos: els, parametro, eixo: ba.eixo, base } : { tipo: 'inverter', elementos: els, parametro, eixo: ba.eixo });
          break;
        }
        case 'matriz': {
          if (typeof ba.elemento !== 'string' || !elPorId.has(ba.elemento)) return void erros.push(`${onde} (matriz): elemento inexistente`);
          if (ba.modo !== 'retangular' && ba.modo !== 'ao-longo-da-guia') return void erros.push(`${onde} (matriz): modo "retangular" ou "ao-longo-da-guia"`);
          if (ba.modo === 'ao-longo-da-guia' && guia !== 'linha') return void erros.push(`${onde} (matriz): "ao-longo-da-guia" exige guia de linha`);
          if (!exprValida(ba.passo)) return void erros.push(`${onde} (matriz): passo inválido`);
          for (const k of ['contagem', 'linhas', 'passoLinha', 'inicio'] as const) {
            if (ba[k] !== undefined && !exprValida(ba[k])) return void erros.push(`${onde} (matriz): ${k} inválido`);
          }
          if (ba.modo === 'retangular' && ba.contagem === undefined) return void erros.push(`${onde} (matriz): "retangular" exige contagem`);
          const a: AcaoBloco = { tipo: 'matriz', elemento: ba.elemento, modo: ba.modo, passo: ba.passo };
          if (ba.contagem !== undefined) a.contagem = ba.contagem as Expr;
          if (ba.linhas !== undefined) a.linhas = ba.linhas as Expr;
          if (ba.passoLinha !== undefined) a.passoLinha = ba.passoLinha as Expr;
          if (ba.inicio !== undefined) a.inicio = ba.inicio as Expr;
          if (ba.alinhar === false) a.alinhar = false;
          acoes.push(a);
          break;
        }
        case 'deslocar-paralelo': {
          const de = ba.de === '@guia' ? (guia === 'ponto' ? null : '@guia') : (typeof ba.de === 'string' && elPorId.has(ba.de) ? ba.de : null);
          const lados = Array.isArray(ba.lados) && ba.lados.length > 0 && ba.lados.every((l) => l === 'esquerda' || l === 'direita') && new Set(ba.lados).size === ba.lados.length
            ? (ba.lados as Array<'esquerda' | 'direita'>) : null;
          const g = gera(ba.gera);
          if (!de || !lados || !g || !exprValida(ba.distancia)) {
            return void erros.push(`${onde} (deslocar-paralelo): de ("@guia" com guia linha/poligono, ou elemento), distancia, lados e gera (elemento "@acao")`);
          }
          acoes.push({ tipo: 'deslocar-paralelo', de, distancia: ba.distancia, lados, gera: g });
          break;
        }
        case 'dividir': {
          const de = ba.de === '@guia' ? (guia === 'poligono' ? '@guia' : null) : (typeof ba.de === 'string' && elPorId.has(ba.de) ? ba.de : null);
          const g = gera(ba.gera);
          const temQtd = ba.partes !== undefined || ba.comprimento !== undefined;
          const ok = de && g && temQtd && [ba.partes, ba.comprimento, ba.angulo, ba.maximo].every((x) => x === undefined || exprValida(x));
          if (!ok) return void erros.push(`${onde} (dividir): de ("@guia" com guia poligono, ou elemento), partes ou comprimento, e gera (elemento "@acao")`);
          const a: AcaoBloco = { tipo: 'dividir', de: de as string, gera: g as string };
          if (ba.partes !== undefined) a.partes = ba.partes as Expr;
          if (ba.comprimento !== undefined) a.comprimento = ba.comprimento as Expr;
          if (ba.angulo !== undefined) a.angulo = ba.angulo as Expr;
          if (ba.maximo !== undefined) a.maximo = ba.maximo as Expr;
          acoes.push(a);
          break;
        }
        case 'esticar':
        case 'esticar-polar': {
          const polar = ba.tipo === 'esticar-polar';
          const els = lista(ba.elementos);
          const jn = Array.isArray(ba.janela) && ba.janela.length === 4 && ba.janela.every(fin) ? (ba.janela as number[]) : null;
          const campos: Array<'dx' | 'dy' | 'distancia' | 'angulo'> = polar ? ['distancia', 'angulo'] : ['dx', 'dy'];
          const exprOk = campos.every((k) => ba[k] === undefined || exprValida(ba[k]));
          const algum = campos.some((k) => ba[k] !== undefined);
          if (!els || !jn || !exprOk || !algum) {
            return void erros.push(`${onde} (${ba.tipo}): elementos existentes, janela [x0, y0, x1, y1] finita e ${polar ? 'distancia ou angulo' : 'dx ou dy'} (expressões válidas)`);
          }
          const janela: [number, number, number, number] = [Math.min(jn[0], jn[2]), Math.min(jn[1], jn[3]), Math.max(jn[0], jn[2]), Math.max(jn[1], jn[3])];
          const a: AcaoBloco = polar ? { tipo: 'esticar-polar', elementos: els, janela } : { tipo: 'esticar', elementos: els, janela };
          for (const k of campos) if (ba[k] !== undefined) (a as unknown as Record<string, unknown>)[k] = ba[k];
          if (polar && base) (a as { base?: Par }).base = base;
          acoes.push(a);
          break;
        }
        case 'corredor': {
          const de = ba.de === '@guia' ? (guia === 'linha' ? '@guia' : null) : (typeof ba.de === 'string' && elPorId.has(ba.de) ? ba.de : null);
          const g = gera(ba.gera);
          const opcionais = [ba.deslocamento, ba.limiteMitra].every((x) => x === undefined || exprValida(x));
          if (!de || !g || !exprValida(ba.largura) || !opcionais) {
            return void erros.push(`${onde} (corredor): de ("@guia" com guia linha, ou elemento de linha), largura, gera (elemento "@acao") e, se houver, deslocamento e limiteMitra válidos`);
          }
          const a: AcaoBloco = { tipo: 'corredor', de, largura: ba.largura, gera: g };
          if (ba.deslocamento !== undefined) a.deslocamento = ba.deslocamento as Expr;
          if (ba.limiteMitra !== undefined) a.limiteMitra = ba.limiteMitra as Expr;
          acoes.push(a);
          break;
        }
        default:
          erros.push(`${onde}: tipo de ação desconhecido "${String(ba.tipo)}"`);
      }
    });
  }
  for (const el of elementos) {
    if (el.geometria !== '@acao') continue;
    const n = geradores.get(el.id) ?? 0;
    if (n === 0) erros.push(`elemento "${el.id}": geometria "@acao" sem nenhuma ação que o gere`);
    if (n > 1) erros.push(`elemento "${el.id}": gerado por mais de uma ação`);
  }

  // ---- variáveis da guia (@area...) e {marcadores} só podem citar o que existe ----
  const doTipoDaGuia = new Set(VARIAVEIS_DA_GUIA[guia] ?? []);
  const confereVariaveis = (onde: string, e: unknown): void => {
    if (typeof e !== 'string') return;
    for (const m of e.matchAll(/@[A-Za-z_][A-Za-z0-9_]*/g)) {
      if (!doTipoDaGuia.has(m[0])) erros.push(`${onde}: variável "${m[0]}" não existe numa guia "${guia}" (${[...doTipoDaGuia].join(', ') || 'nenhuma'})`);
    }
  };
  parametros.forEach((p, i) => {
    if (p.tipo === 'linear') confereVariaveis(`parametros[${i}].formula`, p.formula);
  });
  acoes.forEach((a, i) => {
    const campos: string[] = ['passo', 'contagem', 'linhas', 'passoLinha', 'inicio', 'distancia', 'partes', 'comprimento', 'angulo', 'maximo', 'largura', 'dx', 'dy', 'deslocamento', 'limiteMitra'];
    for (const k of campos) confereVariaveis(`acoes[${i}].${k}`, (a as unknown as Record<string, unknown>)[k]);
  });
  const marcadoresPermitidos = new Set<string>(['chave', 'n', ...porId.keys(), ...doTipoDaGuia]);
  const confereMarcadores = (onde: string, texto: unknown): void => {
    if (typeof texto !== 'string') return;
    for (const nomeM of marcadoresDoTexto(texto)) {
      if (!marcadoresPermitidos.has(nomeM)) erros.push(`${onde}: "{${nomeM}}" não é a chave, n, um parâmetro nem uma variável da guia`);
    }
    for (const d of deslocamentosDeIndice(texto)) {
      const p = porId.get(d);
      if (p && (p.tipo === 'texto' || p.tipo === 'inverter')) {
        erros.push(`${onde}: deslocamento "{n+...}" exige parâmetro numérico, mas "${d}" é "${p.tipo}"`);
      }
    }
  };
  const percorrer = (onde: string, v: unknown, nivel: number): void => {
    if (typeof v === 'string') confereMarcadores(onde, v);
    else if (nivel < 6 && Array.isArray(v)) v.forEach((x, i) => percorrer(`${onde}[${i}]`, x, nivel + 1));
    else if (nivel < 6 && simples(v)) for (const k of Object.keys(v)) percorrer(`${onde}.${k}`, v[k], nivel + 1);
  };
  for (const el of elementos) {
    confereMarcadores(`elemento "${el.id}".nome`, el.nome);
    percorrer(`elemento "${el.id}".propriedades`, el.propriedades, 0);
    if (typeof el.geometria === 'object' && el.geometria.tipo === 'Text') confereMarcadores(`elemento "${el.id}".geometria.texto`, el.geometria.texto);
  }

  if (erros.length > 0 || !pontoBase) return { ok: false, erros };
  const definicao: DefinicaoBloco = {
    nome, versao: versao as number, unidade: ehUnidadeBloco(r.unidade) ? r.unidade : 'm', pontoBase, guia,
    comportamento: { escalaUniforme: comp.escalaUniforme === true, permitirExplodir: comp.permitirExplodir !== false },
    parametros, elementos, acoes,
    politicas: { selecao: politicas.selecao === 'membro' ? 'membro' : 'grupo', exclusaoMembro: politicas.exclusaoMembro === 'permitir' ? 'permitir' : 'recusar' }
  };
  const descricao = textoCurto(r.descricao, 2000);
  if (descricao) definicao.descricao = descricao;
  if (tabela.length > 0) definicao.tabela = tabela;
  if (controles.length > 0) definicao.controles = controles;
  return { ok: true, definicao, erros };
}

// ---------- valores dos parâmetros ----------

export interface ParametrosSaneados {
  /** Todos os parâmetros, com padrão aplicado, faixa respeitada e fórmulas calculadas. */
  valores: ValoresParametros;
  /** Os valores numéricos (linear, rotação e inverter como 0/1), para as expressões das ações. */
  numeros: Record<string, number>;
  avisos: string[];
}

function limitar(p: { min?: number; max?: number }, n: number): number {
  let v = n;
  if (fin(p.min) && v < p.min) v = p.min;
  if (fin(p.max) && v > p.max) v = p.max;
  return v;
}

function valorDoParametro(def: DefinicaoBloco, p: ParametroBloco, v: unknown): { valor: number | string | boolean; usouPadrao: boolean } {
  switch (p.tipo) {
    case 'linear':
    case 'rotacao': {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? avaliarExpr(v) : null;
      return fin(n) ? { valor: limitar(p, n), usouPadrao: false } : { valor: p.padrao, usouPadrao: true };
    }
    case 'inverter':
      return typeof v === 'boolean' ? { valor: v, usouPadrao: false } : { valor: p.padrao, usouPadrao: true };
    case 'visibilidade':
      return typeof v === 'string' && p.estados.includes(v) ? { valor: v, usouPadrao: false } : { valor: p.padrao, usouPadrao: true };
    case 'consulta':
      return typeof v === 'string' && !!def.tabela?.some((l) => l.id === v) ? { valor: v, usouPadrao: false } : { valor: p.padrao, usouPadrao: true };
    case 'texto':
      return typeof v === 'string' ? { valor: textoDoParametro(v, p.maxCaracteres ?? TEXTO_PADRAO_MAX), usouPadrao: false } : { valor: p.padrao, usouPadrao: true };
  }
}

/**
 * Os valores que o usuário (ou a tabela) controla: tudo menos os parâmetros calculados por fórmula. É isto que entra na
 * assinatura do bloco: o calculado deriva do resto, da guia e da definição, e não deve mudar a assinatura sozinho.
 */
export function valoresDeEntrada(def: DefinicaoBloco, valores: ValoresParametros): ValoresParametros {
  const saida: ValoresParametros = {};
  for (const p of def.parametros) {
    if (p.tipo === 'linear' && p.formula !== undefined) continue;
    if (Object.prototype.hasOwnProperty.call(valores, p.id)) saida[p.id] = valores[p.id];
  }
  return saida;
}

/** Saneia os valores de fora contra o esquema. Nunca lança; o que for inválido vira o padrão (com aviso). */
export function sanearParametros(def: DefinicaoBloco, bruto: unknown, extras: Readonly<Record<string, number>> = {}): ParametrosSaneados {
  const avisos: string[] = [];
  const valores: ValoresParametros = {};
  const numeros: Record<string, number> = {};
  const porId = new Map(def.parametros.map((p) => [p.id, p] as const));
  const dados = sanearValores(bruto) ?? {};
  const calculado = (p: ParametroBloco): boolean => p.tipo === 'linear' && p.formula !== undefined;

  for (const p of def.parametros) {
    if (calculado(p)) continue;
    const bruta = Object.prototype.hasOwnProperty.call(dados, p.id) ? dados[p.id] : undefined;
    const r = valorDoParametro(def, p, bruta);
    if (r.usouPadrao && bruta !== undefined) avisos.push(`parâmetro "${p.id}": valor inválido, usei o padrão`);
    valores[p.id] = r.valor;
  }
  // consulta (Lookup): a linha escolhida sobrescreve os parâmetros que nomeia
  for (const p of def.parametros) {
    if (p.tipo !== 'consulta') continue;
    const linha = def.tabela?.find((l) => l.id === valores[p.id]);
    if (!linha) continue;
    for (const [k, v] of Object.entries(linha.valores)) {
      const alvo = porId.get(k);
      if (!alvo || alvo.tipo === 'consulta' || calculado(alvo)) continue;
      valores[k] = valorDoParametro(def, alvo, v).valor;
    }
  }
  const numerar = (p: ParametroBloco): void => {
    const v = valores[p.id];
    if (typeof v === 'number') numeros[p.id] = v;
    else if (typeof v === 'boolean') numeros[p.id] = v ? 1 : 0;
    // visibilidade e consulta entram nas fórmulas pela posição (0, 1, 2...) do estado / da linha escolhida
    else if (p.tipo === 'visibilidade') numeros[p.id] = Math.max(0, p.estados.indexOf(String(v)));
    else if (p.tipo === 'consulta') numeros[p.id] = Math.max(0, (def.tabela ?? []).findIndex((l) => l.id === v));
  };
  for (const p of def.parametros) if (!calculado(p)) numerar(p);
  // fórmulas, na ordem de declaração (uma pode usar as anteriores)
  for (const p of def.parametros) {
    if (p.tipo !== 'linear' || p.formula === undefined) continue;
    const n = avaliarExpr(p.formula, { ...numeros, ...extras });
    if (n === null) {
      // sem as variáveis da guia (inspetor, regeração parcial) a fórmula não fecha: vale o último valor calculado, se houver
      const guardado = Object.prototype.hasOwnProperty.call(dados, p.id) ? dados[p.id] : undefined;
      if (typeof guardado === 'number' && Number.isFinite(guardado)) valores[p.id] = limitar(p, guardado);
      else {
        avisos.push(`parâmetro "${p.id}": fórmula inválida, usei o padrão`);
        valores[p.id] = p.padrao;
      }
    } else valores[p.id] = limitar(p, n);
    numerar(p);
  }
  return { valores, numeros, avisos };
}
