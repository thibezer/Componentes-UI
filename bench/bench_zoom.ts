import '../src/canvas';
import type { UICanvasCAD } from '../src/components/ui-canvas-cad';
import { CanvasFormas } from '../src/gerencigeo-canvas/renderers/canvas_formas_leaflet';
import { agendaFormas } from '../src/gerencigeo-canvas/renderers/agenda_fatias';
import { gerarDados } from './bench_formas';

/*
 * Benchmark da TROCA DE ZOOM no navegador, com rAF nativo (bench-zoom.html). Cenário do teste de estresse: 50 mil formas
 * (50% polígonos de 14 vértices de ~90 m, 25% linhas de 8 vértices, 25% pontos), 5 camadas, bloco de ~13 km, todas na
 * tela no zoom 12. Mede por troca: o bloco síncrono do `setZoom`, o maior bloco síncrono depois dele (callbacks de rAF e
 * long tasks) e o tempo até o quadro final nítido (nenhum redesenho pendente). `await __zoom.rodar()`.
 */

declare global {
  interface Window { __zoom: typeof api; __blocos: number[]; __rafPendentes: number }
}

const CENTRO: [number, number] = [-23.5, -46.6];
const CAMADAS = 5;
const COR_CAMADA = ['#38bdf8', '#f97316', '#22c55e', '#e11d48', '#a855f7'];
const pendentes = (): number => CanvasFormas.redesenhosPendentes();
const tudoPendente = (): number => agendaFormas.pendentes;
const arred = (x: number): number => Math.round(x * 10) / 10;
const quadro = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const longas: number[] = [];
try {
  new PerformanceObserver((l) => { for (const e of l.getEntries()) longas.push(e.duration); }).observe({ type: 'longtask', buffered: false });
} catch { /* sem longtask */ }

/** Espera não haver redesenho pendente nem rAF agendado (dois quadros seguidos calmos). */
async function assentar(limiteMs = 5000): Promise<number> {
  const t0 = performance.now();
  let calmos = 0;
  while (calmos < 2 && performance.now() - t0 < limiteMs) {
    await quadro();
    calmos = pendentes() === 0 && tudoPendente() === 0 ? calmos + 1 : 0;
  }
  return performance.now() - t0;
}

/** Instante em que o último redesenho pendente terminou (ou agora, se nenhum). */
async function ateNitido(t0: number, limiteMs = 5000): Promise<number> {
  while (pendentes() > 0 && performance.now() - t0 < limiteMs) await quadro();
  return performance.now() - t0;
}

/** Instante em que a agenda esvaziou (marcadores DOM inclusive). */
async function ateTudo(t0: number, limiteMs = 5000): Promise<number> {
  while ((pendentes() > 0 || tudoPendente() > 0) && performance.now() - t0 < limiteMs) await quadro();
  return performance.now() - t0;
}

async function criar(): Promise<UICanvasCAD> {
  const palco = document.getElementById('palco')!;
  palco.innerHTML = '';
  const el = document.createElement('ui-canvas-cad') as UICanvasCAD;
  el.setAttribute('sem-camadas-padrao', '');
  el.setAttribute('renderizador', 'canvas');
  palco.appendChild(el);
  await customElements.whenDefined('ui-canvas-cad');
  el.inicializarAgora();
  await assentar();
  return el;
}

interface Linha { troca: string; sincronoMs: number; maiorBlocoMs: number; nitidoMs: number; tudoMs: number; longas: string }

const api = {
  /** `await __zoom.rodar({ formas: 50000, voltas: 3, ocioso: 1500 })` */
  async rodar(cfg: { formas?: number; voltas?: number; ocioso?: number; trocas?: Array<[number, number]> } = {}) {
    const n = cfg.formas ?? 50000;
    const dados = gerarDados(n);
    const el = await criar();
    const map = el.getMap()!;
    map.setView(CENTRO, 12, { animate: false });
    await assentar();
    const t0 = performance.now();
    for (let c = 0; c < CAMADAS; c++) {
      const id = `bench-${c}`;
      el.definirFeicoes(id, dados.filter((d) => d.camadaId === id).map((d) => ({ id: d.id, geometria: d.geometria, propriedades: { n: d.id } })), {
        nome: `Camada ${c}`, zIndex: 600 + c * 10, estilo: { corPrimaria: COR_CAMADA[c], espessuraLinha: 1.5, tamanhoMarcador: 6 }
      });
    }
    const cargaSincrona = performance.now() - t0;
    const cargaTotal = await ateNitido(t0);
    const linhas: Linha[] = [];
    const medir = async (rotulo: string, para: number): Promise<void> => {
      window.__blocos.length = 0;
      longas.length = 0;
      const ti = performance.now();
      map.setZoom(para, { animate: false });
      const sinc = performance.now() - ti;
      const nitido = await ateNitido(ti);
      const tudo = await ateTudo(ti);
      await quadro();
      linhas.push({
        troca: rotulo, sincronoMs: arred(sinc), maiorBlocoMs: arred(Math.max(0, ...window.__blocos)), nitidoMs: arred(Math.max(nitido, sinc)),
        tudoMs: arred(Math.max(tudo, sinc)), longas: longas.map((x) => Math.round(x)).join(',')
      });
    };
    // logo depois da carga, sem tempo ocioso: o zoom novo está frio (nada aquecido)
    await medir('12→13 frio', 13);
    await assentar();
    map.setView(CENTRO, 12, { animate: false });
    await assentar();
    const trocas = cfg.trocas ?? [[12, 13], [13, 12]];
    for (let v = 0; v < (cfg.voltas ?? 3); v++) {
      for (const [de, para] of trocas) {
        if (map.getZoom() !== de) { map.setView(CENTRO, de, { animate: false }); await assentar(); }
        await espera(cfg.ocioso ?? 1500); // tempo ocioso (aquecimento em segundo plano)
        await medir(`${de}→${para}`, para);
      }
    }
    // rodinha: 4 zooms seguidos, um por quadro
    map.setView(CENTRO, 12, { animate: false });
    await assentar();
    await espera(cfg.ocioso ?? 1500);
    window.__blocos.length = 0;
    const concluidos0 = CanvasFormas.redesenhosConcluidos;
    const tr = performance.now();
    for (let z = 13; z <= 16; z++) { map.setZoom(z, { animate: false }); await quadro(); }
    const nitRoda = await ateTudo(tr);
    const roda = { nitidoMs: arred(nitRoda), maiorBlocoMs: arred(Math.max(0, ...window.__blocos)), concluidos: CanvasFormas.redesenhosConcluidos - concluidos0 };
    const texto = [
      `formas ${n} | carga síncrona ${arred(cargaSincrona)} ms | carga até nítido ${arred(cargaTotal)} ms`,
      'troca | síncrono ms | maior bloco depois ms | canvas nítido ms | + marcadores DOM ms | long tasks',
      ...linhas.map((l) => `${l.troca} | ${l.sincronoMs} | ${l.maiorBlocoMs} | ${l.nitidoMs} | ${l.tudoMs} | ${l.longas}`),
      `rodinha 12→16 (4 passos, 1 por quadro) | até nítido ${roda.nitidoMs} ms | maior bloco ${roda.maiorBlocoMs} ms | redesenhos concluídos ${roda.concluidos} (${CAMADAS} camadas)`
    ].join('\n');
    const saida = document.getElementById('saida');
    if (saida) saida.textContent = texto;
    return { texto, linhas, roda, cargaSincrona, cargaTotal };
  }
};

window.__zoom = api;
