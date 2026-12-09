/*
 * Grupos de bloco (L2, puro): indexar as feições por `grupo_id` e decidir o que a seleção, a exclusão, o bloqueio e o
 * explodir fazem com o grupo inteiro. Não grava nada: devolve listas de referências e de feições novas.
 */
import type { Feicao } from '../feature_types';
import type { RefFeicao } from '../feature_selecao';
import { ehMestre, lerMarcasDeBloco, semMarcasDeBloco } from './marcas';

export interface GrupoBloco {
  grupoId: string;
  /** Nome da definição. */
  tipo: string;
  mestre?: Feicao;
  membros: Feicao[];
}

/** Agrupa as feições de bloco (de todas as camadas) por `grupo_id`. Feições excluídas e sem marcas ficam de fora. */
export function indexarGrupos(feicoes: Iterable<Feicao>): Map<string, GrupoBloco> {
  const mapa = new Map<string, GrupoBloco>();
  for (const f of feicoes) {
    if (!f || f.excluida) continue;
    const m = lerMarcasDeBloco(f);
    if (!m) continue;
    let g = mapa.get(m.grupoId);
    if (!g) {
      g = { grupoId: m.grupoId, tipo: m.tipo, membros: [] };
      mapa.set(m.grupoId, g);
    }
    if (ehMestre(m)) g.mestre = f;
    else g.membros.push(f);
  }
  return mapa;
}

const ref = (f: Feicao): RefFeicao => ({ camadaId: f.camadaId, id: f.id });
const chave = (r: RefFeicao): string => `${r.camadaId}\u0000${r.id}`;

/** Todas as feições do grupo (mestre primeiro). */
export function feicoesDoGrupo(g: GrupoBloco): Feicao[] {
  return g.mestre ? [g.mestre, ...g.membros] : [...g.membros];
}

/**
 * Seleção: com a política `grupo`, clicar em qualquer feição do bloco seleciona o bloco todo (mestre + membros); com
 * `membro`, só a clicada. Mantém a ordem e não repete.
 */
export function expandirSelecao(
  refs: readonly RefFeicao[],
  grupos: ReadonlyMap<string, GrupoBloco>,
  obter: (r: RefFeicao) => Feicao | undefined,
  politica: (tipo: string) => 'grupo' | 'membro'
): RefFeicao[] {
  const saida: RefFeicao[] = [];
  const vistos = new Set<string>();
  const por = (r: RefFeicao): void => {
    const k = chave(r);
    if (vistos.has(k)) return;
    vistos.add(k);
    saida.push({ camadaId: r.camadaId, id: r.id });
  };
  for (const r of refs) {
    por(r);
    const m = lerMarcasDeBloco(obter(r));
    const g = m && politica(m.tipo) === 'grupo' ? grupos.get(m.grupoId) : undefined;
    if (g) for (const f of feicoesDoGrupo(g)) por(ref(f));
  }
  return saida;
}

export interface ResultadoExclusao {
  /** O que sai de fato (as pedidas, aceitas, mais os membros da cascata). */
  remover: RefFeicao[];
  /** Membros bloqueados cujo mestre saiu: ficam, mas viram feições comuns (sem marcas). */
  liberar: Feicao[];
  /** Pedidas e recusadas: membro isolado de bloco que não permite excluir membro. */
  recusadas: RefFeicao[];
}

/** Exclusão: excluir o mestre leva os membros (menos os bloqueados); excluir um membro isolado segue a política da definição. */
export function expandirExclusao(
  refs: readonly RefFeicao[],
  grupos: ReadonlyMap<string, GrupoBloco>,
  obter: (r: RefFeicao) => Feicao | undefined,
  exclusaoMembro: (tipo: string) => 'recusar' | 'permitir'
): ResultadoExclusao {
  const out: ResultadoExclusao = { remover: [], liberar: [], recusadas: [] };
  const pedidas = new Set(refs.map(chave));
  const vistos = new Set<string>();
  const liberados = new Set<string>();
  const sair = (r: RefFeicao): void => {
    const k = chave(r);
    if (vistos.has(k)) return;
    vistos.add(k);
    out.remover.push({ camadaId: r.camadaId, id: r.id });
  };
  for (const r of refs) {
    const f = obter(r);
    const m = lerMarcasDeBloco(f);
    if (!f || !m) {
      sair(r);
      continue;
    }
    const g = grupos.get(m.grupoId);
    if (ehMestre(m)) {
      sair(r);
      for (const membro of g?.membros ?? []) {
        if (membro.bloqueada) {
          if (!liberados.has(chave(ref(membro)))) {
            liberados.add(chave(ref(membro)));
            out.liberar.push({ ...membro, propriedades: semMarcasDeBloco(membro.propriedades) });
          }
        } else sair(ref(membro));
      }
      continue;
    }
    // membro: se o mestre também foi pedido, a cascata já cuida dele
    const mestrePedido = !!g?.mestre && pedidas.has(chave(ref(g.mestre)));
    if (mestrePedido || exclusaoMembro(m.tipo) === 'permitir') sair(r);
    else out.recusadas.push({ camadaId: r.camadaId, id: r.id });
  }
  return out;
}

/** Bloquear (ou desbloquear) o mestre leva o grupo: devolve só os membros cujo estado de bloqueio muda. */
export function bloqueioDoGrupo(g: GrupoBloco): Feicao[] {
  if (!g.mestre) return [];
  const alvo = !!g.mestre.bloqueada;
  return g.membros
    .filter((f) => !!f.bloqueada !== alvo)
    .map((f) => {
      const nova: Feicao = { ...f };
      if (alvo) nova.bloqueada = true;
      else delete nova.bloqueada;
      return nova;
    });
}

/** Explodir: o mestre e os membros viram feições comuns (sem marcas). Devolve as feições novas; reversível pelo diff. */
export function explodirGrupo(g: GrupoBloco): Feicao[] {
  return feicoesDoGrupo(g).map((f) => ({ ...f, propriedades: semMarcasDeBloco(f.propriedades) }));
}
