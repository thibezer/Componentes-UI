/**
 * Operações geométricas sobre feições do <ui-canvas-cad>: dividir por linha, buffer, duplicar e juntar.
 * Responsabilidade única: compor os algoritmos puros (L2) com a leitura/escrita de feições, sem conhecer
 * o gerenciador; tudo o que precisa dele entra pelas `PortasOperacoes`.
 */
import type { CanvasLayerManager } from '../../gerencigeo-canvas/layer_manager';
import type { Feicao, GeometriaFeicao } from '../../gerencigeo-canvas/feature_types';
import { criarLinha, ehMultilinha, type LatLonPar } from '../../gerencigeo-canvas/feature_types';
import type { RefFeicao } from '../../gerencigeo-canvas/feature_selecao';
import {
  clonarFeicao, deslocarGeometria, dividirPoligonoComLinha, gerarBuffer as gerarBufferGeo, juntarLinhas, juntarPoligonos, offsetParalelo,
  type LadoOffset, type ModoOffsetCalculo, type OpcoesCalculoOffset
} from '../../gerencigeo-canvas/feature_algoritmos';
import { lerMarcasDeBloco, semMarcasDeBloco } from '../../gerencigeo-canvas/blocos/marcas';
import {
  TIPO_CAMADA_FEICOES,
  type LoteFeicoes, type MotivoRecusaMovimento, type RecusaMovimento, type ResultadoLote, type ResultadoMoverFeicoes
} from './cad-feicoes-tipos';

import { fazerCanto, type Canto, type MotivoCanto } from '../../gerencigeo-canvas/feature_concordancia';
import type { HachuraFeicao } from '../../gerencigeo-canvas/motor/hachura';
import { copiasEmMatriz, type DefinicaoMatriz } from '../../gerencigeo-canvas/feature_matriz';
import { apararTraco, estenderTraco, tracosDeCorte, transformarGeometria, type Transformacao } from '../../gerencigeo-canvas/feature_transformacoes';

/** `Transformacao` com o `centro` opcional (padrão: o meio do envelope das feições). */
export type PedidoTransformacao =
  | { tipo: 'girar'; graus: number; centro?: LatLonPar }
  | { tipo: 'escalar'; fator: number; centro?: LatLonPar }
  | { tipo: 'espelhar'; a: LatLonPar; b: LatLonPar };

export type ResultadoTransformacao =
  | { ok: true; refs: RefFeicao[]; inverso: { camadas: Record<string, { adicionar: Feicao[]; remover: string[] }> } }
  | { ok: false; motivo: MotivoRecusaMovimento | 'sem-feicoes' | 'parametro-invalido' | 'geometria-invalida' | 'sem-limite' | MotivoCanto };

/** Lado escolhido para concordar/chanfrar: a feição e o ponto clicado nela. */
export type LadoFeicao = RefFeicao & { clique: LatLonPar };

type MudancaFeicao = { camadaId: string; antiga?: Feicao; nova: Feicao };

function centroDe(feicoes: readonly Feicao[]): LatLonPar {
  const pts = feicoes.flatMap((f): LatLonPar[] => {
    const g = f.geometria;
    return g.tipo === 'Circle' ? [g.centro] : g.tipo === 'Point' || g.tipo === 'Text' ? [g.coordenada] : tracosDeCorte(g).flat();
  });
  const meio = (i: 0 | 1) => (pts.reduce((m, p) => Math.min(m, p[i]), Infinity) + pts.reduce((m, p) => Math.max(m, p[i]), -Infinity)) / 2;
  return [meio(0), meio(1)];
}


export interface PortasOperacoes {
  /** Várias gravações numa só transação (um só `aposDados`). */
  transacao: <T>(fn: () => T) => T;
  aplicarLote: (camadaId: string, lote: LoteFeicoes) => ResultadoLote;
  emitir: (evento: string, detalhe: unknown) => unknown;
  obterLayerManager: () => CanvasLayerManager;
  buscar: (camadaId: string, id: string) => Feicao | undefined;
  lista: (camadaId: string) => Feicao[];
  desenhada: (f: Feicao) => boolean;
  idLivre: (camadaId: string, base: string) => string;
  adicionarFeicao: (camadaId: string, bruta: unknown) => Feicao | null;
  removerFeicao: (camadaId: string, id: string) => boolean;
  selecionadas: () => Feicao[];
  estaSelecionada: (ref: RefFeicao) => boolean;
  /** `true` enquanto a ferramenta "dividir" está ativa. */
  divisaoAtiva: () => boolean;
  encerrarDesenho: () => void;
  /** Opções padrão de cálculo de offset (`'elipsoide'` | `'plano'`, fuso UTM, altitude), vindas do canvas. */
  opcoesOffsetPadrao?: () => OpcoesCalculoOffset;
}

export class OperacoesFeicoes {
  constructor(private p: PortasOperacoes) {}

  /**
   * Divide polígonos pela linha de corte. Alvos: os polígonos selecionados; sem seleção, o primeiro
   * polígono (de camada visível, interativa e desbloqueada) que a linha corta.
   */
  public dividirComLinha(linha: LatLonPar[]): boolean {
    const lm = this.p.obterLayerManager();
    const falhar = (motivo: string): boolean => {
      this.p.emitir('cad-divisao-falhou', { motivo });
      return false;
    };

    const selecionados = this.p.selecionadas().filter((f) => f.geometria.tipo === 'Polygon');
    let candidatos: Feicao[] = selecionados;
    if (candidatos.length === 0) {
      candidatos = [];
      for (const camada of lm.getActiveSelectableLayers()) {
        if (camada.tipo !== TIPO_CAMADA_FEICOES) continue;
        candidatos.push(...this.p.lista(camada.id).filter((f) => f.geometria.tipo === 'Polygon' && this.p.desenhada(f)));
      }
    }
    if (candidatos.length === 0) return falhar(selecionados.length === 0 && this.p.selecionadas().some((f) => ehMultilinha(f.geometria)) ? 'multiparte' : 'nenhum-poligono');

    const bloqueada = (f: Feicao): boolean => !!f.bloqueada || !!lm.getLayerDef(f.camadaId)?.bloqueada;
    const livres = candidatos.filter((f) => !bloqueada(f) && !lerMarcasDeBloco(f) && f.geometria.tipo === 'Polygon' && f.geometria.aneis.length === 1);
    if (livres.length === 0) return falhar(candidatos.some(bloqueada) ? 'bloqueada' : 'poligono-com-furos');

    let dividiu = false;
    for (const f of livres) {
      if (f.geometria.tipo !== 'Polygon') continue;
      const partes = dividirPoligonoComLinha(f.geometria.aneis[0], linha);
      if (!partes) continue;

      // o corte vai mudar a seleção (a original sai): a ferramenta encerra ANTES, para `cad-selecao` já sair sem ferramenta ativa
      if (this.p.divisaoAtiva() && this.p.estaSelecionada({ camadaId: f.camadaId, id: f.id })) this.p.encerrarDesenho();
      this.p.removerFeicao(f.camadaId, f.id);
      const criadas: Feicao[] = [];
      partes.forEach((anel, i) => {
        const nova = clonarFeicao(f, this.p.idLivre(f.camadaId, `${f.id}-${i + 1}`), { tipo: 'Polygon', aneis: [anel] });
        const ok = this.p.adicionarFeicao(f.camadaId, nova);
        if (ok) criadas.push(ok);
      });
      if (criadas.length !== partes.length) {
        // parte recusada: desfaz tudo, a feição original não pode se perder
        for (const c of criadas) this.p.removerFeicao(c.camadaId, c.id);
        this.p.adicionarFeicao(f.camadaId, f);
        return falhar('geometria-invalida');
      }
      this.p.emitir('cad-feicao-dividida', { origem: f, partes: criadas });
      dividiu = true;
      if (selecionados.length === 0) break;
    }
    return dividiu || falhar('sem-intersecao');
  }

  // ---- utilitários geométricos ----

  /** Cria um polígono de buffer ao redor da feição (na camada dela, ou em `camadaDestino`). */
  public gerarBuffer(camadaId: string, id: string, metros: number, opcoes: { camadaDestino?: string; id?: string } = {}): Feicao | null {
    const f = this.p.buscar(camadaId, id);
    if (!f) return null;
    const anel = gerarBufferGeo(f.geometria, metros);
    if (!anel) return null;
    const destino = opcoes.camadaDestino ?? camadaId;
    const criada = this.p.adicionarFeicao(destino, {
      id: opcoes.id ?? this.p.idLivre(destino, `${id}-buffer`),
      geometria: { tipo: 'Polygon', aneis: [anel] },
      estilo: f.estilo ? { ...f.estilo } : undefined,
      propriedades: { ...semMarcasDeBloco(f.propriedades), origem: id }
    });
    if (criada) this.p.emitir('cad-feicao-criada', { camadaId: destino, feicao: criada });
    return criada;
  }

  /** A feição ou a camada dela estão bloqueadas? */
  public bloqueada(f: Feicao): boolean {
    return !!f.bloqueada || !!this.p.obterLayerManager().getLayerDef(f.camadaId)?.bloqueada;
  }

  /**
   * Cria a feição paralela (offset de CAD) a `metros` do `lado` do sentido do traçado; linha ou polígono sem furos.
   * `apagarOrigem` remove a original (só depois de a nova existir). Feição ou camada bloqueada: recusa (`null`).
   */
  public offsetFeicao(
    camadaId: string,
    id: string,
    metros: number,
    lado: LadoOffset,
    opcoes: {
      camadaDestino?: string;
      id?: string;
      apagarOrigem?: boolean;
      modoCalculo?: ModoOffsetCalculo;
      fusoUtm?: number;
      altitudeM?: number;
      referenciasAltitude?: ReadonlyArray<readonly [number, number, number]>;
    } = {}
  ): Feicao | null {
    const f = this.p.buscar(camadaId, id);
    if (!f || this.bloqueada(f)) return null;
    const padrao = this.p.opcoesOffsetPadrao?.() ?? {};
    const modoCalculo = opcoes.modoCalculo ?? padrao.modo;
    const calc: OpcoesCalculoOffset = {
      ...(modoCalculo ? { modo: modoCalculo } : {}),
      fusoUtm: opcoes.fusoUtm ?? padrao.fusoUtm,
      altitudeM: opcoes.altitudeM ?? padrao.altitudeM,
      referenciasAltitude: opcoes.referenciasAltitude ?? padrao.referenciasAltitude,
      espaco: padrao.espaco
    };
    const geometria = offsetParalelo(f.geometria, metros, lado, calc);
    if (!geometria) return null;
    const destino = opcoes.camadaDestino ?? camadaId;
    const criada = this.p.adicionarFeicao(destino, clonarFeicao(f, opcoes.id ?? this.p.idLivre(destino, `${id}-offset`), geometria));
    if (!criada) return null;
    this.p.emitir('cad-feicao-criada', { camadaId: destino, feicao: criada });
    if (opcoes.apagarOrigem) this.p.removerFeicao(camadaId, id);
    this.p.emitir('cad-feicao-offset', { origem: f, criada, lado, metros, origemApagada: !!opcoes.apagarOrigem, modoCalculo: modoCalculo ?? 'elipsoide' });
    return criada;
  }

  /**
   * Separa o que pode se mover do que não pode: feição inexistente ou excluída, camada ou feição bloqueada, feição de
   * bloco (o bloco se move pelo `GerenciadorBlocos`). Refs repetidas contam uma vez; refs malformadas são ignoradas.
   */
  public classificarMovimento(refs: readonly RefFeicao[]): { moviveis: Feicao[]; recusadas: RecusaMovimento[] } {
    const moviveis: Feicao[] = [];
    const recusadas: RecusaMovimento[] = [];
    const vistos = new Set<string>();
    const lm = this.p.obterLayerManager();
    for (const r of Array.isArray(refs) ? refs : []) {
      if (!r || typeof r !== 'object') continue;
      const camadaId = String(r.camadaId);
      const id = String(r.id);
      const chave = `${camadaId}\u0000${id}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      const f = this.p.buscar(camadaId, id);
      const motivo = !f || f.excluida ? 'inexistente'
        : lm.getLayerDef(camadaId)?.bloqueada ? 'camada-bloqueada'
          : f.bloqueada ? 'feicao-bloqueada'
            : lerMarcasDeBloco(f) ? 'bloco'
              : null;
      if (motivo || !f) recusadas.push({ camadaId, id, motivo: motivo ?? 'inexistente' });
      else moviveis.push(f);
    }
    return { moviveis, recusadas };
  }

  /** Um `cad-movimento-recusado` por camada e motivo, com os ids afetados. */
  public emitirRecusasMovimento(recusadas: readonly RecusaMovimento[]): void {
    const grupos = new Map<string, { camadaId: string; motivo: string; ids: string[] }>();
    for (const r of recusadas) {
      const chave = `${r.camadaId}\u0000${r.motivo}`;
      const g = grupos.get(chave) ?? { camadaId: r.camadaId, motivo: r.motivo, ids: [] };
      g.ids.push(r.id);
      grupos.set(chave, g);
    }
    for (const g of grupos.values()) this.p.emitir('cad-movimento-recusado', g);
  }

  /**
   * Move as feições `lesteM`/`norteM` metros (curvas e alças acompanham), numa só transação: um `cad-feicao-movida` e um
   * patch `inverso` que desfaz tudo de uma vez (`desfazerBloco`). Camada/feição bloqueada, feição de bloco e feição
   * inexistente são puladas e reportadas (`recusadas` + `cad-movimento-recusado`); o resto se move. Nunca lança.
   */
  public moverFeicoes(refs: readonly RefFeicao[], lesteM: number, norteM: number): ResultadoMoverFeicoes {
    try {
      if (!Number.isFinite(lesteM) || !Number.isFinite(norteM)) return { ok: false, motivo: 'deslocamento-invalido', recusadas: [] };
      const { moviveis, recusadas } = this.classificarMovimento(refs);
      this.emitirRecusasMovimento(recusadas);
      if (moviveis.length === 0) return { ok: false, motivo: recusadas[0]?.motivo ?? 'sem-feicoes', recusadas };
      if (lesteM === 0 && norteM === 0) return { ok: false, motivo: 'sem-deslocamento', recusadas };

      const porCamada = new Map<string, Feicao[]>();
      for (const f of moviveis) porCamada.set(f.camadaId, [...(porCamada.get(f.camadaId) ?? []), f]);

      const movidas: Feicao[] = [];
      this.p.transacao(() => {
        for (const [camadaId, lista] of porCamada) {
          const r = this.p.aplicarLote(camadaId, {
            atualizar: lista.map((f) => ({ id: f.id, geometria: deslocarGeometria(f.geometria, lesteM, norteM) }))
          });
          const negadas = new Set(r.recusadas);
          for (const f of lista) if (!negadas.has(f.id)) movidas.push(f);
        }
      });
      if (movidas.length === 0) return { ok: false, motivo: 'geometria-invalida', recusadas };

      const inverso: { camadas: Record<string, { adicionar: Feicao[]; remover: string[] }> } = { camadas: {} };
      for (const f of movidas) (inverso.camadas[f.camadaId] ??= { adicionar: [], remover: [] }).adicionar.push(f);
      const refsMovidas = movidas.map((f) => ({ camadaId: f.camadaId, id: f.id }));
      const camadas = [...new Set(movidas.map((f) => f.camadaId))];
      this.p.emitir('cad-feicao-movida', {
        camadaId: camadas.length === 1 ? camadas[0] : null,
        ids: movidas.map((f) => f.id),
        refs: refsMovidas,
        lesteM, norteM,
        feicoes: movidas.map((f) => this.p.buscar(f.camadaId, f.id)).filter((f): f is Feicao => !!f),
        recusadas,
        inverso
      });
      return { ok: true, movidas: refsMovidas, recusadas, lesteM, norteM, inverso };
    } catch (erro) {
      console.error('[ui-canvas-cad] falha ao mover feições', erro);
      return { ok: false, motivo: 'geometria-invalida', recusadas: [] };
    }
  }

  /**
   * Gira, espelha ou escala as feições numa só transação (`cad-feicao-transformada`, com o patch `inverso` de
   * `desfazerBloco`). Sem `centro`, usa o meio do envelope delas. Com `copiar`, os originais ficam. Nunca lança.
   */
  public transformarFeicoes(refs: readonly RefFeicao[], op: PedidoTransformacao, opcoes: { copiar?: boolean } = {}): ResultadoTransformacao {
    try {
      const { moviveis, recusadas } = this.classificarMovimento(refs);
      this.emitirRecusasMovimento(recusadas);
      if (moviveis.length === 0) return { ok: false, motivo: recusadas[0]?.motivo ?? 'sem-feicoes' };
      const completa = op?.tipo !== 'espelhar' && !op?.centro ? { ...op, centro: centroDe(moviveis) } : op;
      const novas: Array<{ f: Feicao; g: GeometriaFeicao }> = [];
      for (const f of moviveis) {
        const g = transformarGeometria(f.geometria, completa as Transformacao);
        if (!g) return { ok: false, motivo: 'parametro-invalido' };
        novas.push({ f, g });
      }
      const mudancas: MudancaFeicao[] = novas.map(({ f, g }) => opcoes.copiar
        ? { camadaId: f.camadaId, nova: clonarFeicao(f, this.p.idLivre(f.camadaId, `${f.id}-copia`), g) }
        : { camadaId: f.camadaId, antiga: f, nova: { ...f, geometria: g } });
      return this.gravar(op.tipo, mudancas);
    } catch (erro) {
      console.error('[ui-canvas-cad] falha ao transformar feições', erro);
      return { ok: false, motivo: 'geometria-invalida' };
    }
  }

  /** Apaga o trecho clicado (`aparar`) ou prolonga a ponta até o limite (`estender`); os limites são as feições visíveis. */
  public ajustarTraco(modo: 'aparar' | 'estender', camadaId: string, id: string, clique: LatLonPar, limites: readonly Feicao[]): ResultadoTransformacao {
    try {
      const { moviveis, recusadas } = this.classificarMovimento([{ camadaId, id }]);
      this.emitirRecusasMovimento(recusadas);
      const f = moviveis[0];
      if (!f) return { ok: false, motivo: recusadas[0]?.motivo ?? 'sem-feicoes' };
      const cortes = limites.filter((l) => !(l.camadaId === camadaId && l.id === id)).flatMap((l) => tracosDeCorte(l.geometria));
      const estendida = modo === 'estender' ? estenderTraco(f.geometria, cortes, clique) : null;
      const geometrias = modo === 'aparar' ? apararTraco(f.geometria, cortes, clique) : estendida && [estendida];
      if (!geometrias?.length) return { ok: false, motivo: 'sem-limite' };
      const [primeira, ...resto] = geometrias;
      const mudancas: MudancaFeicao[] = [{ camadaId, antiga: f, nova: { ...f, geometria: primeira } }];
      resto.forEach((g, i) => mudancas.push({ camadaId, nova: clonarFeicao(f, this.p.idLivre(camadaId, `${id}-parte${i + 2}`), g) }));
      return this.gravar(modo, mudancas);
    } catch (erro) {
      console.error('[ui-canvas-cad] falha ao aparar/estender', erro);
      return { ok: false, motivo: 'geometria-invalida' };
    }
  }

  /**
   * Concorda ou chanfra o canto entre os lados clicados (duas linhas, ou dois lados vizinhos da mesma linha/polígono),
   * numa só transação (`cad-feicao-transformada`). O arco/chanfro entre duas linhas nasce na camada da primeira.
   */
  public fazerCanto(a: LadoFeicao, b: LadoFeicao, canto: Canto): ResultadoTransformacao {
    try {
      if (!a || !b || !canto) return { ok: false, motivo: 'parametro-invalido' };
      const mesma = a.camadaId === b.camadaId && a.id === b.id;
      const { moviveis, recusadas } = this.classificarMovimento(mesma ? [a] : [a, b]);
      this.emitirRecusasMovimento(recusadas);
      const fa = moviveis.find((f) => f.camadaId === a.camadaId && f.id === a.id);
      const fb = moviveis.find((f) => f.camadaId === b.camadaId && f.id === b.id);
      if (!fa || !fb) return { ok: false, motivo: recusadas[0]?.motivo ?? 'sem-feicoes' };
      const r = fazerCanto(fa.geometria, a.clique, mesma ? null : fb.geometria, b.clique, canto);
      if (!r.ok) return { ok: false, motivo: r.motivo };
      const mudancas: MudancaFeicao[] = [{ camadaId: a.camadaId, antiga: fa, nova: { ...fa, geometria: r.a } }];
      if (r.b) mudancas.push({ camadaId: b.camadaId, antiga: fb, nova: { ...fb, geometria: r.b } });
      if (r.ligacao) mudancas.push({ camadaId: a.camadaId, nova: clonarFeicao(fa, this.p.idLivre(a.camadaId, `${a.id}-canto`), r.ligacao) });
      return this.gravar(canto.tipo, mudancas);
    } catch (erro) {
      console.error('[ui-canvas-cad] falha ao concordar/chanfrar', erro);
      return { ok: false, motivo: 'geometria-invalida' };
    }
  }

  /** Copia as feições em grade ou em volta de um centro, numa só transação (`operacao: 'matriz'`). */
  public matrizFeicoes(refs: readonly RefFeicao[], def: DefinicaoMatriz): ResultadoTransformacao {
    try {
      const { moviveis, recusadas } = this.classificarMovimento(refs);
      this.emitirRecusasMovimento(recusadas);
      if (moviveis.length === 0) return { ok: false, motivo: recusadas[0]?.motivo ?? 'sem-feicoes' };
      const copias = copiasEmMatriz(moviveis.map((f) => f.geometria), def);
      if (!copias) return { ok: false, motivo: 'parametro-invalido' };
      const mudancas: MudancaFeicao[] = copias.flatMap((posicao, i) => posicao.map((g, j) => {
        const f = moviveis[j];
        return { camadaId: f.camadaId, nova: clonarFeicao(f, this.p.idLivre(f.camadaId, `${f.id}-m${i + 1}`), g) };
      }));
      return this.gravar('matriz', mudancas);
    } catch (erro) {
      console.error('[ui-canvas-cad] falha ao criar a matriz', erro);
      return { ok: false, motivo: 'geometria-invalida' };
    }
  }

  /** Aplica (ou, com `null`, tira) a hachura dos polígonos e círculos de `refs`; as demais feições ficam como estão. */
  public hachurarFeicoes(refs: readonly RefFeicao[], hachura: HachuraFeicao | null): ResultadoTransformacao {
    try {
      if (hachura !== null && (typeof hachura !== 'object' || Array.isArray(hachura))) return { ok: false, motivo: 'parametro-invalido' };
      const { moviveis, recusadas } = this.classificarMovimento(refs);
      this.emitirRecusasMovimento(recusadas);
      if (moviveis.length === 0) return { ok: false, motivo: recusadas[0]?.motivo ?? 'sem-feicoes' };
      const areas = moviveis.filter((f) => f.geometria.tipo === 'Polygon' || f.geometria.tipo === 'Circle');
      if (!areas.length) return { ok: false, motivo: 'geometria-invalida' };
      return this.gravar('hachura', areas.map((f) => ({
        camadaId: f.camadaId, antiga: f, nova: { ...f, estilo: { ...f.estilo, hachura: hachura && { ...hachura } } }
      })));
    } catch (erro) {
      console.error('[ui-canvas-cad] falha ao hachurar', erro);
      return { ok: false, motivo: 'geometria-invalida' };
    }
  }

  private gravar(operacao: string, mudancas: MudancaFeicao[]): ResultadoTransformacao {
    const feitas: MudancaFeicao[] = [];
    this.p.transacao(() => {
      for (const camadaId of new Set(mudancas.map((m) => m.camadaId))) {
        const daCamada = mudancas.filter((m) => m.camadaId === camadaId);
        const r = this.p.aplicarLote(camadaId, { adicionar: daCamada.map((m) => m.nova) });
        const negadas = new Set(r.recusadas);
        feitas.push(...daCamada.filter((m) => !negadas.has(m.nova.id)));
      }
      // tudo ou nada: uma geometria recusada no meio deixaria a operação pela metade
      if (feitas.length < mudancas.length) {
        for (const camadaId of new Set(feitas.map((m) => m.camadaId))) {
          const daCamada = feitas.filter((m) => m.camadaId === camadaId);
          this.p.aplicarLote(camadaId, {
            adicionar: daCamada.flatMap((m) => (m.antiga ? [m.antiga] : [])),
            remover: daCamada.filter((m) => !m.antiga).map((m) => m.nova.id)
          });
        }
        feitas.length = 0;
      }
    });
    if (feitas.length === 0) return { ok: false, motivo: 'geometria-invalida' };
    const inverso: { camadas: Record<string, { adicionar: Feicao[]; remover: string[] }> } = { camadas: {} };
    for (const m of feitas) {
      const c = (inverso.camadas[m.camadaId] ??= { adicionar: [], remover: [] });
      if (m.antiga) c.adicionar.push(m.antiga);
      else c.remover.push(m.nova.id);
    }
    const refs = feitas.map((m) => ({ camadaId: m.camadaId, id: m.nova.id }));
    this.p.emitir('cad-feicao-transformada', {
      operacao, refs,
      feicoes: refs.map((r) => this.p.buscar(r.camadaId, r.id)).filter((f): f is Feicao => !!f),
      inverso
    });
    return { ok: true, refs, inverso };
  }

  /** Copia a feição deslocada (em metros para leste/norte). */
  public duplicarFeicao(camadaId: string, id: string, deslocamento: { lesteM?: number; norteM?: number } = {}, opcoes: { id?: string } = {}): Feicao | null {
    const f = this.p.buscar(camadaId, id);
    if (!f) return null;
    const geometria = deslocarGeometria(f.geometria, deslocamento.lesteM ?? 0, deslocamento.norteM ?? 0);
    const criada = this.p.adicionarFeicao(camadaId, clonarFeicao(f, opcoes.id ?? this.p.idLivre(camadaId, `${id}-copia`), geometria));
    if (criada) this.p.emitir('cad-feicao-criada', { camadaId, feicao: criada });
    return criada;
  }

  /**
   * Junta linhas (encadeando pontas) ou dois polígonos (por uma ponte) numa feição só; as originais saem.
   * Linhas com pontas a até `toleranciaM` se ligam; polígonos precisam estar a até `toleranciaM` e
   * não podem ter bordas que se cruzam.
   */
  public juntarFeicoes(camadaId: string, ids: string[], opcoes: { toleranciaM?: number; id?: string } = {}): Feicao | null {
    const falhar = (motivo: string): null => {
      this.p.emitir('cad-uniao-falhou', { motivo });
      return null;
    };
    if (!Array.isArray(ids)) return falhar('feicoes-insuficientes');
    const fs = ids.map((i) => this.p.buscar(camadaId, i));
    if (fs.length < 2 || fs.some((f) => !f)) return falhar('feicoes-insuficientes');
    const origem = fs as Feicao[];
    if (new Set(origem.map((f) => f.id)).size !== origem.length) return falhar('feicoes-insuficientes');
    const lm = this.p.obterLayerManager();
    if (origem.some((f) => f.excluida || f.bloqueada || lm.getLayerDef(f.camadaId)?.bloqueada)) return falhar('bloqueada');
    const tol = opcoes.toleranciaM ?? 0;

    let geometria: GeometriaFeicao | null = null;
    if (origem.every((f) => f.geometria.tipo === 'LineString')) {
      if (origem.some((f) => ehMultilinha(f.geometria))) return falhar('multiparte');
      const linhas = origem.map((f) => (f.geometria as { coordenadas: LatLonPar[] }).coordenadas);
      const r = juntarLinhas(linhas, tol);
      if (r) geometria = criarLinha([r]);
    } else if (origem.every((f) => f.geometria.tipo === 'Polygon' && f.geometria.aneis.length === 1)) {
      let anel: LatLonPar[] | null = (origem[0].geometria as { aneis: LatLonPar[][] }).aneis[0];
      for (const f of origem.slice(1)) {
        anel = anel ? juntarPoligonos(anel, (f.geometria as { aneis: LatLonPar[][] }).aneis[0], tol) : null;
      }
      if (anel) geometria = { tipo: 'Polygon', aneis: [anel] };
    } else {
      return falhar('tipos-incompativeis');
    }
    if (!geometria) return falhar('sem-ligacao');

    for (const f of origem) this.p.removerFeicao(camadaId, f.id);
    const resultado = this.p.adicionarFeicao(camadaId, clonarFeicao(origem[0], opcoes.id ?? this.p.idLivre(camadaId, `${origem[0].id}-uniao`), geometria));
    if (!resultado) {
      // geometria recusada: devolve as originais em vez de perdê-las
      for (const f of origem) this.p.adicionarFeicao(camadaId, f);
      return falhar('geometria-invalida');
    }
    this.p.emitir('cad-feicao-unida', { origens: origem, resultado });
    return resultado;
  }
}
