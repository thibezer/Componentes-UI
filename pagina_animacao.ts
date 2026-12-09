import './src/index';
import { animar, escalonar, sequencia, listarPresets, type OpcoesAnimacao } from './src/animacao';
import type { UIAnimar } from './src/components/ui-animar';

/* Playground do sistema de animação (página `animacao.html`): só consome a API pública do kit, sem regra própria. */

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const log = (t: string) => { const l = $('log'); l.textContent = `${t}\n${l.textContent ?? ''}`.slice(0, 1500); };

function opcoes(): OpcoesAnimacao {
  const o: OpcoesAnimacao = {};
  const d = $<HTMLSelectElement>('duracao').value, e = $<HTMLSelectElement>('easing').value, s = $<HTMLSelectElement>('distancia').value;
  if (d) o.duracao = d;
  if (e) o.easing = e;
  if (s) o.distancia = s;
  return o;
}

// Botões de presets (todos os registrados)
const alvo = $('alvo');
for (const nome of listarPresets()) {
  const b = document.createElement('button');
  b.textContent = nome;
  b.addEventListener('click', async () => {
    const ok = await animar(alvo, nome, opcoes()).terminada;
    log(`animar(${nome}) → ${ok ? 'completa' : 'cancelada'}`);
  });
  $('botoes-presets').appendChild(b);
}

$('btn-sequencia').addEventListener('click', async () => {
  const s = sequencia([() => animar(alvo, 'fade', opcoes()), () => animar(alvo, 'escala', opcoes()), () => animar(alvo, 'tremer', opcoes())]);
  log(`sequência → ${(await s.terminada) ? 'completa' : 'interrompida'}`);
});
$('btn-cascata').addEventListener('click', () => { escalonar($('cascata').children, 'slide-cima', opcoes()); });

// CSS puro: reinicia trocando o atributo
$('btn-css').addEventListener('click', () => {
  document.querySelectorAll<HTMLElement>('#css-grade [data-ui-anim], #css-lista [data-ui-anim]').forEach((el) => {
    const v = el.getAttribute('data-ui-anim')!;
    el.removeAttribute('data-ui-anim');
    void el.offsetWidth;
    el.setAttribute('data-ui-anim', v);
  });
});

// <ui-animar>
const ua = $<UIAnimar>('ua-manual');
ua.addEventListener('ui-animar-fim', (e) => log(`ui-animar-fim ${JSON.stringify((e as CustomEvent).detail)}`));
$('btn-ua-manual').addEventListener('click', () => { void ua.reproduzir(); });
$('btn-ua-reiniciar').addEventListener('click', () => { $<UIAnimar>('ua-visivel').reiniciar(); });

// Ritmo global: multiplica os tokens de duração no :root (o kit inteiro acompanha)
const BASE: Record<string, number> = { rapida: 150, normal: 200, lenta: 350, enfase: 500 };
$('ritmo').addEventListener('input', (e) => {
  const x = parseFloat((e.target as HTMLInputElement).value);
  for (const [n, ms] of Object.entries(BASE)) document.documentElement.style.setProperty(`--ui-mov-duracao-${n}`, `${ms * x}ms`);
  $('ritmo-v').textContent = `${x}×`;
});
$('reduzido').addEventListener('change', (e) => {
  const on = (e.target as HTMLInputElement).checked;
  if (on) document.documentElement.setAttribute('data-ui-movimento', 'reduzido');
  else document.documentElement.removeAttribute('data-ui-movimento');
});
