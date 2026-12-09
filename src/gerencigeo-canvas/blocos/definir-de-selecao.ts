/*
 * Definir bloco a partir da seleção (L2, puro): o BLOCK do CAD. Pega as feições escolhidas e um ponto base e devolve a
 * definição JSON (um elemento por feição, em metros relativos ao ponto base). Retain / Convert to block / Delete decidem o que
 * acontece com os originais; quem grava (o canvas, o app) aplica o patch. Nunca lança.
 */
import type { Feicao, Par } from '../feature_types';
import { ESPACO_GEOGRAFICO } from '../espaco/espaco_geografico';
import type { Espaco } from '../espaco/espaco_tipos';
import { LIMITES_DEFINICAO, validarDefinicao } from './esquema';
import { inserirBloco } from './instancia';
import { lerMarcasDeBloco, semMarcasDeBloco } from './marcas';
import { mapaParaLocal, mapearGeometria } from './transformacao';
import { ehUnidadeBloco, metrosPorUnidade } from './unidade';
import type { DefinicaoBloco, ElementoBloco, UnidadeBloco } from './tipos';

/** O que fazer com as feições originais: `manter` (Retain), `converter` (Convert to block) ou `apagar` (Delete). */
export type DestinoOriginais = 'manter' | 'converter' | 'apagar';

export interface OpcoesDefinirDeSelecao {
  /** Nome único do bloco. */
  nome: string;
  /** Ponto de inserção, no espaço do mapa (`[lat, lon]` no geográfico). Vira a origem da definição. */
  pontoBase: Par;
  /** Padrão `manter`. */
  originais?: DestinoOriginais;
  descricao?: string;
  versao?: number;
  /** Unidade em que a definição é escrita (padrão metros): as coordenadas saem convertidas. */
  unidade?: UnidadeBloco;
  escalaUniforme?: boolean;
  permitirExplodir?: boolean;
  espaco?: Espaco;
  /** Só `converter`: id do grupo/mestre da instância que substitui os originais (padrão `bloco-<nome>`). */
  grupoId?: string;
  /** Só `converter`: camada do mestre (padrão a da primeira feição). */
  camadaId?: string;
  idOcupado?: (id: string) => boolean;
}

export type ResultadoDefinirDeSelecao =
  | {
      ok: true;
      definicao: DefinicaoBloco;
      destino: DestinoOriginais;
      /** Feições que o patch remove (`apagar` e `converter`). */
      remover: Array<{ camadaId: string; id: string }>;
      /** `converter`: a instância que entra no lugar (mestre no ponto base e os membros gerados). */
      inserir: { mestre: Feicao; membros: Feicao[] } | null;
      /** Feições ignoradas (já pertencem a um bloco, excluídas, geometria inválida). */
      ignoradas: Array<{ id: string; motivo: string }>;
      avisos: string[];
    }
  | { ok: false; erros: string[] };

const falha = (...erros: string[]): ResultadoDefinirDeSelecao => ({ ok: false, erros });
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Cria a definição de um bloco a partir das feições selecionadas. Nunca lança. */
export function definirBlocoDeSelecao(feicoes: readonly Feicao[], opcoes: OpcoesDefinirDeSelecao): ResultadoDefinirDeSelecao {
  try {
    if (!opcoes || typeof opcoes.nome !== 'string' || !opcoes.nome.trim()) return falha('nome obrigatório');
    if (!Array.isArray(opcoes.pontoBase) || opcoes.pontoBase.length < 2 || !fin(opcoes.pontoBase[0]) || !fin(opcoes.pontoBase[1])) {
      return falha('pontoBase precisa ser um par finito');
    }
    const destino: DestinoOriginais = opcoes.originais ?? 'manter';
    if (destino !== 'manter' && destino !== 'converter' && destino !== 'apagar') return falha('originais: "manter", "converter" ou "apagar"');
    if (!Array.isArray(feicoes) || feicoes.length === 0) return falha('selecione ao menos uma feição');

    const espaco = opcoes.espaco ?? ESPACO_GEOGRAFICO;
    if (opcoes.unidade !== undefined && !ehUnidadeBloco(opcoes.unidade)) return falha('unidade inválida');
    const fm = metrosPorUnidade(opcoes.unidade);
    const elementos: ElementoBloco[] = [];
    const usadas: Feicao[] = [];
    const ignoradas: Array<{ id: string; motivo: string }> = [];
    for (const f of feicoes) {
      if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !f.geometria) {
        ignoradas.push({ id: String((f as { id?: unknown } | null)?.id ?? '?'), motivo: 'feição inválida' });
        continue;
      }
      if (f.excluida) { ignoradas.push({ id: f.id, motivo: 'feição excluída' }); continue; }
      if (lerMarcasDeBloco(f)) { ignoradas.push({ id: f.id, motivo: 'já pertence a um bloco' }); continue; }
      const emM = mapaParaLocal(f.geometria, opcoes.pontoBase, espaco);
      const geometria = fm === 1 ? emM : mapearGeometria(emM, (p) => [p[0] / fm, p[1] / fm], 1 / fm);
      const el: ElementoBloco = { id: `e${elementos.length + 1}`, geometria, camadaId: f.camadaId };
      if (f.estilo) el.estilo = { ...f.estilo };
      const props = semMarcasDeBloco(f.propriedades);
      const nome = typeof props.nome === 'string' ? props.nome.trim() : '';
      if (nome) { el.nome = nome.replace(/[{}]/g, ''); }
      delete props.nome;
      if (Object.keys(props).length > 0) el.propriedades = props;
      if (f.bloqueada) el.bloqueada = true;
      elementos.push(el);
      usadas.push(f);
    }
    if (elementos.length === 0) return falha('nenhuma feição utilizável na seleção');
    if (elementos.length > LIMITES_DEFINICAO.elementos) return falha(`a seleção passa do limite de ${LIMITES_DEFINICAO.elementos} elementos por bloco`);

    const bruta = {
      nome: opcoes.nome.trim(),
      versao: opcoes.versao ?? 1,
      ...(opcoes.descricao ? { descricao: opcoes.descricao } : {}),
      unidade: opcoes.unidade ?? 'm',
      pontoBase: [0, 0],
      guia: 'ponto',
      comportamento: { escalaUniforme: opcoes.escalaUniforme ?? true, permitirExplodir: opcoes.permitirExplodir ?? true },
      parametros: [],
      elementos,
      acoes: []
    };
    const v = validarDefinicao(bruta);
    if (!v.ok || !v.definicao) return { ok: false, erros: v.erros };
    const definicao = v.definicao;

    const remover = destino === 'manter' ? [] : usadas.map((f) => ({ camadaId: f.camadaId, id: f.id }));
    let inserir: { mestre: Feicao; membros: Feicao[] } | null = null;
    const avisos: string[] = [];
    if (destino === 'converter') {
      const grupoId = opcoes.grupoId ?? `bloco-${definicao.nome}`;
      const r = inserirBloco(definicao, {
        grupoId, camadaId: opcoes.camadaId ?? usadas[0].camadaId, guia: { tipo: 'Point', coordenada: [opcoes.pontoBase[0], opcoes.pontoBase[1]] }
      }, { espaco, idOcupado: opcoes.idOcupado });
      if (!r.ok) return falha(`não foi possível criar a instância: ${r.detalhe}`);
      inserir = { mestre: r.mestre, membros: r.membros };
      avisos.push(...r.avisos);
    }
    return { ok: true, definicao, destino, remover, inserir, ignoradas, avisos };
  } catch (e) {
    return falha(e instanceof Error ? e.message : String(e));
  }
}
