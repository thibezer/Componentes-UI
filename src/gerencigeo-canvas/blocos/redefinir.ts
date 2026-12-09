/*
 * Redefinir bloco (L2, puro): troca a definição registrada e regera as instâncias existentes, migrando os valores dos
 * parâmetros pela `versao` (e, se preciso, por `migrar`). É o "salvar no Block Editor" do CAD. Nunca lança.
 */
import type { Feicao } from '../feature_types';
import { sanearParametros } from './esquema';
import { regerarBloco, mestreComParametros, type OpcoesRegerar } from './instancia';
import { ehMestre, lerMarcasDeBloco } from './marcas';
import type { RegistroBlocos } from './registro';
import type { DefinicaoBloco, ErroBloco, ResultadoReconciliacao, ValoresParametros } from './tipos';

export interface ContextoMigracao {
  nome: string;
  de: number;
  para: number;
}

export interface InstanciaParaRedefinir {
  mestre: Feicao;
  /** Membros atuais do grupo (qualquer camada). */
  membros: readonly Feicao[];
}

export interface OpcoesRedefinir {
  instancias: readonly InstanciaParaRedefinir[];
  /**
   * Ajusta os valores gravados da instância antes do saneamento (renomear parâmetro, converter escala...). Devolve os valores
   * novos; se lançar, a instância é reportada com erro e fica como estava. Sem isto, o saneamento descarta o que não existe
   * mais e aplica o padrão do que é novo.
   */
  migrar?: (valores: ValoresParametros, contexto: ContextoMigracao) => unknown;
  regerar?: OpcoesRegerar;
}

export type ResultadoInstanciaRedefinida =
  | { ok: true; grupoId: string; mestre: Feicao; reconciliacao: ResultadoReconciliacao; avisos: string[] }
  | { ok: false; grupoId: string; motivo: ErroBloco['motivo']; detalhe: string };

export type ResultadoRedefinir =
  | { ok: true; definicao: DefinicaoBloco; versaoAnterior: number; resultados: ResultadoInstanciaRedefinida[] }
  | { ok: false; erros: string[] };

/**
 * Valida e registra a nova definição (mesmo `nome`, `versao` maior; sem `versao`, usa a anterior + 1) e regera cada
 * instância. Definição inválida não altera nada. Instância que falha é reportada e mantém a versão antiga.
 */
export function redefinirBloco(registro: RegistroBlocos, bruta: unknown, opcoes: OpcoesRedefinir): ResultadoRedefinir {
  try {
    const nome = bruta && typeof bruta === 'object' ? (bruta as Record<string, unknown>).nome : undefined;
    if (typeof nome !== 'string') return { ok: false, erros: ['nome obrigatório'] };
    const atual = registro.obter(nome.trim());
    if (!atual) return { ok: false, erros: [`bloco "${nome}" não está registrado (use registrar)`] };
    const vb = (bruta as Record<string, unknown>).versao;
    const versao = vb === undefined ? atual.versao + 1 : vb;
    if (typeof versao !== 'number' || !Number.isInteger(versao) || versao <= atual.versao) {
      return { ok: false, erros: [`versao precisa ser maior que a atual (${atual.versao})`] };
    }
    const r = registro.registrar({ ...(bruta as Record<string, unknown>), versao });
    if (!r.ok || !r.definicao) return { ok: false, erros: r.erros };
    const nova = r.definicao;

    const resultados: ResultadoInstanciaRedefinida[] = [];
    for (const inst of Array.isArray(opcoes?.instancias) ? opcoes.instancias : []) {
      resultados.push(migrarInstancia(nova, inst, opcoes));
    }
    return { ok: true, definicao: nova, versaoAnterior: atual.versao, resultados };
  } catch (e) {
    return { ok: false, erros: [e instanceof Error ? e.message : String(e)] };
  }
}

function migrarInstancia(nova: DefinicaoBloco, inst: InstanciaParaRedefinir, opcoes: OpcoesRedefinir): ResultadoInstanciaRedefinida {
  const m = inst?.mestre ? lerMarcasDeBloco(inst.mestre) : null;
  const grupoId = m?.grupoId ?? String(inst?.mestre?.id ?? '?');
  const erro = (motivo: ErroBloco['motivo'], detalhe: string): ResultadoInstanciaRedefinida => ({ ok: false, grupoId, motivo, detalhe });
  try {
    if (!m || !ehMestre(m)) return erro('definicao-invalida', 'a feição não é o mestre de um bloco');
    if (m.tipo !== nova.nome) return erro('definicao-invalida', `o mestre é do bloco "${m.tipo}", não de "${nova.nome}"`);
    let valores: unknown = m.params ?? {};
    if (opcoes.migrar) valores = opcoes.migrar({ ...(m.params ?? {}) }, { nome: nova.nome, de: m.versao ?? 0, para: nova.versao });
    const saneados = sanearParametros(nova, valores).valores;
    const mestre = mestreComParametros(nova, inst.mestre, saneados);
    if (!mestre) return erro('erro-inesperado', 'não foi possível migrar os parâmetros');
    const r = regerarBloco(nova, mestre, inst.membros, { ...(opcoes.regerar ?? {}), forcar: true });
    if (!r.ok) return erro(r.motivo, r.detalhe);
    return { ok: true, grupoId, mestre: r.mestre, reconciliacao: r.reconciliacao, avisos: r.avisos };
  } catch (e) {
    return erro('erro-inesperado', e instanceof Error ? e.message : String(e));
  }
}
