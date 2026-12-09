/* ====================================================
   UI Camadas - Renderização do painel
   Responsabilidade única: montar o HTML do corpo (árvore, rodapé e mapas base),
   preservando scroll e foco, e religar eventos e arraste depois do innerHTML.
   ==================================================== */

import type { MapaBaseItem, MudancaFeicoes } from './tipos';
import { renderizarArvoreComPlano } from './camadas-arvore-renderer';
import { renderizarRodapeAcoes } from './camadas-rodape';
import { contarItensSelecionados } from './camadas-blocos';
import { renderizarGridMapasBase } from './camadas-mapas-base';
import { conectarEventosArvore, conectarEventosFeicoes } from './camadas-eventos-arvore';
import { conectarMostrarMais } from './camadas-eventos-camadas';
import { conectarArrasteControles } from './camadas-arraste-controles';
import {
  tentarAtualizacaoIncremental,
  aplicarPlanoNosContainers,
  agruparPorCamada,
  containersComJanelaAlterada,
  entradaPlanoSemBusca
} from './camadas-atualizacao-incremental';
import {
  conjuntosIguais,
  mapearGrupos,
  sincronizarCamadasFixasDOM,
  type ContextoJanela
} from './camadas-janela-dom';
import { calcularEstadoHerdado, construirHierarquiaCamadas } from './camadas-hierarquia';
import { listaSemLimite, planejarArvore, posicionarJanelas, type PlanoArvore, type ViewportVirtual } from './camadas-virtual';
import { buscarPorAtributo } from './camadas-utils';
import { ICONES } from './camadas-icones';
import type { CamadasHostCompleto } from './camadas-host';
import type { CamadasDragDropManager } from './camadas-drag-drop';

/** O que a renderização lê do componente (além do contrato de eventos). */
export interface HostRenderizavel extends CamadasHostCompleto {
  mapasBase: MapaBaseItem[];
  editingLayerId: string | null;
  editingFeatureId: string | null;
  readonly flutuante: boolean;
  readonly mostrarMapasBase: boolean;
  readonly mapasBaseRecolhido: boolean;
  readonly mostrarRodape: boolean;
  /** Plano da lista virtual em uso no DOM. */
  planoVirtual: PlanoArvore | null;
  getAttribute(nome: string): string | null;
}

/** Resultado de uma passada que mexe só em parte da árvore. */
export interface ResultadoParcial {
  /** `false`: o DOM não pôde ser garantido e o chamador deve redesenhar o painel. */
  ok: boolean;
  /** Uma linha com o foco saiu da janela virtual. */
  focoPerdido: boolean;
  /** A linha da ordem de Tab saiu do DOM (outra precisa assumir). */
  tabulavelRemovida?: boolean;
}

/** Troca uma <img> de miniatura que não carregou pelo mesmo placeholder usado por "Sem Mapa". */
export function substituirMiniaturaQuebrada(img: HTMLImageElement): void {
  if (!img.isConnected) return;
  const placeholder = document.createElement('div');
  placeholder.className = 'ui-basemap-preview-none';
  placeholder.innerHTML = ICONES.gradeCad;
  img.replaceWith(placeholder);
}

export function renderizarPainel(
  host: HostRenderizavel,
  shadow: ShadowRoot,
  corpo: HTMLElement,
  dragDrop: CamadasDragDropManager,
  viewport: ViewportVirtual | null = null
): void {
    // Blocos paramétricos: cada bloco vira uma linha (a do mestre); sem bloco, `feicoes` segue como sempre foi
    const projecao = host.projetarBlocosAgora?.() ?? null;
    host.projecaoBlocos = projecao;

    // Renderiza a árvore de camadas e feições (corridas longas só na fatia visível)
    const { html: arvoreHtml, plano } = renderizarArvoreComPlano({
      camadas: host.camadas,
      feicoes: projecao?.feicoes ?? host.feicoes,
      blocos: projecao,
      camadaAtivaId: host.camadaAtivaId,
      expandedLayers: host.expandedLayers,
      selectedFeatureIds: host.selectedFeatureIds,
      selectedLayerIds: host.selectedLayerIds,
      activeSettingsLayerId: host.activeSettingsLayerId,
      editingLayerId: host.editingLayerId,
      editingFeatureId: host.editingFeatureId,
      searchQuery: host.searchQuery,
      titulo: host.titulo,
      mostrarBusca: host.mostrarBusca,
      limitesPorCamada: host.expandedFeatureLimits,
      mostrarBotaoColapsar: host.flutuante && host.getAttribute('colapsavel') !== 'false',
      ordemFilhosPorPai: host.ordemFilhosPorPai,
      viewport
    });
    host.planoVirtual = plano;

    const mapasBaseHtml = host.mostrarMapasBase
      ? renderizarGridMapasBase(host.mapasBase, host.mapaBaseAtivo, host.mapasBaseRecolhido)
      : '';

    const rodapeHtml = host.mostrarRodape
      ? renderizarRodapeAcoes(
          host.camadas,
          host.feicoes,
          host.selectedFeatureIds,
          host.camadaAtivaId,
          host.selectedLayerIds,
          projecao ? contarItensSelecionados(host.selectedFeatureIds, host.feicoes, projecao.info) : undefined
        )
      : '';

    // O innerHTML recria a árvore inteira: guarda scroll e foco para devolvê-los depois
    const treeAntes = shadow.getElementById('ui-layer-tree-mount');
    const scrollCorpo = corpo.scrollTop;
    const scrollArvore = treeAntes ? treeAntes.scrollTop : 0;
    const focado = shadow.activeElement as HTMLInputElement | HTMLElement | null;
    const focoId = focado && corpo.contains(focado) ? focado.id : '';
    // Sem id (linhas, botões de ícone), o foco volta pelo primeiro atributo data-* que identifica o controle
    const focoChave =
      focado && !focoId && corpo.contains(focado)
        ? Array.from(focado.attributes).find((at) => at.name.startsWith('data-') && at.value !== '')
        : undefined;
    const caret =
      focado && 'selectionStart' in focado ? (focado as HTMLInputElement).selectionStart : null;

    corpo.innerHTML = `
      ${arvoreHtml}
      ${rodapeHtml}
      ${mapasBaseHtml}
    `;

    corpo.scrollTop = scrollCorpo;
    const treeDepois = shadow.getElementById('ui-layer-tree-mount');
    if (treeDepois) treeDepois.scrollTop = scrollArvore;

    if (focoId) {
      const novo = shadow.getElementById(focoId) as HTMLInputElement | null;
      if (novo) {
        novo.focus({ preventScroll: true });
        if (caret !== null && typeof novo.setSelectionRange === 'function') {
          try {
            novo.setSelectionRange(caret, caret);
          } catch {
            // Tipos de input sem suporte a seleção (ex.: color) são ignorados
          }
        }
      }
    }

    if (!focoId && focoChave) {
      buscarPorAtributo(corpo, focoChave.name, focoChave.value)?.focus({ preventScroll: true });
    }

    // Roving tabindex: apenas a primeira linha entra na ordem de Tab; as demais usam setas
    shadow.querySelector<HTMLElement>('[data-layer-row], [data-feat-row]')?.setAttribute('tabindex', '0');

    // Miniaturas remotas podem falhar (offline, CSP, link quebrado): troca pelo placeholder neutro
    corpo.querySelectorAll<HTMLImageElement>('img[data-basemap-thumb]').forEach((img) => {
      const trocarPorPlaceholder = (): void => substituirMiniaturaQuebrada(img);
      img.addEventListener('error', trocarPorPlaceholder, { once: true });
      // O erro pode ter ocorrido antes de o ouvinte existir
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) trocarPorPlaceholder();
    });

    conectarEventosArvore(host, shadow);
    dragDrop.bindAll();
}

/**
 * Tenta atualizar só as linhas de feição afetadas pela `mudanca`, sem tocar no resto do painel (foco, scroll e
 * listeners das linhas existentes ficam como estão). Devolve `false` quando o chamador deve redesenhar tudo.
 */
export function renderizarFeicoesIncremental(
  host: HostRenderizavel,
  shadow: ShadowRoot,
  dragDrop: CamadasDragDropManager,
  mudanca: MudancaFeicoes,
  viewport: ViewportVirtual | null = null
): ResultadoParcial {
  const contexto: { focoPerdido?: boolean; tabulavelRemovida?: boolean } = {};
  try {
    const ok = tentarAtualizacaoIncremental(host, shadow, mudanca, ligadorDeLinhas(host, shadow, dragDrop), viewport, contexto);
    return { ok, focoPerdido: contexto.focoPerdido === true, tabulavelRemovida: contexto.tabulavelRemovida === true };
  } catch (erro) {
    // Entrada hostil ou DOM inesperado: o render completo reconstrói tudo a partir do modelo
    console.warn('[UI-Camadas] atualização incremental falhou; redesenhando o painel.', erro);
    return { ok: false, focoPerdido: false };
  }
}

/** Liga eventos, "Mostrar mais", arraste e renomear só nos elementos novos dentro de `raiz`. */
function ligadorDeLinhas(host: HostRenderizavel, shadow: ShadowRoot, dragDrop: CamadasDragDropManager) {
  return (raiz: ParentNode): void => {
    conectarEventosFeicoes(host, raiz);
    conectarMostrarMais(host, raiz);
    conectarArrasteControles(host, shadow, raiz);
    dragDrop.bindLinhasFeicao(raiz);
  };
}

/**
 * Leva a janela virtual ao `viewport` atual (rolagem, redimensionamento) ou, com `reestruturar`, ao estado de
 * expansão atual (camada expandida ou recolhida no lugar), mexendo só nos containers cujo conteúdo muda.
 */
export function atualizarJanelaVirtual(
  host: HostRenderizavel,
  shadow: ShadowRoot,
  dragDrop: CamadasDragDropManager,
  viewport: ViewportVirtual | null,
  reestruturar = false
): ResultadoParcial {
  const falha: ResultadoParcial = { ok: false, focoPerdido: false };
  const anterior = host.planoVirtual;
  const arvore = shadow.getElementById('ui-layer-tree-mount');
  if (!anterior || !arvore) return falha;
  try {
    let plano: PlanoArvore;
    // Árvore ganhou ou perdeu altura: o limite de linhas muda (aviso "Mostrar mais" incluso), redesenha tudo
    if (listaSemLimite(viewport) !== anterior.semLimite) return falha;
    if (reestruturar) {
      // Lista plana e busca ativa têm estrutura própria: o render completo cuida delas
      if (host.camadas.length === 0 || (host.searchQuery || '').trim() !== '') return falha;
      const hierarquia = construirHierarquiaCamadas(host.camadas);
      const projecao = host.projetarBlocosAgora?.() ?? null;
      // Blocos apareceram ou sumiram desde o último render: o DOM precisa ser refeito por inteiro
      if ((projecao?.totalBlocos ?? 0) !== (host.projecaoBlocos?.totalBlocos ?? 0)) return falha;
      host.projecaoBlocos = projecao;
      plano = planejarArvore(
        entradaPlanoSemBusca(host, hierarquia, agruparPorCamada(projecao?.feicoes ?? host.feicoes), projecao?.info ?? null),
        viewport,
        host.activeSettingsLayerId
      );
    } else {
      const { janelas, camadasFixas, alturaLinha } = posicionarJanelas(anterior.estrutura, viewport, host.activeSettingsLayerId);
      plano = { estrutura: anterior.estrutura, janelas, camadasFixas, alturaLinha, semLimite: anterior.semLimite, blocos: anterior.blocos };
    }
    const ids = containersComJanelaAlterada(anterior, plano);
    const fixasMudaram = !conjuntosIguais(anterior.camadasFixas, plano.camadasFixas);
    if (ids.length === 0 && !fixasMudaram) {
      host.planoVirtual = plano;
      return { ok: true, focoPerdido: false };
    }
    const grupos = mapearGrupos(arvore);
    let focoPerdido = false;
    let tabulavelRemovida = false;
    if (ids.length > 0) {
      let herdado: ReturnType<typeof calcularEstadoHerdado> | null = null;
      const ctx: ContextoJanela = {
        shadow,
        plano,
        selecionadas: host.selectedFeatureIds,
        editandoFeicaoId: host.editingFeatureId,
        herdado: () => (herdado ??= calcularEstadoHerdado(host.camadas)),
        idsRefazer: new Set<string>(),
        ligar: ligadorDeLinhas(host, shadow, dragDrop)
      };
      if (!aplicarPlanoNosContainers(ctx, grupos, ids)) return falha;
      focoPerdido = ctx.focoPerdido === true;
      tabulavelRemovida = ctx.tabulavelRemovida === true;
    }
    if (fixasMudaram) {
      sincronizarCamadasFixasDOM(grupos, plano.camadasFixas);
    }
    host.planoVirtual = plano;
    return { ok: true, focoPerdido, tabulavelRemovida };
  } catch (erro) {
    console.warn('[UI-Camadas] atualização da janela virtual falhou; redesenhando o painel.', erro);
    return falha;
  }
}
