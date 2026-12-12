import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './ui-toast';
import { UIToast } from './ui-toast';

describe('Regressão & Robustez: <ui-toast>', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('deve executar ação mesmo quando configurarAcao for chamado após o toast estar conectado no DOM', () => {
    const toast = document.createElement('ui-toast') as UIToast;
    toast.setAttribute('mensagem', 'Arquivo salvo');
    toast.setAttribute('duracao', '0');
    document.body.appendChild(toast);

    const onClick = vi.fn();
    let eventoDisparado = false;
    toast.addEventListener('ui-toast-acao', () => {
      eventoDisparado = true;
    });

    toast.configurarAcao({ rotulo: 'Abrir', onClick, tipo: 'primario' });

    const btnAcao = toast.shadowRoot?.querySelector('.ui-alerta__botao-acao') as HTMLButtonElement;
    btnAcao.click();

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(eventoDisparado).toBe(true);
  });

  it('não deve travar aberto se pausar no último milissegundo e depois retomar', () => {
    const toast = UIToast.notificar({
      tipo: 'info',
      mensagem: 'Quase expirando',
      duracao: 1000
    });

    // Avança exatamente até o tempo limite antes de disparar o mouseenter
    vi.advanceTimersByTime(1000);
    toast.dispatchEvent(new MouseEvent('mouseenter'));
    toast.dispatchEvent(new MouseEvent('mouseleave'));

    expect(document.body.contains(toast)).toBe(false);
  });

  it('deve disparar ui-fechar apenas uma vez mesmo se fechar() for chamado múltiplas vezes', () => {
    const onFechar = vi.fn();
    const toast = UIToast.notificar({
      tipo: 'sucesso',
      mensagem: 'Fechamento único',
      duracao: 0
    });
    toast.addEventListener('ui-fechar', onFechar);

    toast.fechar();
    toast.fechar();

    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it('deve ser idempotente ao desconectar e reconectar no DOM (sem duplicar listeners)', () => {
    const toast = document.createElement('ui-toast') as UIToast;
    toast.setAttribute('mensagem', 'Reconexão');
    toast.setAttribute('duracao', '3000');
    toast.setAttribute('fechavel', '');

    document.body.appendChild(toast);
    toast.dispatchEvent(new MouseEvent('mouseenter')); // pausa
    toast.remove(); // desconecta

    const onFechar = vi.fn();
    toast.addEventListener('ui-fechar', onFechar);

    document.body.appendChild(toast); // reconecta
    // Deve aceitar nova pausa após reconexão (isPausado resetado) e fechar normalmente no timer
    vi.advanceTimersByTime(3000);
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it('deve lidar graciosamente com entradas hostis em notificar e configurarAcao', () => {
    expect(() => UIToast.notificar(null as any)).not.toThrow();
    expect(UIToast.notificar(null as any)).toBeNull();

    const toast = UIToast.notificar({
      mensagem: 'Posição inválida',
      posicao: 'canto-qualquer' as any,
      duracao: NaN
    });

    // Posição inválida deve cair no container padrão bottom-right
    expect(document.getElementById('ui-toast-container-bottom-right')).not.toBeNull();
    expect(document.getElementById('ui-toast-container-canto-qualquer')).toBeNull();

    // configurarAcao com valor nulo não deve quebrar e deve ocultar ações
    expect(() => toast.configurarAcao(null as any)).not.toThrow();
    const acoes = toast.shadowRoot?.querySelector('.ui-alerta__acoes') as HTMLElement;
    expect(acoes.style.display).toBe('none');
  });

  it('deve fechar com a tecla Escape apenas quando fechavel estiver ativo', () => {
    const toastFechavel = UIToast.notificar({
      mensagem: 'Pode fechar com Esc',
      duracao: 0,
      fechavel: true
    });
    const closeBtn = toastFechavel.shadowRoot?.querySelector('.ui-alerta__close') as HTMLButtonElement;
    expect(closeBtn.getAttribute('aria-label')).toBe('Fechar notificação');

    toastFechavel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.body.contains(toastFechavel)).toBe(false);

    const toastFixo = UIToast.notificar({
      mensagem: 'Não fecha com Esc',
      duracao: 0,
      fechavel: false
    });
    toastFixo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.body.contains(toastFixo)).toBe(true);
  });
});
