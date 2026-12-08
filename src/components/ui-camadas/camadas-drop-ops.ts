/* ====================================================
   UI Camadas - Operações de soltar (drop)
   Responsabilidade única: regras puras de reordenar/aninhar camadas e mover feições, sobre as listas do
   painel. Nada aqui toca no DOM nem emite eventos; quem chama decide o que fazer com o resultado.
   ==================================================== */

import type { CamadaItem, FeicaoItem } from './tipos';

export type ZonaDrop = 'acima' | 'abaixo' | 'dentro';

/** Evita ciclos hierárquicos ao mover uma camada para dentro de outra. */
export function ehDescendente(camadas: CamadaItem[], possivelDescendenteId: string, ancestralId: string): boolean {
  const visitados = new Set<string>();
  let atual = camadas.find((c) => c.id === possivelDescendenteId);
  while (atual && atual.parentId) {
    // dados já corrompidos (ciclo existente) não podem travar o laço
    if (visitados.has(atual.id)) return true;
    visitados.add(atual.id);
    if (atual.parentId === ancestralId) return true;
    atual = camadas.find((c) => c.id === atual?.parentId);
  }
  return false;
}

/** Zona do alvo pela posição vertical relativa (0..1): 25% de cima, 25% de baixo e o meio (aninhar). */
export function zonaDeDropCamada(posicaoRelativa: number): ZonaDrop {
  if (!Number.isFinite(posicaoRelativa)) return 'dentro';
  if (posicaoRelativa < 0.25) return 'acima';
  if (posicaoRelativa > 0.75) return 'abaixo';
  return 'dentro';
}

export type ResultadoMoverCamada =
  | { tipo: 'hierarquia'; camada: CamadaItem; novoParentId: string; parentAnteriorId: string | null }
  | { tipo: 'ordem'; camada: CamadaItem; parentAnteriorId: string | null; novoParentId: string | null };

/**
 * Move `movidaId` em relação a `alvoId`. `dentro` torna-a subcamada (recusa ciclos); `acima`/`abaixo`
 * reordena e adota o pai do alvo. Muta `camadas`; devolve `null` se nada mudou.
 */
export function moverCamada(
  camadas: CamadaItem[],
  movidaId: string,
  alvoId: string,
  zona: ZonaDrop
): ResultadoMoverCamada | null {
  if (!movidaId || !alvoId || movidaId === alvoId) return null;
  const movida = camadas.find((l) => l.id === movidaId);
  const alvo = camadas.find((l) => l.id === alvoId);
  if (!movida || !alvo) return null;

  const parentAnteriorId = movida.parentId !== undefined ? movida.parentId : null;

  if (zona === 'dentro') {
    if (ehDescendente(camadas, alvo.id, movida.id)) return null;
    movida.parentId = alvo.id;
    return { tipo: 'hierarquia', camada: movida, novoParentId: alvo.id, parentAnteriorId };
  }

  // Adotar o pai de um descendente criaria ciclo (o grupo passaria a ser filho de si mesmo)
  if (ehDescendente(camadas, alvo.id, movida.id)) return null;

  const origem = camadas.findIndex((l) => l.id === movidaId);
  camadas.splice(origem, 1);
  const destino = camadas.findIndex((l) => l.id === alvoId);
  if (destino === -1) camadas.push(movida);
  else camadas.splice(zona === 'acima' ? destino : destino + 1, 0, movida);
  movida.parentId = alvo.parentId ?? null;
  return { tipo: 'ordem', camada: movida, parentAnteriorId, novoParentId: movida.parentId };
}

/**
 * Filtra `ids` mantendo apenas camadas existentes em `camadas`, sem duplicatas,
 * removendo descendentes de outra camada já incluída (pois movem junto com o ancestral)
 * e preservando a ordem relativa em `camadas`.
 */
export function filtrarRaizesCamadasSelecionadas(camadas: CamadaItem[], ids: readonly string[]): string[] {
  if (!ids || ids.length === 0) return [];
  const selecionadas = new Set(ids.filter((id) => typeof id === 'string' && id.length > 0));
  if (selecionadas.size === 0) return [];

  const raizes: string[] = [];
  for (const camada of camadas) {
    if (!selecionadas.has(camada.id)) continue;
    let temAncestralSelecionado = false;
    for (const outroId of selecionadas) {
      if (outroId !== camada.id && ehDescendente(camadas, camada.id, outroId)) {
        temAncestralSelecionado = true;
        break;
      }
    }
    if (!temAncestralSelecionado) raizes.push(camada.id);
  }
  return raizes;
}

/**
 * Move várias camadas juntas (`movidasIds`) em relação a `alvoId`, mantendo a ordem relativa
 * entre elas. Recusa se `alvoId` for uma das movidas ou descendente de qualquer uma delas.
 */
export function moverCamadas(
  camadas: CamadaItem[],
  movidasIds: readonly string[],
  alvoId: string,
  zona: ZonaDrop
): ResultadoMoverCamada[] {
  if (!alvoId || !movidasIds || movidasIds.length === 0) return [];
  const raizes = filtrarRaizesCamadasSelecionadas(camadas, movidasIds);
  if (raizes.length === 0) return [];

  const alvo = camadas.find((l) => l.id === alvoId);
  if (!alvo) return [];
  const setMovidas = new Set(raizes);
  if (setMovidas.has(alvoId)) return [];
  for (const id of raizes) {
    if (ehDescendente(camadas, alvoId, id)) return [];
  }

  if (raizes.length === 1) {
    const unico = moverCamada(camadas, raizes[0], alvoId, zona);
    return unico ? [unico] : [];
  }

  const resultados: ResultadoMoverCamada[] = [];
  if (zona === 'dentro') {
    for (const id of raizes) {
      const movida = camadas.find((l) => l.id === id);
      if (!movida) continue;
      const parentAnteriorId = movida.parentId !== undefined ? movida.parentId : null;
      movida.parentId = alvo.id;
      resultados.push({ tipo: 'hierarquia', camada: movida, novoParentId: alvo.id, parentAnteriorId });
    }
    return resultados;
  }

  const bloco: CamadaItem[] = [];
  for (let i = camadas.length - 1; i >= 0; i--) {
    if (setMovidas.has(camadas[i].id)) {
      bloco.unshift(camadas[i]);
      camadas.splice(i, 1);
    }
  }
  const destino = camadas.findIndex((l) => l.id === alvoId);
  if (destino === -1) camadas.push(...bloco);
  else camadas.splice(zona === 'acima' ? destino : destino + 1, 0, ...bloco);

  const novoParentId = alvo.parentId ?? null;
  for (const movida of bloco) {
    const parentAnteriorId = movida.parentId !== undefined ? movida.parentId : null;
    movida.parentId = novoParentId;
    resultados.push({ tipo: 'ordem', camada: movida, parentAnteriorId, novoParentId });
  }
  return resultados;
}

/** Reordena apenas (sem aninhar), como no arraste por toque. Muta `camadas`; `false` se nada mudou. */
export function reordenarCamada(camadas: CamadaItem[], movidaId: string, alvoId: string, acima: boolean): boolean {
  if (!movidaId || !alvoId || movidaId === alvoId) return false;
  const origem = camadas.findIndex((l) => l.id === movidaId);
  if (origem === -1) return false;
  const [movida] = camadas.splice(origem, 1);
  const destino = camadas.findIndex((l) => l.id === alvoId);
  if (destino === -1) camadas.push(movida);
  else camadas.splice(acima ? destino : destino + 1, 0, movida);
  return true;
}

export interface ResultadoMoverFeicao {
  feicao: FeicaoItem;
  camadaOrigemId: string | undefined;
  camadaDestinoId: string | undefined;
  mudouDeCamada: boolean;
}

/** Move a feição para outra camada (sem reordenar). `null` se a feição/camada não existe ou já está lá. */
export function moverFeicaoParaCamada(
  feicoes: FeicaoItem[],
  camadas: CamadaItem[],
  feicaoId: string,
  camadaDestinoId: string
): ResultadoMoverFeicao | null {
  const feicao = feicoes.find((f) => f.id === feicaoId);
  const destino = camadas.find((l) => l.id === camadaDestinoId);
  if (!feicao || !destino || feicao.layerId === camadaDestinoId) return null;
  const camadaOrigemId = feicao.layerId;
  feicao.layerId = camadaDestinoId;
  return { feicao, camadaOrigemId, camadaDestinoId, mudouDeCamada: true };
}

/** Reordena a feição em relação a outra, adotando a camada do alvo. Muta `feicoes`; `null` se nada mudou. */
export function reordenarFeicao(
  feicoes: FeicaoItem[],
  movidaId: string,
  alvoId: string,
  acima: boolean
): ResultadoMoverFeicao | null {
  if (!movidaId || !alvoId || movidaId === alvoId) return null;
  const origem = feicoes.findIndex((f) => f.id === movidaId);
  if (origem === -1) return null;
  const alvo = feicoes.find((f) => f.id === alvoId);
  if (!alvo) return null;

  const [movida] = feicoes.splice(origem, 1);
  const camadaOrigemId = movida.layerId;
  const camadaDestinoId = alvo.layerId;
  const mudouDeCamada = camadaOrigemId !== camadaDestinoId;
  if (mudouDeCamada) movida.layerId = camadaDestinoId;

  const destino = feicoes.findIndex((f) => f.id === alvoId);
  if (destino === -1) feicoes.push(movida);
  else feicoes.splice(acima ? destino : destino + 1, 0, movida);
  return { feicao: movida, camadaOrigemId, camadaDestinoId, mudouDeCamada };
}

// --- Ordenação mista (subcamadas + feições) dentro de uma camada pai ---

export function chaveFilhoCamada(id: string): string {
  return `L:${id}`;
}

export function chaveFilhoFeicao(id: string): string {
  return `F:${id}`;
}

export type FilhoMisto<TNodo> =
  | { tipo: 'layer'; nodo: TNodo }
  | { tipo: 'feature'; feicao: FeicaoItem };

/**
 * Mescla subcamadas e feições de uma mesma camada pai respeitando `ordemSalva` (chaves `L:<id>` / `F:<id>`).
 * Sem `ordemSalva`, mantém o padrão clássico: subcamadas primeiro, feições depois.
 */
export function mesclarFilhosOrdenados<TNodo extends { camada: CamadaItem }>(
  subcamadas: TNodo[],
  feicoes: FeicaoItem[],
  ordemSalva?: readonly string[]
): FilhoMisto<TNodo>[] {
  if (!ordemSalva || ordemSalva.length === 0) {
    return [
      ...subcamadas.map((nodo) => ({ tipo: 'layer' as const, nodo })),
      ...feicoes.map((feicao) => ({ tipo: 'feature' as const, feicao }))
    ];
  }

  const subPorId = new Map(subcamadas.map((s) => [s.camada.id, s]));
  const featPorId = new Map(feicoes.map((f) => [f.id, f]));
  const usados = new Set<string>();
  const resultado: FilhoMisto<TNodo>[] = [];

  for (const chave of ordemSalva) {
    if (usados.has(chave)) continue;
    if (chave.startsWith('L:')) {
      const id = chave.slice(2);
      const nodo = subPorId.get(id);
      if (nodo) {
        usados.add(chave);
        resultado.push({ tipo: 'layer', nodo });
      }
    } else if (chave.startsWith('F:')) {
      const id = chave.slice(2);
      const feicao = featPorId.get(id);
      if (feicao) {
        usados.add(chave);
        resultado.push({ tipo: 'feature', feicao });
      }
    }
  }

  for (const nodo of subcamadas) {
    const chave = chaveFilhoCamada(nodo.camada.id);
    if (!usados.has(chave)) {
      usados.add(chave);
      resultado.push({ tipo: 'layer', nodo });
    }
  }

  for (const feicao of feicoes) {
    const chave = chaveFilhoFeicao(feicao.id);
    if (!usados.has(chave)) {
      usados.add(chave);
      resultado.push({ tipo: 'feature', feicao });
    }
  }

  return resultado;
}

/** Constrói/sincroniza a lista de chaves (`L:<id>` / `F:<id>`) dos filhos diretos de `parentId`. */
function sincronizarListaFilhos(
  ordemFilhosPorPai: Map<string, string[]>,
  parentId: string,
  camadas: CamadaItem[],
  feicoes: FeicaoItem[]
): string[] {
  const subIds = camadas.filter((c) => c.parentId === parentId).map((c) => c.id);
  const featIds = feicoes.filter((f) => f.layerId === parentId).map((f) => f.id);
  const validos = new Set<string>([
    ...subIds.map(chaveFilhoCamada),
    ...featIds.map(chaveFilhoFeicao)
  ]);

  const atual = ordemFilhosPorPai.get(parentId);
  const lista: string[] = [];
  const vistos = new Set<string>();

  if (atual) {
    for (const chave of atual) {
      if (validos.has(chave) && !vistos.has(chave)) {
        vistos.add(chave);
        lista.push(chave);
      }
    }
  }
  for (const id of subIds) {
    const chave = chaveFilhoCamada(id);
    if (!vistos.has(chave)) {
      vistos.add(chave);
      lista.push(chave);
    }
  }
  for (const id of featIds) {
    const chave = chaveFilhoFeicao(id);
    if (!vistos.has(chave)) {
      vistos.add(chave);
      lista.push(chave);
    }
  }
  return lista;
}

function inserirNaLista(lista: string[], chaveMovida: string, chaveAlvo: string, acima: boolean): void {
  const semMovida = lista.filter((c) => c !== chaveMovida);
  const idx = semMovida.indexOf(chaveAlvo);
  if (idx === -1) semMovida.push(chaveMovida);
  else semMovida.splice(acima ? idx : idx + 1, 0, chaveMovida);
  lista.length = 0;
  lista.push(...semMovida);
}

/** Remove uma chave da lista do pai anterior caso exista. */
export function removerChaveDeOrdemFilhos(
  ordemFilhosPorPai: Map<string, string[]>,
  parentId: string | null | undefined,
  chave: string
): void {
  if (!parentId) return;
  const lista = ordemFilhosPorPai.get(parentId);
  if (!lista) return;
  const filtrada = lista.filter((c) => c !== chave);
  if (filtrada.length === 0) ordemFilhosPorPai.delete(parentId);
  else ordemFilhosPorPai.set(parentId, filtrada);
}

/** Alinha a ordem das subcamadas em `camadas` com a ordem relativa em `ordem`. */
function alinharSubcamadasEmCamadas(camadas: CamadaItem[], ordem: readonly string[]): void {
  const subOrdem = ordem.filter((c) => c.startsWith('L:')).map((c) => c.slice(2));
  if (subOrdem.length < 2) return;
  const subSet = new Set(subOrdem);
  const indices: number[] = [];
  const porId = new Map<string, CamadaItem>();
  for (let i = 0; i < camadas.length; i++) {
    if (subSet.has(camadas[i].id)) {
      indices.push(i);
      porId.set(camadas[i].id, camadas[i]);
    }
  }
  if (indices.length !== subOrdem.length) return;
  for (let i = 0; i < indices.length; i++) {
    const item = porId.get(subOrdem[i]);
    if (item) camadas[indices[i]] = item;
  }
}

/** Alinha a ordem das feições em `feicoes` com a ordem relativa em `ordem`. */
function alinharFeicoesEmLista(feicoes: FeicaoItem[], ordem: readonly string[]): void {
  const featOrdem = ordem.filter((c) => c.startsWith('F:')).map((c) => c.slice(2));
  if (featOrdem.length < 2) return;
  const featSet = new Set(featOrdem);
  const indices: number[] = [];
  const porId = new Map<string, FeicaoItem>();
  for (let i = 0; i < feicoes.length; i++) {
    if (featSet.has(feicoes[i].id)) {
      indices.push(i);
      porId.set(feicoes[i].id, feicoes[i]);
    }
  }
  if (indices.length !== featOrdem.length) return;
  for (let i = 0; i < indices.length; i++) {
    const item = porId.get(featOrdem[i]);
    if (item) feicoes[indices[i]] = item;
  }
}

/**
 * Move uma camada/subcamada para ficar imediatamente acima ou abaixo de uma feição (`alvoFeicaoId`),
 * adotando o `layerId` da feição alvo como seu `parentId` e registrando a posição mista.
 */
export function moverCamadaEmRelacaoAFeicao(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  ordemFilhosPorPai: Map<string, string[]>,
  movidaId: string,
  alvoFeicaoId: string,
  acima: boolean
): ResultadoMoverCamada | null {
  if (!movidaId || !alvoFeicaoId) return null;
  const movida = camadas.find((c) => c.id === movidaId);
  const alvoFeicao = feicoes.find((f) => f.id === alvoFeicaoId);
  if (!movida || !alvoFeicao || !alvoFeicao.layerId) return null;

  const novoParentId = alvoFeicao.layerId;
  if (novoParentId === movidaId || ehDescendente(camadas, novoParentId, movidaId)) return null;

  const parentAnteriorId = movida.parentId !== undefined ? movida.parentId : null;
  if (parentAnteriorId && parentAnteriorId !== novoParentId) {
    removerChaveDeOrdemFilhos(ordemFilhosPorPai, parentAnteriorId, chaveFilhoCamada(movidaId));
  }

  movida.parentId = novoParentId;
  const lista = sincronizarListaFilhos(ordemFilhosPorPai, novoParentId, camadas, feicoes);
  inserirNaLista(lista, chaveFilhoCamada(movidaId), chaveFilhoFeicao(alvoFeicaoId), acima);
  ordemFilhosPorPai.set(novoParentId, lista);
  alinharSubcamadasEmCamadas(camadas, lista);

  return {
    tipo: parentAnteriorId !== novoParentId ? 'hierarquia' : 'ordem',
    camada: movida,
    parentAnteriorId,
    novoParentId
  };
}

/**
 * Move uma feição para ficar imediatamente acima ou abaixo de uma subcamada (`alvoCamadaId`),
 * adotando o `parentId` da subcamada alvo. Retorna `null` se a camada alvo for raiz (sem pai).
 */
export function moverFeicaoEmRelacaoACamada(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  ordemFilhosPorPai: Map<string, string[]>,
  movidaFeicaoId: string,
  alvoCamadaId: string,
  acima: boolean
): ResultadoMoverFeicao | null {
  if (!movidaFeicaoId || !alvoCamadaId) return null;
  const movida = feicoes.find((f) => f.id === movidaFeicaoId);
  const alvoCamada = camadas.find((c) => c.id === alvoCamadaId);
  if (!movida || !alvoCamada || !alvoCamada.parentId) return null;

  const parentId = alvoCamada.parentId;
  const camadaOrigemId = movida.layerId;
  const mudouDeCamada = camadaOrigemId !== parentId;

  if (mudouDeCamada) {
    removerChaveDeOrdemFilhos(ordemFilhosPorPai, camadaOrigemId, chaveFilhoFeicao(movidaFeicaoId));
    movida.layerId = parentId;
  }

  const lista = sincronizarListaFilhos(ordemFilhosPorPai, parentId, camadas, feicoes);
  inserirNaLista(lista, chaveFilhoFeicao(movidaFeicaoId), chaveFilhoCamada(alvoCamadaId), acima);
  ordemFilhosPorPai.set(parentId, lista);
  alinharFeicoesEmLista(feicoes, lista);

  return { feicao: movida, camadaOrigemId, camadaDestinoId: parentId, mudouDeCamada };
}

/** Mantém `ordemFilhosPorPai` coerente após `moverCamada`. */
export function sincronizarOrdemFilhosAposMoverCamada(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  ordemFilhosPorPai: Map<string, string[]>,
  movidaId: string,
  alvoId: string,
  zona: ZonaDrop,
  parentAnteriorId: string | null,
  novoParentId: string | null
): void {
  const chave = chaveFilhoCamada(movidaId);
  if (parentAnteriorId && (parentAnteriorId !== novoParentId || zona === 'dentro')) {
    removerChaveDeOrdemFilhos(ordemFilhosPorPai, parentAnteriorId, chave);
  }
  if (zona !== 'dentro' && novoParentId && ordemFilhosPorPai.has(novoParentId)) {
    const lista = sincronizarListaFilhos(ordemFilhosPorPai, novoParentId, camadas, feicoes);
    inserirNaLista(lista, chave, chaveFilhoCamada(alvoId), zona === 'acima');
    ordemFilhosPorPai.set(novoParentId, lista);
  }
}

/** Mantém `ordemFilhosPorPai` coerente após `reordenarFeicao`. */
export function sincronizarOrdemFilhosAposReordenarFeicao(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  ordemFilhosPorPai: Map<string, string[]>,
  movidaId: string,
  alvoId: string,
  acima: boolean,
  camadaOrigemId: string | undefined,
  camadaDestinoId: string | undefined
): void {
  const chave = chaveFilhoFeicao(movidaId);
  if (camadaOrigemId && camadaOrigemId !== camadaDestinoId) {
    removerChaveDeOrdemFilhos(ordemFilhosPorPai, camadaOrigemId, chave);
  }
  if (camadaDestinoId && ordemFilhosPorPai.has(camadaDestinoId)) {
    const lista = sincronizarListaFilhos(ordemFilhosPorPai, camadaDestinoId, camadas, feicoes);
    inserirNaLista(lista, chave, chaveFilhoFeicao(alvoId), acima);
    ordemFilhosPorPai.set(camadaDestinoId, lista);
  }
}

/** Mantém `ordemFilhosPorPai` coerente após `moverFeicaoParaCamada`. */
export function sincronizarOrdemFilhosAposMoverFeicao(
  ordemFilhosPorPai: Map<string, string[]>,
  feicaoId: string,
  camadaOrigemId: string | undefined,
  camadaDestinoId: string | undefined
): void {
  const chave = chaveFilhoFeicao(feicaoId);
  removerChaveDeOrdemFilhos(ordemFilhosPorPai, camadaOrigemId, chave);
  if (camadaDestinoId && ordemFilhosPorPai.has(camadaDestinoId)) {
    const lista = ordemFilhosPorPai.get(camadaDestinoId)!;
    if (!lista.includes(chave)) lista.push(chave);
  }
}

/** Move várias feições para outra camada, mantendo a ordem relativa entre elas. */
export function moverFeicoesParaCamada(
  feicoes: FeicaoItem[],
  camadas: CamadaItem[],
  feicoesIds: readonly string[],
  camadaDestinoId: string
): ResultadoMoverFeicao[] {
  if (!camadaDestinoId || !feicoesIds || feicoesIds.length === 0) return [];
  const destino = camadas.find((l) => l.id === camadaDestinoId);
  if (!destino) return [];

  const setIds = new Set(feicoesIds);
  const resultados: ResultadoMoverFeicao[] = [];
  for (const f of feicoes) {
    if (!setIds.has(f.id) || f.layerId === camadaDestinoId) continue;
    const camadaOrigemId = f.layerId;
    f.layerId = camadaDestinoId;
    resultados.push({ feicao: f, camadaOrigemId, camadaDestinoId, mudouDeCamada: true });
  }
  return resultados;
}

/** Reordena várias feições em bloco em relação a `alvoId`, adotando a camada do alvo. */
export function reordenarFeicoes(
  feicoes: FeicaoItem[],
  movidasIds: readonly string[],
  alvoId: string,
  acima: boolean
): ResultadoMoverFeicao[] {
  if (!alvoId || !movidasIds || movidasIds.length === 0) return [];
  const alvo = feicoes.find((f) => f.id === alvoId);
  if (!alvo) return [];

  const setIds = new Set(movidasIds);
  if (setIds.has(alvoId)) return [];

  const bloco: FeicaoItem[] = [];
  for (let i = feicoes.length - 1; i >= 0; i--) {
    if (setIds.has(feicoes[i].id)) {
      bloco.unshift(feicoes[i]);
      feicoes.splice(i, 1);
    }
  }
  if (bloco.length === 0) return [];

  const destino = feicoes.findIndex((f) => f.id === alvoId);
  if (destino === -1) feicoes.push(...bloco);
  else feicoes.splice(acima ? destino : destino + 1, 0, ...bloco);

  const camadaDestinoId = alvo.layerId;
  return bloco.map((movida) => {
    const camadaOrigemId = movida.layerId;
    const mudouDeCamada = camadaOrigemId !== camadaDestinoId;
    if (mudouDeCamada) movida.layerId = camadaDestinoId;
    return { feicao: movida, camadaOrigemId, camadaDestinoId, mudouDeCamada };
  });
}

/** Move várias feições juntas para acima ou abaixo de uma subcamada (`alvoCamadaId`). */
export function moverFeicoesEmRelacaoACamada(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  ordemFilhosPorPai: Map<string, string[]>,
  movidasFeicoesIds: readonly string[],
  alvoCamadaId: string,
  acima: boolean
): ResultadoMoverFeicao[] {
  if (!alvoCamadaId || !movidasFeicoesIds || movidasFeicoesIds.length === 0) return [];
  const alvoCamada = camadas.find((c) => c.id === alvoCamadaId);
  if (!alvoCamada || !alvoCamada.parentId) return [];

  const parentId = alvoCamada.parentId;
  const setIds = new Set(movidasFeicoesIds);
  const movidas = feicoes.filter((f) => setIds.has(f.id));
  if (movidas.length === 0) return [];

  const resultados: ResultadoMoverFeicao[] = [];
  for (const movida of movidas) {
    const camadaOrigemId = movida.layerId;
    const mudouDeCamada = camadaOrigemId !== parentId;
    if (mudouDeCamada) {
      removerChaveDeOrdemFilhos(ordemFilhosPorPai, camadaOrigemId, chaveFilhoFeicao(movida.id));
      movida.layerId = parentId;
    }
    resultados.push({ feicao: movida, camadaOrigemId, camadaDestinoId: parentId, mudouDeCamada });
  }

  const lista = sincronizarListaFilhos(ordemFilhosPorPai, parentId, camadas, feicoes);
  inserirBlocoNaLista(
    lista,
    movidas.map((f) => chaveFilhoFeicao(f.id)),
    chaveFilhoCamada(alvoCamadaId),
    acima
  );
  ordemFilhosPorPai.set(parentId, lista);
  alinharFeicoesEmLista(feicoes, lista);
  return resultados;
}

/** Mantém `ordemFilhosPorPai` coerente após `reordenarFeicoes`. */
export function sincronizarOrdemFilhosAposReordenarFeicoes(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  ordemFilhosPorPai: Map<string, string[]>,
  alvoId: string,
  acima: boolean,
  resultados: readonly ResultadoMoverFeicao[]
): void {
  if (resultados.length === 0) return;
  for (const r of resultados) {
    if (r.camadaOrigemId && r.camadaOrigemId !== r.camadaDestinoId) {
      removerChaveDeOrdemFilhos(ordemFilhosPorPai, r.camadaOrigemId, chaveFilhoFeicao(r.feicao.id));
    }
  }
  const camadaDestinoId = resultados[0].camadaDestinoId;
  if (camadaDestinoId && ordemFilhosPorPai.has(camadaDestinoId)) {
    const lista = sincronizarListaFilhos(ordemFilhosPorPai, camadaDestinoId, camadas, feicoes);
    inserirBlocoNaLista(
      lista,
      resultados.map((r) => chaveFilhoFeicao(r.feicao.id)),
      chaveFilhoFeicao(alvoId),
      acima
    );
    ordemFilhosPorPai.set(camadaDestinoId, lista);
  }
}

function inserirBlocoNaLista(lista: string[], chavesMovidas: string[], chaveAlvo: string, acima: boolean): void {
  const movidasSet = new Set(chavesMovidas);
  const semMovidas = lista.filter((c) => !movidasSet.has(c));
  const idx = semMovidas.indexOf(chaveAlvo);
  if (idx === -1) semMovidas.push(...chavesMovidas);
  else semMovidas.splice(acima ? idx : idx + 1, 0, ...chavesMovidas);
  lista.length = 0;
  lista.push(...semMovidas);
}

/**
 * Move várias camadas/subcamadas juntas para acima ou abaixo de uma feição (`alvoFeicaoId`),
 * adotando o `layerId` da feição alvo como `parentId` e mantendo a ordem relativa entre elas.
 */
export function moverCamadasEmRelacaoAFeicao(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  ordemFilhosPorPai: Map<string, string[]>,
  movidasIds: readonly string[],
  alvoFeicaoId: string,
  acima: boolean
): ResultadoMoverCamada[] {
  if (!alvoFeicaoId || !movidasIds || movidasIds.length === 0) return [];
  const raizes = filtrarRaizesCamadasSelecionadas(camadas, movidasIds);
  if (raizes.length === 0) return [];

  const alvoFeicao = feicoes.find((f) => f.id === alvoFeicaoId);
  if (!alvoFeicao || !alvoFeicao.layerId) return [];
  const novoParentId = alvoFeicao.layerId;
  if (raizes.includes(novoParentId)) return [];
  for (const id of raizes) {
    if (ehDescendente(camadas, novoParentId, id)) return [];
  }

  const resultados: ResultadoMoverCamada[] = [];
  for (const id of raizes) {
    const movida = camadas.find((c) => c.id === id);
    if (!movida) continue;
    const parentAnteriorId = movida.parentId !== undefined ? movida.parentId : null;
    if (parentAnteriorId && parentAnteriorId !== novoParentId) {
      removerChaveDeOrdemFilhos(ordemFilhosPorPai, parentAnteriorId, chaveFilhoCamada(id));
    }
    movida.parentId = novoParentId;
    resultados.push({
      tipo: parentAnteriorId !== novoParentId ? 'hierarquia' : 'ordem',
      camada: movida,
      parentAnteriorId,
      novoParentId
    });
  }

  const lista = sincronizarListaFilhos(ordemFilhosPorPai, novoParentId, camadas, feicoes);
  inserirBlocoNaLista(lista, raizes.map(chaveFilhoCamada), chaveFilhoFeicao(alvoFeicaoId), acima);
  ordemFilhosPorPai.set(novoParentId, lista);
  alinharSubcamadasEmCamadas(camadas, lista);
  return resultados;
}

/** Mantém `ordemFilhosPorPai` coerente após `moverCamadas`. */
export function sincronizarOrdemFilhosAposMoverCamadas(
  camadas: CamadaItem[],
  feicoes: FeicaoItem[],
  ordemFilhosPorPai: Map<string, string[]>,
  alvoId: string,
  zona: ZonaDrop,
  resultados: readonly ResultadoMoverCamada[]
): void {
  if (resultados.length === 0) return;
  for (const r of resultados) {
    const chave = chaveFilhoCamada(r.camada.id);
    if (r.parentAnteriorId && (r.parentAnteriorId !== r.novoParentId || zona === 'dentro')) {
      removerChaveDeOrdemFilhos(ordemFilhosPorPai, r.parentAnteriorId, chave);
    }
  }
  const novoParentId = resultados[0].novoParentId;
  if (zona !== 'dentro' && novoParentId && ordemFilhosPorPai.has(novoParentId)) {
    const lista = sincronizarListaFilhos(ordemFilhosPorPai, novoParentId, camadas, feicoes);
    inserirBlocoNaLista(
      lista,
      resultados.map((r) => chaveFilhoCamada(r.camada.id)),
      chaveFilhoCamada(alvoId),
      zona === 'acima'
    );
    ordemFilhosPorPai.set(novoParentId, lista);
  }
}
