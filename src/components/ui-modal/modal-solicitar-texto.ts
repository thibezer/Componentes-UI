/**
 * Pedido de texto em modal acessível, no lugar de `window.prompt()`: foco no campo com o texto selecionado,
 * Enter confirma, Esc/fundo/✕ cancelam, validação ao digitar com erro anunciado (`role="alert"`).
 *
 * ```ts
 * const nome = await solicitarTexto({ titulo: 'Renomear prancha', valorInicial: prancha.nome,
 *                                     rotuloConfirmar: 'Renomear prancha',
 *                                     validar: (t) => t.length > 40 ? 'Use até 40 caracteres.' : null });
 * if (nome !== null) renomear(nome);
 * ```
 */
import './ui-modal';
import '../ui-botao';
import '../ui-campo-texto';
import type { UIModal } from './ui-modal';
import { gerarIdUnico } from '../../core/acessibilidade';

export interface OpcoesSolicitarTexto {
  titulo: string;
  /** Texto de apoio acima do campo (opcional) */
  mensagem?: string;
  /** Rótulo visível do campo (padrão: o próprio título) */
  rotuloCampo?: string;
  valorInicial?: string;
  placeholder?: string;
  /** Verbo da ação ("Renomear prancha"); evite "OK" */
  rotuloConfirmar: string;
  rotuloCancelar?: string;
  /** Devolve a mensagem de erro, ou null/'' se válido. Roda ao digitar e ao confirmar. */
  validar?: (texto: string) => string | null;
  /** Aceita texto vazio (padrão false) */
  permitirVazio?: boolean;
  /** Limite de caracteres do campo */
  maxLength?: number;
}

type CampoTexto = HTMLElement & { value: string };

/** Abre o modal e resolve o texto (com trim) ao confirmar; qualquer outra saída resolve `null`. Nunca rejeita. */
export function solicitarTexto(opcoes: OpcoesSolicitarTexto): Promise<string | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);

  return new Promise<string | null>((resolver) => {
    try {
      const modal = document.createElement('ui-modal') as UIModal;
      modal.setAttribute('titulo', opcoes.titulo);

      if (opcoes.mensagem) {
        const apoio = document.createElement('p');
        apoio.style.margin = '0 0 8px';
        apoio.textContent = opcoes.mensagem;
        modal.appendChild(apoio);
      }

      const idErro = gerarIdUnico('ui-solicitar-texto-erro');
      const campo = document.createElement('ui-campo-texto') as CampoTexto;
      campo.setAttribute('label', opcoes.rotuloCampo || opcoes.titulo);
      campo.setAttribute('autofocus', '');
      if (opcoes.placeholder) campo.setAttribute('placeholder', opcoes.placeholder);
      if (typeof opcoes.maxLength === 'number' && opcoes.maxLength >= 0) {
        campo.setAttribute('maxlength', String(Math.floor(opcoes.maxLength)));
      }
      campo.setAttribute('value', opcoes.valorInicial ?? '');
      campo.dataset.solicitarTexto = 'campo';
      modal.appendChild(campo);

      // Mensagem de erro sempre no DOM (região viva), vazia enquanto o texto é válido
      const erroEl = document.createElement('p');
      erroEl.id = idErro;
      erroEl.setAttribute('role', 'alert');
      erroEl.dataset.solicitarTexto = 'erro';
      erroEl.style.cssText = 'margin: 4px 0 0; font-size: 12px; color: var(--ui-cor-erro, #ff6b6b);';
      erroEl.hidden = true;
      modal.appendChild(erroEl);

      const criarBotao = (papel: 'cancelar' | 'confirmar', rotulo: string, variante: string) => {
        const botao = document.createElement('ui-botao');
        botao.setAttribute('slot', 'rodape');
        botao.setAttribute('variante', variante);
        botao.dataset.confirmar = papel;
        botao.textContent = rotulo;
        return botao;
      };
      const cancelar = criarBotao('cancelar', opcoes.rotuloCancelar || 'Cancelar', 'secundario');
      const confirmar = criarBotao('confirmar', opcoes.rotuloConfirmar, 'primario');
      modal.append(cancelar, confirmar);

      const avaliar = (): { texto: string; erro: string; valido: boolean } => {
        const texto = String(campo.value ?? '').trim();
        if (texto === '' && !opcoes.permitirVazio) return { texto, erro: '', valido: false };
        let erro = '';
        try {
          erro = opcoes.validar?.(texto) || '';
        } catch {
          erro = 'Texto inválido.';
        }
        return { texto, erro, valido: !erro };
      };

      const atualizar = () => {
        const { erro, valido } = avaliar();
        confirmar.toggleAttribute('disabled', !valido);
        erroEl.textContent = erro;
        erroEl.hidden = !erro;
        if (erro) {
          campo.setAttribute('erro', '');
          campo.setAttribute('aria-describedby', idErro);
        } else {
          campo.removeAttribute('erro');
          campo.removeAttribute('aria-describedby');
        }
      };

      let resolvido = false;
      const concluir = (resposta: string | null) => {
        if (resolvido) return;
        resolvido = true;
        resolver(resposta);
        modal.aberto = false;
        setTimeout(() => modal.remove(), 0);
      };

      const tentarConfirmar = () => {
        const { texto, valido } = avaliar();
        atualizar();
        if (valido) concluir(texto);
      };

      confirmar.addEventListener('click', tentarConfirmar);
      cancelar.addEventListener('click', () => concluir(null));
      modal.addEventListener('ui-fechar', () => concluir(null));
      campo.addEventListener('input', atualizar);
      campo.addEventListener('keydown', (e) => {
        if ((e as KeyboardEvent).key === 'Enter' && !(e as KeyboardEvent).isComposing) {
          e.preventDefault();
          tentarConfirmar();
        }
      });

      atualizar();
      document.body.appendChild(modal);
      modal.abrir();

      // Foco no campo com o texto inicial selecionado
      campo.focus();
      campo.shadowRoot?.querySelector<HTMLInputElement>('input')?.select();
    } catch {
      resolver(null);
    }
  });
}
