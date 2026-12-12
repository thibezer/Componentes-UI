/* ====================================================
   UI Camadas - Marcação da linha de feição e dos avisos da camada
   Responsabilidade única: gerar o HTML (strings seguras) da linha de feição, do chip de contagem, do aviso
   de truncamento e da linha "Camada vazia". Funções puras, compartilhadas pelo render completo
   (camadas-arvore-renderer.ts) e pela atualização incremental (camadas-atualizacao-incremental.ts).
   ==================================================== */

import type { CamadaItem, FeicaoItem } from './tipos';
import type { EstadoHerdadoCamada } from './camadas-hierarquia';
import type { InfoLinhaBloco } from './camadas-blocos';
import { ICONES } from './camadas-icones';
import { escapeHtml, sanitizarCorCss } from './camadas-utils';
import { renderizarThumbGeometria } from './camadas-thumb';

/** O que a linha de uma feição herda da camada onde ela está. */
export interface ContextoLinhaFeicao {
  /** `id` da camada, já escapado para atributo HTML. */
  camadaIdSeguro: string;
  /** Cor da camada, sanitizada (fallback da cor da feição). */
  corCamada: string;
  /** Profundidade da camada na hierarquia (a feição fica um nível abaixo). */
  profundidade: number;
  /** Camada oculta ou sob grupo oculto: a linha fica esmaecida. */
  esmaecida: boolean;
  /** Camada travada ou sob grupo travado: o cadeado da feição não pode ser alterado. */
  travadaPelaCamada: boolean;
  /** Papéis de bloco das feições (mestre = linha do bloco, membro = derivado); `null` sem blocos. */
  blocos: ReadonlyMap<string, InfoLinhaBloco> | null;
}

export function criarContextoLinhaFeicao(
  camada: CamadaItem,
  profundidade: number,
  heranca: EstadoHerdadoCamada | undefined,
  blocos: ReadonlyMap<string, InfoLinhaBloco> | null = null
): ContextoLinhaFeicao {
  return {
    camadaIdSeguro: escapeHtml(camada.id),
    corCamada: sanitizarCorCss(camada.color, '#00E08A'),
    profundidade,
    esmaecida: camada.visible === false || heranca?.ocultaPorAncestral === true,
    travadaPelaCamada: camada.locked === true || heranca?.travadaPorAncestral === true,
    blocos
  };
}

const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;

/** Título do chip de contagem: total do ramo e, num grupo, quanto é da própria camada. */
export function tituloContagem(totalRamo: number, proprias: number, subcamadas: number, blocos?: ContagemBlocosRamo): string {
  if (blocos && blocos.blocos > 0) {
    const detalhe = `${plural(blocos.blocos, 'bloco', 'blocos')} · ${plural(blocos.feicoes, 'feição', 'feições')}`;
    return subcamadas === 0 ? detalhe : `${detalhe} no grupo · ${plural(subcamadas, 'subcamada', 'subcamadas')}`;
  }
  if (subcamadas === 0) return plural(totalRamo, 'feição', 'feições');
  return `${plural(totalRamo, 'feição', 'feições')} no grupo (${proprias} nesta camada) · ${plural(subcamadas, 'subcamada', 'subcamadas')}`;
}

/** Blocos e feições reais de um ramo: o chip conta itens (bloco = 1) e o título mostra os dois. */
export interface ContagemBlocosRamo {
  blocos: number;
  feicoes: number;
}

/** Chip com o total de feições do ramo; vazio num grupo sem feições. */
export function renderizarChipContagem(
  totalRamo: number,
  proprias: number,
  subcamadas: number,
  ehGrupo: boolean,
  blocos?: ContagemBlocosRamo
): string {
  if (totalRamo === 0 && ehGrupo) return '';
  return `<span class="ui-count-chip" title="${tituloContagem(totalRamo, proprias, subcamadas, blocos)}">${totalRamo}</span>`;
}

/** Textos do aviso "Exibindo X de Y", compartilhados pelo HTML e pela atualização no lugar. */
export function textosAvisoTruncamento(exibidas: number, total: number): { resumo: string; botao: string } {
  const restantes = total - exibidas;
  return {
    resumo: `Exibindo ${exibidas} de ${total} feições. Use a busca acima para filtrar.`,
    botao: `Mostrar mais (+${Math.min(80, restantes)})`
  };
}

export function renderizarAvisoTruncamento(camadaIdSeguro: string, exibidas: number, total: number): string {
  const textos = textosAvisoTruncamento(exibidas, total);
  return `<div class="ui-truncate-notice" role="note">
          <span>${textos.resumo}</span>
          <button type="button" class="ui-truncate-more-btn" data-layer-show-more="${camadaIdSeguro}">${textos.botao}</button>
        </div>`;
}

export function renderizarLinhaVazia(ehGrupo: boolean): string {
  return `<div class="ui-empty-row" part="estado-vazio"><span>${ehGrupo ? 'Grupo vazio (adicione subcamadas ou feições)' : 'Camada vazia — desenhe ou arraste feições'}</span></div>`;
}

/**
 * Campos da feição que aparecem na linha (`name`, `color`, `visible`, `locked`, `status`, `type`, `geometryType`,
 * `coordinates`, `layerId`): se nenhum mudou, a linha desenhada continua válida. Acessos escritos um a um: é o laço quente
 * de `definirCamadas`/`definirFeicoes` (20 mil feições), e o acesso por chave variável não é otimizado pelo motor JS.
 */
export function mesmaLinhaFeicao(a: FeicaoItem, b: FeicaoItem): boolean {
  return a.name === b.name && a.layerId === b.layerId && a.visible === b.visible && a.locked === b.locked && a.color === b.color &&
    a.status === b.status && a.type === b.type && a.geometryType === b.geometryType && a.coordinates === b.coordinates;
}

/** Posição da linha entre os irmãos, para leitores de tela quando só parte das linhas está no DOM. */
export interface PosicaoAria {
  posicao: number;
  total: number;
}

/** Atributos `aria-posinset`/`aria-setsize` (vazio sem lista virtual: o leitor de tela conta os irmãos do DOM). */
export function atributosPosicaoAria(aria: PosicaoAria | null | undefined): string {
  return aria ? ` aria-posinset="${aria.posicao}" aria-setsize="${aria.total}"` : '';
}

/** Espaçador que ocupa a altura das linhas fora da janela virtual (a barra de rolagem continua certa). */
export function renderizarEspacoVirtual(chaveSegura: string, lado: 'antes' | 'depois', altura: number): string {
  const px = Number.isFinite(altura) && altura > 0 ? Math.round(altura) : 0;
  return `<div class="ui-virtual-espaco" data-virtual-espaco="${chaveSegura}:${lado}" aria-hidden="true" style="height: ${px}px;"></div>`;
}

export function renderizarLinhaFeicao(
  feat: FeicaoItem,
  ctx: ContextoLinhaFeicao,
  selecionada: boolean,
  editando: boolean,
  aria?: PosicaoAria | null
): string {
  const { camadaIdSeguro: safeId, corCamada, profundidade: depth } = ctx;
  const featId = escapeHtml(feat.id);
  const featName = escapeHtml(feat.name || 'Feição');
  const featColor = sanitizarCorCss(feat.color, corCamada);
  const isFeatVisible = feat.visible !== false;
  const featTravadaPelaCamada = ctx.travadaPelaCamada;
  const isFeatLocked = feat.locked === true || featTravadaPelaCamada;
  const tituloLockFeicao = featTravadaPelaCamada
    ? 'Bloqueada pela camada'
    : isFeatLocked
      ? 'Desbloquear Feição'
      : 'Bloquear Feição';

  // Estilo Adobe: o estado padrão (oficial) não ganha selo; só a exceção (prévia) é sinalizada
  const statusTag =
    feat.status === 'previa'
      ? `<span class="ui-previa-dot" title="Geometria prévia" aria-label="Geometria prévia"></span>`
      : '';

  // Bloco paramétrico: o mestre é a linha do bloco; membros são derivados (somente leitura)
  const bi = ctx.blocos?.get(feat.id) ?? null;
  const ehBloco = bi !== null && bi.papel === 'bloco';
  const ehMembro = bi !== null && bi.papel === 'membro';
  const nivelLinha = depth + 1 + (ehMembro && bi.agrupado ? 1 : 0);
  const grupoSeguro = bi ? escapeHtml(bi.grupoId) : '';
  const classesBloco = ehBloco ? ' ui-bloco-row' : ehMembro ? ' ui-bloco-membro' : '';
  const atributosBloco = ehBloco
    ? ` data-bloco-row="${grupoSeguro}" aria-expanded="${bi.expandido}"`
    : ehMembro
      ? ` data-bloco-membro="${grupoSeguro}"`
      : '';
  const tituloLinha = ehMembro
    ? `Derivado do bloco «${escapeHtml(bi.mestreNome || bi.tipo)}»: clique para selecionar o bloco`
    : ehBloco
      ? 'Bloco: clique para selecionar o bloco inteiro | Arraste para mover o bloco'
      : 'Clique para selecionar | Arraste para reordenar';
  const tituloMembros = ehBloco
    ? `${plural(bi.membros, 'membro', 'membros')}${bi.foraDaCamada > 0 ? ` (${bi.foraDaCamada} em outras camadas)` : ''}`
    : '';
  const marcaBloco = ehBloco
    ? `<span class="ui-bloco-chip" title="${tituloMembros}">${bi.membros}</span>`
    : ehMembro
      ? `<span class="ui-bloco-derivado" title="Geometria derivada do mestre do bloco">derivado</span>`
      : '';
  const chevronBloco = ehBloco
    ? `<span class="ui-bloco-chevron ${bi.expandido ? 'open' : ''}" data-bloco-toggle="${grupoSeguro}" role="button" tabindex="0" aria-label="${
        bi.expandido ? 'Recolher bloco' : 'Expandir bloco'
      }" title="${bi.expandido ? 'Recolher membros' : 'Mostrar membros'}">${ICONES.chevronDir}</span>`
    : '';

  return `
          <div class="ui-feat-row ${selecionada ? 'selected-row' : ''} ${
          !isFeatVisible ? 'hidden-row' : ''
        } ${ctx.esmaecida ? 'herdado-oculto' : ''}${classesBloco}" data-feat-row="${featId}" data-feat-select="${featId}" data-feat-layer="${safeId}" role="treeitem" aria-level="${nivelLinha + 1}" aria-selected="${selecionada}" tabindex="-1" draggable="${ehMembro ? 'false' : 'true'}" part="${
          (ehBloco ? 'bloco ' : ehMembro ? 'bloco-membro ' : '') + (selecionada ? 'feicao feicao-selecionada' : 'feicao')
        }" style="--layer-depth: ${nivelLinha};" title="${tituloLinha}"${atributosBloco}${atributosPosicaoAria(aria)}>
            ${
              ehMembro
                ? `<div class="ui-col ui-col-eye ui-col-inerte" aria-hidden="true"></div>
            <div class="ui-col ui-col-lock ui-col-inerte" aria-hidden="true"></div>`
                : `<div class="ui-col ui-col-eye" data-feat-eye="${featId}" role="button" tabindex="0" aria-label="${
          isFeatVisible ? 'Ocultar Feição' : 'Exibir Feição'
        }" title="${
          isFeatVisible ? 'Ocultar Feição' : 'Exibir Feição'
        }">
              ${isFeatVisible ? ICONES.olhoAberto : ICONES.olhoFechado}
            </div>

            <div class="ui-col ui-col-lock ${!isFeatLocked ? 'ui-lock-open' : ''}" data-feat-lock="${featId}" ${
          featTravadaPelaCamada ? 'data-locked-by-layer="true"' : ''
        } role="button" tabindex="0" aria-label="${tituloLockFeicao}" title="${tituloLockFeicao}">
              ${isFeatLocked ? ICONES.cadeadoTrancado : ICONES.cadeadoAberto}
            </div>`
            }

            <div class="ui-col ui-col-colorbar" part="barra-cor" style="background: ${corCamada};"></div>
            <div class="ui-col ui-col-thumb">
              <div class="ui-thumb-box">${renderizarThumbGeometria(feat.type || feat.geometryType, featColor, feat.coordinates)}</div>
            </div>

            <div class="ui-col ui-col-name"${ehMembro ? '' : ` data-feat-name-trigger="${featId}" title="Duplo clique para renomear"`}>
              ${chevronBloco}${
                editando && !ehMembro
                  ? `<input type="text" class="ui-inline-rename-input" data-inline-feat-input="${featId}" value="${featName}" />`
                  : `<span class="ui-name-text">${featName}</span>${statusTag}${marcaBloco}`
              }
            </div>

            <div class="ui-col ui-col-actions">
              <button type="button" class="ui-micro-btn" data-feat-fit="${featId}" title="${ehBloco ? 'Enquadrar bloco no mapa' : 'Enquadrar no mapa'}" aria-label="${ehBloco ? 'Enquadrar bloco no mapa' : 'Enquadrar feição no mapa'}">${ICONES.alvoEnquadrar}</button>
            </div>

            <div class="ui-col ui-col-target" data-feat-target="${featId}" role="button" tabindex="0" aria-label="${ehBloco ? 'Selecionar bloco' : 'Selecionar feição'}" title="${ehBloco ? 'Selecionar bloco' : 'Selecionar feição'}">
              <div class="ui-target-circle ${selecionada ? 'selected' : ''}"></div>
            </div>
          </div>
        `;
}
