/*
 * Gerenciador de calibração espacial do <ui-canvas-cad> (SRP).
 * Centraliza leitura, validação e propagação imediata de datum, fuso, altitude, convenção angular,
 * formato do HUD, tolerâncias de snap/hit-test e grade UTM real.
 */
import {
  CALIBRACAO_ESPACIAL_PADRAO, sanearCalibracaoEspacial, type CalibracaoEspacial
} from '../../gerencigeo-canvas/espaco/calibracao';

export class GerenciadorCalibracaoCad {
  private estado: CalibracaoEspacial = { ...CALIBRACAO_ESPACIAL_PADRAO };

  constructor(private aoAlterar: (atual: CalibracaoEspacial) => void) {}

  public obter(): CalibracaoEspacial {
    return { ...this.estado };
  }

  /** Aplica calibração parcial (valores inválidos são ignorados); devolve se algo mudou. */
  public definir(parcial: Partial<CalibracaoEspacial> | null | undefined): boolean {
    const proximo = sanearCalibracaoEspacial(parcial, this.estado);
    const mudou = (Object.keys(proximo) as Array<keyof CalibracaoEspacial>).some((k) => proximo[k] !== this.estado[k]);
    this.estado = proximo;
    if (mudou) this.aoAlterar(this.obter());
    return mudou;
  }

  public resetar(): void {
    this.definir(CALIBRACAO_ESPACIAL_PADRAO);
  }
}
