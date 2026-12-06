/*
 * Estado do snap: ligado/desligado (tecla S, botão ou API) e o desligamento temporário enquanto
 * Alt está pressionado. O motor de busca está em gerencigeo-canvas/feature_snap.ts.
 */

import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';
import {
  TIPOS_SNAP,
  TIPOS_SNAP_PADRAO,
  type OpcoesSnap,
  type TipoSnap,
  type TiposSnapAtivos
} from '../../gerencigeo-canvas/feature_snap';

export interface EstadoControleSnap {
  ativo: boolean;
  ligado: boolean;
  temporario: boolean;
}

export interface ContextoControleSnap {
  /** Chamado quando o estado efetivo ou o ligado/desligado muda. */
  aoMudar: (estado: EstadoControleSnap) => void;
  /** Chamado quando os tipos individuais de snap mudam. */
  aoMudarTipos?: (tipos: TiposSnapAtivos) => void;
  /** A tecla S só vale quando isto devolve `true` (ex.: mouse sobre o canvas ou foco dentro dele). Sem a função, vale sempre. */
  aplica?: () => boolean;
  /** Alvo dos listeners de teclado (padrão: window). */
  alvo?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}


export class ControleSnap {
  private _ligado = true;
  private _altSegurado = false;
  private _tipos: TiposSnapAtivos = { ...TIPOS_SNAP_PADRAO };
  /** Tecla S alterna o snap. Desligável para quem já trata a tecla (ex.: atalhos próprios do app). */
  public atalhoS = true;
  private conectado = false;

  constructor(private contexto: ContextoControleSnap) {}

  /** Snap valendo agora: ligado e sem Alt. */
  public get ativo(): boolean {
    return this._ligado && !this._altSegurado;
  }

  public get ligado(): boolean {
    return this._ligado;
  }

  public get tipos(): TiposSnapAtivos {
    return { ...this._tipos };
  }

  public definir(ligado: boolean): void {
    if (this._ligado === ligado) return;
    this._ligado = ligado;
    this.notificar();
  }

  public alternar(): void {
    this.definir(!this._ligado);
  }

  /** Liga/desliga tipos individuais de snap (ex.: `{ vertice: false, meio: true }`). */
  public definirTipos(tipos: Partial<TiposSnapAtivos>): void {
    let mudou = false;
    for (const k of TIPOS_SNAP) {
      const v = tipos[k];
      if (typeof v === 'boolean' && this._tipos[k] !== v) {
        this._tipos[k] = v;
        mudou = true;
      }
    }
    if (mudou) this.notificarTipos();
  }

  /** Liga/desliga um único tipo de snap. */
  public definirTipo(tipo: TipoSnap, ativo: boolean): void {
    if (!(tipo in this._tipos) || typeof ativo !== 'boolean') return;
    if (this._tipos[tipo] === ativo) return;
    this._tipos[tipo] = ativo;
    this.notificarTipos();
  }

  /** Opções prontas para `buscarSnap`. */
  public opcoes(): OpcoesSnap {
    return { ...this._tipos };
  }

  public conectar(): void {
    if (this.conectado) return;
    this.conectado = true;
    const alvo = this.contexto.alvo ?? window;
    alvo.addEventListener('keydown', this.aoTeclaBaixo as EventListener);
    alvo.addEventListener('keyup', this.aoTeclaCima as EventListener);
    alvo.addEventListener('blur', this.aoPerderFoco);
  }

  public desconectar(): void {
    if (!this.conectado) return;
    this.conectado = false;
    const alvo = this.contexto.alvo ?? window;
    alvo.removeEventListener('keydown', this.aoTeclaBaixo as EventListener);
    alvo.removeEventListener('keyup', this.aoTeclaCima as EventListener);
    alvo.removeEventListener('blur', this.aoPerderFoco);
    this._altSegurado = false;
  }

  private definirAlt(segurado: boolean): void {
    if (this._altSegurado === segurado) return;
    this._altSegurado = segurado;
    this.notificar();
  }

  private aoTeclaBaixo = (e: KeyboardEvent): void => {
    if (e.key === 'Alt') {
      this.definirAlt(true);
      return;
    }
    if (this.atalhoS && (e.key === 's' || e.key === 'S') && !e.ctrlKey && !e.metaKey && !e.altKey && !focoEmCampoDeTexto(e)
      && (this.contexto.aplica?.() ?? true)) {
      this.alternar();
    }
  };

  private aoTeclaCima = (e: KeyboardEvent): void => {
    if (e.key === 'Alt') this.definirAlt(false);
  };

  /** Alt+Tab e afins: sem isto o Alt "ficaria preso" e o snap sumiria. */
  private aoPerderFoco = (): void => {
    this.definirAlt(false);
  };

  private notificar(): void {
    this.contexto.aoMudar({ ativo: this.ativo, ligado: this._ligado, temporario: this._altSegurado });
  }

  private notificarTipos(): void {
    this.contexto.aoMudarTipos?.({ ...this._tipos });
  }
}
