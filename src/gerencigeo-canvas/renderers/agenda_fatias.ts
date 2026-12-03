/*
 * Agenda de trabalho fatiado no tempo: o redesenho pesado (troca de zoom, carga de dados) e o aquecimento dos caches
 * correm em fatias curtas, sem bloco síncrono longo na thread principal.
 *
 * - Fila de QUADRO (`agendar`): roda a cada `requestAnimationFrame`, até `fatiaMs` por quadro, uma tarefa por vez na
 *   ordem de chegada (a seguinte só começa quando a anterior termina: as tarefas podem compartilhar um buffer).
 * - Fila OCIOSA (`agendarOcioso`): roda em `requestIdleCallback` (sem ele, `setTimeout`) e só quando a fila de quadro
 *   está vazia; cada fatia respeita o tempo ocioso que o navegador oferece, limitado a `fatiaOciosaMs`.
 * - Cada tarefa tem uma chave: agendar de novo com a mesma chave CANCELA a anterior (zoom seguido não acumula
 *   redesenhos; só o último é concluído). `cancelar(chave)` tira a tarefa da fila.
 * - Uma tarefa que lança é descartada e registrada (`falhas`, `ultimoErro`): o ciclo não para (Regra #0).
 *
 * Sem `window` no topo do módulo (SSR): relógio e agendadores são resolvidos na hora do uso, e podem ser injetados
 * (testes).
 */

/** Trabalho retomável. `passo` trabalha até o instante `prazo` (no relógio da agenda) e devolve se terminou. */
export interface TarefaFatiada {
  passo(prazo: number): boolean;
  /** Chamado quando a tarefa é cancelada (substituída, removida ou descartada por falha) antes de terminar. */
  cancelar?(): void;
}

export interface RelogioAgenda {
  agora(): number;
  /** Agenda `cb` para o próximo quadro. */
  quadro(cb: () => void): void;
  /** Agenda `cb` para quando houver tempo ocioso; `cb` recebe quantos ms há disponíveis. */
  ocioso(cb: (disponivelMs: number) => void): void;
}

interface Entrada {
  chave: unknown;
  tarefa: TarefaFatiada;
}

function relogioPadrao(): RelogioAgenda {
  const agora = (): number => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  return {
    agora,
    quadro: (cb) => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => cb());
      else setTimeout(cb, 16);
    },
    ocioso: (cb) => {
      const ric = (globalThis as { requestIdleCallback?: (f: (d: { timeRemaining(): number }) => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (typeof ric === 'function') ric((d) => cb(d.timeRemaining()), { timeout: 500 });
      else setTimeout(() => cb(8), 50);
    }
  };
}

export class AgendaFatias {
  /** Orçamento de cada quadro para a fila de quadro (ms). Medido: ~12 ms deixam o quadro respirar sem alongar o redesenho. */
  public fatiaMs = 12;
  /** Teto de cada fatia ociosa (ms). */
  public fatiaOciosaMs = 8;
  public falhas = 0;
  public ultimoErro: unknown = null;
  private filaQuadro: Entrada[] = [];
  private filaOciosa: Entrada[] = [];
  private quadroPedido = false;
  private ociosoPedido = false;
  private relogio: RelogioAgenda | null;

  constructor(relogio?: RelogioAgenda) {
    this.relogio = relogio ?? null;
  }

  private get r(): RelogioAgenda {
    return (this.relogio ??= relogioPadrao());
  }

  /** O relógio dos prazos: quem trabalha dentro de um `passo` mede o tempo por aqui. */
  public agora(): number {
    return this.r.agora();
  }

  /** Troca o relógio e os agendadores (testes; `null` volta ao padrão do navegador). */
  public usarRelogio(relogio: RelogioAgenda | null): void {
    this.relogio = relogio;
    this.quadroPedido = false;
    this.ociosoPedido = false;
    this.pedirQuadro();
    this.pedirOcioso();
  }

  /** Tarefas da fila de quadro ainda não concluídas (redesenhos pendentes). */
  public get pendentes(): number {
    return this.filaQuadro.length;
  }

  public get pendentesOciosas(): number {
    return this.filaOciosa.length;
  }

  /** Há tarefa (de quadro ou ociosa) com esta chave? */
  public tem(chave: unknown): boolean {
    return this.filaQuadro.some((e) => e.chave === chave) || this.filaOciosa.some((e) => e.chave === chave);
  }

  /** Põe a tarefa na fila de quadro, cancelando a que tinha a mesma chave (em qualquer fila). */
  public agendar(chave: unknown, tarefa: TarefaFatiada): void {
    this.cancelar(chave);
    this.filaQuadro.push({ chave, tarefa });
    this.pedirQuadro();
  }

  /** Põe a tarefa na fila ociosa, cancelando a que tinha a mesma chave (em qualquer fila). */
  public agendarOcioso(chave: unknown, tarefa: TarefaFatiada): void {
    this.cancelar(chave);
    this.filaOciosa.push({ chave, tarefa });
    this.pedirOcioso();
  }

  /** Tira a tarefa da chave (das duas filas) e a avisa. */
  public cancelar(chave: unknown): void {
    for (const fila of [this.filaQuadro, this.filaOciosa]) {
      for (let i = fila.length - 1; i >= 0; i--) {
        if (fila[i].chave !== chave) continue;
        const [e] = fila.splice(i, 1);
        this.avisarCancelamento(e.tarefa);
      }
    }
  }

  /** Roda a tarefa da chave até o fim, agora (síncrono). Devolve se havia tarefa. */
  public concluirAgora(chave: unknown): boolean {
    for (const fila of [this.filaQuadro, this.filaOciosa]) {
      const i = fila.findIndex((e) => e.chave === chave);
      if (i < 0) continue;
      const [e] = fila.splice(i, 1);
      this.executar(e, Number.POSITIVE_INFINITY);
      return true;
    }
    return false;
  }

  /** Roda as duas filas até esvaziar, agora (testes e diagnóstico). */
  public esvaziar(): void {
    for (let guarda = 0; guarda < 10000 && (this.filaQuadro.length > 0 || this.filaOciosa.length > 0); guarda++) {
      const e = this.filaQuadro.shift() ?? this.filaOciosa.shift();
      if (e) this.executar(e, Number.POSITIVE_INFINITY);
    }
  }

  private avisarCancelamento(t: TarefaFatiada): void {
    try {
      t.cancelar?.();
    } catch {
      // Regra #0
    }
  }

  /** Executa um passo; devolve se a tarefa terminou (ou falhou). */
  private executar(e: Entrada, prazo: number): boolean {
    try {
      return e.tarefa.passo(prazo);
    } catch (erro) {
      this.falhas++;
      this.ultimoErro = erro;
      this.avisarCancelamento(e.tarefa);
      return true;
    }
  }

  private pedirQuadro(): void {
    if (this.quadroPedido || this.filaQuadro.length === 0) return;
    this.quadroPedido = true;
    this.r.quadro(() => {
      this.quadroPedido = false;
      this.rodarQuadro();
    });
  }

  private pedirOcioso(): void {
    if (this.ociosoPedido || this.filaOciosa.length === 0) return;
    this.ociosoPedido = true;
    this.r.ocioso((disponivel) => {
      this.ociosoPedido = false;
      this.rodarOcioso(disponivel);
    });
  }

  private rodarQuadro(): void {
    const r = this.r;
    const fatia = Number.isFinite(this.fatiaMs) && this.fatiaMs > 0 ? this.fatiaMs : 12;
    const prazo = r.agora() + fatia;
    // a primeira tarefa sempre dá um passo (progresso garantido mesmo num quadro já atrasado)
    let primeira = true;
    while (this.filaQuadro.length > 0 && (primeira || r.agora() < prazo)) {
      primeira = false;
      const e = this.filaQuadro[0];
      const terminou = this.executar(e, prazo);
      if (!terminou) break; // estourou o prazo: continua no próximo quadro
      // a tarefa pode ter sido substituída durante o passo (reentrância): só tira a que rodou
      if (this.filaQuadro[0] === e) this.filaQuadro.shift();
      else {
        const i = this.filaQuadro.indexOf(e);
        if (i >= 0) this.filaQuadro.splice(i, 1);
      }
    }
    this.pedirQuadro();
    if (this.filaQuadro.length === 0) this.pedirOcioso();
  }

  private rodarOcioso(disponivel: number): void {
    if (this.filaQuadro.length > 0) {
      this.pedirOcioso(); // o redesenho visível tem a vez; o ocioso volta depois
      return;
    }
    const r = this.r;
    const teto = Number.isFinite(this.fatiaOciosaMs) && this.fatiaOciosaMs > 0 ? this.fatiaOciosaMs : 8;
    const fatia = Math.max(1, Math.min(teto, Number.isFinite(disponivel) ? disponivel : teto));
    const prazo = r.agora() + fatia;
    let primeira = true;
    while (this.filaOciosa.length > 0 && this.filaQuadro.length === 0 && (primeira || r.agora() < prazo)) {
      primeira = false;
      const e = this.filaOciosa[0];
      const terminou = this.executar(e, prazo);
      if (!terminou) break;
      const i = this.filaOciosa.indexOf(e);
      if (i >= 0) this.filaOciosa.splice(i, 1);
    }
    this.pedirOcioso();
  }
}

/** A agenda compartilhada pelos canvases de formas (um redesenho por vez em todo o documento). */
export const agendaFormas = new AgendaFatias();
