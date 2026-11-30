import type { TabelaColuna, TabelaEntradaDeclarativa } from './tipos';

/**
 * Faz o parse de uma string JSON sem lançar exceções (degradação graciosa para entradas hostis).
 */
export function parseJsonSeguro<T>(bruto: string | null): T | null {
  if (!bruto) return null;
  const limpo = bruto.trim();
  if (!limpo) return null;
  try {
    return JSON.parse(limpo) as T;
  } catch {
    return null;
  }
}

function extrairArray<T>(valor: unknown): T[] | undefined {
  return Array.isArray(valor) ? (valor as T[]) : undefined;
}

/**
 * Lê configurações declarativas de `<script type="application/json">` filhos e dos atributos
 * JSON (`colunas`, `dados`, `rodape`) no elemento hospedeiro.
 * Atributos explícitos têm prioridade sobre os `<script>` filhos.
 */
export function lerEntradaDeclarativa(host: HTMLElement): TabelaEntradaDeclarativa {
  const resultado: TabelaEntradaDeclarativa = {};

  if (typeof host.querySelectorAll === 'function') {
    const scripts = host.querySelectorAll('script[type="application/json"]');
    scripts.forEach((script) => {
      // Apenas filhos diretos (ou dentro do host) sem interferir em tabelas aninhadas
      if (script.parentElement !== host) return;
      const parsed = parseJsonSeguro<unknown>(script.textContent);
      if (parsed === null) return;

      const alvo = script.getAttribute('data-tabela');
      if (alvo === 'colunas') {
        const arr = extrairArray<TabelaColuna>(parsed);
        if (arr) resultado.colunas = arr;
        return;
      }
      if (alvo === 'dados') {
        const arr = extrairArray<Record<string, any>>(parsed);
        if (arr) resultado.dados = arr;
        return;
      }
      if (alvo === 'rodape') {
        const arr = extrairArray<Record<string, any>>(parsed);
        if (arr) resultado.rodape = arr;
        return;
      }

      if (typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const cols = extrairArray<TabelaColuna>(obj.colunas);
        const dados = extrairArray<Record<string, any>>(obj.dados);
        const rodape = extrairArray<Record<string, any>>(obj.rodape);
        if (cols) resultado.colunas = cols;
        if (dados) resultado.dados = dados;
        if (rodape) resultado.rodape = rodape;
      }
    });
  }

  const colunasAttr = parseJsonSeguro<unknown>(host.getAttribute('colunas'));
  if (Array.isArray(colunasAttr)) resultado.colunas = colunasAttr as TabelaColuna[];

  const dadosAttr = parseJsonSeguro<unknown>(host.getAttribute('dados'));
  if (Array.isArray(dadosAttr)) resultado.dados = dadosAttr as Record<string, any>[];

  const rodapeAttr = parseJsonSeguro<unknown>(host.getAttribute('rodape'));
  if (Array.isArray(rodapeAttr)) resultado.rodape = rodapeAttr as Record<string, any>[];

  return resultado;
}
