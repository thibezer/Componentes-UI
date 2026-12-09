/*
 * Reconciliação e merge de 3 vias (L2, puro). Casa as feições que já existem no grupo com as geradas, por chave estável
 * `(papel, chave)` e não por ordem: mudar a quantidade de lotes não embaralha atributos. Em cada campo que o gerador
 * produz (camada, bloqueio, nome, cada chave de estilo e de propriedade gerada), o valor atual é comparado com o hash do
 * último gerado (`grupo_gerado`): igual = recebe o novo gerado; diferente = ajuste do usuário, mantido. Propriedades que o
 * gerador não produz (ex.: "proprietário") nunca são tocadas. Nunca lança.
 */
import type { Feicao } from '../feature_types';
import { feicoesEquivalentes } from '../feature_adapters';
import { hashDe } from './hash';
import { escreverMarcas, lerMarcasDeBloco } from './marcas';
import type { MarcasBloco, MembroGerado, ResultadoReconciliacao } from './tipos';

const SEM_VALOR = '∅';

export function idDoMembro(grupoId: string, papel: string, chave: string): string {
  return `${grupoId}:${papel}:${chave}`;
}

const hashCampo = (v: unknown): string => (v === undefined ? SEM_VALOR : hashDe(v));

/** Valores gerados por campo (a "terceira via"). */
function camposGerados(g: MembroGerado, camadaPadrao: string): Map<string, unknown> {
  const m = new Map<string, unknown>();
  m.set('camadaId', g.camadaId ?? camadaPadrao);
  m.set('bloqueada', !!g.bloqueada);
  if (g.nome !== undefined) m.set('nome', g.nome);
  for (const k of Object.keys(g.estilo ?? {})) {
    const v = (g.estilo as Record<string, unknown>)[k];
    if (v !== undefined) m.set(`estilo:${k}`, v);
  }
  for (const k of Object.keys(g.propriedades ?? {})) {
    if (k === 'nome' || k.startsWith('grupo_')) continue;
    const v = (g.propriedades as Record<string, unknown>)[k];
    if (v !== undefined) m.set(`prop:${k}`, v);
  }
  return m;
}

function valorAtual(f: Feicao, campo: string): unknown {
  if (campo === 'camadaId') return f.camadaId;
  if (campo === 'bloqueada') return !!f.bloqueada;
  if (campo === 'nome') return f.propriedades?.nome;
  if (campo.startsWith('estilo:')) return (f.estilo as Record<string, unknown> | undefined)?.[campo.slice(7)];
  return f.propriedades?.[campo.slice(5)];
}

interface Decisao {
  valor: unknown;
}

function decidir(campo: string, gerado: unknown, atual: unknown, baseline: string | undefined, nomeAuto: boolean): Decisao {
  const hAtual = hashCampo(atual);
  if (baseline === undefined) {
    // dado sem baseline (legado ou 1ª vez): só o nome marcado como automático é seguro sobrescrever; o resto, o que o
    // usuário já tem fica (conservador), exceto o que está vazio ou já é igual ao gerado
    if (campo === 'nome' && nomeAuto) return { valor: gerado };
    if (atual === undefined || hAtual === hashCampo(gerado)) return { valor: gerado };
    return { valor: atual };
  }
  return { valor: hAtual === baseline ? gerado : atual };
}

function aplicarCampo(f: Feicao, campo: string, valor: unknown): void {
  if (campo === 'camadaId') f.camadaId = String(valor);
  else if (campo === 'bloqueada') {
    if (valor) f.bloqueada = true;
    else delete f.bloqueada;
  } else if (campo === 'nome') {
    if (valor === undefined) delete f.propriedades.nome;
    else f.propriedades.nome = valor;
  } else if (campo.startsWith('estilo:')) {
    const k = campo.slice(7);
    const estilo = { ...(f.estilo ?? {}) } as Record<string, unknown>;
    if (valor === undefined) delete estilo[k];
    else estilo[k] = valor;
    if (Object.keys(estilo).length > 0) f.estilo = estilo;
    else delete f.estilo;
  } else {
    const k = campo.slice(5);
    if (valor === undefined) delete f.propriedades[k];
    else f.propriedades[k] = valor;
  }
}

export interface EntradaReconciliacao {
  grupoId: string;
  /** Nome da definição. */
  tipo: string;
  versao: number;
  /** Camada dos membros cujo elemento não diz uma (a do mestre). */
  camadaPadrao: string;
  /** Membros que já existem no grupo (sem o mestre). */
  existentes: readonly Feicao[];
  gerados: readonly MembroGerado[];
  /** Responde se um id já é de outra feição fora do grupo (para não colidir). */
  idOcupado?: (id: string) => boolean;
}

const chaveDe = (papel: string, chave: string): string => `${papel}\u0000${chave}`;

/** Reconcilia. Os `Feicao` devolvidos são novos (os de entrada não são alterados). */
export function reconciliar(e: EntradaReconciliacao): ResultadoReconciliacao {
  const r: ResultadoReconciliacao = { criados: [], atualizados: [], removidos: [], orfaos: [] };
  const existentes = e.existentes.map((f) => ({ f, m: lerMarcasDeBloco(f) })).filter((x): x is { f: Feicao; m: MarcasBloco } => !!x.m && x.m.grupoId === e.grupoId);

  // 1. casa por (papel, chave); membros legados (sem chave) casam por ordem com as chaves ainda livres do mesmo papel
  const porChave = new Map<string, { f: Feicao; m: MarcasBloco }>();
  const semChave: Array<{ f: Feicao; m: MarcasBloco }> = [];
  for (const x of existentes) {
    if (x.m.chave === undefined) semChave.push(x);
    else porChave.set(chaveDe(x.m.papel, x.m.chave), x);
  }
  const par = new Map<MembroGerado, { f: Feicao; m: MarcasBloco }>();
  const usados = new Set<{ f: Feicao; m: MarcasBloco }>();
  for (const g of e.gerados) {
    const x = porChave.get(chaveDe(g.elemento, g.chave));
    if (x && !usados.has(x)) {
      par.set(g, x);
      usados.add(x);
    }
  }
  const legados = semChave.filter((x) => !usados.has(x));
  for (const g of e.gerados) {
    if (par.has(g)) continue;
    const i = legados.findIndex((x) => x.m.papel === g.elemento && !usados.has(x));
    if (i >= 0) {
      par.set(g, legados[i]);
      usados.add(legados[i]);
    }
  }

  // 2. cria / atualiza
  const idsNovos = new Set<string>();
  for (const g of e.gerados) {
    const camada = g.camadaId ?? e.camadaPadrao;
    const campos = camposGerados(g, e.camadaPadrao);
    const x = par.get(g);

    if (!x) {
      let id = idDoMembro(e.grupoId, g.elemento, g.chave);
      for (let n = 2; (e.idOcupado?.(id) || idsNovos.has(id)) && n < 1000; n++) id = `${idDoMembro(e.grupoId, g.elemento, g.chave)}~${n}`;
      idsNovos.add(id);
      const gerado: Record<string, string> = {};
      for (const [k, v] of campos) gerado[k] = hashCampo(v);
      const props: Record<string, unknown> = { ...(g.propriedades ?? {}) };
      if (g.nome !== undefined) props.nome = g.nome;
      const f: Feicao = { id, camadaId: camada, geometria: g.geometria, propriedades: {} };
      if (g.estilo) f.estilo = { ...g.estilo };
      if (g.bloqueada) f.bloqueada = true;
      f.propriedades = escreverMarcas(props, { grupoId: e.grupoId, tipo: e.tipo, papel: g.elemento, chave: g.chave, versao: e.versao, gerado });
      r.criados.push(f);
      continue;
    }

    const novo: Feicao = {
      ...x.f,
      geometria: g.geometria,
      propriedades: { ...x.f.propriedades },
      ...(x.f.estilo ? { estilo: { ...x.f.estilo } } : {})
    };
    const nomeAuto = x.f.propriedades?.nome_auto === true;
    const baseline = x.m.gerado;
    const gerado: Record<string, string> = {};
    const todos = new Set<string>([...campos.keys(), ...Object.keys(baseline ?? {})]);
    for (const campo of todos) {
      const gen = campos.get(campo);
      const d = decidir(campo, gen, valorAtual(x.f, campo), baseline?.[campo], nomeAuto);
      aplicarCampo(novo, campo, d.valor);
      if (gen !== undefined) gerado[campo] = hashCampo(gen);
    }
    delete novo.propriedades.nome_auto;
    novo.propriedades = escreverMarcas(novo.propriedades, {
      grupoId: e.grupoId, tipo: e.tipo, papel: g.elemento, chave: g.chave, versao: e.versao, gerado
    });
    if (feicoesEquivalentes(x.f, novo)) continue;
    if (novo.camadaId !== x.f.camadaId) {
      r.removidos.push({ camadaId: x.f.camadaId, id: x.f.id });
      r.criados.push(novo);
    } else {
      r.atualizados.push(novo);
    }
  }

  // 3. sobras antigas: saem, exceto as bloqueadas (ficam, marcadas)
  for (const x of existentes) {
    if (usados.has(x)) continue;
    if (x.f.bloqueada) {
      const orf: Feicao = { ...x.f, propriedades: { ...x.f.propriedades, grupo_orfao: true } };
      if (!feicoesEquivalentes(x.f, orf)) r.atualizados.push(orf);
      r.orfaos.push(orf);
    } else {
      r.removidos.push({ camadaId: x.f.camadaId, id: x.f.id });
    }
  }
  return r;
}
