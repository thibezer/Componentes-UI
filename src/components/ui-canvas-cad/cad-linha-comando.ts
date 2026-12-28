/*
 * Caixa da linha de comando sobre o mapa (atributo `linha-comando`): campo, resposta e histórico (setas).
 * Só tela e teclado; quem executa é `cad-comando.ts`.
 */

import L from 'leaflet';
import type { ResultadoComando } from './cad-comando';

export const ID_LINHA_COMANDO = 'cm-linha-comando';
const HISTORICO_MAXIMO = 50;

export class LinhaComando {
  private el: HTMLElement | null = null;
  private historico: string[] = [];
  private posicao = 0;

  constructor(private executar: (texto: string) => ResultadoComando) {}

  public montar(conteiner: HTMLElement): void {
    if (this.el?.parentElement === conteiner) return;
    this.remover();
    const el = document.createElement('div');
    el.id = ID_LINHA_COMANDO;
    el.style.cssText =
      'position:absolute;left:8px;bottom:64px;z-index:1000;display:flex;gap:8px;align-items:center;padding:4px 8px;border-radius:6px;' +
      'background:rgba(15,23,42,.92);color:#fff;font:12px var(--ui-fonte-base,sans-serif);border:1px solid rgba(255,255,255,.2);cursor:auto';
    const campo = document.createElement('input');
    campo.type = 'text';
    campo.autocomplete = 'off';
    campo.spellcheck = false;
    campo.placeholder = 'Comando (ex.: l, @10;5, 20<45)';
    campo.setAttribute('aria-label', 'Linha de comando');
    campo.style.cssText = 'width:220px;padding:3px 6px;border-radius:4px;border:1px solid #475569;background:#0f172a;color:#fff';
    const resposta = document.createElement('span');
    resposta.setAttribute('role', 'status');
    resposta.style.color = '#fbbf24';
    campo.addEventListener('keydown', (e) => this.aoTecla(e, campo, resposta));
    el.append(campo, resposta);
    // cliques e rolagem na caixa não marcam pontos nem dão zoom no mapa
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    conteiner.appendChild(el);
    this.el = el;
  }

  public remover(): void {
    this.el?.remove();
    this.el = null;
  }

  private aoTecla(e: KeyboardEvent, campo: HTMLInputElement, resposta: HTMLElement): void {
    if (/^F\d+$/.test(e.key) || e.key === 'Tab') return; // F8/F10 seguem para a ferramenta
    e.stopPropagation(); // o que se digita aqui não é atalho do mapa
    if (e.key === 'Enter') {
      e.preventDefault();
      const texto = campo.value.trim();
      if (texto) {
        this.historico.push(texto);
        if (this.historico.length > HISTORICO_MAXIMO) this.historico.shift();
      }
      this.posicao = this.historico.length;
      const r = this.executar(texto);
      resposta.textContent = r.mensagem;
      campo.value = '';
      campo.focus(); // uma ferramenta recém-ligada não rouba o foco de quem está digitando
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      this.posicao = Math.max(0, Math.min(this.historico.length, this.posicao + (e.key === 'ArrowUp' ? -1 : 1)));
      campo.value = this.historico[this.posicao] ?? '';
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (campo.value) campo.value = '';
      else {
        resposta.textContent = this.executar('sair').mensagem;
        campo.blur();
      }
    }
  }
}
