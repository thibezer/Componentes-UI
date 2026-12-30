/**
 * Esqueleto do `<ui-editor-bloco>` (L4): marcação estática, sem nenhum dado do usuário (tudo o que vem da definição entra
 * depois por `textContent`/atributos). Devolve as referências que a casca e o renderizador usam.
 */
import '../ui-lista-flutuante/ui-lista-flutuante';
import type { UIListaFlutuante } from '../ui-lista-flutuante/ui-lista-flutuante';
import { TIPOS_ACAO, TIPOS_ELEMENTO, TIPOS_PARAMETRO } from './editor-bloco-campos';
import type { SecaoLista } from './tipos';

export const ROTULO_SECAO: Record<SecaoLista, string> = { parametros: 'Parâmetros', elementos: 'Elementos', acoes: 'Ações' };
export const TIPOS_DA_SECAO: Record<SecaoLista, readonly string[]> = {
  parametros: TIPOS_PARAMETRO, elementos: TIPOS_ELEMENTO, acoes: TIPOS_ACAO
};

const SECOES: SecaoLista[] = ['parametros', 'elementos', 'acoes'];

function secaoHtml(s: SecaoLista): string {
  const opcoes = TIPOS_DA_SECAO[s].map((t) => `<option value="${t}">${t}</option>`).join('');
  return `<section class="secao" data-lista="${s}">
    <h3 id="titulo-${s}">${ROTULO_SECAO[s]}</h3>
    <div class="itens" role="listbox" aria-labelledby="titulo-${s}" data-itens="${s}"></div>
    <div class="adicionar">
      <ui-lista-flutuante interno aria-label="Tipo de ${ROTULO_SECAO[s].toLowerCase()}" data-tipo="${s}">${opcoes}</ui-lista-flutuante>
      <button type="button" data-acao="adicionar" data-secao="${s}">Adicionar</button>
    </div>
  </section>`;
}

export interface RefsEditor {
  raiz: HTMLElement;
  desfazer: HTMLButtonElement;
  refazer: HTMLButtonElement;
  salvar: HTMLButtonElement;
  alternarJson: HTMLButtonElement;
  estado: HTMLElement;
  geral: HTMLButtonElement;
  listas: Record<SecaoLista, HTMLElement>;
  tipos: Record<SecaoLista, UIListaFlutuante>;
  subir: HTMLButtonElement;
  descer: HTMLButtonElement;
  duplicar: HTMLButtonElement;
  remover: HTMLButtonElement;
  formulario: HTMLElement;
  svg: SVGSVGElement;
  teste: HTMLElement;
  erros: HTMLElement;
  painelJson: HTMLElement;
  json: HTMLTextAreaElement;
  aplicarJson: HTMLButtonElement;
  erroJson: HTMLElement;
}

/** Monta o esqueleto dentro de `destino` e devolve as referências. */
export function montarEsqueleto(destino: ShadowRoot): RefsEditor {
  const raiz = document.createElement('div');
  raiz.className = 'editor';
  raiz.setAttribute('part', 'editor');
  raiz.innerHTML = `
    <div class="barra" part="barra" role="toolbar" aria-label="Editor de bloco">
      <button type="button" data-acao="desfazer" title="Desfazer (Ctrl+Z)">Desfazer</button>
      <button type="button" data-acao="refazer" title="Refazer (Ctrl+Y)">Refazer</button>
      <button type="button" data-acao="alternar-json" aria-pressed="false">JSON</button>
      <span class="estado" role="status" aria-live="polite"></span>
      <button type="button" class="primario" data-acao="salvar">Salvar</button>
    </div>
    <div class="corpo">
      <nav class="lateral" part="lista" aria-label="Estrutura do bloco">
        <button type="button" class="item geral" role="option" data-secao="geral" data-indice="0">Geral</button>
        ${SECOES.map(secaoHtml).join('')}
        <div class="ferramentas" role="group" aria-label="Itens selecionados">
          <button type="button" data-acao="subir" title="Subir">Subir</button>
          <button type="button" data-acao="descer" title="Descer">Descer</button>
          <button type="button" data-acao="duplicar">Duplicar</button>
          <button type="button" data-acao="remover" class="perigo">Remover</button>
        </div>
      </nav>
      <section class="formulario" part="formulario" aria-label="Propriedades"></section>
      <section class="direita">
        <div class="previa" part="previa"><svg role="img" aria-label="Prévia do bloco" xmlns="http://www.w3.org/2000/svg"></svg></div>
        <div class="teste" part="teste" aria-label="Valores de teste dos parâmetros"></div>
        <ul class="erros" part="erros" aria-label="Problemas da definição"></ul>
      </section>
    </div>
    <div class="json" part="json" hidden>
      <textarea aria-label="Definição em JSON" spellcheck="false"></textarea>
      <div class="json-acoes"><button type="button" data-acao="aplicar-json">Aplicar JSON</button><span class="json-erro" role="alert"></span></div>
    </div>`;
  destino.appendChild(raiz);
  const q = <T extends HTMLElement>(s: string): T => raiz.querySelector(s) as T;
  const por = <T extends HTMLElement>(attr: string): Record<SecaoLista, T> =>
    Object.fromEntries(SECOES.map((s) => [s, q<T>(`[${attr}="${s}"]`)])) as Record<SecaoLista, T>;
  return {
    raiz,
    desfazer: q('[data-acao="desfazer"]'), refazer: q('[data-acao="refazer"]'), salvar: q('[data-acao="salvar"]'),
    alternarJson: q('[data-acao="alternar-json"]'), estado: q('.estado'), geral: q('.item.geral'),
    listas: por('data-itens'), tipos: por('data-tipo'),
    subir: q('[data-acao="subir"]'), descer: q('[data-acao="descer"]'), duplicar: q('[data-acao="duplicar"]'), remover: q('[data-acao="remover"]'),
    formulario: q('.formulario'), svg: q('svg') as unknown as SVGSVGElement, teste: q('.teste'), erros: q('.erros'),
    painelJson: q('.json'), json: q('.json textarea'), aplicarJson: q('[data-acao="aplicar-json"]'), erroJson: q('.json-erro')
  };
}
