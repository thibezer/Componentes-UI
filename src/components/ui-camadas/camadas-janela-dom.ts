/* ====================================================
   UI Camadas - Aplicação da janela virtual no DOM
   Responsabilidade única: deixar os filhos de um `.ui-children-container` iguais ao que o plano
   (camadas-virtual.ts) manda mostrar, mexendo só no que difere: linhas que saíram da janela são removidas,
   as que entraram são criadas (e ligadas) de uma vez, espaçadores e `aria-posinset`/`aria-setsize` são
   atualizados no lugar. Usada pela rolagem, pela expansão de camadas e pela atualização incremental.
   Não lê layout: toda medida vem do plano, calculado antes das escritas.
   ==================================================== */

import type { FeicaoItem } from './tipos';
import type { EstadoHerdadoCamada } from './camadas-hierarquia';
import {
  criarContextoLinhaFeicao,
  renderizarLinhaFeicao,
  type PosicaoAria
} from './camadas-linha-feicao';
import { containerVirtual, type ContainerPlano, type PlanoArvore } from './camadas-virtual';
import { buscarPorAtributo } from './camadas-utils';

/** Liga os eventos dos elementos novos dentro de `raiz` (só deles: nunca religa linhas existentes). */
export type LigarElementos = (raiz: ParentNode) => void;

export interface ContextoJanela {
  shadow: ShadowRoot;
  plano: PlanoArvore;
  selecionadas: ReadonlySet<string>;
  editandoFeicaoId: string | null;
  /** Estado herdado dos grupos (calculado só se alguma linha precisar ser criada). */
  herdado: () => ReadonlyMap<string, EstadoHerdadoCamada>;
  /** Linhas a refazer mesmo que já estejam no DOM (campos exibidos mudaram). */
  idsRefazer: ReadonlySet<string>;
  ligar: LigarElementos;
  /** Marcado quando uma linha com o foco saiu da janela (o chamador decide para onde o foco vai). */
  focoPerdido?: boolean;
  /** Marcado quando a linha da ordem de Tab (`tabindex="0"`) saiu do DOM. */
  tabulavelRemovida?: boolean;
}

/** Classe da linha que saiu da janela durante um arraste: fica no DOM (oculta) até o `dragend` chegar nela. */
export const CLASSE_LINHA_RETIDA = 'ui-virtual-retida';

type Desejado =
  | { tipo: 'grupo'; id: string; aria: PosicaoAria | null }
  | { tipo: 'espaco'; chave: string; altura: number }
  | { tipo: 'feicao'; feicao: FeicaoItem; aria: PosicaoAria | null };

/** Remove o elemento e o nó de texto só com espaço que o segue (resto da formatação do render completo). */
export function removerComEspaco(el: Element): void {
  const proximo = el.nextSibling;
  if (proximo && proximo.nodeType === 3 && !(proximo.textContent ?? '').trim()) proximo.parentNode?.removeChild(proximo);
  el.remove();
}

/** Primeiro atributo `data-*` com valor: identifica o controle focado para devolver o foco (como o render completo). */
function chaveDeFoco(el: Element | null, dentroDe: Element): { nome: string; valor: string } | null {
  if (!el || !dentroDe.contains(el)) return null;
  const attr = Array.from(el.attributes).find((a) => a.name.startsWith('data-') && a.value !== '');
  return attr ? { nome: attr.name, valor: attr.value } : null;
}

function aplicarAria(el: Element, aria: PosicaoAria | null): void {
  if (aria) {
    const pos = String(aria.posicao);
    const total = String(aria.total);
    if (el.getAttribute('aria-posinset') !== pos) el.setAttribute('aria-posinset', pos);
    if (el.getAttribute('aria-setsize') !== total) el.setAttribute('aria-setsize', total);
  } else if (el.hasAttribute('aria-posinset') || el.hasAttribute('aria-setsize')) {
    el.removeAttribute('aria-posinset');
    el.removeAttribute('aria-setsize');
  }
}

/** O que o container deve conter, na ordem (sem aviso de truncamento nem linha vazia, que ficam no fim). */
function listarDesejados(cont: ContainerPlano, plano: PlanoArvore): Desejado[] {
  const comAria = containerVirtual(cont, plano.janelas);
  const desejados: Desejado[] = [];
  for (const filho of cont.filhos) {
    if (filho.tipo === 'camada') {
      desejados.push({
        tipo: 'grupo',
        id: filho.nodo.camada.id,
        aria: comAria ? { posicao: filho.posicao, total: cont.totalIrmaos } : null
      });
      continue;
    }
    const { corrida } = filho;
    const janela = plano.janelas.get(corrida.chave);
    if (!janela) continue;
    if (janela.virtual) desejados.push({ tipo: 'espaco', chave: `${corrida.chave}:antes`, altura: janela.inicio * plano.alturaLinha });
    for (let i = janela.inicio; i < janela.fim; i++) {
      desejados.push({
        tipo: 'feicao',
        feicao: corrida.feicoes[i],
        aria: comAria ? { posicao: corrida.posInicial + i, total: cont.totalIrmaos } : null
      });
    }
    if (janela.virtual) {
      desejados.push({
        tipo: 'espaco',
        chave: `${corrida.chave}:depois`,
        altura: (corrida.feicoes.length - janela.fim) * plano.alturaLinha
      });
    }
  }
  return desejados;
}

function criarEspaco(chave: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'ui-virtual-espaco';
  el.setAttribute('data-virtual-espaco', chave);
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/**
 * Deixa o container igual ao do render completo para o plano atual. Devolve `false` quando não consegue
 * garantir isso (ex.: grupo de subcamada ausente do DOM): o chamador então redesenha o painel inteiro.
 */
export function reconciliarContainer(ctx: ContextoJanela, container: Element, cont: ContainerPlano): boolean {
  const desejados = listarDesejados(cont, ctx.plano);
  const idsDesejados = new Set<string>();
  const espacosDesejados = new Set<string>();
  for (const d of desejados) {
    if (d.tipo === 'feicao') idsDesejados.add(d.feicao.id);
    else if (d.tipo === 'espaco') espacosDesejados.add(d.chave);
  }

  // 1. O que já existe: linhas reaproveitáveis ficam; as que saíram (ou precisam ser refeitas) são removidas
  const linhas = new Map<string, Element>();
  const espacos = new Map<string, HTMLElement>();
  const grupos = new Map<string, Element>();
  const refeitas = new Map<string, { tabindex: string | null; foco: { nome: string; valor: string } | null }>();
  const ativo = ctx.shadow.activeElement;
  for (let filho = container.firstElementChild, proximo: Element | null; filho; filho = proximo) {
    proximo = filho.nextElementSibling;
    const fid = filho.getAttribute('data-feat-row');
    if (fid !== null) {
      const refazer = ctx.idsRefazer.has(fid) && idsDesejados.has(fid) && !linhas.has(fid);
      if (idsDesejados.has(fid) && !linhas.has(fid) && !refazer) {
        linhas.set(fid, filho);
        if (filho.classList.contains(CLASSE_LINHA_RETIDA)) filho.classList.remove(CLASSE_LINHA_RETIDA);
        continue;
      }
      // A linha arrastada precisa continuar no DOM para receber o `dragend`
      if (!refazer && filho.classList.contains('dragging')) {
        filho.classList.add(CLASSE_LINHA_RETIDA);
        continue;
      }
      if (refazer) {
        refeitas.set(fid, { tabindex: filho.getAttribute('tabindex'), foco: chaveDeFoco(ativo, filho) });
      } else {
        if (ativo && filho.contains(ativo)) ctx.focoPerdido = true;
        if (filho.getAttribute('tabindex') === '0') ctx.tabulavelRemovida = true;
      }
      removerComEspaco(filho);
      continue;
    }
    const chaveEspaco = filho.getAttribute('data-virtual-espaco');
    if (chaveEspaco !== null) {
      if (espacosDesejados.has(chaveEspaco) && !espacos.has(chaveEspaco)) espacos.set(chaveEspaco, filho as HTMLElement);
      else removerComEspaco(filho);
      continue;
    }
    if (filho.classList.contains('ui-layer-group')) {
      const gid = filho.getAttribute('data-layer-id');
      if (gid !== null && !grupos.has(gid)) grupos.set(gid, filho);
    }
  }

  // 2. Linhas que faltam: montadas de uma vez e ligadas ainda fora do DOM
  const faltantes = desejados.filter(
    (d): d is Extract<Desejado, { tipo: 'feicao' }> => d.tipo === 'feicao' && !linhas.has(d.feicao.id)
  );
  const novas = new Map<string, Element>();
  if (faltantes.length > 0) {
    const ctxLinha = criarContextoLinhaFeicao(cont.camada, cont.profundidade, ctx.herdado().get(cont.camada.id), ctx.plano.blocos);
    const html = faltantes
      .map((d) =>
        renderizarLinhaFeicao(
          d.feicao,
          ctxLinha,
          ctx.selecionadas.has(d.feicao.id),
          ctx.editandoFeicaoId === d.feicao.id,
          d.aria
        )
      )
      .join('');
    const modelo = document.createElement('template');
    modelo.innerHTML = html;
    const elementos = Array.from(modelo.content.children);
    if (elementos.length !== faltantes.length) return false;
    ctx.ligar(modelo.content);
    elementos.forEach((el, i) => novas.set(faltantes[i].feicao.id, el));
  }

  // 3. Ordem da tela; aviso de truncamento e linha vazia continuam no fim. Linhas retidas ficam onde estão.
  const pularRetidas = (el: Element | null): Element | null => {
    let atual = el;
    while (atual && atual.classList.contains(CLASSE_LINHA_RETIDA)) atual = atual.nextElementSibling;
    return atual;
  };
  let cursor = pularRetidas(container.firstElementChild);
  for (const d of desejados) {
    let el: Element | undefined;
    if (d.tipo === 'grupo') {
      el = grupos.get(d.id);
      if (!el) return false;
      aplicarAria(el, d.aria);
    } else if (d.tipo === 'espaco') {
      el = espacos.get(d.chave) ?? criarEspaco(d.chave);
      const altura = `${Math.max(0, Math.round(d.altura))}px`;
      if ((el as HTMLElement).style.height !== altura) (el as HTMLElement).style.height = altura;
    } else {
      const existente = linhas.get(d.feicao.id);
      el = existente ?? novas.get(d.feicao.id);
      if (!el) return false;
      if (existente) aplicarAria(existente, d.aria);
    }
    if (el === cursor) cursor = pularRetidas(el.nextElementSibling);
    else container.insertBefore(el, cursor);
  }

  // 4. Linhas refeitas herdam o tabindex (roving) e o foco da linha que substituíram
  refeitas.forEach((antes, fid) => {
    const nova = novas.get(fid) as HTMLElement | undefined;
    if (!nova) return;
    if (antes.tabindex !== null) nova.setAttribute('tabindex', antes.tabindex);
    if (!antes.foco) return;
    const { nome, valor } = antes.foco;
    const alvo =
      nova.getAttribute(nome) === valor
        ? nova
        : Array.from(nova.querySelectorAll<HTMLElement>(`[${nome}]`)).find((n) => n.getAttribute(nome) === valor);
    (alvo as HTMLElement | undefined)?.focus({ preventScroll: true });
  });
  return true;
}

/** Filhos diretos com a classe (percorre por `nextElementSibling`, O(1) por passo em qualquer DOM). */
export function filhoDireto(pai: Element, classe: string): Element | null {
  for (let el = pai.firstElementChild; el; el = el.nextElementSibling) {
    if (el.classList.contains(classe)) return el;
  }
  return null;
}

/**
 * Grupos (`.ui-layer-group`) por id. Percorre apenas os filhos que são grupos e entra recursivamente
 * em seus containers (tolerando ordenação mista entre subcamadas e feições).
 */
export function mapearGrupos(arvore: Element): Map<string, Element> {
  const grupos = new Map<string, Element>();
  const visitar = (pai: Element): void => {
    for (let filho = pai.firstElementChild; filho; filho = filho.nextElementSibling) {
      if (!filho.classList.contains('ui-layer-group')) continue;
      const id = filho.getAttribute('data-layer-id');
      if (id !== null && !grupos.has(id)) grupos.set(id, filho);
      const container = filhoDireto(filho, 'ui-children-container');
      if (container) visitar(container);
    }
  };
  visitar(arvore);
  return grupos;
}

/**
 * Garante exatamente uma linha na ordem de Tab (roving tabindex): a da `chavePreferida`, se estiver no DOM;
 * senão, mantém a que já tem `tabindex="0"`; senão, a primeira linha.
 */
export function garantirLinhaTabulavel(raiz: ParentNode, chavePreferida: string | null): void {
  const sel = '[data-layer-row], [data-feat-row]';
  const preferida = chavePreferida ? linhaPorChave(raiz, chavePreferida) : null;
  const atuais = Array.from(raiz.querySelectorAll<HTMLElement>(`[data-layer-row][tabindex="0"], [data-feat-row][tabindex="0"]`));
  if (preferida) {
    atuais.forEach((l) => l !== preferida && l.setAttribute('tabindex', '-1'));
    if (preferida.getAttribute('tabindex') !== '0') preferida.setAttribute('tabindex', '0');
    return;
  }
  if (atuais.length >= 1) {
    atuais.slice(1).forEach((l) => l.setAttribute('tabindex', '-1'));
    return;
  }
  raiz.querySelector<HTMLElement>(sel)?.setAttribute('tabindex', '0');
}

/** Chave da linha (`L:<camada>` / `F:<feição>`), ou `null` se o elemento não é uma linha. */
export function chaveDaLinha(el: Element | null | undefined): string | null {
  if (!el) return null;
  const camada = el.getAttribute('data-layer-row');
  if (camada !== null) return `L:${camada}`;
  const feicao = el.getAttribute('data-feat-row');
  return feicao !== null ? `F:${feicao}` : null;
}

/** A linha renderizada com a chave, se estiver no DOM. */
export function linhaPorChave(raiz: ParentNode, chave: string): HTMLElement | null {
  const atributo = chave.startsWith('L:') ? 'data-layer-row' : chave.startsWith('F:') ? 'data-feat-row' : null;
  if (!atributo) return null;
  return buscarPorAtributo(raiz, atributo, chave.slice(2));
}

/** Compara dois conjuntos de ids de camada sem alocar memória. */
export function conjuntosIguais(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

/** Atualiza a classe de cabeçalho fixo no topo nas linhas de camada presentes no DOM. */
export function sincronizarCamadasFixasDOM(
  grupos: ReadonlyMap<string, Element>,
  camadasFixas: ReadonlySet<string>
): void {
  for (const [id, grupo] of grupos) {
    const linha = filhoDireto(grupo, 'ui-layer-row');
    if (!linha) continue;
    const deveFixar = camadasFixas.has(id);
    if (linha.classList.contains('ui-layer-row-fixa') !== deveFixar) {
      linha.classList.toggle('ui-layer-row-fixa', deveFixar);
    }
  }
}
