/* ====================================================
   UI Components Kit - Entrypoint: blocos paramétricos (só o núcleo puro)
   ====================================================
   Definição declarativa (JSON), avaliação, reconciliação e grupos de blocos, como o editor de blocos do CAD: o app registra
   suas definições e o kit gera, regenera e agrupa os membros. Sem Custom Element, sem CSS e sem DOM: roda em Node, SSR e
   Web Worker. Veja docs/blocos-compostos.md. */

export * from './gerencigeo-canvas/blocos';

// Rede de corredores: une faixas de vários eixos, resolve cruzamentos e concorda as esquinas (docs/rede-corredores.md).
export * from './gerencigeo-canvas/rede-corredores';
