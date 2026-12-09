/*
 * Árvore de blocos para listas de camadas (L2, puro): dado o conjunto de feições e os tipos de bloco registrados,
 * devolve "camada → itens", onde cada item é uma feição comum ou um bloco (mestre + membros). Não conhece DOM nem o
 * modelo do painel: o chamador diz como ler id, camada e propriedades (`LeitorFeicao`), então serve ao `Feicao` do
 * canvas e ao `FeicaoItem` do `<ui-camadas>`.
 *
 * Regras:
 * - só vale como bloco o que tem definição registrada (`tipoRegistrado`) e um mestre; marcas de tipo não registrado,
 *   grupos sem mestre e mestres repetidos viram feições comuns (legado/dado sujo nunca some da lista);
 * - o bloco aparece na camada do MESTRE; membros da mesma camada ficam dentro dele;
 * - membro em OUTRA camada continua na camada dele como feição comum, marcado com `blocoId` (e entra em
 *   `foraDaCamada` do bloco);
 * - a ordem das feições de entrada é preservada; o bloco ocupa a posição do mestre.
 */
import { ehMestre, lerMarcasDeBloco } from './marcas';
import type { MarcasBloco } from './tipos';

export interface LeitorFeicao<T> {
  id(f: T): string;
  /** `''` quando a feição não tem camada. */
  camada(f: T): string;
  propriedades(f: T): Record<string, unknown> | undefined;
}

export interface BlocoAgrupado<T> {
  grupoId: string;
  /** Nome da definição. */
  tipo: string;
  mestre: T;
  /** Todos os membros, de qualquer camada, na ordem de entrada. */
  membros: T[];
  /** Camada do mestre (onde o bloco aparece). */
  camadaId: string;
  /** Membros que estão em outra camada (continuam lá, como feições comuns). */
  foraDaCamada: number;
}

export type ItemCamada<T> =
  | { tipo: 'feicao'; feicao: T; /** Membro de bloco em outra camada que a do mestre. */ blocoId?: string }
  | { tipo: 'bloco'; bloco: BlocoAgrupado<T>; /** Membros na mesma camada do mestre (os que o bloco esconde). */ membros: T[] };

export interface ResumoCamadaBlocos {
  /** Itens da camada: blocos contam 1. */
  itens: number;
  blocos: number;
  /** Feições reais da camada (membros agrupados contam). */
  feicoes: number;
}

export interface ArvoreBlocos<T> {
  porCamada: Map<string, ItemCamada<T>[]>;
  blocos: Map<string, BlocoAgrupado<T>>;
  /** id de qualquer feição de bloco válido (mestre ou membro) → grupo. */
  grupoDe: Map<string, string>;
  resumoPorCamada: Map<string, ResumoCamadaBlocos>;
  totalBlocos: number;
}

const temMarca = (p: Record<string, unknown> | undefined): p is Record<string, unknown> =>
  !!p && typeof p === 'object' && p.grupo_id !== undefined && p.grupo_id !== null;

function resumo(mapa: Map<string, ResumoCamadaBlocos>, camada: string): ResumoCamadaBlocos {
  let r = mapa.get(camada);
  if (!r) {
    r = { itens: 0, blocos: 0, feicoes: 0 };
    mapa.set(camada, r);
  }
  return r;
}

/**
 * Agrupa as feições por bloco. O(F); nunca lança (entradas nulas, sem id ou com marcas malformadas viram feições
 * comuns ou são ignoradas). `tipoRegistrado` decide quais tipos valem como bloco.
 */
export function agruparPorBlocos<T>(
  feicoes: Iterable<T>,
  leitor: LeitorFeicao<T>,
  tipoRegistrado: (tipo: string) => boolean
): ArvoreBlocos<T> {
  // Leituras do chamador podem lançar: cada feição é lida UMA vez, com proteção, e o resto usa só esta cópia
  interface Lida { f: T; id: string; camada: string }
  const lista: Lida[] = [];
  const marcasPorId = new Map<string, MarcasBloco>();
  const mestres = new Map<string, Lida>();
  for (const f of feicoes) {
    if (f === null || f === undefined) continue;
    let id = '';
    let camada = '';
    let props: Record<string, unknown> | undefined;
    try {
      id = leitor.id(f) || '';
      camada = leitor.camada(f) || '';
      props = id ? leitor.propriedades(f) : undefined;
    } catch {
      id = '';
    }
    const lida: Lida = { f, id, camada };
    lista.push(lida);
    if (!id || !temMarca(props)) continue;
    const m = lerMarcasDeBloco({ propriedades: props });
    if (!m || !tipoRegistrado(m.tipo) || marcasPorId.has(id)) continue;
    marcasPorId.set(id, m);
    if (ehMestre(m) && !mestres.has(m.grupoId)) mestres.set(m.grupoId, lida);
  }

  const blocos = new Map<string, BlocoAgrupado<T>>();
  const grupoDe = new Map<string, string>();
  for (const [grupoId, mestre] of mestres) {
    const m = marcasPorId.get(mestre.id)!;
    blocos.set(grupoId, { grupoId, tipo: m.tipo, mestre: mestre.f, membros: [], camadaId: mestre.camada, foraDaCamada: 0 });
    grupoDe.set(mestre.id, grupoId);
  }

  // Membros válidos: têm marcas, o grupo tem mestre do mesmo tipo e não são o próprio mestre
  for (const l of lista) {
    const m = l.id ? marcasPorId.get(l.id) : undefined;
    if (!m || ehMestre(m)) continue;
    const b = blocos.get(m.grupoId);
    if (!b || b.tipo !== m.tipo) continue;
    b.membros.push(l.f);
    grupoDe.set(l.id, b.grupoId);
    if (l.camada !== b.camadaId) b.foraDaCamada++;
  }

  const porCamada = new Map<string, ItemCamada<T>[]>();
  const resumoPorCamada = new Map<string, ResumoCamadaBlocos>();
  const colocar = (camada: string, item: ItemCamada<T>): void => {
    const l = porCamada.get(camada);
    if (l) l.push(item);
    else porCamada.set(camada, [item]);
  };
  const camadaDoMembro = new Map<string, string>(); // id -> camada, só para filtrar membros do mesmo bloco
  for (const l of lista) if (l.id) camadaDoMembro.set(l.id, l.camada);
  const idDe = new Map<T, string>();
  for (const l of lista) idDe.set(l.f, l.id);

  for (const l of lista) {
    const r = resumo(resumoPorCamada, l.camada);
    r.feicoes++;
    const grupoId = l.id ? grupoDe.get(l.id) : undefined;
    const bloco = grupoId ? blocos.get(grupoId) : undefined;
    if (bloco && mestres.get(bloco.grupoId)?.id === l.id) {
      const membros = bloco.membros.filter((x) => camadaDoMembro.get(idDe.get(x) ?? '') === bloco.camadaId);
      colocar(l.camada, { tipo: 'bloco', bloco, membros });
      r.itens++;
      r.blocos++;
    } else if (bloco) {
      if (l.camada === bloco.camadaId) continue; // dentro do bloco
      colocar(l.camada, { tipo: 'feicao', feicao: l.f, blocoId: bloco.grupoId });
      r.itens++;
    } else {
      colocar(l.camada, { tipo: 'feicao', feicao: l.f });
      r.itens++;
    }
  }

  return { porCamada, blocos, grupoDe, resumoPorCamada, totalBlocos: blocos.size };
}
