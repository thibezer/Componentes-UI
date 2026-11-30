import { CategoriaPropriedades, ValorPropriedade } from './tipos';
import { alternarPart } from '../../core/parts';
import { abertoPadraoDaCategoria, idDaCategoria, sincronizarCampoAberto } from './propriedades-persistencia';

/** Editores focáveis pela navegação Enter → próximo campo (apenas em categorias abertas). */
const SELETOR_EDITORES =
  '.ui-prop__categoria--aberta .ui-prop__linha input:not([disabled]):not([type="color"]):not(.ui-prop__cor-picker-oculto), ' +
  '.ui-prop__categoria--aberta .ui-prop__linha select:not([disabled]), ' +
  '.ui-prop__categoria--aberta .ui-prop__linha .ui-prop__btn-acao-inline:not([disabled]), ' +
  '.ui-prop__categoria--aberta .ui-prop__linha .ui-prop__editor-booleano, ' +
  '.ui-prop__categoria--aberta .ui-prop__linha .ui-prop__editor-cor-container';

/**
 * Linha de uma propriedade. Compara o atributo em vez de montar um seletor CSS com o id:
 * ids com aspas, colchetes ou barras não quebram a consulta.
 */
export function buscarLinhaPropriedade(raiz: ParentNode | null | undefined, propId: string): HTMLElement | null {
  if (!raiz) return null;
  const alvo = String(propId);
  return Array.from(raiz.querySelectorAll<HTMLElement>('[data-prop-id]'))
    .find(el => el.getAttribute('data-prop-id') === alvo) ?? null;
}

/** Indexa todas as linhas de propriedade em uma única varredura DOM para atualizações em lote O(N). */
export function indexarLinhasPropriedades(raiz: ParentNode | null | undefined): Map<string, HTMLElement> {
  const mapa = new Map<string, HTMLElement>();
  if (!raiz) return mapa;
  raiz.querySelectorAll<HTMLElement>('[data-prop-id]').forEach(el => {
    const id = el.getAttribute('data-prop-id');
    if (id !== null) mapa.set(id, el);
  });
  return mapa;
}

/* ---------- Atualização de editores sem recriar a linha ---------- */

const atualizadores = new WeakMap<Element, (valor: ValorPropriedade) => void>();

/** Cada editor registra como refletir um novo valor (usado por `definirValor` e pelo scrubber). */
export function registrarAtualizadorEditor(editor: Element, atualizar: (valor: ValorPropriedade) => void): void {
  atualizadores.set(editor, atualizar);
}

/**
 * Atualiza o editor na tela para o novo valor, qualquer que seja o tipo (texto, número, seleção,
 * booleano, cores, linha). Não recria a linha: preserva foco e arrastos em andamento.
 */
export function atualizarCampoVisual(
  shadow: ShadowRoot,
  propId: string,
  novoValor: ValorPropriedade,
  linhaResolvida?: HTMLElement | null
): void {
  const linha = linhaResolvida !== undefined ? linhaResolvida : buscarLinhaPropriedade(shadow, propId);
  const editor = linha?.querySelector('.ui-prop__col-valor')?.firstElementChild;
  if (editor) atualizadores.get(editor)?.(novoValor);
}

/* ---------- Opções de <select> com valores fora da lista ---------- */

/**
 * Seleciona a opção correspondente ao valor. Valor fora da lista ganha uma opção própria
 * (`data-externa`) em vez de o select exibir a primeira opção como se fosse o valor real.
 */
export function sincronizarSelect(
  select: HTMLSelectElement,
  valor: ValorPropriedade,
  corresponde: (opcao: string, valor: ValorPropriedade) => boolean = (o, v) => o === String(v),
  rotuloExterno: (valor: ValorPropriedade) => string = (v) => (v == null || v === '' ? '—' : String(v))
): void {
  select.querySelector('option[data-externa]')?.remove();
  const opcao = Array.from(select.options).find(o => !o.hasAttribute('data-acao') && corresponde(o.value, valor));
  if (opcao) {
    opcao.selected = true;
    return;
  }
  const externa = document.createElement('option');
  externa.value = valor == null ? '' : String(valor);
  externa.textContent = rotuloExterno(valor);
  externa.setAttribute('data-externa', '');
  externa.hidden = true;
  select.insertBefore(externa, select.firstChild);
  externa.selected = true;
}

/**
 * Exibe o estado misto ("Varia") no select: opção oculta e desabilitada, que o usuário não
 * consegue escolher; qualquer outra opção vira o valor de todos os objetos.
 */
export function marcarSelectMisto(select: HTMLSelectElement, texto: string): void {
  select.querySelector('option[data-externa]')?.remove();
  const misto = document.createElement('option');
  misto.value = '';
  misto.textContent = texto;
  misto.setAttribute('data-externa', '');
  misto.setAttribute('data-misto', '');
  misto.hidden = true;
  misto.disabled = true;
  select.insertBefore(misto, select.firstChild);
  misto.selected = true;
}

/* ---------- Navegação e categorias ---------- */

export function focarProximoEditor(shadow: ShadowRoot, atual: HTMLElement): void {
  const editores = Array.from(shadow.querySelectorAll<HTMLElement>(SELETOR_EDITORES));
  const idx = editores.indexOf(atual);
  if (idx !== -1 && idx + 1 < editores.length) {
    const prox = editores[idx + 1];
    prox.focus();
    if (prox instanceof HTMLInputElement) {
      prox.select();
    }
  }
}

export function focarEditorAnterior(shadow: ShadowRoot, atual: HTMLElement): void {
  const editores = Array.from(shadow.querySelectorAll<HTMLElement>(SELETOR_EDITORES));
  const idx = editores.indexOf(atual);
  if (idx > 0) {
    const ant = editores[idx - 1];
    ant.focus();
    if (ant instanceof HTMLInputElement) {
      ant.select();
    }
  }
}

export function focarPrimeiroEditor(shadow: ShadowRoot): void {
  const primeiro = shadow.querySelector<HTMLElement>(SELETOR_EDITORES);
  if (primeiro) {
    primeiro.focus();
    if (primeiro instanceof HTMLInputElement) {
      primeiro.select();
    }
  }
}

function marcarCategoria(el: Element, aberta: boolean): void {
  el.classList.toggle('ui-prop__categoria--aberta', aberta);
  alternarPart(el, 'categoria-aberta', aberta);
  el.querySelector('.ui-prop__categoria-header')?.setAttribute('aria-expanded', String(aberta));
}

export function sincronizarDomCategorias(
  shadow: ShadowRoot,
  categorias: CategoriaPropriedades[],
  obterCategoriaAberta: (cat: CategoriaPropriedades) => boolean
): void {
  const mapaElementos = new Map<string, Element>();
  shadow.querySelectorAll('.ui-prop__categoria[data-cat-id]').forEach(el => {
    const id = el.getAttribute('data-cat-id');
    if (id !== null) mapaElementos.set(id, el);
  });

  (Array.isArray(categorias) ? categorias : []).forEach(cat => {
    const id = idDaCategoria(cat);
    if (id === null) return;
    const aberta = obterCategoriaAberta(cat);
    const el = mapaElementos.get(id);
    if (el) marcarCategoria(el, aberta);
  });
}

export function expandirTodasCategorias(shadow: ShadowRoot, categorias: CategoriaPropriedades[]): void {
  (Array.isArray(categorias) ? categorias : []).forEach(cat => {
    sincronizarCampoAberto(cat, true);
  });
  shadow.querySelectorAll('.ui-prop__categoria').forEach(el => marcarCategoria(el, true));
}

export function colapsarTodasCategorias(shadow: ShadowRoot, categorias: CategoriaPropriedades[]): void {
  (Array.isArray(categorias) ? categorias : []).forEach(cat => {
    sincronizarCampoAberto(cat, false);
  });
  shadow.querySelectorAll('.ui-prop__categoria').forEach(el => marcarCategoria(el, false));
}

export function alternarCategoria(
  shadow: ShadowRoot,
  host: HTMLElement,
  categorias: CategoriaPropriedades[],
  idCategoria: string,
  estadoAtualOverride?: boolean
): boolean | undefined {
  const cat = (Array.isArray(categorias) ? categorias : []).find(
    c => c && typeof c === 'object' && String(c.id) === String(idCategoria)
  );
  if (!cat) return undefined;

  const el = Array.from(shadow.querySelectorAll('[data-cat-id]'))
    .find(c => c.getAttribute('data-cat-id') === String(idCategoria));
  const abertaAtual = estadoAtualOverride !== undefined
    ? estadoAtualOverride
    : el
      ? el.classList.contains('ui-prop__categoria--aberta')
      : abertoPadraoDaCategoria(cat);
  const novoEstado = !abertaAtual;
  sincronizarCampoAberto(cat, novoEstado);
  if (el) marcarCategoria(el, novoEstado);
  host.dispatchEvent(
    new CustomEvent('ui-categoria-toggle', {
      bubbles: true,
      composed: true,
      detail: { id: idCategoria, aberto: novoEstado }
    })
  );
  return novoEstado;
}
