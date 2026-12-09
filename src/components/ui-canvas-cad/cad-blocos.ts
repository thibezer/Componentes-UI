/**
 * Blocos paramétricos no <ui-canvas-cad>: cola fina entre o motor puro (`gerencigeo-canvas/blocos`) e o repositório de
 * feições. Registra as definições do app, insere/edita/regera/explode/duplica blocos, amplia a seleção ao grupo, faz a
 * cascata da exclusão e regera o bloco quando o mestre muda por fora (edição de vértices, `atualizarFeicao`).
 *
 * Toda gravação de bloco é UMA transação (várias camadas, um só `aposDados`), emite UM evento `cad-bloco-*` (nunca um
 * `cad-feicao-*` por membro) e devolve um patch inverso (`PatchBloco`) que `desfazerBloco` aplica. Nunca lança.
 */
import type { Feicao, GeometriaFeicao, LatLonPar } from '../../gerencigeo-canvas/feature_types';
import type { RefFeicao } from '../../gerencigeo-canvas/feature_selecao';
import { deslocarGeometria } from '../../gerencigeo-canvas/feature_algoritmos';
import {
  RegistroBlocos, indexarGrupos, expandirSelecao, expandirExclusao, bloqueioDoGrupo, explodirGrupo, inserirBloco,
  avaliarBloco, controlesDoBloco, valoresDoControle, reconciliar, regerarBloco, precisaRegerar, mestreComParametros, mestreComTransformacao, lerMarcasDeBloco, ehMestre, semMarcasDeBloco,
  type ControleNoMapa, type DefinicaoBloco, type GrupoBloco, type MotivoErroBloco, type ResultadoRegistro, type TransformacaoInstancia
} from '../../gerencigeo-canvas/blocos';
import type { FiltroRemocao, RepositorioFeicoes } from './cad-feicoes-dados';

export type MotivoRecusaBloco = MotivoErroBloco | 'bloco-desconhecido' | 'definicao-ausente' | 'explodir-proibido' | 'sem-mestre' | 'sem-transformacao';

export interface ErroOperacaoBloco {
  ok: false;
  motivo: MotivoRecusaBloco;
  detalhe: string;
}

/** Mudanças por camada (a mesma forma serve para o patch inverso): `adicionar` também substitui feições que já existem. */
export interface PatchBloco {
  camadas: Record<string, { adicionar: Feicao[]; remover: string[] }>;
}

export interface BlocoDaTela {
  grupoId: string;
  tipo: string;
  mestre: Feicao | null;
  membros: Feicao[];
}

export interface OpcoesInserirBloco {
  camadaId: string;
  /** Ponto, linha ou polígono, conforme `guia` da definição. */
  guia: GeometriaFeicao;
  parametros?: Record<string, unknown>;
  xf?: TransformacaoInstancia;
  grupoId?: string;
  /** Propriedades do mestre além das marcas (nome, dados do app). */
  propriedades?: Record<string, unknown>;
  estilo?: Feicao['estilo'];
}

export interface OpcoesEditarBloco {
  parametros?: Record<string, unknown>;
  guia?: GeometriaFeicao;
  xf?: Partial<TransformacaoInstancia>;
  /** Regera mesmo sem mudança. */
  forcar?: boolean;
}

export type ResultadoOperacaoBloco =
  | { ok: true; grupoId: string; mestre: Feicao; criadas: number; atualizadas: number; removidas: number; inverso: PatchBloco; avisos: string[] }
  | ErroOperacaoBloco;

interface Diff {
  criar: Feicao[];
  atualizar: Feicao[];
  remover: RefFeicao[];
}

export interface PortasBlocos {
  repositorio: RepositorioFeicoes;
  emitir: (evento: string, detalhe: unknown) => unknown;
}

const erro = (motivo: MotivoRecusaBloco, detalhe: string): ErroOperacaoBloco => ({ ok: false, motivo, detalhe });
let sequencia = 0;

export class GerenciadorBlocos {
  public readonly registro = new RegistroBlocos();
  private cache: { revisao: number; listas: unknown[]; grupos: Map<string, GrupoBloco> } | null = null;

  constructor(private p: PortasBlocos) {}

  // ---- definições ----

  public registrar(bruta: unknown): ResultadoRegistro {
    return this.registro.registrar(bruta);
  }

  // ---- consulta ----

  /** Grupos de bloco do desenho (cache por revisão dos dados: reindexa só depois de uma gravação). */
  public grupos(): Map<string, GrupoBloco> {
    const rev = this.p.repositorio.revisao;
    // a identidade das listas pega mudança por fora do repositório (camada removida ou dados trocados no gerenciador de camadas)
    const listas = this.p.repositorio.listasDeFeicoes();
    const c = this.cache;
    const valido = !!c && c.revisao === rev && c.listas.length === listas.length && c.listas.every((l, i) => l === listas[i]);
    if (!valido) this.cache = { revisao: rev, listas, grupos: indexarGrupos(this.p.repositorio.todas()) };
    return (this.cache as NonNullable<typeof this.cache>).grupos;
  }

  public obter(grupoId: string): BlocoDaTela | null {
    const g = typeof grupoId === 'string' ? this.grupos().get(grupoId) : undefined;
    return g ? { grupoId: g.grupoId, tipo: g.tipo, mestre: g.mestre ?? null, membros: [...g.membros] } : null;
  }

  public blocoDaFeicao(camadaId: string, id: string): BlocoDaTela | null {
    const m = lerMarcasDeBloco(this.p.repositorio.buscar(camadaId, id));
    return m ? this.obter(m.grupoId) : null;
  }

  /**
   * Só vale como bloco o que tem definição registrada: dados com marcas `grupo_*` cujo tipo o app não registrou (legado que o
   * próprio app gerencia) continuam sendo feições comuns para o canvas, sem seleção em grupo, cascata nem recusas.
   */
  private marcasRegistradas(f: Feicao | undefined | null) {
    const m = lerMarcasDeBloco(f);
    return m && this.registro.tem(m.tipo) ? m : null;
  }

  public ehMembro(f: Feicao): boolean {
    const m = this.marcasRegistradas(f);
    return !!m && !ehMestre(m);
  }

  // ---- seleção e exclusão (funis do canvas) ----

  /** Alguma destas feições é de bloco? (O(pedidas): evita indexar o desenho quando ninguém é de bloco.) */
  private algumaDeBloco(refs: ReadonlyArray<{ camadaId: string; id: string }>): boolean {
    return refs.some((r) => !!this.marcasRegistradas(this.p.repositorio.buscar(r.camadaId, r.id)));
  }

  public expandirSelecao(refs: RefFeicao[]): RefFeicao[] {
    if (!this.algumaDeBloco(refs)) return refs;
    return expandirSelecao(
      refs, this.grupos(), (r) => this.p.repositorio.buscar(r.camadaId, r.id),
      (tipo) => this.registro.obter(tipo)?.politicas.selecao ?? 'membro'
    );
  }

  public filtrarRemocao(camadaId: string, ids: string[]): FiltroRemocao {
    const refs = ids.map((id) => ({ camadaId, id }));
    if (!this.algumaDeBloco(refs)) return { ids, extras: [], recusadas: [], liberar: [] };
    const grupos = this.grupos();
    const deBloco = refs.filter((r) => !!this.marcasRegistradas(this.p.repositorio.buscar(r.camadaId, r.id)));
    const comuns = refs.filter((r) => !deBloco.includes(r)).map((r) => r.id);
    const r = expandirExclusao(
      deBloco, grupos, (x) => this.p.repositorio.buscar(x.camadaId, x.id),
      (tipo) => this.registro.obter(tipo)?.politicas.exclusaoMembro ?? 'recusar'
    );
    const liberarIds = new Set(r.liberar.map((f) => `${f.camadaId}\u0000${f.id}`));
    // bloqueados que viram feição comum não saem junto com o mestre
    const sai = r.remover.filter((x) => !liberarIds.has(`${x.camadaId}\u0000${x.id}`));
    const filtro: FiltroRemocao = {
      ids: [...comuns, ...sai.filter((x) => x.camadaId === camadaId).map((x) => x.id)],
      extras: sai.filter((x) => x.camadaId !== camadaId),
      recusadas: r.recusadas.map((x) => x.id),
      liberar: r.liberar
    };
    // um evento por bloco removido (junto com a remoção; nunca um `cad-feicao-*` por membro)
    for (const x of r.remover) {
      const m = lerMarcasDeBloco(this.p.repositorio.buscar(x.camadaId, x.id));
      if (m && ehMestre(m)) this.p.emitir('cad-bloco-removido', { grupoId: m.grupoId, tipo: m.tipo });
    }
    return filtro;
  }

  /** O mestre foi gravado por fora (vértices, `atualizarFeicao`): propaga o bloqueio e regera se a guia ou os parâmetros mudaram. */
  public aposEscrita(_camadaId: string, mudadas: Feicao[]): void {
    for (const f of mudadas) {
      const m = lerMarcasDeBloco(f);
      if (!m || !ehMestre(m)) continue;
      const def = this.registro.obter(m.tipo);
      const grupo = this.grupos().get(m.grupoId);
      if (!def || !grupo?.mestre) continue;
      const diff: Diff = { criar: [], atualizar: bloqueioDoGrupo(grupo), remover: [] };
      let avisos: string[] = [];
      let mestre = grupo.mestre;
      if (precisaRegerar(def, mestre)) {
        const r = regerarBloco(def, mestre, grupo.membros, { idOcupado: this.ocupadoFn(grupo.membros) });
        if (!r.ok) {
          this.p.emitir('cad-bloco-erro', { operacao: 'regerar', grupoId: m.grupoId, motivo: r.motivo, detalhe: r.detalhe });
        } else if (r.regerou) {
          mestre = r.mestre;
          diff.atualizar.push(r.mestre, ...r.reconciliacao.atualizados);
          diff.criar.push(...r.reconciliacao.criados);
          diff.remover.push(...r.reconciliacao.removidos);
          avisos = r.avisos;
        }
      }
      if (diff.criar.length + diff.atualizar.length + diff.remover.length === 0) continue;
      const res = this.gravar(def, m.grupoId, mestre, diff, avisos, 'cad-bloco-regerado');
      if (!res.ok) this.p.emitir('cad-bloco-erro', { operacao: 'regerar', grupoId: m.grupoId, motivo: res.motivo, detalhe: res.detalhe });
    }
  }

  // ---- operações ----

  public inserir(nome: string, opcoes: OpcoesInserirBloco): ResultadoOperacaoBloco {
    try {
      const def = this.registro.obter(nome);
      if (!def) return this.falhar('inserir', undefined, erro('definicao-ausente', `bloco "${String(nome)}" não registrado`));
      if (!opcoes || typeof opcoes.camadaId !== 'string' || !opcoes.camadaId) return this.falhar('inserir', undefined, erro('definicao-invalida', 'camadaId obrigatório'));
      const grupoId = typeof opcoes.grupoId === 'string' && opcoes.grupoId.trim() ? opcoes.grupoId : `bloco-${Date.now().toString(36)}-${(++sequencia).toString(36)}`;
      if (this.grupos().has(grupoId)) return this.falhar('inserir', grupoId, erro('definicao-invalida', `já existe um bloco "${grupoId}"`));
      const r = inserirBloco(def, {
        grupoId, camadaId: opcoes.camadaId, guia: opcoes.guia, parametros: opcoes.parametros, xf: opcoes.xf,
        propriedades: opcoes.propriedades, estilo: opcoes.estilo
      }, { idOcupado: this.ocupadoFn([]) });
      if (!r.ok) return this.falhar('inserir', grupoId, r);
      const res = this.gravar(def, grupoId, r.mestre, { criar: [r.mestre, ...r.membros], atualizar: [], remover: [] }, r.avisos, 'cad-bloco-inserido');
      return res;
    } catch (e) {
      return this.falhar('inserir', undefined, erro('erro-inesperado', e instanceof Error ? e.message : String(e)));
    }
  }

  public editar(grupoId: string, opcoes: OpcoesEditarBloco): ResultadoOperacaoBloco {
    try {
      const ctx = this.contexto(grupoId);
      if ('ok' in ctx) return this.falhar('editar', grupoId, ctx);
      const { def, grupo } = ctx;
      let mestre = grupo.mestre as Feicao;
      if (opcoes?.parametros) mestre = mestreComParametros(def, mestre, opcoes.parametros) ?? mestre;
      if (opcoes?.xf) {
        const comXf = mestreComTransformacao(def, mestre, opcoes.xf);
        if (!comXf) return this.falhar('editar', grupoId, erro('sem-transformacao', 'só blocos de guia de ponto têm rotação, escala e espelho'));
        mestre = comXf;
      }
      if (opcoes?.guia) mestre = { ...mestre, geometria: opcoes.guia };
      const r = regerarBloco(def, mestre, grupo.membros, { forcar: !!opcoes?.forcar, idOcupado: this.ocupadoFn(grupo.membros) });
      if (!r.ok) return this.falhar('editar', grupoId, r);
      const diff: Diff = { criar: r.reconciliacao.criados, atualizar: [r.mestre, ...r.reconciliacao.atualizados], remover: r.reconciliacao.removidos };
      return this.gravar(def, grupoId, r.mestre, diff, r.avisos, 'cad-bloco-regerado');
    } catch (e) {
      return this.falhar('editar', grupoId, erro('erro-inesperado', e instanceof Error ? e.message : String(e)));
    }
  }

  public regerar(grupoId: string): ResultadoOperacaoBloco {
    return this.editar(grupoId, { forcar: true });
  }

  public explodir(grupoId: string): ResultadoOperacaoBloco {
    try {
      const ctx = this.contexto(grupoId);
      if ('ok' in ctx) return this.falhar('explodir', grupoId, ctx);
      const { def, grupo } = ctx;
      if (!def.comportamento.permitirExplodir) return this.falhar('explodir', grupoId, erro('explodir-proibido', `"${def.nome}" não pode ser explodido`));
      const soltas = explodirGrupo(grupo);
      return this.gravar(def, grupoId, grupo.mestre as Feicao, { criar: [], atualizar: soltas, remover: [] }, [], 'cad-bloco-explodido');
    } catch (e) {
      return this.falhar('explodir', grupoId, erro('erro-inesperado', e instanceof Error ? e.message : String(e)));
    }
  }

  /** Move o bloco `lesteM`/`norteM` metros (move a guia; os membros acompanham pela regeração). */
  public mover(grupoId: string, lesteM: number, norteM: number): ResultadoOperacaoBloco {
    const g = this.grupos().get(grupoId);
    if (!g?.mestre) return this.falhar('mover', grupoId, erro('bloco-desconhecido', `bloco "${String(grupoId)}" não existe`));
    if (!Number.isFinite(lesteM) || !Number.isFinite(norteM)) return this.falhar('mover', grupoId, erro('guia-invalida', 'deslocamento inválido'));
    return this.editar(grupoId, { guia: deslocarGeometria(g.mestre.geometria, lesteM, norteM) });
  }

  public girar(grupoId: string, graus: number): ResultadoOperacaoBloco {
    return Number.isFinite(graus) ? this.editar(grupoId, { xf: { rotacao: graus } }) : this.falhar('girar', grupoId, erro('definicao-invalida', 'ângulo inválido'));
  }

  public escalar(grupoId: string, fator: number): ResultadoOperacaoBloco {
    return Number.isFinite(fator) && fator > 0
      ? this.editar(grupoId, { xf: { escalaX: fator, escalaY: fator } })
      : this.falhar('escalar', grupoId, erro('definicao-invalida', 'fator inválido'));
  }

  /** Pontos de controle (Point, Polar, XY) da instância no mapa, para desenhar os grips. `[]` se o bloco não tem. */
  public controles(grupoId: string): ControleNoMapa[] {
    const ctx = this.contexto(grupoId);
    if ('ok' in ctx) return [];
    const m = lerMarcasDeBloco(ctx.grupo.mestre);
    return controlesDoBloco(ctx.def, (ctx.grupo.mestre as Feicao).geometria, { parametros: m?.params, xf: m?.xf });
  }

  /** Arrasta o controle `controleId` até `coordenada` (mapa): grava os parâmetros que ele representa, numa transação. */
  public moverControle(grupoId: string, controleId: string, coordenada: LatLonPar): ResultadoOperacaoBloco {
    const ctx = this.contexto(grupoId);
    if ('ok' in ctx) return this.falhar('moverControle', grupoId, ctx);
    const m = lerMarcasDeBloco(ctx.grupo.mestre);
    const v = valoresDoControle(ctx.def, controleId, (ctx.grupo.mestre as Feicao).geometria, coordenada, { parametros: m?.params, xf: m?.xf });
    if (!v) return this.falhar('moverControle', grupoId, erro('definicao-invalida', `controle "${String(controleId)}" inexistente ou ponto sem direção`));
    return this.editar(grupoId, { parametros: v });
  }

  /** Cópia do bloco: regenera num novo grupo, deslocado. Edições feitas à mão nos membros não vão para a cópia. */
  public duplicar(grupoId: string, deslocamento: { lesteM?: number; norteM?: number } = {}, opcoes: { grupoId?: string } = {}): ResultadoOperacaoBloco {
    try {
      const ctx = this.contexto(grupoId);
      if ('ok' in ctx) return this.falhar('duplicar', grupoId, ctx);
      const { def, grupo } = ctx;
      const m = lerMarcasDeBloco(grupo.mestre) as NonNullable<ReturnType<typeof lerMarcasDeBloco>>;
      const guia = deslocarGeometria((grupo.mestre as Feicao).geometria, Number(deslocamento.lesteM) || 0, Number(deslocamento.norteM) || 0);
      return this.inserir(def.nome, {
        camadaId: (grupo.mestre as Feicao).camadaId, guia, parametros: m.params, xf: m.xf, grupoId: opcoes.grupoId,
        propriedades: semMarcasDeBloco((grupo.mestre as Feicao).propriedades), estilo: (grupo.mestre as Feicao).estilo
      });
    } catch (e) {
      return this.falhar('duplicar', grupoId, erro('erro-inesperado', e instanceof Error ? e.message : String(e)));
    }
  }

  /** Aplica um patch (o `inverso` de uma operação desfaz; o inverso do inverso refaz). Devolve o patch oposto. */
  public aplicarPatch(patch: PatchBloco): PatchBloco | null {
    try {
      if (!patch || typeof patch !== 'object' || !patch.camadas) return null;
      const inverso: PatchBloco = { camadas: {} };
      const lado = (c: string) => (inverso.camadas[c] ??= { adicionar: [], remover: [] });
      this.p.repositorio.transacao(() => {
        for (const [camadaId, mud] of Object.entries(patch.camadas)) {
          const adicionar = Array.isArray(mud?.adicionar) ? mud.adicionar : [];
          const remover = Array.isArray(mud?.remover) ? mud.remover.map(String) : [];
          for (const id of remover) {
            const antes = this.p.repositorio.buscar(camadaId, id);
            if (antes) lado(camadaId).adicionar.push(antes);
          }
          for (const f of adicionar) {
            const antes = this.p.repositorio.buscar(camadaId, f.id);
            if (antes) lado(camadaId).adicionar.push(antes);
            else lado(camadaId).remover.push(f.id);
          }
          this.p.repositorio.aplicarLote(camadaId, { remover, adicionar });
        }
      }, { interno: true });
      this.p.emitir('cad-bloco-desfeito', { camadas: Object.keys(patch.camadas) });
      return inverso;
    } catch {
      return null;
    }
  }

  // ---- prévia (arrasto do mestre) ----

  private custoPrevia = 0;
  private puladas = 0;

  /**
   * Geometria provisória dos membros para um mestre arrastado: avalia a definição com a guia nova e devolve, por camada, os
   * membros existentes com a geometria prevista. Não grava nada. Blocos pesados são amostrados (custo acima de 16 ms pula
   * quadros) para o arrasto não travar; a gravação final regera tudo.
   */
  public previsualizar(mestre: Feicao): Map<string, Feicao[]> {
    const saida = new Map<string, Feicao[]>();
    try {
      const m = lerMarcasDeBloco(mestre);
      if (!m || !ehMestre(m)) return saida;
      const def = this.registro.obter(m.tipo);
      const grupo = this.grupos().get(m.grupoId);
      if (!def || !grupo) return saida;
      if (this.puladas > 0) {
        this.puladas--;
        return saida;
      }
      const agora = (): number => globalThis.performance?.now?.() ?? Date.now();
      const t0 = agora();
      const a = avaliarBloco(def, { guia: mestre.geometria, parametros: m.params, xf: m.xf });
      if (!a.ok) return saida;
      const r = reconciliar({
        grupoId: m.grupoId, tipo: def.nome, versao: def.versao, camadaPadrao: mestre.camadaId,
        existentes: grupo.membros, gerados: a.membros
      });
      for (const f of r.atualizados) {
        const l = saida.get(f.camadaId) ?? [];
        l.push(f);
        saida.set(f.camadaId, l);
      }
      this.custoPrevia = agora() - t0;
      this.puladas = this.custoPrevia > 16 ? Math.min(10, Math.ceil(this.custoPrevia / 16) - 1) : 0;
    } catch {
      /* a prévia nunca derruba o arrasto */
    }
    return saida;
  }

  // ---- internos ----

  private contexto(grupoId: string): { def: DefinicaoBloco; grupo: GrupoBloco } | ErroOperacaoBloco {
    const grupo = typeof grupoId === 'string' ? this.grupos().get(grupoId) : undefined;
    if (!grupo) return erro('bloco-desconhecido', `bloco "${String(grupoId)}" não existe`);
    if (!grupo.mestre) return erro('sem-mestre', `o bloco "${grupoId}" não tem mestre`);
    const def = this.registro.obter(grupo.tipo);
    if (!def) return erro('definicao-ausente', `a definição "${grupo.tipo}" não está registrada`);
    return { def, grupo };
  }

  /** `idOcupado` para o motor: o id já é de uma feição fora de `proprios`? O conjunto de ids é montado uma vez, na 1ª pergunta. */
  private ocupadoFn(proprios: readonly Feicao[]): (id: string) => boolean {
    let todos: Set<string> | null = null;
    return (id) => {
      if (!todos) {
        const meus = new Set(proprios.map((f) => f.id));
        todos = new Set(this.p.repositorio.todas().map((f) => f.id).filter((i) => !meus.has(i)));
      }
      return todos.has(id);
    };
  }

  private falhar(operacao: string, grupoId: string | undefined, e: { motivo: string; detalhe: string }): ErroOperacaoBloco {
    this.p.emitir('cad-bloco-erro', { operacao, grupoId, motivo: e.motivo, detalhe: e.detalhe });
    return { ok: false, motivo: e.motivo as MotivoRecusaBloco, detalhe: e.detalhe };
  }

  /** Grava o diff numa transação (várias camadas, um aposDados), monta o patch inverso e emite o evento do bloco. */
  private gravar(def: DefinicaoBloco, grupoId: string, mestre: Feicao, diff: Diff, avisos: string[], evento: string): ResultadoOperacaoBloco {
    const repo = this.p.repositorio;
    const lote = new Map<string, { adicionar: Feicao[]; remover: string[] }>();
    const inverso: PatchBloco = { camadas: {} };
    const na = (c: string) => lote.get(c) ?? (lote.set(c, { adicionar: [], remover: [] }), lote.get(c) as { adicionar: Feicao[]; remover: string[] });
    const inv = (c: string) => (inverso.camadas[c] ??= { adicionar: [], remover: [] });
    // remover primeiro: o mesmo id que sai de uma camada e entra em outra não se perde
    for (const r of diff.remover) {
      const antes = repo.buscar(r.camadaId, r.id);
      na(r.camadaId).remover.push(r.id);
      if (antes) inv(r.camadaId).adicionar.push(antes);
    }
    for (const f of [...diff.atualizar, ...diff.criar]) {
      const antes = repo.buscar(f.camadaId, f.id);
      na(f.camadaId).adicionar.push(f);
      if (antes) inv(f.camadaId).adicionar.push(antes);
      else inv(f.camadaId).remover.push(f.id);
    }
    repo.transacao(() => {
      for (const [camadaId, l] of lote) repo.aplicarLote(camadaId, l);
    }, { interno: true });

    const criadas = diff.criar.length;
    const removidas = diff.remover.length;
    const atual = repo.buscar(mestre.camadaId, mestre.id) ?? mestre;
    this.p.emitir(evento, {
      grupoId, tipo: def.nome, mestre: atual, criadas, atualizadas: diff.atualizar.length, removidas,
      criadasIds: diff.criar.map((f) => f.id), removidasIds: diff.remover.map((r) => r.id), avisos, inverso
    });
    return { ok: true, grupoId, mestre: atual, criadas, atualizadas: diff.atualizar.length, removidas, inverso, avisos };
  }
}

export type { LatLonPar };
