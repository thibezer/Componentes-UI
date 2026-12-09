/* ====================================================
   UI Camadas - Blocos paramétricos na árvore
   Responsabilidade única (funções puras, sem DOM): transformar a lista de feições na lista que a árvore desenha,
   com cada bloco registrado como UMA linha (a do mestre). Membros da mesma camada ficam fora da lista enquanto o
   bloco está recolhido e entram logo após o mestre quando expandido; o resto do painel (lista virtual, teclado,
   seleção, arraste) continua trabalhando com "linhas de feição" por id, sem saber que existe bloco.
   O agrupamento em si é o mapeador L2 `agruparPorBlocos` (gerencigeo-canvas/blocos/arvore.ts).
   ==================================================== */

import type { FeicaoItem } from './tipos';
import { agruparPorBlocos, type LeitorFeicao } from '../../gerencigeo-canvas/blocos/arvore';

/** Papel da feição dentro de um bloco, como o painel a desenha. */
export interface InfoLinhaBloco {
  papel: 'bloco' | 'membro';
  grupoId: string;
  /** Nome da definição do bloco. */
  tipo: string;
  mestreId: string;
  mestreNome: string;
  /** Todos os ids do grupo (mestre primeiro), de qualquer camada. */
  ids: string[];
  /** Total de membros (exceto o mestre). */
  membros: number;
  /** Membros que estão em outra camada. */
  foraDaCamada: number;
  /** Só no mestre: o bloco está expandido. */
  expandido: boolean;
  /** Só em membro: está dentro do bloco (mesma camada do mestre) e não numa linha avulsa. */
  agrupado: boolean;
  /** Só em membro: camada do mestre. */
  camadaDoMestre: string;
}

export interface ConfigBlocos {
  /** Tipos de bloco registrados no app; vazio/ausente = sem agrupamento. */
  tipos: ReadonlySet<string> | null | undefined;
  /** `grupoId` dos blocos expandidos. */
  expandidos: ReadonlySet<string>;
  /** Busca ativa: nada é escondido (o filtro vale para todas as feições). */
  buscaAtiva: boolean;
}

export interface ContagemCamadaBlocos {
  itens: number;
  blocos: number;
  feicoes: number;
}

export interface ProjecaoBlocos {
  /** O que a árvore desenha (mesma ordem de entrada; membros recolhidos fora). */
  feicoes: FeicaoItem[];
  /** id da feição → papel no bloco (mestres e membros de blocos válidos). */
  info: ReadonlyMap<string, InfoLinhaBloco>;
  totalBlocos: number;
  /** Contagem por camada: blocos contam 1. */
  porCamada: ReadonlyMap<string, ContagemCamadaBlocos>;
}

const leitor: LeitorFeicao<FeicaoItem> = {
  id: (f) => (typeof f.id === 'string' ? f.id : ''),
  camada: (f) => f.layerId || '',
  propriedades: (f) => (f.properties && typeof f.properties === 'object' ? f.properties : undefined)
};

/**
 * Projeção das feições para a árvore, ou `null` quando não há nada a agrupar (sem tipos registrados ou sem bloco
 * válido): nesse caso o painel usa `feicoes` como sempre usou, sem custo extra.
 */
export function projetarBlocos(feicoes: readonly FeicaoItem[], cfg: ConfigBlocos): ProjecaoBlocos | null {
  const tipos = cfg.tipos;
  if (!tipos || tipos.size === 0 || !Array.isArray(feicoes) || feicoes.length === 0) return null;
  const arvore = agruparPorBlocos(feicoes, leitor, (t) => tipos.has(t));
  if (arvore.totalBlocos === 0) return null;

  const info = new Map<string, InfoLinhaBloco>();
  const apos = new Map<string, FeicaoItem[]>();
  const escondidos = new Set<string>();
  for (const b of arvore.blocos.values()) {
    const mestreId = b.mestre.id;
    const ids = [mestreId, ...b.membros.map((m) => m.id)];
    const expandido = cfg.expandidos.has(b.grupoId);
    const base = { grupoId: b.grupoId, tipo: b.tipo, mestreId, mestreNome: String(b.mestre.name ?? ''), ids, membros: b.membros.length, foraDaCamada: b.foraDaCamada };
    info.set(mestreId, { ...base, papel: 'bloco', expandido, agrupado: false, camadaDoMestre: b.camadaId });
    const dentro: FeicaoItem[] = [];
    for (const m of b.membros) {
      const mesmaCamada = (m.layerId || '') === b.camadaId;
      // Com busca ativa nada some: o membro vira linha própria (marcada como derivada)
      const agrupado = mesmaCamada && !cfg.buscaAtiva;
      info.set(m.id, { ...base, papel: 'membro', expandido: false, agrupado: agrupado, camadaDoMestre: b.camadaId });
      if (agrupado) {
        dentro.push(m);
        if (!expandido) escondidos.add(m.id);
      }
    }
    if (expandido && dentro.length > 0) {
      apos.set(mestreId, dentro);
      for (const m of dentro) escondidos.add(m.id); // saem do lugar de origem e entram após o mestre
    }
  }

  const saida: FeicaoItem[] = [];
  for (let i = 0; i < feicoes.length; i++) {
    const f = feicoes[i];
    if (!f) continue;
    if (escondidos.has(f.id)) continue;
    saida.push(f);
    const filhos = apos.get(f.id);
    if (filhos) for (let k = 0; k < filhos.length; k++) saida.push(filhos[k]);
  }

  const porCamada = new Map<string, ContagemCamadaBlocos>();
  for (const [camada, r] of arvore.resumoPorCamada) porCamada.set(camada, { ...r });
  return { feicoes: saida, info, totalBlocos: arvore.totalBlocos, porCamada };
}

/** Linhas de membro desenhadas sob um bloco expandido não contam como itens (o bloco já conta 1). */
export function semMembrosAgrupados(
  porCamada: ReadonlyMap<string, FeicaoItem[]>,
  info: ReadonlyMap<string, InfoLinhaBloco>
): Map<string, FeicaoItem[]> {
  const saida = new Map<string, FeicaoItem[]>();
  for (const [camada, lista] of porCamada) {
    let achou = false;
    for (let i = 0; i < lista.length; i++) {
      if (info.get(lista[i].id)?.agrupado) {
        achou = true;
        break;
      }
    }
    saida.set(camada, achou ? lista.filter((f) => !info.get(f.id)?.agrupado) : lista);
  }
  return saida;
}

/**
 * Seleção de bloco: marcar ou desmarcar qualquer feição de um bloco marca ou desmarca o bloco todo (como o canvas).
 * Devolve uma cópia de `depois` com o grupo propagado a partir do que mudou em relação a `antes`.
 */
export function propagarSelecaoDeBlocos(
  antes: ReadonlySet<string>,
  depois: ReadonlySet<string>,
  info: ReadonlyMap<string, InfoLinhaBloco>
): Set<string> {
  const saida = new Set(depois);
  for (const id of depois) {
    if (antes.has(id)) continue;
    const i = info.get(id);
    if (i) for (const outro of i.ids) saida.add(outro);
  }
  for (const id of antes) {
    if (depois.has(id)) continue;
    const i = info.get(id);
    if (i) for (const outro of i.ids) saida.delete(outro);
  }
  return saida;
}

/** Ids do arraste: um bloco vai inteiro (mestre e todos os membros), sem repetir. */
export function expandirIdsDeBlocos(ids: readonly string[], info: ReadonlyMap<string, InfoLinhaBloco> | null | undefined): string[] {
  if (!info || info.size === 0) return [...ids];
  const vistos = new Set<string>();
  const saida: string[] = [];
  const por = (id: string): void => {
    if (!vistos.has(id)) {
      vistos.add(id);
      saida.push(id);
    }
  };
  for (const id of ids) {
    por(id);
    const i = info.get(id);
    if (i) for (const outro of i.ids) por(outro);
  }
  return saida;
}

/** Quantos itens a seleção tem: um bloco inteiro selecionado conta 1, não 1 + membros. */
export function contarItensSelecionados(
  selecionados: ReadonlySet<string>,
  feicoes: readonly FeicaoItem[],
  info: ReadonlyMap<string, InfoLinhaBloco> | null | undefined
): number {
  let n = 0;
  for (let i = 0; i < feicoes.length; i++) {
    const f = feicoes[i];
    if (!f || !selecionados.has(f.id)) continue;
    const inf = info?.get(f.id);
    // membro de bloco cujo mestre também está selecionado já foi contado no bloco
    if (inf && inf.papel === 'membro' && selecionados.has(inf.mestreId)) continue;
    n++;
  }
  return n;
}
