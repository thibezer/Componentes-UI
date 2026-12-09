/**
 * Renderizador do `<ui-editor-bloco>` (L4): atualiza listas, formulário, valores de teste e erros a partir do modelo.
 * Tudo entra por `createElement`/`textContent`: nada da definição vira marcação. Os eventos dos campos são delegados pela casca.
 */
import type { DefinicaoBloco } from '../../gerencigeo-canvas/blocos';
import { camposDe, textoDoCampo } from './editor-bloco-campos';
import type { ModeloEditorBloco } from './editor-bloco-modelo';
import type { RefsEditor } from './editor-bloco-template';
import type { CampoEditor, SecaoLista } from './tipos';

const SECOES: SecaoLista[] = ['parametros', 'elementos', 'acoes'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe?: string, texto?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

/** Rótulo curto do item na lista. */
export function rotuloDoItem(secao: SecaoLista, item: Record<string, unknown>): string {
  const id = typeof item.id === 'string' && item.id ? item.id : '';
  const tipo = typeof item.tipo === 'string' ? item.tipo : '';
  if (secao === 'acoes') return tipo || '(ação)';
  if (secao === 'elementos') {
    const g = item.geometria;
    const k = typeof g === 'string' ? g : g && typeof g === 'object' && typeof (g as { tipo?: unknown }).tipo === 'string' ? (g as { tipo: string }).tipo : '?';
    return `${id || '(sem id)'} · ${k}`;
  }
  return `${id || '(sem id)'} · ${tipo || '?'}`;
}

export function renderizarListas(r: RefsEditor, m: ModeloEditorBloco): void {
  const sel = m.selecao;
  r.geral.setAttribute('aria-selected', String(sel.secao === 'geral'));
  r.geral.tabIndex = sel.secao === 'geral' ? 0 : -1;
  for (const s of SECOES) {
    const alvo = r.listas[s];
    alvo.replaceChildren();
    m.lista(s).forEach((item, i) => {
      const b = el('button', 'item', rotuloDoItem(s, item));
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.dataset.secao = s;
      b.dataset.indice = String(i);
      const ativo = sel.secao === s && sel.indice === i;
      b.setAttribute('aria-selected', String(ativo));
      b.tabIndex = ativo ? 0 : -1;
      alvo.appendChild(b);
    });
    if (alvo.childElementCount === 0) alvo.appendChild(el('p', 'vazio', 'Nenhum item'));
  }
  const noItem = sel.secao !== 'geral';
  const lista = noItem ? m.lista(sel.secao as SecaoLista) : [];
  r.subir.disabled = !noItem || sel.indice <= 0;
  r.descer.disabled = !noItem || sel.indice >= lista.length - 1;
  r.duplicar.disabled = !noItem;
  r.remover.disabled = !noItem;
  r.desfazer.disabled = !m.podeDesfazer;
  r.refazer.disabled = !m.podeRefazer;
}

function valorNoCaminho(obj: Record<string, unknown>, chave: string): unknown {
  let o: unknown = obj;
  for (const p of chave.split('.')) {
    if (!o || typeof o !== 'object') return undefined;
    o = (o as Record<string, unknown>)[p];
  }
  return o;
}

function controleDe(c: CampoEditor, valor: unknown, somenteLeitura: boolean): HTMLElement {
  let ctl: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  if (c.tipo === 'booleano') {
    const i = el('input');
    i.type = 'checkbox';
    i.checked = valor === true;
    ctl = i;
  } else if (c.tipo === 'selecao') {
    const s = el('select');
    const atual = typeof valor === 'string' ? valor : '';
    for (const o of ['', ...(c.opcoes ?? [])]) {
      const op = el('option', undefined, o || '(padrão)');
      op.value = o;
      s.appendChild(op);
    }
    s.value = atual;
    ctl = s;
  } else if (c.tipo === 'json') {
    const t = el('textarea');
    t.rows = 3;
    t.spellcheck = false;
    t.value = textoDoCampo(c, valor);
    ctl = t;
  } else {
    const i = el('input');
    i.type = 'text';
    if (c.tipo === 'numero') i.inputMode = 'decimal';
    i.value = textoDoCampo(c, valor);
    ctl = i;
  }
  ctl.dataset.chave = c.chave;
  ctl.disabled = somenteLeitura;
  return ctl;
}

/** Refaz o formulário do item selecionado (só quando a seleção ou a estrutura mudam, para não perder o foco ao digitar). */
export function renderizarFormulario(r: RefsEditor, m: ModeloEditorBloco, somenteLeitura: boolean): void {
  const sel = m.selecao;
  r.formulario.replaceChildren();
  const rascunho = m.definicao;
  const item = sel.secao === 'geral' ? rascunho : m.itemSelecionado();
  const titulo = sel.secao === 'geral' ? 'Geral' : `${sel.secao === 'parametros' ? 'Parâmetro' : sel.secao === 'elementos' ? 'Elemento' : 'Ação'}`;
  r.formulario.appendChild(el('h3', undefined, titulo));
  if (!item) {
    r.formulario.appendChild(el('p', 'vazio', 'Selecione um item na estrutura.'));
    return;
  }
  const tipo = typeof item.tipo === 'string' ? item.tipo : undefined;
  const campos = camposDe(sel.secao, tipo);
  if (campos.length === 0) r.formulario.appendChild(el('p', 'vazio', 'Tipo desconhecido: edite pelo JSON.'));
  for (const c of campos) {
    const rot = el('label', c.tipo === 'booleano' ? 'campo booleano' : 'campo');
    rot.appendChild(el('span', 'rotulo', c.rotulo));
    const ctl = controleDe(c, valorNoCaminho(item, c.chave), somenteLeitura);
    rot.appendChild(ctl);
    if (c.dica) {
      const d = el('small', 'dica', c.dica);
      rot.appendChild(d);
    }
    rot.appendChild(el('small', 'erro-campo'));
    r.formulario.appendChild(rot);
  }
}

export function marcarErroDeCampo(ctl: HTMLElement, mensagem: string | null): void {
  const rotulo = ctl.closest('label');
  const alvo = rotulo?.querySelector('.erro-campo');
  if (mensagem) ctl.setAttribute('aria-invalid', 'true');
  else ctl.removeAttribute('aria-invalid');
  if (alvo) alvo.textContent = mensagem ?? '';
}

export function renderizarErros(r: RefsEditor, erros: readonly string[]): void {
  r.erros.replaceChildren();
  for (const e of erros.slice(0, 50)) r.erros.appendChild(el('li', undefined, e));
  if (erros.length > 50) r.erros.appendChild(el('li', undefined, `… e mais ${erros.length - 50}`));
}

/** Controles de teste dos parâmetros (já expandidos pelo motor). `valores` guarda o que o usuário escolheu. */
export function renderizarTeste(r: RefsEditor, def: DefinicaoBloco | null, valores: Record<string, unknown>): void {
  r.teste.replaceChildren();
  if (!def || def.parametros.length === 0) return;
  r.teste.appendChild(el('h4', undefined, 'Teste os parâmetros'));
  for (const p of def.parametros) {
    const rot = el('label', 'campo');
    rot.appendChild(el('span', 'rotulo', p.rotulo ?? p.id));
    let ctl: HTMLInputElement | HTMLSelectElement;
    const atual = Object.prototype.hasOwnProperty.call(valores, p.id) ? valores[p.id] : undefined;
    if (p.tipo === 'inverter') {
      const i = el('input');
      i.type = 'checkbox';
      i.checked = typeof atual === 'boolean' ? atual : p.padrao;
      ctl = i;
    } else if (p.tipo === 'visibilidade' || p.tipo === 'consulta') {
      const s = el('select');
      const opcoes = p.tipo === 'visibilidade' ? p.estados : (def.tabela ?? []).map((l) => l.id);
      for (const o of opcoes) {
        const op = el('option', undefined, o);
        op.value = o;
        s.appendChild(op);
      }
      s.value = typeof atual === 'string' ? atual : p.padrao;
      ctl = s;
    } else {
      const i = el('input');
      i.type = p.tipo === 'texto' ? 'text' : 'number';
      if (p.tipo === 'linear' || p.tipo === 'rotacao') {
        if (p.min !== undefined) i.min = String(p.min);
        if (p.max !== undefined) i.max = String(p.max);
        i.step = String(p.passo ?? 'any');
        if (p.tipo === 'linear' && p.formula) i.disabled = true;
      }
      i.value = String(typeof atual === 'number' || typeof atual === 'string' ? atual : p.padrao);
      ctl = i;
    }
    ctl.dataset.parametro = p.id;
    rot.appendChild(ctl);
    r.teste.appendChild(rot);
  }
}
