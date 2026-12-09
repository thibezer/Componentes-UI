/*
 * Registro de definições (L2, puro): a "tabela de blocos" do desenho. O app registra as definições ao iniciar (lidas do
 * banco, de um arquivo...); o kit só guarda as que passaram por `validarDefinicao`.
 */
import { validarDefinicao } from './esquema';
import type { DefinicaoBloco } from './tipos';

export interface ResultadoRegistro {
  ok: boolean;
  definicao?: DefinicaoBloco;
  erros: string[];
  /** Já havia uma definição com esse nome e ela foi trocada. */
  substituiu?: boolean;
}

export class RegistroBlocos {
  private readonly defs = new Map<string, DefinicaoBloco>();

  /** Valida e registra. Uma versão mais antiga que a registrada é recusada; igual ou mais nova substitui. */
  public registrar(bruta: unknown): ResultadoRegistro {
    const v = validarDefinicao(bruta);
    if (!v.ok || !v.definicao) return { ok: false, erros: v.erros };
    const d = v.definicao;
    const atual = this.defs.get(d.nome);
    if (atual && d.versao < atual.versao) {
      return { ok: false, erros: [`"${d.nome}": a versão ${d.versao} é mais antiga que a registrada (${atual.versao})`] };
    }
    this.defs.set(d.nome, d);
    return { ok: true, definicao: d, erros: [], substituiu: !!atual };
  }

  public obter(nome: string): DefinicaoBloco | undefined {
    return typeof nome === 'string' ? this.defs.get(nome) : undefined;
  }

  public tem(nome: string): boolean {
    return typeof nome === 'string' && this.defs.has(nome);
  }

  public listar(): DefinicaoBloco[] {
    return [...this.defs.values()];
  }

  public remover(nome: string): boolean {
    return typeof nome === 'string' && this.defs.delete(nome);
  }

  public get tamanho(): number {
    return this.defs.size;
  }

  public limpar(): void {
    this.defs.clear();
  }
}
