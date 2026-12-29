/* ====================================================
   UIBus - Barramento Central de Eventos e Orquestração
   Permite controlar qualquer componente da tela sem
   precisar navegar pelo DOM com querySelector.
   ==================================================== */

import type { UIToastOpcoes } from './tipos-toast';

/** Função que exibe um toast; registrada por quem implementa o componente (L3), nunca importada pelo core. */
export type ProvedorToast = (opcoes: UIToastOpcoes) => void;

export interface UIBusEventsMap {
  'modal:aberto': { id: string };
  'modal:fechado': { id: string };
  'modal:fechado-todos': void;
  'drawer:aberto': { id: string };
  'drawer:fechado': { id: string };
  'drawer:fechado-todos': void;
  'clipboard:copiado': { texto: string };
  'densidade:alterada': { densidade: 'compacta' | 'normal' | 'padrao' | 'relaxada' | number; alturaPx: number };
  'tema:alterado': { tema: 'claro' | 'escuro' };
}

export type UIEmitterCallback<T = any> = (dados?: T) => void;

interface ControllableUIElement extends HTMLElement {
  abrir?: () => void;
  fechar?: () => void;
}

class UIBusManager {
  private provedorToast: ProvedorToast | null = null;
  private listeners: Map<string, Set<UIEmitterCallback<any>>> = new Map();

  /** Último tema avisado: evita `tema:alterado` em dobro entre `definirTema` e o observador da raiz. */
  private ultimoTema: 'claro' | 'escuro' = 'escuro';

  constructor() {
    this.observarTemaDoSistema();
    this.observarTemaDaRaiz();
  }

  /**
   * Registra um ouvinte para um canal ou evento global tipado.
   */
  public on<K extends keyof UIBusEventsMap>(evento: K, callback: UIEmitterCallback<UIBusEventsMap[K]>): () => void;
  public on<T = any>(evento: string, callback: UIEmitterCallback<T>): () => void;
  public on(evento: string, callback: UIEmitterCallback<any>): () => void {
    if (!this.listeners.has(evento)) {
      this.listeners.set(evento, new Set());
    }
    this.listeners.get(evento)!.add(callback);

    // Retorna função para cancelar a inscrição facilmente
    return () => this.off(evento, callback);
  }

  /**
   * Registra um ouvinte que será executado apenas uma única vez.
   */
  public once<K extends keyof UIBusEventsMap>(evento: K, callback: UIEmitterCallback<UIBusEventsMap[K]>): void;
  public once<T = any>(evento: string, callback: UIEmitterCallback<T>): void;
  public once(evento: string, callback: UIEmitterCallback<any>): void {
    const wrapper: UIEmitterCallback<any> = (dados?: any) => {
      this.off(evento, wrapper);
      callback(dados);
    };
    this.on(evento, wrapper);
  }

  /**
   * Remove um ouvinte previamente registrado.
   */
  public off<K extends keyof UIBusEventsMap>(evento: K, callback: UIEmitterCallback<UIBusEventsMap[K]>): void;
  public off<T = any>(evento: string, callback: UIEmitterCallback<T>): void;
  public off(evento: string, callback: UIEmitterCallback<any>): void {
    const set = this.listeners.get(evento);
    if (set) {
      set.delete(callback);
      if (set.size === 0) {
        this.listeners.delete(evento);
      }
    }
  }

  /**
   * Emite um evento com dados para todos os ouvintes inscritos.
   */
  public emit<K extends keyof UIBusEventsMap>(evento: K, dados?: UIBusEventsMap[K]): void;
  public emit<T = any>(evento: string, dados?: T): void;
  public emit(evento: string, dados?: any): void {
    const set = this.listeners.get(evento);
    if (set) {
      set.forEach((cb) => {
        try {
          cb(dados);
        } catch (err) {
          console.error(`[UIBus] Erro ao executar ouvinte do evento "${evento}":`, err);
        }
      });
    }

    // Dispara também um CustomEvent no objeto window para interoperabilidade
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(`uibus:${evento}`, {
          detail: dados,
          bubbles: true,
          composed: true
        })
      );
    }
  }

  /* ====================================================
     Métodos de Atalho e Ações de Alta Produtividade
     ==================================================== */

  /**
   * Abre um modal pelo seu ID no documento.
   */
  public abrirModal(idModal: string): boolean {
    if (typeof document === 'undefined') return false;
    const modal = document.getElementById(idModal) as ControllableUIElement | null;
    if (modal && typeof modal.abrir === 'function') {
      modal.abrir();
      this.emit('modal:aberto', { id: idModal });
      return true;
    } else if (modal) {
      modal.setAttribute('aberto', '');
      this.emit('modal:aberto', { id: idModal });
      return true;
    }
    console.warn(`[UIBus] Modal com ID "${idModal}" não encontrado no DOM.`);
    return false;
  }

  /**
   * Fecha um modal pelo seu ID ou todos os modais abertos se nenhum ID for passado.
   * Retorna `false` se o modal não existir ou continuar aberto (`bloquear-fechamento`).
   */
  public fecharModal(idModal?: string): boolean {
    if (typeof document === 'undefined') return false;
    if (idModal) {
      const modal = document.getElementById(idModal) as ControllableUIElement | null;
      if (modal && typeof modal.fechar === 'function') {
        modal.fechar();
        // `bloquear-fechamento` mantém o modal aberto: não anuncia um fechamento que não ocorreu
        if (modal.hasAttribute('aberto') || modal.hasAttribute('open')) return false;
        this.emit('modal:fechado', { id: idModal });
        return true;
      } else if (modal) {
        modal.removeAttribute('aberto');
        modal.removeAttribute('open');
        this.emit('modal:fechado', { id: idModal });
        return true;
      }
      return false;
    } else {
      const modais = document.querySelectorAll<ControllableUIElement>(
        'ui-modal[aberto], ui-modal[open], ui-dialog[aberto], ui-dialog[open]'
      );
      modais.forEach((m) => {
        if (typeof m.fechar === 'function') m.fechar();
        else {
          m.removeAttribute('aberto');
          m.removeAttribute('open');
        }
      });
      this.emit('modal:fechado-todos');
      return true;
    }
  }

  /**
   * Abre um painel lateral (drawer / sheet) pelo seu ID no documento.
   */
  public abrirDrawer(idDrawer: string): boolean {
    if (typeof document === 'undefined') return false;
    const drawer = document.getElementById(idDrawer) as ControllableUIElement | null;
    if (drawer && typeof drawer.abrir === 'function') {
      drawer.abrir();
      this.emit('drawer:aberto', { id: idDrawer });
      return true;
    } else if (drawer) {
      drawer.setAttribute('aberto', '');
      this.emit('drawer:aberto', { id: idDrawer });
      return true;
    }
    console.warn(`[UIBus] Drawer com ID "${idDrawer}" não encontrado no DOM.`);
    return false;
  }

  /**
   * Fecha um painel lateral (drawer / sheet) pelo seu ID ou todos se nenhum for passado.
   */
  public fecharDrawer(idDrawer?: string): boolean {
    if (typeof document === 'undefined') return false;
    if (idDrawer) {
      const drawer = document.getElementById(idDrawer) as ControllableUIElement | null;
      if (drawer && typeof drawer.fechar === 'function') {
        drawer.fechar();
        this.emit('drawer:fechado', { id: idDrawer });
        return true;
      } else if (drawer) {
        drawer.removeAttribute('aberto');
        drawer.removeAttribute('open');
        this.emit('drawer:fechado', { id: idDrawer });
        return true;
      }
      return false;
    } else {
      const drawers = document.querySelectorAll<ControllableUIElement>(
        'ui-drawer[aberto], ui-drawer[open], ui-sheet[aberto], ui-sheet[open], ui-painel-lateral[aberto], ui-painel-lateral[open], ui-gaveta[aberto], ui-gaveta[open]'
      );
      drawers.forEach((d) => {
        if (typeof d.fechar === 'function') d.fechar();
        else {
          d.removeAttribute('aberto');
          d.removeAttribute('open');
        }
      });
      this.emit('drawer:fechado-todos');
      return true;
    }
  }

  /**
   * Dispara uma notificação toast flutuante inteligente.
   */
  public notificar(opcoes: UIToastOpcoes | string): void {
    const provedor = this.provedorToast;
    if (!provedor) return;
    try {
      provedor(typeof opcoes === 'string' ? { mensagem: opcoes, tipo: 'info' } : opcoes);
    } catch (erro) {
      console.error('Erro ao exibir toast:', erro);
    }
  }

  /**
   * Registra (ou remove, com `null`) o provedor que materializa os toasts.
   * O `ui-toast` se registra sozinho ao ser carregado; sem provedor, `notificar` é no-op.
   */
  public registrarProvedorToast(provedor: ProvedorToast | null): void {
    this.provedorToast = provedor;
  }

  /**
   * Copia um texto para a área de transferência do usuário e exibe feedback opcional.
   */
  public async copiar(texto: string, mensagemFeedback?: string): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(texto);
      if (mensagemFeedback !== undefined) {
        this.notificar({
          tipo: 'sucesso',
          mensagem: mensagemFeedback || 'Copiado para a área de transferência!'
        });
      }
      this.emit('clipboard:copiado', { texto });
      return true;
    } catch (err) {
      console.error('[UIBus] Falha ao copiar texto:', err);
      this.notificar({
        tipo: 'erro',
        mensagem: 'Não foi possível copiar o texto.'
      });
      return false;
    }
  }

  /**
   * Altera a densidade visual global do kit (compacta, normal ou relaxada).
   */
  public definirDensidade(densidade: 'compacta' | 'normal' | 'padrao' | 'relaxada' | number): void {
    let altura = 34;
    if (typeof densidade === 'number') {
      altura = Math.max(15, densidade);
    } else if (densidade === 'compacta') {
      altura = 26;
    } else if (densidade === 'relaxada') {
      altura = 42;
    } else if (densidade === 'normal' || densidade === 'padrao') {
      altura = 34;
    } else {
      altura = 34;
    }
    if (typeof document === 'undefined') return;
    document.documentElement.style.setProperty('--ui-altura-minima', `${altura}px`);
    document.documentElement.style.setProperty('--ui-campo-altura', `${altura}px`);
    document.documentElement.setAttribute('data-ui-densidade', typeof densidade === 'string' ? densidade : 'custom');
    this.emit('densidade:alterada', { densidade, alturaPx: altura });
  }

  /**
   * Tema em vigor: o forçado na raiz (`data-tema`, `data-theme`, `.dark`/`.light`)
   * ou, sem nenhum, o do sistema operacional (`prefers-color-scheme`).
   */
  public obterTema(): 'claro' | 'escuro' {
    if (typeof document === 'undefined') return 'escuro';
    const forcado = temaForcado(document.documentElement);
    if (forcado) return forcado;
    return sistemaPrefereClaro() ? 'claro' : 'escuro';
  }

  /**
   * Define o tema global. Sem argumento, alterna o tema em vigor;
   * `'auto'` remove o tema forçado e volta a seguir o sistema operacional.
   */
  public definirTema(tema?: 'claro' | 'escuro' | 'auto'): 'claro' | 'escuro' {
    if (typeof document === 'undefined') return tema === 'claro' ? 'claro' : 'escuro';
    const html = document.documentElement;

    if (tema === 'auto') {
      html.removeAttribute('data-tema');
      html.removeAttribute('data-theme');
      html.classList.remove('dark', 'light');
    } else {
      const novoTema = tema || (this.obterTema() === 'escuro' ? 'claro' : 'escuro');
      html.setAttribute('data-tema', novoTema);
      html.classList.toggle('dark', novoTema === 'escuro');
      html.classList.toggle('light', novoTema === 'claro');
    }

    const temaEmVigor = this.obterTema();
    this.avisarTema(temaEmVigor);
    return temaEmVigor;
  }

  /** Com o tema seguindo o SO, avisa `tema:alterado` quando o usuário troca o tema do sistema. */
  private observarTemaDoSistema(): void {
    if (this._observandoSistema || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    this._observandoSistema = true;
    window.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
      if (!temaForcado(document.documentElement)) {
        this.avisarTema(this.obterTema());
      }
    });
  }

  private avisarTema(tema: 'claro' | 'escuro'): void {
    this.ultimoTema = tema;
    this.emit('tema:alterado', { tema });
  }

  /** O app pode trocar `data-tema`, `data-theme` ou a classe do `<html>` sem passar por `definirTema`. */
  private observarTemaDaRaiz(): void {
    if (typeof document === 'undefined' || !document.documentElement || typeof MutationObserver !== 'function') return;
    this.ultimoTema = this.obterTema();
    new MutationObserver(() => {
      const tema = this.obterTema();
      if (tema !== this.ultimoTema) this.avisarTema(tema);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema', 'data-theme', 'class'] });
  }

  private _observandoSistema = false;
}

function temaForcado(html: HTMLElement): 'claro' | 'escuro' | null {
  const atributo = html.getAttribute('data-tema') || html.getAttribute('data-theme');
  if (atributo === 'escuro' || atributo === 'dark') return 'escuro';
  if (atributo === 'claro' || atributo === 'light') return 'claro';
  if (html.classList.contains('dark')) return 'escuro';
  if (html.classList.contains('light')) return 'claro';
  return null;
}

function sistemaPrefereClaro(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: light)').matches;
}

export const UIBus = new UIBusManager();
