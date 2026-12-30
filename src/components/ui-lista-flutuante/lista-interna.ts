import './ui-lista-flutuante';
import type { UIListaFlutuante } from './ui-lista-flutuante';
import type { ItemLista } from './tipos';

/** Cria a lista que os componentes do kit usam no lugar do <select> nativo (cuja lista aberta não aceita tema). */
export function criarListaInterna(itens: ItemLista[], valor: string, rotulo?: string): UIListaFlutuante {
  const lista = document.createElement('ui-lista-flutuante') as UIListaFlutuante;
  lista.setAttribute('interno', '');
  if (rotulo) lista.setAttribute('aria-label', rotulo);
  lista.itens = itens;
  lista.value = valor;
  return lista;
}
