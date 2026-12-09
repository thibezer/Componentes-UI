/*
 * Instâncias (L2, puro): inserir e regerar um bloco, juntando avaliação, reconciliação e marcas. É o que o canvas chama; não
 * escreve em lugar nenhum: devolve as feições e o diff para quem grava (o repositório do canvas, o app, um teste).
 * Nunca lança.
 */
import type { EstiloFeicao, Feicao, GeometriaFeicao } from '../feature_types';
import { sanearParametros, valoresDeEntrada } from './esquema';
import { assinaturaGeometria, hashDe } from './hash';
import { avaliarBloco } from './avaliar';
import { ehMestre, escreverMarcas, lerMarcasDeBloco, PAPEL_MESTRE, sanearXf } from './marcas';
import { reconciliar } from './reconciliar';
import type {
  DefinicaoBloco, ErroBloco, MembroGerado, OpcoesAvaliacao, ResultadoReconciliacao, TransformacaoInstancia, ValoresParametros
} from './tipos';

export interface EntradaInserir {
  grupoId: string;
  /** Id do mestre (padrão: o `grupoId`). */
  mestreId?: string;
  camadaId: string;
  /** O ponto de inserção, a linha-guia ou o polígono-guia, conforme `def.guia`. */
  guia: GeometriaFeicao;
  parametros?: unknown;
  xf?: TransformacaoInstancia;
  /** Propriedades do mestre além das marcas (nome, dados do app...). */
  propriedades?: Record<string, unknown>;
  estilo?: EstiloFeicao;
}

export type ResultadoInserir = { ok: true; mestre: Feicao; membros: Feicao[]; avisos: string[] } | ErroBloco;

export type ResultadoRegerar =
  | { ok: true; regerou: boolean; mestre: Feicao; reconciliacao: ResultadoReconciliacao; avisos: string[] }
  | ErroBloco;

export interface OpcoesRegerar extends OpcoesAvaliacao {
  /** Regera mesmo com a assinatura igual. */
  forcar?: boolean;
  idOcupado?: (id: string) => boolean;
}

const erro = (motivo: ErroBloco['motivo'], detalhe: string): ErroBloco => ({ ok: false, motivo, detalhe });

/**
 * Assinatura do que determina os membros: geometria do mestre, parâmetros saneados, versão e transformação. Os parâmetros
 * calculados por fórmula ficam de fora: derivam dos demais, da guia e da definição.
 */
export function assinaturaDoBloco(def: DefinicaoBloco, guia: GeometriaFeicao, valores: ValoresParametros, xf?: TransformacaoInstancia): string {
  return hashDe({ g: assinaturaGeometria(guia), v: valoresDeEntrada(def, valores), ver: def.versao, xf: sanearXf(xf) ?? null });
}

/** O mestre mudou desde a última geração (ou nunca foi gerado pelo kit)? Renomear, recolorir, bloquear e trocar de camada não contam. */
export function precisaRegerar(def: DefinicaoBloco, mestre: Feicao): boolean {
  try {
    const m = lerMarcasDeBloco(mestre);
    if (!m || !ehMestre(m)) return false;
    const { valores } = sanearParametros(def, m.params);
    return m.sig !== assinaturaDoBloco(def, mestre.geometria, valores, m.xf) || m.versao !== def.versao;
  } catch {
    return false;
  }
}

/** Insere um bloco novo: o mestre e todos os membros gerados. */
export function inserirBloco(def: DefinicaoBloco, entrada: EntradaInserir, opcoes: OpcoesAvaliacao & { idOcupado?: (id: string) => boolean } = {}): ResultadoInserir {
  try {
    if (!entrada || typeof entrada.grupoId !== 'string' || !entrada.grupoId.trim()) return erro('definicao-invalida', 'grupoId obrigatório');
    if (typeof entrada.camadaId !== 'string' || !entrada.camadaId) return erro('definicao-invalida', 'camadaId obrigatório');
    const a = avaliarBloco(def, { guia: entrada.guia, parametros: entrada.parametros, xf: entrada.xf }, opcoes);
    if (!a.ok) return a;
    const xf = sanearXf(entrada.xf);
    const mestre: Feicao = {
      id: entrada.mestreId ?? entrada.grupoId,
      camadaId: entrada.camadaId,
      geometria: entrada.guia,
      propriedades: escreverMarcas(entrada.propriedades, {
        grupoId: entrada.grupoId, tipo: def.nome, papel: PAPEL_MESTRE, versao: def.versao, params: a.valores,
        ...(xf && def.guia === 'ponto' ? { xf } : {}),
        sig: assinaturaDoBloco(def, entrada.guia, a.valores, xf)
      })
    };
    if (entrada.estilo) mestre.estilo = { ...entrada.estilo };
    const r = reconciliar({
      grupoId: entrada.grupoId, tipo: def.nome, versao: def.versao, camadaPadrao: entrada.camadaId,
      existentes: [], gerados: a.membros, idOcupado: opcoes.idOcupado
    });
    return { ok: true, mestre, membros: r.criados, avisos: a.avisos };
  } catch (e) {
    return erro('erro-inesperado', e instanceof Error ? e.message : String(e));
  }
}

/**
 * Regera o bloco a partir do mestre atual. Sem mudança (mesma assinatura) e sem `forcar`, não faz nada (`regerou: false`).
 * `existentes` são os membros que já estão no grupo (qualquer camada); o resultado diz o que criar, atualizar e remover.
 */
export function regerarBloco(def: DefinicaoBloco, mestre: Feicao, existentes: readonly Feicao[], opcoes: OpcoesRegerar = {}): ResultadoRegerar {
  try {
    const m = lerMarcasDeBloco(mestre);
    if (!m || !ehMestre(m)) return erro('definicao-invalida', 'a feição não é o mestre de um bloco');
    if (m.tipo !== def.nome) return erro('definicao-invalida', `o mestre é do bloco "${m.tipo}", não de "${def.nome}"`);
    const { valores } = sanearParametros(def, m.params);
    const sig = assinaturaDoBloco(def, mestre.geometria, valores, m.xf);
    if (!opcoes.forcar && m.sig === sig && m.versao === def.versao) {
      return { ok: true, regerou: false, mestre, reconciliacao: { criados: [], atualizados: [], removidos: [], orfaos: [] }, avisos: [] };
    }
    const a = avaliarBloco(def, { guia: mestre.geometria, parametros: m.params, xf: m.xf }, opcoes);
    if (!a.ok) return a;
    const reconciliacao = reconciliar({
      grupoId: m.grupoId, tipo: def.nome, versao: def.versao, camadaPadrao: mestre.camadaId,
      existentes, gerados: a.membros as MembroGerado[], idOcupado: opcoes.idOcupado
    });
    const novo: Feicao = {
      ...mestre,
      propriedades: escreverMarcas(mestre.propriedades, {
        grupoId: m.grupoId, tipo: def.nome, papel: PAPEL_MESTRE, versao: def.versao, params: a.valores,
        ...(m.xf && def.guia === 'ponto' ? { xf: m.xf } : {}), sig
      })
    };
    return { ok: true, regerou: true, mestre: novo, reconciliacao, avisos: a.avisos };
  } catch (e) {
    return erro('erro-inesperado', e instanceof Error ? e.message : String(e));
  }
}

/**
 * O mestre com valores novos de parâmetros (saneados e mesclados aos atuais). A regeração acontece em `regerarBloco`
 * (a assinatura muda). Vários parâmetros de uma vez = uma mudança só.
 */
export function mestreComParametros(def: DefinicaoBloco, mestre: Feicao, parciais: unknown): Feicao | null {
  try {
    const m = lerMarcasDeBloco(mestre);
    if (!m || !ehMestre(m)) return null;
    const { valores } = sanearParametros(def, { ...(m.params ?? {}), ...((parciais && typeof parciais === 'object') ? parciais as Record<string, unknown> : {}) });
    return {
      ...mestre,
      propriedades: escreverMarcas(mestre.propriedades, {
        grupoId: m.grupoId, tipo: m.tipo, papel: PAPEL_MESTRE, versao: m.versao, params: valores,
        ...(m.xf ? { xf: m.xf } : {}), ...(m.sig ? { sig: m.sig } : {})
      })
    };
  } catch {
    return null;
  }
}

/**
 * O mestre com a transformação da instância trocada (rotação, escala, espelho; só vale para guia de ponto).
 * Mescla com a atual: `{ rotacao: 30 }` mantém a escala. A regeração acontece em `regerarBloco` (a assinatura muda).
 */
export function mestreComTransformacao(def: DefinicaoBloco, mestre: Feicao, parcial: unknown): Feicao | null {
  try {
    const m = lerMarcasDeBloco(mestre);
    if (!m || !ehMestre(m) || def.guia !== 'ponto') return null;
    const xf = sanearXf({ ...(m.xf ?? {}), ...((parcial && typeof parcial === 'object') ? parcial as Record<string, unknown> : {}) });
    return {
      ...mestre,
      propriedades: escreverMarcas(mestre.propriedades, {
        grupoId: m.grupoId, tipo: m.tipo, papel: PAPEL_MESTRE, versao: m.versao,
        ...(m.params ? { params: m.params } : {}), ...(xf ? { xf } : {}), ...(m.sig ? { sig: m.sig } : {})
      })
    };
  } catch {
    return null;
  }
}
