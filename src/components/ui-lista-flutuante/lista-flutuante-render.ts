import { ItemLista } from './tipos';
import { alternarPart } from '../../core/parts';

function criarItem(item: ItemLista, valorAtual: string): HTMLLIElement {
  const li = document.createElement('li');
  const isSelected = String(item.id) === String(valorAtual);
  li.className = `ui-lista-flutuante__item ${isSelected ? 'ui-lista-flutuante__item--selecionado' : ''}`;
  li.setAttribute('data-id', item.id);
  li.textContent = item.label;
  li.role = 'option';
  li.tabIndex = -1;
  li.setAttribute('part', isSelected ? 'opcao opcao-selecionada' : 'opcao');
  if (isSelected) li.setAttribute('aria-selected', 'true');
  if (item.desabilitado) {
    li.setAttribute('aria-disabled', 'true');
    li.classList.add('ui-lista-flutuante__item--desabilitado');
  }
  return li;
}

/**
 * Renderiza os itens <li> na lista do listbox.
 * Itens com `grupo` ganham um cabeçalho não selecionável (`role="group"` + `aria-labelledby`);
 * sem nenhum grupo a saída é a lista plana de sempre.
 */
export function renderizarItensLista(
  listElement: HTMLUListElement,
  itens: ItemLista[],
  valorAtual: string,
  prefixoId: string = 'ui-grupo'
): void {
  const fragment = document.createDocumentFragment();
  let grupoAtual: number | null = null;
  let destino: Node = fragment;
  itens.filter((item) => !item.oculto).forEach((item) => {
    const gid = item.grupo != null && item.grupoId != null ? item.grupoId : null;
    if (gid !== grupoAtual) {
      grupoAtual = gid;
      destino = fragment;
      if (gid !== null) {
        const wrapper = document.createElement('li');
        wrapper.className = 'ui-lista-flutuante__grupo';
        wrapper.setAttribute('role', 'group');
        wrapper.setAttribute('part', 'grupo');
        const cabecalho = document.createElement('span');
        cabecalho.id = `${prefixoId}-grupo-${gid}`;
        cabecalho.className = 'ui-lista-flutuante__grupo-rotulo';
        cabecalho.setAttribute('part', 'grupo-rotulo');
        cabecalho.textContent = item.grupo ?? '';
        wrapper.setAttribute('aria-labelledby', cabecalho.id);
        const sub = document.createElement('ul');
        sub.setAttribute('role', 'presentation');
        sub.style.cssText = 'margin: 0; padding: 0; list-style: none;';
        wrapper.append(cabecalho, sub);
        fragment.appendChild(wrapper);
        destino = sub;
      }
    }
    destino.appendChild(criarItem(item, valorAtual));
  });
  listElement.replaceChildren(fragment);
}

/**
 * Atualiza classes visuais de item selecionado sem recriar os elementos <li>
 */
export function atualizarEstadoSelecaoLista(listElement: HTMLUListElement, valorAtual: string): void {
  const liElements = listElement.querySelectorAll('.ui-lista-flutuante__item');
  liElements.forEach((li) => {
    const itemId = li.getAttribute('data-id');
    alternarPart(li, 'opcao-selecionada', itemId === String(valorAtual));
    if (itemId === String(valorAtual)) {
      li.classList.add('ui-lista-flutuante__item--selecionado');
      li.setAttribute('aria-selected', 'true');
    } else {
      li.classList.remove('ui-lista-flutuante__item--selecionado');
      li.removeAttribute('aria-selected');
    }
  });
}
