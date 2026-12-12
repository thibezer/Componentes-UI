/* ====================================================
   UI Camadas - Renderizador da Árvore de Camadas
   Hierarquia Profissional de Camadas e Feições Vetoriais
   ==================================================== */

import { CamadaItem, FeicaoItem } from './tipos';
import { ICONES } from './camadas-icones';
import { escapeHtml, sanitizarCorCss, corParaHex } from './camadas-utils';
import { renderizarThumbGeometria } from './camadas-thumb';
import {
  criarContextoLinhaFeicao,
  renderizarLinhaFeicao,
  renderizarAvisoTruncamento,
  renderizarChipContagem,
  renderizarLinhaVazia,
  renderizarEspacoVirtual,
  atributosPosicaoAria,
  type PosicaoAria
} from './camadas-linha-feicao';
import {
  construirHierarquiaCamadas,
  calcularEstadoHerdado,
  type CamadaNodoHierarquico
} from './camadas-hierarquia';
import { filtrarCamadasPorBusca, indexarMetricasEscopo, LIMITE_FEICOES_POR_CAMADA } from './camadas-selecao';
import { semMembrosAgrupados, type ProjecaoBlocos } from './camadas-blocos';
import {
  planejarArvore,
  containerVirtual,
  type CorridaFeicoes,
  type JanelaCorrida,
  type PlanoArvore,
  type ViewportVirtual
} from './camadas-virtual';

export interface ParametrosRenderArvore {
  camadas: CamadaItem[];
  feicoes: FeicaoItem[];
  camadaAtivaId: string | null;
  expandedLayers: Set<string>;
  selectedFeatureIds: Set<string>;
  selectedLayerIds?: Set<string>;
  activeSettingsLayerId: string | null;
  editingLayerId: string | null;
  editingFeatureId: string | null;
  searchQuery: string;
  titulo?: string;
  mostrarBusca?: boolean;
  limitesPorCamada?: ReadonlyMap<string, number>;
  limiteFeicoesPorCamada?: number;
  mostrarBotaoColapsar?: boolean;
  ordemFilhosPorPai?: ReadonlyMap<string, readonly string[]>;
  /** Área visível da árvore: com altura, corridas longas de feições viram janela virtual. */
  viewport?: ViewportVirtual | null;
  /**
   * Blocos paramétricos: `feicoes` já é a lista projetada (bloco = linha do mestre, membros recolhidos fora, ver
   * `projetarBlocos`) e `blocos` traz o papel de cada feição de bloco e as contagens. `null`/ausente = sem blocos.
   */
  blocos?: ProjecaoBlocos | null;
}

export { escapeHtml, renderizarThumbGeometria, construirHierarquiaCamadas };
export type { CamadaNodoHierarquico };

/**
 * Calcula `stroke-dasharray` e `stroke-linecap` para a prévia SVG do traçado padrão,
 * escalando os intervalos conforme a espessura para que pontos e traços nunca se fundam.
 */
export function calcularEstiloPreviewTracado(
  dashArray: string,
  strokeWidth: number
): { dasharray: string; linecap: 'round' | 'butt' } {
  const dash = (dashArray || '').trim();
  const w = Number.isFinite(strokeWidth) ? Math.max(0.5, strokeWidth) : 2;
  if (!dash) return { dasharray: '', linecap: 'round' };
  if (dash === '2, 4') {
    const gap = Math.max(5, Math.round(w * 2.2));
    return { dasharray: `0.01, ${gap}`, linecap: 'round' };
  }
  if (dash === '6, 6') {
    const traco = Math.max(8, Math.round(w * 2.2));
    const gap = Math.max(6, Math.round(w * 1.6));
    return { dasharray: `${traco}, ${gap}`, linecap: 'butt' };
  }
  if (dash === '8, 4, 2, 4') {
    const traco = Math.max(10, Math.round(w * 2.6));
    const gap = Math.max(5, Math.round(w * 1.4));
    const ponto = Math.max(2, Math.round(w * 0.6));
    return { dasharray: `${traco}, ${gap}, ${ponto}, ${gap}`, linecap: 'butt' };
  }
  return { dasharray: dash, linecap: 'butt' };
}

export function renderizarArvoreCamadas(params: ParametrosRenderArvore): string {
  return renderizarArvoreComPlano(params).html;
}

/** Linhas de uma corrida de feições: só a fatia da janela, entre espaçadores quando a corrida é virtual. */
export function renderizarCorridaFeicoes(
  corrida: CorridaFeicoes,
  janela: JanelaCorrida,
  alturaLinha: number,
  renderizarLinha: (feicao: FeicaoItem, aria: PosicaoAria | null) => string,
  totalIrmaos: number,
  comAria: boolean
): string {
  const partes: string[] = [];
  const chaveSegura = escapeHtml(corrida.chave);
  if (janela.virtual) partes.push(renderizarEspacoVirtual(chaveSegura, 'antes', janela.inicio * alturaLinha));
  for (let i = janela.inicio; i < janela.fim; i++) {
    const aria = comAria ? { posicao: corrida.posInicial + i, total: totalIrmaos } : null;
    partes.push(renderizarLinha(corrida.feicoes[i], aria));
  }
  if (janela.virtual) {
    partes.push(renderizarEspacoVirtual(chaveSegura, 'depois', (corrida.feicoes.length - janela.fim) * alturaLinha));
  }
  return partes.join('');
}

/** Igual a `renderizarArvoreCamadas`, devolvendo também o plano da lista virtual usado no HTML. */
export function renderizarArvoreComPlano(params: ParametrosRenderArvore): { html: string; plano: PlanoArvore } {
  const {
    camadas,
    feicoes,
    camadaAtivaId,
    expandedLayers,
    selectedFeatureIds,
    selectedLayerIds,
    activeSettingsLayerId,
    editingLayerId,
    editingFeatureId,
    searchQuery,
    titulo = 'CAMADAS',
    mostrarBusca = true,
    limitesPorCamada,
    limiteFeicoesPorCamada = LIMITE_FEICOES_POR_CAMADA,
    mostrarBotaoColapsar = false,
    ordemFilhosPorPai,
    viewport = null,
    blocos = null
  } = params;
  const infoBlocos = blocos?.info ?? null;

  const q = (searchQuery || '').trim().toLowerCase();
  // Com busca, só entram na árvore as camadas que casam (ou levam a um resultado)
  const busca = filtrarCamadasPorBusca(camadas, feicoes, q);

  // Indexação rápida de feições por camada
  const featsByLayer = new Map<string, FeicaoItem[]>();
  for (let i = 0; i < feicoes.length; i++) {
    const f = feicoes[i];
    if (!f || !f.id) continue;
    const lid = f.layerId || '';
    if (!featsByLayer.has(lid)) featsByLayer.set(lid, []);
    featsByLayer.get(lid)!.push(f);
  }

  // Grupo oculto ou travado: descendentes ficam esmaecidos/travados sem mudar o próprio estado
  const herdado = calcularEstadoHerdado(camadas);
  const hierarquia = construirHierarquiaCamadas(camadas);
  // O chip e o círculo de seleção contam itens: um bloco vale 1, as linhas de membro sob ele não contam
  const listasDoEscopo = busca ? busca.feicoesPorCamada : featsByLayer;
  const metricasEscopo = indexarMetricasEscopo(
    hierarquia,
    infoBlocos ? semMembrosAgrupados(listasDoEscopo, infoBlocos) : listasDoEscopo,
    selectedFeatureIds,
    busca?.camadasVisiveis
  );

  const plano = planejarArvore(
    {
      hierarquia,
      feicoesPorCamada: busca ? busca.feicoesPorCamada : featsByLayer,
      camadasVisiveis: busca?.camadasVisiveis ?? null,
      expandida: (id) => (q ? true : expandedLayers.has(id)),
      limite: (id) => limitesPorCamada?.get(id) ?? limiteFeicoesPorCamada,
      ordemFilhosPorPai,
      blocos: infoBlocos
    },
    viewport,
    activeSettingsLayerId
  );

  const allVisible = camadas.every((l) => l.visible !== false);
  const allExpanded = camadas.length > 0 && camadas.every((l) => expandedLayers.has(l.id));

  const buscaHtml = mostrarBusca
    ? `
    <div class="ui-tree-search-wrapper" part="busca">
      <span class="ui-tree-search-icon">${ICONES.busca}</span>
      <input type="text" class="ui-tree-search-input" id="input-layer-search" part="campo-busca" aria-label="Buscar camada ou feição" placeholder="Buscar camada ou feição..." value="${escapeHtml(
        searchQuery
      )}" />
      ${
        searchQuery
          ? `<button type="button" class="ui-tree-search-clear" id="btn-clear-layer-search" title="Limpar busca" aria-label="Limpar busca">${ICONES.fechar}</button>`
          : ''
      }
    </div>
  `
    : '';

  const toolbarHtml = `
    <div class="ui-tree-toolbar" part="toolbar">
      <div class="ui-tree-title-group">
        <span class="ui-tree-section-title" part="titulo">${escapeHtml(titulo || 'CAMADAS')}</span>
        <span class="ui-tree-count-badge" part="contador">${camadas.length}</span>
      </div>
      <div class="ui-tree-actions">
        <slot name="cabecalho-acoes"></slot>
        <button type="button" id="btn-toggle-all-vis" class="ui-tree-action-btn" title="${
          allVisible ? 'Ocultar Todas as Camadas' : 'Exibir Todas as Camadas'
        }" aria-label="${allVisible ? 'Ocultar Todas as Camadas' : 'Exibir Todas as Camadas'}">
          ${allVisible ? ICONES.olhoAberto : ICONES.olhoFechado}
        </button>
        <button type="button" id="btn-toggle-all-expand" class="ui-tree-action-btn" aria-label="${
          allExpanded ? 'Recolher Todos os Grupos' : 'Expandir Todos os Grupos'
        }" title="${
          allExpanded ? 'Recolher Todos os Grupos' : 'Expandir Todos os Grupos'
        }">
          <span class="ui-chevron-icon ${allExpanded ? 'open' : ''}">${ICONES.chevronDir}</span>
        </button>
        ${
          mostrarBotaoColapsar
            ? `<button type="button" id="btn-colapsar" class="ui-camadas-btn-colapsar" title="Recolher painel" aria-label="Recolher painel">${ICONES.recolherPainel}</button>`
            : ''
        }
      </div>
    </div>
    ${buscaHtml}
  `;

  /** Blocos e feições reais do ramo (camada + subcamadas): só existe quando há bloco, para o título do chip. */
  const detalheBlocosDoRamo = (nodo: CamadaNodoHierarquico): { blocos: number; feicoes: number } | undefined => {
    if (!blocos || busca) return undefined;
    let nBlocos = 0;
    let nFeicoes = 0;
    const visitados = new Set<string>();
    const somar = (n: CamadaNodoHierarquico): void => {
      if (visitados.has(n.camada.id)) return;
      visitados.add(n.camada.id);
      const c = blocos.porCamada.get(n.camada.id);
      if (c) {
        nBlocos += c.blocos;
        nFeicoes += c.feicoes;
      }
      for (const sub of n.subcamadas) somar(sub);
    };
    somar(nodo);
    return nBlocos > 0 ? { blocos: nBlocos, feicoes: nFeicoes } : undefined;
  };

  // Função recursiva para renderizar um nó e todas as suas subcamadas
  const renderizarNodo = (nodo: CamadaNodoHierarquico, ariaGrupo: PosicaoAria | null = null): string => {
    const layer = nodo.camada;
    if (busca && !busca.camadasVisiveis.has(layer.id)) return '';
    const depth = nodo.depth;
    const subcamadas = nodo.subcamadas;
    const subcamadasExibidas = busca
      ? subcamadas.filter((s) => busca.camadasVisiveis.has(s.camada.id))
      : subcamadas;
    const container = plano.estrutura.containers.get(layer.id);
    const isGroup = Boolean(layer.isGroup || subcamadas.length > 0);

    const safeId = escapeHtml(layer.id);
    const safeName = escapeHtml(layer.name || (isGroup ? 'Novo Grupo' : 'Camada'));
    const safeColor = sanitizarCorCss(layer.color, '#00E08A');
    const isVisible = layer.visible !== false;
    const isLocked = layer.locked === true;
    const isExpanded = q ? true : expandedLayers.has(layer.id);
    const isSettingsOpen = activeSettingsLayerId === layer.id;
    const isActiveLayer = camadaAtivaId === layer.id;
    const isSelectedLayer = selectedLayerIds?.has(layer.id) ?? false;
    const isFixa = plano.camadasFixas.has(layer.id);
    const heranca = herdado.get(layer.id);
    const ocultaPorAncestral = heranca?.ocultaPorAncestral === true;
    const travadaPorAncestral = heranca?.travadaPorAncestral === true;

    const layerFeats = busca ? busca.feicoesPorCamada.get(layer.id) || [] : featsByLayer.get(layer.id) || [];
    const metrica = metricasEscopo.get(layer.id) ?? { total: 0, selecionadas: 0 };

    const allFeatsSelected = metrica.total > 0 && metrica.selecionadas === metrica.total;
    const someFeatsSelected = metrica.selecionadas > 0 && metrica.selecionadas < metrica.total;

    // Feições reais da camada (membros de bloco contam), para o drawer; `layerFeats` são as linhas
    const totalFeicoesReais = blocos && !busca ? blocos.porCamada.get(layer.id)?.feicoes ?? layerFeats.length : layerFeats.length;
    const maxFeats = container?.limite ?? limitesPorCamada?.get(layer.id) ?? limiteFeicoesPorCamada;
    const hasTruncated = layerFeats.length > maxFeats;

    const ctxLinha = criarContextoLinhaFeicao(layer, depth, heranca, infoBlocos);
    const renderizarLinhaDaFeicao = (feat: FeicaoItem, aria: PosicaoAria | null): string =>
      renderizarLinhaFeicao(feat, ctxLinha, selectedFeatureIds.has(feat.id), editingFeatureId === feat.id, aria);

    const truncateNotice = hasTruncated ? renderizarAvisoTruncamento(safeId, maxFeats, layerFeats.length) : '';

    // Opacidade vinda de fora pode ser NaN, string ou fora de [0, 1]: normaliza só para exibição
    const opacidadeBruta = Number(layer.opacity ?? 1);
    const currentOpacity = Number.isFinite(opacidadeBruta) ? Math.min(1, Math.max(0, opacidadeBruta)) : 1;
    const currentOpacityPct = Math.round(currentOpacity * 100);

    // Traçado padrão da camada (espessura e padrão de tracejado)
    const espessuraBruta = Number(layer.strokeWidth ?? 2);
    const currentStrokeWidth = Number.isFinite(espessuraBruta) ? Math.min(8, Math.max(0.5, espessuraBruta)) : 2;
    const currentDashArray = typeof layer.dashArray === 'string' ? layer.dashArray.trim() : '';
    const presetsDash = ['', '6, 6', '2, 4', '8, 4, 2, 4'];
    const dashPersonalizado = currentDashArray !== '' && !presetsDash.includes(currentDashArray);
    const previewTracado = calcularEstiloPreviewTracado(currentDashArray, currentStrokeWidth);

    const settingsDrawerHtml = isSettingsOpen
      ? `
      <div class="ui-layer-settings-drawer" id="settings-drawer-${safeId}" part="drawer" style="--drawer-cor-camada: ${safeColor};">
        <div class="ui-drawer-header">
          <div class="ui-drawer-header-left">
            <span class="ui-drawer-icon">${ICONES.engrenagem}</span>
            <span class="ui-drawer-title">Propriedades</span>
          </div>
          <button type="button" class="ui-drawer-btn-fechar" data-layer-settings-close="${safeId}" title="Fechar configurações (Esc)" aria-label="Fechar configurações">
            ${ICONES.fechar}
          </button>
        </div>

        <div class="ui-drawer-body">
          <!-- Cor + Opacidade em barra única compacta -->
          <div class="ui-drawer-row">
            <div class="ui-drawer-row-label">
              <span>Cor e Opacidade</span>
              <span class="ui-drawer-color-hex" id="hex-color-${safeId}">${safeColor.toUpperCase()}</span>
            </div>
            <div class="ui-drawer-opacity-bar">
              <div class="ui-drawer-color-swatch-wrap">
                <button type="button" class="ui-drawer-color-swatch" id="sample-color-${safeId}" data-layer-color-swatch="${safeId}" style="background-color: ${safeColor};" title="Alterar cor da camada (${safeColor.toUpperCase()})" aria-label="Alterar cor da camada"></button>
                <input type="color" aria-label="Cor da camada" data-layer-color-picker="${safeId}" value="${corParaHex(safeColor, '#00e08a')}" class="ui-drawer-color-native" tabindex="-1" />
              </div>
              <div class="ui-drawer-checker-track">
                <input type="range" aria-label="Opacidade da camada" min="0.05" max="1" step="0.05" value="${Number(currentOpacity) || 0}" data-layer-opacity-slider="${safeId}" class="ui-drawer-opacity-slider" />
              </div>
              <span class="ui-drawer-badge-sr" id="badge-op-${safeId}">${currentOpacityPct}%</span>
              <label class="ui-drawer-stroke-width-wrap ui-drawer-opacity-input-wrap" title="Opacidade da camada em porcentagem (0 a 100)">
                <input type="number" class="ui-drawer-stroke-number ui-drawer-opacity-number" id="input-op-${safeId}" data-layer-opacity-input="${safeId}" min="0" max="100" step="1" value="${currentOpacityPct}" aria-label="Opacidade da camada em porcentagem" />
                <span class="ui-drawer-stroke-unit" aria-hidden="true">%</span>
              </label>
            </div>
          </div>

          <!-- Traçado da Camada -->
          <div class="ui-drawer-row">
            <div class="ui-drawer-row-label">
              <span>Traçado</span>
            </div>
            <div class="ui-drawer-stroke-controls">
              <div class="ui-drawer-stroke-preview" title="Prévia do traçado">
                <svg viewBox="0 0 260 14" width="100%" height="14" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                  <line id="preview-stroke-line-${safeId}" x1="4" y1="7" x2="256" y2="7" stroke="${safeColor}" stroke-width="${currentStrokeWidth}" stroke-dasharray="${escapeHtml(previewTracado.dasharray)}" stroke-linecap="${previewTracado.linecap}" />
                </svg>
              </div>
              <div class="ui-drawer-stroke-inputs">
                <input type="range" aria-label="Espessura do traço" min="0.5" max="8" step="0.5" value="${currentStrokeWidth}" data-layer-stroke-width="${safeId}" class="ui-drawer-slider ui-drawer-stroke-slider" />
                <label class="ui-drawer-stroke-width-wrap" title="Largura do traçado em pixels (0.5 a 8)">
                  <input type="number" class="ui-drawer-stroke-number" id="input-stroke-${safeId}" data-layer-stroke-width-input="${safeId}" min="0.5" max="8" step="0.5" value="${currentStrokeWidth}" aria-label="Largura do traçado em pixels" />
                  <span class="ui-drawer-stroke-unit" aria-hidden="true">px</span>
                </label>
                <ui-lista-flutuante class="ui-drawer-lista ui-drawer-dash-select" data-layer-dash-select="${safeId}" value="${escapeHtml(currentDashArray)}" aria-label="Estilo do traço">
                  <option value="">Sólido</option>
                  <option value="6, 6">Tracejado</option>
                  <option value="2, 4">Pontilhado</option>
                  <option value="8, 4, 2, 4">Traço-Ponto</option>
                  ${dashPersonalizado ? `<option value="${escapeHtml(currentDashArray)}" selected>Personalizado (${escapeHtml(currentDashArray)})</option>` : ''}
                </ui-lista-flutuante>
              </div>
            </div>
          </div>
        </div>

        <div class="ui-drawer-footer">
          <div class="ui-drawer-meta-info">
            <span>${subcamadas.length > 0 ? `${subcamadas.length} subcamadas · ` : ''}${totalFeicoesReais} ${totalFeicoesReais === 1 ? 'feição' : 'feições'}</span>
          </div>
          <div class="ui-drawer-actions">
            <button type="button" class="ui-drawer-btn-sublayer" data-add-sublayer="${safeId}" title="Adicionar nova camada dentro desta">
              ${ICONES.mais} Subcamada
            </button>
            <button type="button" class="ui-drawer-btn-danger" data-delete-layer="${safeId}" title="Excluir esta camada e suas feições">
              ${ICONES.lixeira}
              <span class="ui-btn-label">Excluir</span>
            </button>
          </div>
        </div>
      </div>
    `
      : '';

    // Subcamadas e feições na ordem mista configurada (padrão: subcamadas primeiro, feições depois). Linhas de
    // feição só existem com a camada (e os ancestrais) expandida; corridas longas entram só na fatia visível.
    const comAria = container ? containerVirtual(container, plano.janelas) : false;
    const filhosHtml = (container?.filhos ?? [])
      .map((item) => {
        if (item.tipo === 'camada') {
          return renderizarNodo(item.nodo, comAria ? { posicao: item.posicao, total: container!.totalIrmaos } : null);
        }
        const janela = plano.janelas.get(item.corrida.chave);
        if (!janela) return '';
        return renderizarCorridaFeicoes(
          item.corrida,
          janela,
          plano.alturaLinha,
          renderizarLinhaDaFeicao,
          container!.totalIrmaos,
          comAria
        );
      })
      .join('');

    return `
      <div class="ui-layer-group ${depth > 0 ? 'is-sublayer-group' : ''}" data-layer-id="${safeId}" data-layer-depth="${depth}" role="treeitem" aria-level="${depth + 1}" aria-expanded="${isExpanded}" part="grupo" style="--layer-active-color: ${safeColor};"${atributosPosicaoAria(ariaGrupo)}>
        <div class="ui-layer-row ${!isVisible ? 'hidden-layer' : ''} ${
      isActiveLayer ? 'active-drawing-layer' : ''
    } ${isSelectedLayer ? 'selected-row' : ''} ${depth > 0 ? 'is-sublayer' : ''} ${isGroup ? 'is-group-row' : ''} ${ocultaPorAncestral ? 'herdado-oculto' : ''} ${
      travadaPorAncestral ? 'herdado-travado' : ''
    }${isFixa ? ' ui-layer-row-fixa' : ''}" data-layer-row="${safeId}" data-layer-id="${safeId}" tabindex="-1" draggable="true" part="${
      isActiveLayer
        ? isSelectedLayer
          ? 'camada camada-ativa camada-selecionada'
          : 'camada camada-ativa'
        : isSelectedLayer
        ? 'camada camada-selecionada'
        : 'camada'
    }" aria-selected="${isSelectedLayer}" ${isActiveLayer ? 'aria-current="true"' : ''} style="--layer-depth: ${depth};">
          <div class="ui-col ui-col-drag" title="Arrastar para reordenar Z-Index">${ICONES.dragHandle}</div>

          <div class="ui-col ui-col-eye" data-layer-eye="${safeId}" role="button" tabindex="0" aria-label="${
      isVisible ? 'Ocultar Camada' : 'Exibir Camada'
    }" title="${
      isVisible ? 'Ocultar Camada' : 'Exibir Camada'
    }">
            ${isVisible ? ICONES.olhoAberto : ICONES.olhoFechado}
          </div>

          <div class="ui-col ui-col-lock ${!isLocked ? 'ui-lock-open' : ''}" data-layer-lock="${safeId}" role="button" tabindex="0" aria-label="${
      isLocked ? 'Desbloquear Camada' : 'Bloquear Camada'
    }" title="${
      isLocked ? 'Desbloquear Camada' : 'Bloquear Camada'
    }">
            ${isLocked ? ICONES.cadeadoTrancado : ICONES.cadeadoAberto}
          </div>

          <div class="ui-col ui-col-colorbar ui-col-colorbar-editavel" part="barra-cor" data-layer-color="${safeId}" role="button" tabindex="0" style="background: ${safeColor};" aria-label="Alterar cor da camada" title="Alterar cor da camada (usada no destaque de seleção)"></div>

          <div class="ui-col ui-col-chevron" data-layer-expand="${safeId}" role="button" tabindex="0" aria-label="${isExpanded ? 'Recolher grupo' : 'Expandir grupo'}">
            <span class="ui-chevron-icon ${isExpanded ? 'open' : ''}">${ICONES.chevronDir}</span>
          </div>

          <div class="ui-col ui-col-name" data-layer-name-trigger="${safeId}" title="Clique para ativar camada de desenho | Duplo clique para renomear">
            ${
              editingLayerId === layer.id
                ? `<input type="text" class="ui-inline-rename-input" data-inline-layer-input="${safeId}" value="${safeName}" />`
                : `<span class="ui-name-text">${safeName}</span>
                   ${renderizarChipContagem(metrica.total, layerFeats.length, subcamadas.length, isGroup, detalheBlocosDoRamo(nodo))}`
            }
          </div>

          <div class="ui-col ui-col-actions">
            <button type="button" class="ui-micro-btn" data-layer-fit="${safeId}" title="Enquadrar camada no mapa" aria-label="Enquadrar camada no mapa">${ICONES.alvoEnquadrar}</button>
            <button type="button" class="ui-micro-btn ${isSettingsOpen ? 'active' : ''}" data-layer-settings="${safeId}" title="Ajustar cor, hierarquia, opacidade e excluir" aria-label="Configurações da camada" aria-expanded="${isSettingsOpen}">${ICONES.engrenagem}</button>
          </div>

          <div class="ui-col ui-col-target" data-layer-target="${safeId}" role="button" tabindex="0" aria-label="Selecionar todas as feições deste grupo" title="Selecionar todas as feições deste grupo">
            <div class="ui-target-circle ${
              allFeatsSelected ? 'selected' : someFeatsSelected ? 'partial' : ''
            }"></div>
          </div>
        </div>

        ${settingsDrawerHtml}

        <div class="ui-children-container ${depth > 0 ? 'is-subchildren' : ''}" role="group" style="--parent-depth: ${depth}; --parent-layer-color: ${safeColor}; display: ${isExpanded ? 'block' : 'none'};">
          ${filhosHtml}
          ${truncateNotice}
          ${
            subcamadasExibidas.length === 0 && layerFeats.length === 0
              ? renderizarLinhaVazia(isGroup)
              : ''
          }
        </div>
      </div>
    `;
  };

  // Lista plana: sem camadas, as feições da raiz (`layerId` vazio) aparecem direto, sem cabeçalho de camada
  const raizPlana = camadas.length === 0 ? (featsByLayer.get('') ?? []).filter((f) => !q || String(f.name ?? '').toLowerCase().includes(q)) : [];
  const ctxRaiz = criarContextoLinhaFeicao({ id: '', name: '' } as CamadaItem, 0, undefined, infoBlocos);
  const raizHtml = raizPlana
    .slice(0, limiteFeicoesPorCamada)
    .map((f) => renderizarLinhaFeicao(f, ctxRaiz, selectedFeatureIds.has(f.id), editingFeatureId === f.id))
    .join('');
  const camadasHtml =
    busca && busca.camadasVisiveis.size === 0 && !raizHtml
      ? `<div class="ui-search-empty" part="estado-vazio" role="status">Nenhum resultado para “${escapeHtml((searchQuery || '').trim())}”</div>`
      : camadas.length === 0 && raizPlana.length === 0 && !busca
      ? `<div class="ui-panel-empty-slot" part="estado-vazio"><slot name="vazio"></slot></div>`
      : raizHtml || plano.estrutura.raizes.map((nodo) => renderizarNodo(nodo)).join('');

  const html = `
    ${toolbarHtml}
    <div class="ui-panel-box">
      <div class="ui-layer-tree" id="ui-layer-tree-mount" role="tree" aria-label="Camadas e feições" aria-multiselectable="true" part="arvore">
        ${camadasHtml}
      </div>
    </div>
  `;
  return { html, plano };
}
