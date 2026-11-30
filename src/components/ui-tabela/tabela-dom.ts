import estilos from './ui-tabela.css?inline';
import type { DensidadeTabela, TabelaColuna } from './tipos';

export interface EstruturaDOMElementos {
  containerElement: HTMLDivElement;
  tableElement: HTMLTableElement;
  theadElement: HTMLTableSectionElement;
  tbodyElement: HTMLTableSectionElement;
  tfootElement: HTMLTableSectionElement;
  colgroupElement: HTMLTableColElement;
  emptyElement: HTMLDivElement;
  loadingElement: HTMLDivElement;
  erroElement: HTMLDivElement;
  /** Região só para leitores de tela (contagem de resultados do filtro). */
  anuncioElement: HTMLDivElement;
}

export function formatWidth(largura?: string | number): string {
  if (largura === undefined || largura === null || largura === '') return '';
  return typeof largura === 'number' ? `${largura}px` : largura;
}

export function aplicarClasseColuna(el: Element, classe?: string): void {
  if (!classe) return;
  for (const token of classe.trim().split(/\s+/)) {
    if (token) el.classList.add(token);
  }
}

export function getAlignmentClass(alinhamento?: string): string {
  if (alinhamento === 'centro' || alinhamento === 'center') return 'ui-tabela--alinhar-centro';
  if (alinhamento === 'direita' || alinhamento === 'right') return 'ui-tabela--alinhar-direita';
  return 'ui-tabela--alinhar-esquerda';
}

export function getTextAlign(alinhamento?: string): string {
  if (alinhamento === 'centro' || alinhamento === 'center') return 'center';
  if (alinhamento === 'direita' || alinhamento === 'right') return 'right';
  return 'left';
}

export function getRowHeight(densidade: DensidadeTabela): number {
  if (densidade === 'compacta') return 30;
  if (densidade === 'relaxada') return 56;
  return 42;
}

export interface InfoColunaFixa {
  fixa?: 'esquerda' | 'direita';
  offset?: string;
  ultimaEsquerda?: boolean;
  primeiraDireita?: boolean;
}

/** Retorna apenas as colunas não ocultas (`!c.oculta`). */
export function obterColunasVisiveis(colunas: TabelaColuna[]): TabelaColuna[] {
  return colunas.filter((c) => !c.oculta);
}

function extrairLarguraPx(largura?: string | number): number {
  if (typeof largura === 'number') return Number.isFinite(largura) && largura > 0 ? largura : 0;
  if (typeof largura === 'string') {
    const limpa = largura.trim();
    if (/^\d+(\.\d+)?(px)?$/i.test(limpa)) {
      const n = parseFloat(limpa);
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
  }
  return 0;
}

/**
 * Calcula `left` e `right` acumulados em px para colunas com `fixa: 'esquerda' | 'direita'`.
 * Usa `largurasMedidas` (do DOM) quando > 0 e faz fallback para `coluna.largura` em px.
 */
export function calcularOffsetsColunasFixas(
  colunasVisiveis: TabelaColuna[],
  largurasMedidas?: number[]
): InfoColunaFixa[] {
  const infos: InfoColunaFixa[] = colunasVisiveis.map((c) => ({ fixa: c.fixa }));
  const larguraCol = (i: number): number => {
    const medida = largurasMedidas?.[i];
    if (medida !== undefined && Number.isFinite(medida) && medida > 0) return medida;
    return extrairLarguraPx(colunasVisiveis[i]?.largura);
  };

  let acumuladoEsquerda = 0;
  let ultimoIndiceEsquerda = -1;
  for (let i = 0; i < colunasVisiveis.length; i++) {
    if (colunasVisiveis[i].fixa === 'esquerda') {
      infos[i].offset = `${acumuladoEsquerda}px`;
      acumuladoEsquerda += larguraCol(i);
      ultimoIndiceEsquerda = i;
    }
  }
  if (ultimoIndiceEsquerda >= 0) infos[ultimoIndiceEsquerda].ultimaEsquerda = true;

  let acumuladoDireita = 0;
  let primeiroIndiceDireita = -1;
  for (let i = colunasVisiveis.length - 1; i >= 0; i--) {
    if (colunasVisiveis[i].fixa === 'direita') {
      infos[i].offset = `${acumuladoDireita}px`;
      acumuladoDireita += larguraCol(i);
      primeiroIndiceDireita = i;
    }
  }
  if (primeiroIndiceDireita >= 0) infos[primeiroIndiceDireita].primeiraDireita = true;

  return infos;
}

/** Aplica classes e offsets `left`/`right` de coluna fixa em um `<th>` ou `<td>`. */
export function aplicarEstiloColunaFixa(el: HTMLTableCellElement, info?: InfoColunaFixa): void {
  el.classList.remove(
    'ui-tabela__celula--fixa-esquerda',
    'ui-tabela__celula--fixa-direita',
    'ui-tabela__celula--fixa-esquerda-ultima',
    'ui-tabela__celula--fixa-direita-primeira'
  );
  el.style.left = '';
  el.style.right = '';
  if (!info?.fixa) return;

  if (info.fixa === 'esquerda') {
    el.classList.add('ui-tabela__celula--fixa-esquerda');
    if (info.ultimaEsquerda) el.classList.add('ui-tabela__celula--fixa-esquerda-ultima');
    el.style.left = info.offset ?? '0px';
  } else if (info.fixa === 'direita') {
    el.classList.add('ui-tabela__celula--fixa-direita');
    if (info.primeiraDireita) el.classList.add('ui-tabela__celula--fixa-direita-primeira');
    el.style.right = info.offset ?? '0px';
  }
}

export function montarEstruturaDOM(
  shadow: ShadowRoot,
  textoVazio: string,
  maxHeightAttr: string | null,
  carregando: boolean
): EstruturaDOMElementos {
  shadow.innerHTML = `<style>${estilos}</style>`;

  const container = document.createElement('div');
  container.className = 'ui-tabela-container';
  container.setAttribute('part', 'base');
  if (maxHeightAttr) {
    container.style.maxHeight = maxHeightAttr;
  }

  // Empty State Placeholder
  const emptyDiv = document.createElement('div');
  emptyDiv.className = 'ui-tabela__empty';
  emptyDiv.setAttribute('part', 'vazio');
  emptyDiv.style.display = 'none';
  emptyDiv.setAttribute('role', 'status');

  const svgIcon = document.createElement('div');
  svgIcon.innerHTML = `
    <svg class="ui-tabela__empty-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zM7 10h2v7H7zm4-3h2v10h-2zm4 6h2v4h-2z"/>
    </svg>`;

  const textSpan = document.createElement('span');
  textSpan.className = 'ui-tabela__empty-text';
  textSpan.textContent = textoVazio;

  const slotVazio = document.createElement('slot');
  slotVazio.name = 'vazio';
  slotVazio.appendChild(svgIcon);
  slotVazio.appendChild(textSpan);
  emptyDiv.appendChild(slotVazio);

  // Table elements
  const tableElement = document.createElement('table');
  tableElement.className = 'ui-tabela';
  tableElement.setAttribute('part', 'tabela');
  tableElement.setAttribute('role', 'grid');
  const colgroupElement = document.createElement('colgroup');
  const theadElement = document.createElement('thead');
  theadElement.setAttribute('part', 'cabecalho');
  const tbodyElement = document.createElement('tbody');
  tbodyElement.setAttribute('part', 'corpo');
  const tfootElement = document.createElement('tfoot');
  tfootElement.setAttribute('part', 'rodape');
  tfootElement.hidden = true;

  tableElement.appendChild(colgroupElement);
  tableElement.appendChild(theadElement);
  tableElement.appendChild(tbodyElement);
  tableElement.appendChild(tfootElement);

  // Erro de carregamento remoto (oculto até um ui-fetch-erro)
  const erroDiv = document.createElement('div');
  erroDiv.className = 'ui-tabela__erro';
  erroDiv.setAttribute('part', 'erro');
  erroDiv.setAttribute('role', 'alert');
  erroDiv.style.display = 'none';
  const erroTexto = document.createElement('div');
  erroTexto.className = 'ui-tabela__erro-texto';
  const erroMsg = document.createElement('span');
  erroMsg.className = 'ui-tabela__erro-mensagem';
  const erroDetalhe = document.createElement('span');
  erroDetalhe.className = 'ui-tabela__erro-detalhe';
  erroTexto.appendChild(erroMsg);
  erroTexto.appendChild(erroDetalhe);
  const erroAcao = document.createElement('button');
  erroAcao.type = 'button';
  erroAcao.className = 'ui-tabela__erro-acao';
  erroAcao.setAttribute('part', 'erro-acao');
  erroAcao.textContent = 'Tentar novamente';
  const slotErro = document.createElement('slot');
  slotErro.name = 'erro';
  slotErro.appendChild(erroTexto);
  slotErro.appendChild(erroAcao);
  erroDiv.appendChild(slotErro);

  const anuncioDiv = document.createElement('div');
  anuncioDiv.className = 'ui-tabela__sr';
  anuncioDiv.setAttribute('role', 'status');
  anuncioDiv.setAttribute('aria-live', 'polite');

  container.appendChild(erroDiv);
  container.appendChild(tableElement);
  container.appendChild(emptyDiv);
  container.appendChild(anuncioDiv);

  // Overlay de Carregamento
  const loadingDiv = document.createElement('div');
  loadingDiv.className = 'ui-tabela__loading';
  loadingDiv.setAttribute('part', 'carregando');
  loadingDiv.setAttribute('role', 'status');
  loadingDiv.setAttribute('aria-live', 'polite');
  loadingDiv.style.display = carregando ? 'flex' : 'none';
  loadingDiv.innerHTML = `
    <slot name="carregando">
      <div class="ui-tabela__spinner" part="spinner" aria-hidden="true"></div>
      <span class="ui-tabela__loading-texto">Carregando dados...</span>
    </slot>
  `;
  container.appendChild(loadingDiv);

  shadow.appendChild(container);

  return {
    containerElement: container,
    tableElement,
    theadElement,
    tbodyElement,
    tfootElement,
    colgroupElement,
    emptyElement: emptyDiv,
    loadingElement: loadingDiv,
    erroElement: erroDiv,
    anuncioElement: anuncioDiv
  };
}
