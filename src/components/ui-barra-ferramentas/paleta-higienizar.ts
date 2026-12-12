import type { FerramentaItem } from './tipos';

const ehItem = (v: unknown): v is FerramentaItem => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Remove de uma lista de ferramentas o que não é item (null, primitivos) e `filhos` que não é array.
 * Se a lista já está válida devolve a MESMA referência (os objetos do consumidor continuam sendo os
 * mesmos); só copia os nós hostis, nunca muta a entrada.
 */
export function higienizarFerramentas(lista: unknown, profundidade = 0): FerramentaItem[] {
  if (!Array.isArray(lista) || profundidade > 8) return [];
  let mudou = false;
  const saida: FerramentaItem[] = [];
  for (const it of lista) {
    if (!ehItem(it)) {
      mudou = true;
      continue;
    }
    if (it.filhos === undefined || it.filhos === null) {
      saida.push(it);
      continue;
    }
    const filhos = higienizarFerramentas(it.filhos, profundidade + 1);
    if (filhos === it.filhos) {
      saida.push(it);
    } else {
      mudou = true;
      saida.push({ ...it, filhos });
    }
  }
  return mudou ? saida : (lista as FerramentaItem[]);
}
