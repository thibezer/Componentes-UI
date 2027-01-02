import type { CanvasLayerManager } from '../../gerencigeo-canvas/layer_manager';
import type { Feicao } from '../../gerencigeo-canvas/feature_types';
import type { PedidoTransformacao, ResultadoTransformacao } from './cad-feicoes-operacoes';
import type { LadoFeicao } from './cad-feicoes-operacoes';
import type { HachuraFeicao } from '../../gerencigeo-canvas/motor/hachura';
import type { DefinicaoMatriz } from '../../gerencigeo-canvas/feature_matriz';
import type { Canto } from '../../gerencigeo-canvas/feature_concordancia';
import type { FerramentaComMedidas } from './cad-gesto-medidas';
import { normalizarCoordenada } from '../../gerencigeo-canvas/feature_adapters';
import { RegraVersoes } from '../../gerencigeo-canvas/feature_versoes';
import { CursoresRemotos, type UsuarioRemoto } from '../../gerencigeo-canvas/feature_cursores';
import { LayerRendererFactory } from '../../gerencigeo-canvas/layer_renderer_factory';
import type { IRenderizadorFeicoes } from '../../gerencigeo-canvas/renderers/renderizador_feicoes_tipos';
import { SelecaoFeicoes, type RefFeicao } from '../../gerencigeo-canvas/feature_selecao';

/** Refs vindas de fora: só objetos com `camadaId` e `id` em texto; o resto (null, números, objetos incompletos) é descartado. */
export function refsValidas(refs: unknown): RefFeicao[] {
  if (!Array.isArray(refs)) return [];
  return refs.filter((r): r is RefFeicao => r !== null && typeof r === 'object' && typeof (r as RefFeicao).camadaId === 'string' && typeof (r as RefFeicao).id === 'string');
}
import type { CaixaPx, ModoCaixa } from '../../gerencigeo-canvas/feature_caixa';
import { FeicaoPopup, coordenadaDeReferencia, type AcaoFeicao, type MargensPopup } from '../../gerencigeo-canvas/feature_popup';
import L from 'leaflet';
import type { ExcluirSnap, TipoSnap, TiposSnapAtivos } from '../../gerencigeo-canvas/feature_snap';
import { ControleSnap } from './cad-snap';
import { OperacoesFeicoes } from './cad-feicoes-operacoes';
import { VersoesFeicoes } from './cad-feicoes-versoes';
import { CameraFeicoes } from './cad-feicoes-camera';
import { FerramentasDesenho } from './cad-feicoes-desenho';
import type { ControleOffset } from '../../gerencigeo-canvas/feature_offset_controle';
import { RepositorioFeicoes } from './cad-feicoes-dados';
import { GerenciadorBlocos, type OpcoesInserirBloco, type OpcoesEditarBloco, type PatchBloco, type ResultadoOperacaoBloco, type BlocoDaTela } from './cad-blocos';
import { GestoBloco, type OpcoesGestoInserir, type ResultadoGestoBloco } from './cad-bloco-gesto';
import type { TipoGestoBloco } from '../../gerencigeo-canvas/blocos';
import { CotasCad } from './cad-cotas';
import { ehFerramentaDeCota } from './cad-cota-gesto';
import { GestoMoverFeicoes, ehFerramentaDeGesto, type FerramentaGesto, type ResultadoGestoMover } from './cad-mover-gesto';
import { EdicaoFeicoes } from './cad-feicoes-edicao';
import { ConsultaEspacialFeicoes } from './cad-feicoes-consulta';
import { PonteiroFeicoes } from './cad-feicoes-ponteiro';
import { SelecaoPorRegiao } from './cad-feicoes-selecao-regiao';
import { AlcaEscala } from '../../gerencigeo-canvas/alca_escala';
import { TecladoEdicao } from './cad-feicoes-teclado';
import type { EditorVertices } from '../../gerencigeo-canvas/feature_editor_vertices';
import type { ControleDesenho } from '../../gerencigeo-canvas/feature_desenho_controle';
import type { Ferramenta } from '../../gerencigeo-canvas/feature_desenho';
import type { CampoEntrada } from '../../gerencigeo-canvas/feature_entrada_valores';
import type { ModoOffsetCalculo, OpcoesCalculoOffset } from '../../gerencigeo-canvas/feature_algoritmos';
import type { EstiloFeicao, LatLonPar } from '../../gerencigeo-canvas/feature_types';
import { aplicarMargensHud, type MargensHud } from '../../gerencigeo-canvas/feature_hud';
import type { HudsCad, VisuaisCad } from './cad-feicoes-tipos';
import type { ModoPopups } from '../../gerencigeo-canvas/popup_gate';

import {
  TIPO_CAMADA_FEICOES,
  type OpcoesCamadaFeicoes, type OpcoesLote, type AtualizacaoFeicao, type LoteFeicoes, type ResultadoLote,
  type ResultadoFeicoes, type OpcoesPopup, type ResultadoFerramenta, type ResultadoEdicao,
  type ResultadoMoverFeicoes, type MotivoRecusaMovimento, type RecusaMovimento
} from './cad-feicoes-tipos';

export { TIPO_CAMADA_FEICOES };
export type { OpcoesCamadaFeicoes, OpcoesLote, AtualizacaoFeicao, LoteFeicoes, ResultadoLote, ResultadoFeicoes, OpcoesPopup, ResultadoFerramenta, ResultadoEdicao, HudsCad, VisuaisCad, ResultadoMoverFeicoes, MotivoRecusaMovimento, RecusaMovimento, ResultadoGestoMover };

/*
 * Camadas de feições genéricas. Nada é criado sozinho: a camada só passa a existir quando o
 * consumidor chama definirFeicoes/adicionarFeicao. Os dados ficam em `CanvasLayerDef.dados.feicoes`.
 */








interface Contexto {
  obterLayerManager: () => CanvasLayerManager;
  obterMapa: () => L.Map | null;
  /** Dispara o evento do componente. Com `cancelavel`, devolve `true` se algum ouvinte chamou `preventDefault()`. */
  emitir: (evento: string, detalhe: unknown, cancelavel?: boolean) => unknown;
  /** O snap foi ligado/desligado (para refletir no botão da barra). */
  aoSnapMudar?: (ligado: boolean) => void;
  /** A ferramenta de desenho ativa mudou (`null` = nenhuma). */
  aoFerramenta?: (ferramenta: Ferramenta | null) => void;
  /** Regra de oficial × prévia compartilhada com o renderizador (o componente a põe no contexto de renderização). */
  regra?: RegraVersoes;
  /**
   * Quando o popup da feição abre: `sob-demanda` (padrão do componente) só por duplo clique ou `abrirPopupFeicao`;
   * `automatico` também ao selecionar uma feição. Sem esta função (uso direto do gerenciador), vale `automatico`.
   */
  modoPopups?: () => ModoPopups;
  /** Executa a abertura de um popup como pedido explícito, passando pelo portão de popups do mapa. */
  liberarPopups?: <T>(fn: () => T) => T;
  /** A edição de vértices começou (`true`) ou terminou (`false`), para refletir no botão da barra. */
  aoEdicao?: (ativa: boolean) => void;
  /**
   * Os atalhos de teclado do canvas (S do snap, Enter para editar) valem agora? O componente responde que sim com o mouse
   * sobre ele ou o foco dentro dele; sem esta função, valem sempre (a edição e as ferramentas em andamento também sempre valem).
   */
  atalhoValido?: () => boolean;
  /** Opções padrão de cálculo de offset (`'elipsoide'` | `'plano'`, fuso UTM, altitude), vindas do consumidor. */
  opcoesOffset?: () => OpcoesCalculoOffset;
  /** Tolerância de snap em pixels (calibrável no host). */
  toleranciaSnapPx?: () => number;
  /** Tolerância de hit-test em pixels (calibrável no host). */
  toleranciaHitPx?: () => number;
  /** Altitude elipsoidal de referência (m) aplicada às medições das cotas. */
  altitudeM?: () => number;
}




export class GerenciadorFeicoes {
  private operacoes: OperacoesFeicoes;
  private selecao: SelecaoFeicoes;
  private popup: FeicaoPopup;
  private edicao: EdicaoFeicoes;
  private teclado: TecladoEdicao;
  private consulta: ConsultaEspacialFeicoes;
  private ponteiro: PonteiroFeicoes;
  private regiao: SelecaoPorRegiao;
  private snap: ControleSnap;
  private ferramentas: FerramentasDesenho;
  public readonly cotas: CotasCad;
  private versoes: VersoesFeicoes;
  private camera: CameraFeicoes;
  private repositorio: RepositorioFeicoes;
  private blocos: GerenciadorBlocos;
  private gesto: GestoBloco;
  private mover: GestoMoverFeicoes;
  private cursores: CursoresRemotos;
  private alcaEscala: AlcaEscala;
  private margensHud: Partial<MargensHud> = {};
  private huds: HudsCad = {};
  private visuais: VisuaisCad = {};
  /** Aceita a coordenada (0, 0) exata nas feições de entrada (atributo `aceitar-origem`). */
  public aceitarOrigem = false;
  private opcoesOffsetLocal: OpcoesCalculoOffset = {};
  private opcoesPopup: Required<OpcoesPopup> = { copiarParaAreaDeTransferencia: true };

  constructor(private contexto: Contexto) {
    this.repositorio = new RepositorioFeicoes({
      obterLayerManager: () => this.contexto.obterLayerManager(),
      opcoesNormalizacao: () => this.opcoesNormalizacao(),
      aposDados: () => this.aposDados(),
      filtrarRemocao: (c, ids) => this.blocos.filtrarRemocao(c, ids),
      aposEscrita: (c, mudadas) => this.blocos.aposEscrita(c, mudadas)
    });
    this.blocos = new GerenciadorBlocos({ repositorio: this.repositorio, emitir: (evento, detalhe) => this.contexto.emitir(evento, detalhe) });
    this.consulta = new ConsultaEspacialFeicoes({
      obterMapa: () => this.contexto.obterMapa(),
      obterLayerManager: () => this.contexto.obterLayerManager(),
      desenhada: (f) => this.desenhada(f),
      toleranciaSnapPx: this.contexto.toleranciaSnapPx,
      toleranciaHitPx: this.contexto.toleranciaHitPx
    });
    this.ponteiro = new PonteiroFeicoes({
      emitir: (evento, detalhe, cancelavel) => this.contexto.emitir(evento, detalhe, cancelavel),
      feicaoSob: (x, y) => this.consulta.feicaoSob(x, y),
      interacaoAtiva: () => this.ferramentas.ativo || this.edicao.editando || this.gesto.ativo || this.mover.ativo || !!this.cotas?.modo,
      popupNoDuploClique: () => this.modoPopups() !== 'desligado',
      botaoDireitoDaFerramenta: () => {
        if (!this.ferramentas.ativo) return false;
        this.ferramentas.botaoDireito();
        return true;
      },
      abrirPopup: (f) => this.popup.abrir(f)
    });
    this.regiao = new SelecaoPorRegiao({
      obterMapa: () => this.contexto.obterMapa(),
      obterLayerManager: () => this.contexto.obterLayerManager(),
      lista: (c) => this.lista(c),
      desenhada: (f) => this.desenhada(f),
      desativarFerramenta: () => { this.gesto.cancelar(); this.mover.cancelar(); this.cotas?.cancelar(); this.ferramentas.desativarFerramenta(); },
      selecionar: (refs) => this.selecao.selecionar(refs),
      adicionar: (refs) => this.selecao.adicionar(refs),
      subtrair: (refs) => this.selecao.subtrair(refs),
      alternarVarias: (refs) => this.selecao.alternarVarias(refs)
    });
    this.edicao = new EdicaoFeicoes({
      obterMapa: () => this.contexto.obterMapa(),
      obterLayerManager: () => this.contexto.obterLayerManager(),
      emitir: (evento, detalhe) => this.contexto.emitir(evento, detalhe),
      buscar: (c, i) => this.buscar(c, i),
      ehMembroDeBloco: (f) => this.blocos.ehMembro(f),
      previsualizarBloco: (mestre) => this.previsualizarBloco(mestre),
      substituir: (c, f) => this.substituir(c, f),
      desativarFerramenta: () => { this.mover.cancelar(); this.cotas?.cancelar(); this.ferramentas.desativarFerramenta(); },
      aplicarMargensHud: () => this.aplicarMargensHud(),
      hudEdicao: () => this.huds.edicao,
      alcasEdicao: () => this.visuais.alcasEdicao,
      selecionarUma: (ref) => this.selecao.selecionar([ref]),
      selecionadas: () => this.selecao.obter(),
      aoEdicao: (ativa) => this.contexto.aoEdicao?.(ativa),
      fecharPopup: () => this.popup.fechar(),
      reabrirPopupDaSelecao: () => {
        // só o modo automático devolve o popup ao fim da edição; sob demanda, quem quiser o abre de novo
        if (this.modoPopups() !== 'automatico') return;
        const selecionadas = this.selecao.obter();
        if (selecionadas.length === 1) this.popup.abrir(selecionadas[0]);
      },
      snapAtivo: () => this.snap.ativo,
      alternarSnap: () => this.snap.alternar(),
      buscarSnapEm: (coord, excluir, referencia) => this.buscarSnapEm(coord, excluir, referencia)
    });
    this.teclado = new TecladoEdicao({
      ocupado: () => this.edicao.editando || this.ferramentas.ativo || this.mover.ativo,
      atalhosValem: () => this.atalhosValem(),
      editarSelecionada: () => this.edicao.editarSelecionada()
    });
    this.versoes = new VersoesFeicoes({
      obterLayerManager: () => this.contexto.obterLayerManager(),
      emitir: (evento, detalhe) => this.contexto.emitir(evento, detalhe),
      buscar: (c, i) => this.buscar(c, i),
      lista: (c) => this.lista(c),
      aposDados: () => this.aposDados()
    }, contexto.regra ?? new RegraVersoes());
    this.ferramentas = new FerramentasDesenho({
      obterMapa: () => this.contexto.obterMapa(),
      obterLayerManager: () => this.contexto.obterLayerManager(),
      emitir: (evento, detalhe, cancelavel) => this.contexto.emitir(evento, detalhe, cancelavel),
      aoFerramenta: (f) => this.contexto.aoFerramenta?.(f),
      lista: (c) => this.lista(c),
      adicionarFeicao: (c, b) => this.adicionarFeicao(c, b),
      buscarSnapEm: (coord, referencia) => this.buscarSnapEm(coord, undefined, referencia),
      snapAtivo: () => this.snap.ativo,
      prepararDesenho: () => { this.gesto.cancelar(); this.mover.cancelar(); this.cotas?.cancelar(); this.edicao.parar(); this.popup.fechar(); this.aplicarMargensHud(); },
      hudsDesenho: () => this.huds,
      rotuloOffset: () => this.visuais.rotuloOffset,
      normalizarCoordenada: (b) => normalizarCoordenada(b, this.opcoesNormalizacao()),
      dividirComLinha: (l) => this.dividirComLinha(l),
      selecionarNoLaco: (l) => this.selecionarNoLaco(l),
      candidatasEm: (c, t) => this.candidatasEm(c, t),
      podeDeslocar: (f) => !this.operacoes.bloqueada(f),
      offsetFeicao: (c, i, m, l, o) => this.offsetFeicao(c, i, m, l, o),
      opcoesOffset: () => this.obterOpcoesOffset(),
      altitudeM: this.contexto.altitudeM,
      selecaoUnica: () => {
        const s = this.selecao.obter();
        return s.length === 1 ? s[0] : null;
      }
    });
    this.camera = new CameraFeicoes({
      obterMapa: () => this.contexto.obterMapa(),
      obterLayerManager: () => this.contexto.obterLayerManager(),
      buscar: (c, i) => this.buscar(c, i),
      lista: (c) => this.lista(c),
      desenhada: (f) => this.desenhada(f),
      garantirVisivel: (f) => this.versoes.garantirVisivel(f)
    });
    this.operacoes = new OperacoesFeicoes({
      transacao: (fn) => this.repositorio.transacao(fn),
      aplicarLote: (c, l) => this.repositorio.aplicarLote(c, l),
      emitir: (evento, detalhe) => this.contexto.emitir(evento, detalhe),
      obterLayerManager: () => this.contexto.obterLayerManager(),
      buscar: (c, i) => this.buscar(c, i),
      lista: (c) => this.lista(c),
      desenhada: (f) => this.desenhada(f),
      idLivre: (c, b) => this.idLivre(c, b),
      adicionarFeicao: (c, b) => this.adicionarFeicao(c, b),
      removerFeicao: (c, i) => this.removerFeicao(c, i),
      selecionadas: () => this.selecao.obter(),
      estaSelecionada: (r) => this.selecao.contem(r),
      divisaoAtiva: () => this.ferramentas.ferramentaAtiva === 'dividir',
      encerrarDesenho: () => this.ferramentas.desativarFerramenta(),
      opcoesOffsetPadrao: () => this.obterOpcoesOffset()
    });
    this.alcaEscala = new AlcaEscala({
      obterMapa: () => this.contexto.obterMapa(),
      emitir: (evento, detalhe) => this.contexto.emitir(evento, detalhe),
      visual: () => this.visuais.alcaEscala
    });
    this.cursores = new CursoresRemotos(() => this.contexto.obterMapa(), {
      visual: () => this.visuais.cursoresRemotos,
      aoMudar: (usuario, coord) => this.contexto.emitir('cad-cursor-remoto', { usuario, coord })
    });
    this.gesto = new GestoBloco({
      obterMapa: () => this.contexto.obterMapa(),
      emitir: (evento, detalhe, cancelavel) => this.contexto.emitir(evento, detalhe, cancelavel),
      blocos: this.blocos,
      previsualizarMestre: (mestre) => this.previsualizarMestre(mestre),
      restaurarBloco: (grupoId) => this.restaurarBloco(grupoId),
      ocupado: () => this.edicao.editando || this.ferramentas.ativo || this.mover.ativo,
      grupoSelecionado: () => this.grupoSelecionado()
    });
    this.mover = new GestoMoverFeicoes({
      obterMapa: () => this.contexto.obterMapa(),
      emitir: (evento, detalhe) => this.contexto.emitir(evento, detalhe),
      selecionadas: () => this.selecao.obter(),
      classificar: (refs) => this.operacoes.classificarMovimento(refs),
      emitirRecusas: (r) => this.operacoes.emitirRecusasMovimento(r),
      buscar: (c, i) => this.buscar(c, i),
      buscarSnapEm: (coord, referencia) => this.buscarSnapEm(coord, undefined, referencia),
      snapAtivo: () => this.snap.ativo,
      previsualizar: (f) => this.previsualizarFeicao(f),
      mover: (refs, leste, norte) => this.operacoes.moverFeicoes(refs, leste, norte),
      transformar: (refs, op, opcoes) => this.operacoes.transformarFeicoes(refs, op, opcoes),
      ajustar: (modo, camadaId, id, clique) => this.ajustarTraco(modo, camadaId, id, clique),
      fazerCanto: (a, b, canto) => this.operacoes.fazerCanto(a, b, canto),
      matriz: (refs, def) => this.operacoes.matrizFeicoes(refs, def),
      hachurar: (refs, h) => this.operacoes.hachurarFeicoes(refs, h),
      feicaoEm: (x, y) => this.consulta.feicaoSob(x, y)?.feicao ?? null,
      hudPermitido: () => (this.huds.desenho ?? 'padrao') === 'padrao',
      ocupado: () => this.edicao.editando || this.ferramentas.ativo || this.gesto.ativo,
      aoFerramenta: (f) => {
        this.contexto.emitir('cad-ferramenta', { ferramenta: f });
        this.contexto.aoFerramenta?.(f);
      }
    });
    this.cotas = new CotasCad({
      obterMapa: () => this.contexto.obterMapa(),
      emitir: (evento, detalhe) => this.contexto.emitir(evento, detalhe),
      buscarSnap: (coord, referencia) => (this.snap.ativo ? this.buscarSnapEm(coord, undefined, referencia)?.coordenada ?? null : null),
      hudPermitido: () => (this.huds.desenho ?? 'padrao') === 'padrao',
      feicoes: () => this.repositorio.todas(),
      buscarFeicao: (c, i) => this.buscar(c, i),
      atalhosValem: () => this.atalhosValem(),
      altitudeM: this.contexto.altitudeM,
      aoFerramenta: (f) => {
        this.contexto.emitir('cad-ferramenta', { ferramenta: f });
        this.contexto.aoFerramenta?.(f);
      }
    });
    this.snap = new ControleSnap({
      aplica: () => this.atalhosValem(),
      aoMudar: (estado) => {
        this.contexto.emitir('cad-snap', estado);
        this.edicao.atualizarSnapNoHud();
        this.contexto.aoSnapMudar?.(estado.ligado);
      },
      aoMudarTipos: (tipos) => {
        this.contexto.emitir('cad-snap-tipos', { tipos });
      }
    });
    this.popup = new FeicaoPopup({
      obterMapa: () => this.contexto.obterMapa(),
      obterCamada: (id) => this.contexto.obterLayerManager().getLayerDef(id),
      aoAcao: (acao, feicao) => this.tratarAcaoPopup(acao, feicao),
      liberar: (fn) => (this.contexto.liberarPopups ? this.contexto.liberarPopups(fn) : fn())
    });
    this.selecao = new SelecaoFeicoes({
      obterFeicao: (r) => this.buscar(r.camadaId, r.id),
      aplicarVisual: (camadaId, ids) => {
        const instancia = this.contexto.obterLayerManager().getLayerInstance(camadaId);
        const renderer = LayerRendererFactory.get(TIPO_CAMADA_FEICOES) as IRenderizadorFeicoes | undefined;
        if (instancia && renderer) renderer.aplicarSelecao(instancia as L.LayerGroup, ids);
      },
      aoSelecionar: (feicoes) => {
        this.contexto.emitir('cad-selecao', { feicoes });
        this.alcaEscala.atualizar(feicoes);
        if (this.edicao.editando) {
          // sair da feição em edição encerra a edição; o popup volta conforme a seleção nova
          const ed = this.edicao.feicao!;
          const mesma = feicoes.length === 1 && feicoes[0].id === ed.id && feicoes[0].camadaId === ed.camadaId;
          if (!mesma) this.edicao.parar();
          return;
        }
        // popup automático só para exatamente uma feição; com mais (ou nenhuma) fecha. Sob demanda, selecionar não abre
        if (feicoes.length === 1 && this.modoPopups() === 'automatico') this.popup.abrir(feicoes[0]);
        else this.popup.fechar();
      },
      aoSelecionarUma: (feicao) => this.contexto.emitir('cad-feicao-selecionada', { feicao }),
      visivel: (f) => this.selecionavelAgora(f),
      selecionavel: (f) => !f.oculta,
      expandir: (refs) => this.blocos.expandirSelecao(refs)
    });
  }

  /** Depois de qualquer mudança nos dados: descarta seleção órfã e atualiza/fecha o popup aberto. */
  private aposDados(): void {
    this.cotas?.sincronizar();
    this.selecao.reconciliar();
    this.alcaEscala.atualizar(this.selecao.obter());
    if (this.edicao.editando) {
      const ed = this.edicao.feicao!;
      const atualEd = this.buscar(ed.camadaId, ed.id);
      if (!atualEd || atualEd.excluida || atualEd.bloqueada) this.edicao.parar();
      else if (atualEd !== ed) this.edicao.sincronizar(atualEd);
    }
    const aberta = this.popup.aberto;
    if (!aberta) return;
    const atual = this.buscar(aberta.camadaId, aberta.id);
    if (atual && !atual.excluida) this.popup.atualizar(atual);
    else this.popup.fechar();
  }

  private lista(camadaId: string): Feicao[] {
    return this.repositorio.lista(camadaId);
  }

  /** Feição da camada pelo id (O(1)); `undefined` se não existe. */
  public buscar(camadaId: string, id: string): Feicao | undefined {
    return this.repositorio.buscar(camadaId, id);
  }

  private opcoesNormalizacao(): { aceitarOrigem: boolean } {
    return { aceitarOrigem: this.aceitarOrigem };
  }

  public definirFeicoes(camadaId: string, brutas: unknown[], opcoes?: OpcoesCamadaFeicoes): ResultadoFeicoes {
    return this.repositorio.definirFeicoes(camadaId, brutas, opcoes);
  }

  public adicionarFeicao(camadaId: string, bruta: unknown, opcoes?: OpcoesCamadaFeicoes): Feicao | null {
    return this.repositorio.adicionarFeicao(camadaId, bruta, opcoes);
  }

  /** Mescla campos de primeiro nível; `estilo` e `propriedades` também são mesclados. Ver `RepositorioFeicoes`. */
  public atualizarFeicao(camadaId: string, id: string, parcial: Record<string, any>, opcoes?: Pick<OpcoesLote, 'substituirPropriedades'>): Feicao | null {
    return this.repositorio.atualizarFeicao(camadaId, id, parcial, opcoes);
  }

  /** Grava uma feição já normalizada (usado quando o próprio mapa a altera, como ao arrastar um texto). */
  public substituir(camadaId: string, feicao: Feicao): void {
    this.repositorio.substituir(camadaId, feicao);
  }

  public removerFeicao(camadaId: string, id: string): boolean {
    return this.repositorio.removerFeicao(camadaId, id);
  }

  /** Várias mudanças numa só regravação e num só `aposDados`: remove, depois atualiza, depois adiciona. */
  public aplicarLote(camadaId: string, lote: LoteFeicoes, opcoes?: OpcoesLote): ResultadoLote {
    return this.repositorio.aplicarLote(camadaId, lote, opcoes);
  }

  /** Todas as feições de todas as camadas de feições. */
  public todasAsFeicoes(): Feicao[] {
    return this.repositorio.todas();
  }

  public obterFeicoes(camadaId: string): Feicao[] {
    return this.lista(camadaId).map((f) => ({ ...f }));
  }

  /** Traduz as ações vindas do renderizador no evento a disparar pelo componente. */
  public tratarAcaoCamada(acao: string, detalhe: { camadaId: string; feicao: Feicao; aditivo?: boolean; subtrativo?: boolean }): string | null {
    if (acao === 'feicao-movida') {
      this.substituir(detalhe.camadaId, detalhe.feicao);
      return 'cad-feicao-atualizada';
    }
    if (acao === 'feicao-clique') {
      if (this.ferramentas.ativo || this.gesto.ativo || this.mover.ativo || this.cotas.modo) return null; // com uma ferramenta (ou gesto) ativa, o clique é dela
      const ref = { camadaId: detalhe.camadaId, id: detalhe.feicao.id };
      if (detalhe.subtrativo) this.selecao.subtrair([ref]);
      else if (detalhe.aditivo) this.selecao.adicionar([ref]);
      else this.selecao.selecionar([ref]);
      return 'cad-feicao-clique';
    }
    return null;
  }

  // ---- seleção ----

  public selecionarFeicoes(refs: RefFeicao[], aditivo = false): void {
    this.selecao.selecionar(refsValidas(refs), aditivo);
  }

  public alternarSelecaoFeicao(ref: RefFeicao): void {
    this.selecao.alternar(ref);
  }

  public limparSelecaoFeicoes(): void {
    this.selecao.limpar();
  }

  /** Esc ou clique no vazio: durante a edição só encerra a edição; fora dela, limpa a seleção. */
  public aoPedirLimpeza(): void {
    if (this.ferramentas.ativo || this.gesto.ativo || this.mover.ativo || this.cotas.modo) return; // Esc é tratado pela própria ferramenta
    if (this.edicao.editando) this.edicao.cancelar();
    else this.selecao.limpar();
  }

  public obterFeicoesSelecionadas(): Feicao[] {
    return this.selecao.obter();
  }

  /** Laço: seleciona (substituindo) as feições tocadas pelo polígono; a ferramenta encerra. */
  private selecionarNoLaco(laco: LatLonPar[]): void {
    this.regiao.selecionarNoLaco(laco);
  }

  /** Caixa de seleção: só feições de camadas visíveis, interativas e desbloqueadas, com toque geométrico real. */
  public selecionarNaCaixa(caixa: CaixaPx, modo: ModoCaixa, operacao: import('./cad-feicoes-selecao-regiao').OperacaoSelecaoCaixa): void {
    this.regiao.selecionarNaCaixa(caixa, modo, operacao);
  }

  // ---- popup e câmera ----

  public definirMargensPopup(m: Partial<MargensPopup>): void {
    this.popup.definirMargens(m);
  }

  public fecharPopup(): void {
    this.popup.fechar();
  }

  private modoPopups(): ModoPopups {
    return this.contexto.modoPopups?.() ?? 'automatico';
  }

  /** Pedido explícito: abre o popup da feição (vale em qualquer modo). `false` se não existe, foi excluída ou não está na tela. */
  public abrirPopupFeicao(camadaId: string, id: string): boolean {
    if (typeof camadaId !== 'string' || typeof id !== 'string') return false;
    const f = this.buscar(camadaId, id);
    if (!f || f.excluida || !this.desenhada(f)) return false;
    this.popup.abrir(f);
    return true;
  }

  /** Duplo clique no mapa: `cad-feicao-duplo-clique` (cancelável) e, se ninguém assumir, o popup da feição sob o cursor. */
  public aoDuploClique(e: MouseEvent): void {
    this.ponteiro.duploClique(e);
  }

  /** Opções do popup (hoje: se "copiar" escreve na área de transferência). Mescla com o que já foi definido. */
  public definirOpcoesPopup(opcoes: OpcoesPopup): void {
    this.opcoesPopup = { ...this.opcoesPopup, ...opcoes } as Required<OpcoesPopup>;
  }

  public obterOpcoesPopup(): Required<OpcoesPopup> {
    return { ...this.opcoesPopup };
  }

  /**
   * Margens (px) de barras e painéis que cobrem o mapa: os HUDs de desenho e de edição se centralizam na área
   * que sobra. Mescla com o que já foi definido; `undefined` numa chave volta ao padrão (ou ao CSS `--cad-hud-*` do host).
   */
  public definirMargensHud(m: Partial<MargensHud>): void {
    this.margensHud = { ...this.margensHud, ...m };
    this.aplicarMargensHud();
  }

  /**
   * Escolhe a barra de cada ferramenta: `'padrao'` (a do kit), `'nenhum'` ou uma função que devolve a UI própria
   * (recebe o controle: `EditorVertices`, `ControleDesenho` ou `ControleOffset`). Vale a partir da próxima edição/ferramenta
   * ativada. Chave omitida mantém a anterior; `undefined` volta ao padrão. O estado vem nos eventos `cad-edicao-estado`,
   * `cad-desenho-estado` e `cad-offset-estado`.
   */
  public definirHuds(h: HudsCad): void {
    this.huds = { ...this.huds, ...h };
  }

  public obterHuds(): HudsCad {
    return { ...this.huds };
  }

  /**
   * Escolhe o desenho de cada elemento visual (alças da edição, rótulo do offset, alça de escala, cursores remotos):
   * `'padrao'`, `'nenhum'` ou função que devolve o elemento do app. Chave omitida mantém a anterior; `undefined` volta ao padrão.
   * Alças de escala e cursores já na tela são refeitos na hora; as demais valem na próxima edição/ferramenta.
   * (A caixa de seleção, `caixaSelecao`, é aplicada pelo componente.)
   */
  public definirVisuais(v: VisuaisCad): void {
    if (v === null || typeof v !== 'object') return;
    this.visuais = { ...this.visuais, ...v };
    if ('alcaEscala' in v) this.alcaEscala.redesenhar();
    if ('cursoresRemotos' in v) this.cursores.redesenhar();
  }

  public obterVisuais(): VisuaisCad {
    return { ...this.visuais };
  }

  /** Escala a feição selecionada (com `estilo.alcaEscala`) para `raioM` e emite `cad-feicao-escalada`; não precisa da alça do kit. */
  public escalarPara(camadaId: string, id: string, raioM: number): boolean {
    return this.alcaEscala.escalarPara(camadaId, id, raioM);
  }

  /** Feições selecionadas que aceitam escala (raio atual e centro), para o app desenhar a própria alça. */
  public get escalaveis() {
    return this.alcaEscala.escalaveis;
  }

  /** Cursores remotos conhecidos (usuário e posição), para o app desenhar os seus. */
  public listarCursoresRemotos() {
    return this.cursores.lista();
  }

  private aplicarMargensHud(): void {
    const map = this.contexto.obterMapa();
    if (map) aplicarMargensHud(map.getContainer(), this.margensHud);
  }

  // ---- versões (oficial × prévia) ----

  // ---- versões (oficial × prévia) ----

  public get regraVersoes(): RegraVersoes {
    return this.versoes.regra;
  }

  /** Aparece segundo a regra de oficial × prévia? */
  public visivelPorVersao(f: Feicao): boolean {
    return this.versoes.visivelPorVersao(f);
  }

  /** Vai para a tela e responde a clique, caixa, laço, snap e hover: não excluída, não oculta e visível pela regra de versões. */
  public desenhada(f: Feicao): boolean {
    return this.versoes.desenhada(f);
  }

  /** Regra da seleção: a feição em edição continua selecionada mesmo se for ocultada no meio da edição. */
  private selecionavelAgora(f: Feicao): boolean {
    const ed = this.edicao.feicao;
    if (ed && ed.id === f.id && ed.camadaId === f.camadaId) return true;
    return !f.oculta && this.visivelPorVersao(f);
  }

  public get previasGlobais(): boolean {
    return this.versoes.previasGlobais;
  }

  /** Mostra (ou esconde) as prévias de todas as entidades. Prévias de entidades sem oficial aparecem sempre. */
  public definirPreviasGlobais(ligado: boolean): void {
    this.versoes.definirPreviasGlobais(ligado);
  }

  public alternarPreviasGlobais(): void {
    this.versoes.alternarPreviasGlobais();
  }

  /** Liga/desliga a prévia da entidade a que a feição pertence. Devolve o novo estado, ou `null` se a feição não existe. */
  public alternarPrevia(camadaId: string, id: string): boolean | null {
    return this.versoes.alternarPrevia(camadaId, id);
  }

  /** A prévia da feição está sendo mostrada por pedido (global ou individual)? */
  public previaSolicitada(camadaId: string, id: string): boolean {
    return this.versoes.previaSolicitada(camadaId, id);
  }

  // ---- cursores de outros operadores ----

  public atualizarCursorRemoto(usuario: UsuarioRemoto, posicao: unknown): boolean {
    const c = normalizarCoordenada(posicao, this.opcoesNormalizacao());
    return !!c && this.cursores.atualizar(usuario, c);
  }

  public removerCursorRemoto(id: string): boolean {
    return this.cursores.remover(id);
  }

  public limparCursoresRemotos(): void {
    this.cursores.limpar();
  }

  public get cursoresRemotos(): number {
    return this.cursores.quantidade;
  }

  // ---- câmera ----

  /** Aproxima da feição; liga a camada e a prévia, se estiverem escondidas. Ponto: voa até z ≥ 17. */
  public zoomParaFeicao(camadaId: string, id: string): boolean {
    return this.camera.zoomParaFeicao(camadaId, id);
  }

  public zoomParaFeicoes(refs: RefFeicao[]): boolean {
    return this.camera.zoomParaFeicoes(refsValidas(refs));
  }

  /** Enquadra todas as feições das camadas de feições visíveis (que aparecem pela regra de versões). */
  public ajustarTudo(): boolean {
    return this.camera.ajustarTudo();
  }

  /** Enquadra a camada inteira; se estava oculta, torna-a visível. */
  public ajustarCamada(camadaId: string): boolean {
    return this.camera.ajustarCamada(camadaId);
  }

  // ---- hover e menu de contexto ----

  /** Emite `cad-feicao-hover` quando a feição sob o mouse muda (uma checagem por quadro). */
  public aoMoverMouse(e: MouseEvent): void {
    this.ponteiro.aoMoverMouse(e);
  }

  /** Botão direito: emite `cad-feicao-menu` com a feição sob o cursor (ou `null`), para o consumidor abrir o próprio menu. */
  public menuContexto(e: MouseEvent): void {
    this.ponteiro.menuContexto(e);
  }

  public destruir(): void {
    this.gesto.destruir();
    this.mover.destruir();
    this.cotas.destruir();
    this.alcaEscala.destruir();
    // o controle guarda o mapa; depois de reconectar o componente o mapa é outro
    this.ferramentas.destruir();
    this.cursores.limpar();
    this.ponteiro.limpar();
  }

  private tratarAcaoPopup(acao: AcaoFeicao, feicao: Feicao): void {
    if (acao === 'zoom') this.zoomParaFeicao(feicao.camadaId, feicao.id);
    if (acao === 'vertices') this.iniciarEdicao(feicao.camadaId, feicao.id);
    if (acao === 'copiar' && this.opcoesPopup.copiarParaAreaDeTransferencia) {
      const [lat, lon] = coordenadaDeReferencia(feicao);
      void globalThis.navigator?.clipboard?.writeText(`${lat.toFixed(6)}, ${lon.toFixed(6)}`)?.catch(() => undefined);
    }
    this.contexto.emitir('cad-feicao-acao', { acao, feicao });
  }

  // ---- snap ----

  public get snapLigado(): boolean {
    return this.snap.ligado;
  }

  public get snapAtivo(): boolean {
    return this.snap.ativo;
  }

  public get tiposSnap(): TiposSnapAtivos {
    return this.snap.tipos;
  }

  public definirSnap(ligado: boolean): void {
    this.snap.definir(!!ligado);
  }

  public alternarSnap(): void {
    this.snap.alternar();
  }

  public definirTiposSnap(tipos: Partial<TiposSnapAtivos>): void {
    if (tipos === null || typeof tipos !== 'object') return;
    this.snap.definirTipos(tipos);
  }

  public definirTipoSnap(tipo: TipoSnap, ativo: boolean): void {
    this.snap.definirTipo(tipo, ativo);
  }

  public conectarTeclado(): void {
    this.snap.conectar();
    this.teclado.conectar();
  }

  public desconectarTeclado(): void {
    this.snap.desconectar();
    this.teclado.desconectar();
  }

  private atalhosValem(): boolean {
    return this.edicao.editando || this.ferramentas.ativo || (this.contexto.atalhoValido?.() ?? true);
  }

  /** Botão "Editar" da barra: encerra a edição em curso ou edita a feição selecionada (uma só). */
  public alternarEdicaoDaSelecao(): ResultadoEdicao {
    return this.edicao.alternarEdicaoDaSelecao();
  }

  // ---- edição de vértices ----

  /** Feições visíveis cujo envelope toca um quadrado de `tolPx` px em volta de `coord`. */
  private candidatasEm(coord: LatLonPar, tolPx: number): Feicao[] {
    return this.consulta.candidatasEm(coord, tolPx);
  }

  /** Snap de uma coordenada contra as feições visíveis de todas as camadas de feições (via índice espacial). */
  public buscarSnapEm(coord: [number, number], excluir?: ExcluirSnap, referencia?: [number, number]) {
    const opcoes = referencia ? { ...this.snap.opcoes(), referencia } : this.snap.opcoes();
    return this.consulta.buscarSnapEm(coord, excluir, opcoes);
  }

  // ---- edição de vértices ----

  /** @internal Editor de vértices (usado pelos testes de caracterização). */
  public get editor(): EditorVertices | null {
    return this.edicao.editorAtual;
  }

  public get editando(): boolean {
    return this.edicao.editando;
  }

  public iniciarEdicao(camadaId: string, id: string): ResultadoEdicao {
    return this.edicao.iniciarEdicao(camadaId, id);
  }

  public pararEdicao(): void {
    this.edicao.parar();
  }

  // ---- ferramentas de desenho ----

  /** Notifica o controle de offset ativo que a calibração do host mudou (redesenha HUD e prévia na hora). */
  public notificarCalibracaoOffset(): void {
    this.ferramentas.controleOffset?.notificarCalibracao();
  }

  /** @internal Controle do offset (usado pelos testes). */
  public get desenhoOffset(): ControleOffset | null {
    return this.ferramentas.controleOffset;
  }

  /** @internal Controle de desenho (usado pelos testes de caracterização). */
  public get desenho(): ControleDesenho | null {
    return this.ferramentas.controle;
  }

  /** @internal Conta-gotas (usado pelos testes de caracterização). */
  public amostrarEstilo(coord: LatLonPar): void {
    this.ferramentas.amostrarEstilo(coord);
  }

  public get ferramentaAtiva(): Ferramenta | null {
    return this.gesto.modo === 'mover' ? 'mover' : this.cotas.modo ?? this.mover.modo ?? this.ferramentas.ferramentaAtiva;
  }

  /** Camada que recebe o que for desenhado. Não existe camada padrão: o consumidor escolhe. */
  public definirCamadaDesenho(camadaId: string | null): void {
    this.ferramentas.definirCamadaDesenho(camadaId);
  }

  public get camadaDeDesenho(): string | null {
    return this.ferramentas.camadaDeDesenho;
  }

  /** Estilo aplicado às feições desenhadas daqui para frente (o conta-gotas também o altera). */
  public definirEstiloDesenho(estilo: EstiloFeicao): void {
    this.ferramentas.definirEstiloDesenho(estilo);
  }

  public obterEstiloDesenho(): EstiloFeicao {
    return this.ferramentas.obterEstiloDesenho();
  }

  public alternarFerramenta(nome: string): ResultadoFerramenta {
    const externa = ehFerramentaDeGesto(nome) || ehFerramentaDeCota(nome);
    if (externa && this.ferramentaAtiva === nome) {
      this.desativarFerramenta();
      return { ok: true };
    }
    return externa ? this.ativarFerramenta(nome) : this.ferramentas.alternarFerramenta(nome);
  }

  public ativarFerramenta(nome: string, opcoes: { fechar?: boolean; iniciarEm?: LatLonPar } = {}): ResultadoFerramenta {
    if (ehFerramentaDeCota(nome)) {
      this.desativarFerramenta();
      this.gesto.cancelar();
      this.edicao.parar();
      this.popup.fechar();
      this.aplicarMargensHud();
      return this.cotas.iniciar(nome) ? { ok: true } : { ok: false, motivo: 'sem-mapa' };
    }
    this.cotas.cancelar();
    if (!ehFerramentaDeGesto(nome)) return this.ferramentas.ativarFerramenta(nome, opcoes);
    const r = nome === 'mover' ? this.moverFeicoesPorMouse() : this.iniciarGestoFeicoes(nome);
    return r.ok ? { ok: true } : { ok: false, motivo: r.motivo };
  }

  public desativarFerramenta(): void {
    if (this.gesto.modo === 'mover') this.gesto.cancelar(); // "mover" ligado com um bloco selecionado
    this.mover.cancelar();
    this.cotas.cancelar();
    this.ferramentas.desativarFerramenta();
  }

  // ---- mover feições ----

  /**
   * Ferramenta "mover" pelo mouse: clique na referência, depois no destino (snap e Shift valem), com prévia. Alvo: `refs` ou a
   * seleção. Com um bloco selecionado usa o gesto de blocos (`moverBlocoPorMouse`). Esc ou botão direito cancela.
   */
  public moverFeicoesPorMouse(refs?: RefFeicao[]): ResultadoGestoMover {
    // como ao ligar qualquer ferramenta: encerra a anterior, a edição de vértices e o popup
    this.ferramentas.desativarFerramenta();
    this.mover.cancelar();
    this.cotas.cancelar();
    this.gesto.cancelar();
    if (!Array.isArray(refs) && this.grupoSelecionado()) {
      const r = this.gesto.iniciarGesto('mover');
      if (r.ok) return r;
      return { ok: false, motivo: r.motivo === 'sem-mapa' || r.motivo === 'ocupado' ? r.motivo : 'bloco' };
    }
    this.edicao.parar();
    this.popup.fechar();
    this.aplicarMargensHud();
    return this.mover.iniciar(refs);
  }

  /** Ferramenta de gesto (`girar`, `escalar`, `espelhar`, `aparar`, `estender`), encerrando a anterior. */
  public iniciarGestoFeicoes(modo: FerramentaGesto, refs?: RefFeicao[]): ResultadoGestoMover {
    this.ferramentas.desativarFerramenta();
    this.cotas.cancelar();
    this.mover.cancelar();
    this.gesto.cancelar();
    this.edicao.parar();
    this.popup.fechar();
    this.aplicarMargensHud();
    return this.mover.iniciar(refs, modo);
  }

  public transformarFeicoes(refs: RefFeicao[], op: PedidoTransformacao, opcoes?: { copiar?: boolean }): ResultadoTransformacao {
    return this.operacoes.transformarFeicoes(refs, op, opcoes);
  }

  public ajustarTraco(modo: 'aparar' | 'estender', camadaId: string, id: string, clique: LatLonPar): ResultadoTransformacao {
    const limites = this.repositorio.todas().filter((f) => this.desenhada(f));
    return this.operacoes.ajustarTraco(modo, camadaId, id, clique, limites);
  }

  public fazerCanto(a: LadoFeicao, b: LadoFeicao, canto: Canto): ResultadoTransformacao {
    return this.operacoes.fazerCanto(a, b, canto);
  }

  public matrizFeicoes(refs: RefFeicao[], def: DefinicaoMatriz): ResultadoTransformacao {
    return this.operacoes.matrizFeicoes(refs, def);
  }

  public hachurarFeicoes(refs: RefFeicao[], hachura: HachuraFeicao | null): ResultadoTransformacao {
    return this.operacoes.hachurarFeicoes(refs, hachura);
  }

  /** Medidas usadas pelas ferramentas `concordar`, `chanfrar`, `matriz` e `matriz-polar`. */
  public definirMedidas(ferramenta: FerramentaComMedidas, valores: readonly number[]): boolean { return this.mover.definirMedidas(ferramenta, valores); }

  /** Move as feições `lesteM`/`norteM` metros numa só transação. Ver `OperacoesFeicoes.moverFeicoes`. */
  public moverFeicoes(refs: RefFeicao[], lesteM: number, norteM: number): ResultadoMoverFeicoes {
    return this.operacoes.moverFeicoes(refs, lesteM, norteM);
  }

  public cancelarMoverFeicoes(): void { this.mover.cancelar(); }
  public get moverFeicoesAtivo(): boolean { return this.mover.ativo; }

  /** Mostra a feição com a geometria provisória (prévia do gesto de mover); nada é gravado. */
  private previsualizarFeicao(f: Feicao): void {
    const instancia = this.contexto.obterLayerManager().getLayerInstance(f.camadaId);
    const renderer = LayerRendererFactory.get(TIPO_CAMADA_FEICOES) as IRenderizadorFeicoes | undefined;
    if (instancia && renderer) renderer.previsualizar(instancia as L.LayerGroup, f);
  }

  public limparMedicao(): void {
    this.ferramentas.limparMedicao();
  }

  /** Vértices já colocados na figura em andamento (0 sem ferramenta ou sem figura). */
  public get nosDesenho(): number {
    return this.ferramentas.nosDesenho;
  }

  public desfazerVerticeDesenho(): boolean {
    return this.ferramentas.desfazerVerticeDesenho();
  }

  public get travaAngular(): number | null {
    return this.ferramentas.travaAngular;
  }

  public definirTravaAngular(passo: unknown): number | null {
    return this.ferramentas.definirTravaAngular(passo);
  }

  public camposEntradaDesenho(): CampoEntrada[] {
    return this.ferramentas.camposEntradaDesenho();
  }

  public definirValoresDesenho(valores: unknown): CampoEntrada[] {
    return this.ferramentas.definirValoresDesenho(valores);
  }

  public confirmarValoresDesenho(): boolean {
    return this.ferramentas.confirmarValoresDesenho();
  }

  public cancelarValoresDesenho(): void {
    this.ferramentas.cancelarValoresDesenho();
  }

  /** Liga/desliga a tecla S do snap (o botão e `definirSnap` continuam valendo). */
  public definirAtalhoSnap(ligado: boolean): void {
    this.snap.atalhoS = ligado;
  }

  private idLivre(camadaId: string, base: string): string {
    const existentes = new Set(this.lista(camadaId).map((f) => f.id));
    if (!existentes.has(base)) return base;
    let n = 2;
    while (existentes.has(`${base}_${n}`)) n++;
    return `${base}_${n}`;
  }

  /** Divide polígonos pela linha de corte (selecionados; sem seleção, o primeiro cortado). Ver `OperacoesFeicoes`. */
  public dividirComLinha(linha: LatLonPar[]): boolean {
    return this.operacoes.dividirComLinha(linha);
  }

  /** Cria um polígono de buffer ao redor da feição (na camada dela, ou em `camadaDestino`). */
  public gerarBuffer(camadaId: string, id: string, metros: number, opcoes: { camadaDestino?: string; id?: string } = {}): Feicao | null {
    return this.operacoes.gerarBuffer(camadaId, id, metros, opcoes);
  }

  /** Configura o cálculo de offset do gerenciador (`modo`, `fusoUtm`, `altitudeM`, `espaco`). */
  public definirOpcoesOffset(opcoes: OpcoesCalculoOffset): void {
    this.opcoesOffsetLocal = { ...this.opcoesOffsetLocal, ...opcoes };
  }

  /** Opções efetivas de cálculo de offset (combina as do componente com eventuais overrides locais). */
  public obterOpcoesOffset(): OpcoesCalculoOffset {
    return { ...(this.contexto.opcoesOffset?.() ?? {}), ...this.opcoesOffsetLocal };
  }

  /** Cria a feição paralela (offset de CAD) a `metros` do `lado` do sentido do traçado. */
  public offsetFeicao(
    camadaId: string,
    id: string,
    metros: number,
    lado: 'esquerda' | 'direita',
    opcoes: {
      camadaDestino?: string;
      id?: string;
      apagarOrigem?: boolean;
      modoCalculo?: ModoOffsetCalculo;
      fusoUtm?: number;
      altitudeM?: number;
    } = {}
  ): Feicao | null {
    return this.operacoes.offsetFeicao(camadaId, id, metros, lado, opcoes);
  }

  /** Copia a feição deslocada (em metros para leste/norte). */
  public duplicarFeicao(camadaId: string, id: string, deslocamento: { lesteM?: number; norteM?: number } = {}, opcoes: { id?: string } = {}): Feicao | null {
    // duplicar o mestre de um bloco duplica o bloco inteiro (novo grupo); membros não se duplicam sozinhos
    const bloco = this.blocos.blocoDaFeicao(camadaId, id);
    if (bloco?.mestre && bloco.mestre.id === id && bloco.mestre.camadaId === camadaId) {
      const r = this.blocos.duplicar(bloco.grupoId, deslocamento, { grupoId: opcoes.id });
      return r.ok ? r.mestre : null;
    }
    return this.operacoes.duplicarFeicao(camadaId, id, deslocamento, opcoes);
  }

  /** Junta linhas (encadeando pontas) ou dois polígonos numa feição só; as originais saem. Ver `OperacoesFeicoes`. */
  public juntarFeicoes(camadaId: string, ids: string[], opcoes: { toleranciaM?: number; id?: string } = {}): Feicao | null {
    return this.operacoes.juntarFeicoes(camadaId, ids, opcoes);
  }

  // ---- blocos paramétricos ----

  /** Prévia dos membros de um bloco para o mestre com a geometria `mestre` (nada é gravado). Devolve quantos membros foram previstos. */
  public previsualizarBloco(mestre: Feicao): number {
    const lotes = this.blocos.previsualizar(mestre);
    const renderer = LayerRendererFactory.get(TIPO_CAMADA_FEICOES) as IRenderizadorFeicoes | undefined;
    let total = 0;
    for (const [camadaId, feicoes] of lotes) {
      const instancia = this.contexto.obterLayerManager().getLayerInstance(camadaId);
      if (instancia && renderer) renderer.previsualizarLote(instancia as L.LayerGroup, feicoes);
      total += feicoes.length;
    }
    return total;
  }

  /** Mestre e membros com a geometria provisória (gesto de mouse sobre o bloco); nada é gravado. */
  private previsualizarMestre(mestre: Feicao): void {
    const instancia = this.contexto.obterLayerManager().getLayerInstance(mestre.camadaId);
    const renderer = LayerRendererFactory.get(TIPO_CAMADA_FEICOES) as IRenderizadorFeicoes | undefined;
    if (instancia && renderer) renderer.previsualizar(instancia as L.LayerGroup, mestre);
    this.previsualizarBloco(mestre);
  }

  /** Devolve a tela ao que está gravado: mestre e membros voltam à geometria do repositório. */
  private restaurarBloco(grupoId: string): void {
    const b = this.blocos.obter(grupoId);
    const renderer = LayerRendererFactory.get(TIPO_CAMADA_FEICOES) as IRenderizadorFeicoes | undefined;
    if (!b || !renderer) return;
    for (const f of [...(b.mestre ? [b.mestre] : []), ...b.membros]) {
      const instancia = this.contexto.obterLayerManager().getLayerInstance(f.camadaId);
      if (instancia) renderer.previsualizar(instancia as L.LayerGroup, f);
    }
  }

  /** Bloco da seleção: todas as feições selecionadas de bloco pertencem ao mesmo grupo. */
  private grupoSelecionado(): string | null {
    const ids = new Set<string>();
    for (const f of this.selecao.obter()) {
      const b = this.blocos.blocoDaFeicao(f.camadaId, f.id);
      if (b) ids.add(b.grupoId);
    }
    return ids.size === 1 ? [...ids][0] : null;
  }

  /** Insere um bloco pelo mouse (clique no ponto de inserção, ou nos vértices da guia). Esc ou botão direito cancela. */
  public iniciarInserirBlocoPorMouse(nome: string, opcoes: OpcoesGestoInserir): ResultadoGestoBloco { return this.gesto.iniciarInserir(nome, opcoes); }
  /** Move, gira ou escala a instância pelo mouse (clique de referência, depois de confirmação; Shift trava o giro em 15°). */
  public iniciarGestoBloco(tipo: TipoGestoBloco, grupoId?: string): ResultadoGestoBloco { return this.gesto.iniciarGesto(tipo, grupoId); }
  public cancelarGestoBloco(): void { this.gesto.cancelar(); }
  public get gestoBlocoAtivo(): boolean { return this.gesto.ativo; }
  public get modoGestoBloco() { return this.gesto.modo; }

  public controlesDoBloco(grupoId: string) { return this.blocos.controles(grupoId); }
  public moverControleBloco(grupoId: string, controleId: string, coordenada: LatLonPar): ResultadoOperacaoBloco { return this.blocos.moverControle(grupoId, controleId, coordenada); }
  public registrarBloco(definicao: unknown) { return this.blocos.registrar(definicao); }
  public listarBlocos() { return this.blocos.registro.listar(); }
  public obterDefinicaoBloco(nome: string) { return this.blocos.registro.obter(nome); }
  public inserirBloco(nome: string, opcoes: OpcoesInserirBloco): ResultadoOperacaoBloco { return this.blocos.inserir(nome, opcoes); }
  public editarBloco(grupoId: string, opcoes: OpcoesEditarBloco): ResultadoOperacaoBloco { return this.blocos.editar(grupoId, opcoes); }
  public regerarBloco(grupoId: string): ResultadoOperacaoBloco { return this.blocos.regerar(grupoId); }
  public explodirBloco(grupoId: string): ResultadoOperacaoBloco { return this.blocos.explodir(grupoId); }
  public moverBloco(grupoId: string, lesteM: number, norteM: number): ResultadoOperacaoBloco { return this.blocos.mover(grupoId, lesteM, norteM); }
  public girarBloco(grupoId: string, graus: number): ResultadoOperacaoBloco { return this.blocos.girar(grupoId, graus); }
  public escalarBloco(grupoId: string, fator: number): ResultadoOperacaoBloco { return this.blocos.escalar(grupoId, fator); }
  public duplicarBloco(grupoId: string, deslocamento?: { lesteM?: number; norteM?: number }): ResultadoOperacaoBloco { return this.blocos.duplicar(grupoId, deslocamento); }
  public obterBloco(grupoId: string): BlocoDaTela | null { return this.blocos.obter(grupoId); }
  public blocoDaFeicao(camadaId: string, id: string): BlocoDaTela | null { return this.blocos.blocoDaFeicao(camadaId, id); }
  public desfazerBloco(patch: PatchBloco): PatchBloco | null { return this.blocos.aplicarPatch(patch); }
}
