/* ====================================================
   UI Components Kit - Entrypoint: Editor visual de blocos paramétricos (sem Leaflet)
   ====================================================
   `<ui-editor-bloco>` edita o mesmo JSON de definição do motor (`./blocos`): estrutura, formulário por tipo, prévia em SVG,
   valores de teste, desfazer/refazer e o JSON bruto. Veja docs/blocos-compostos.md. */

import './tokens/index.css';
export * from './components/ui-editor-bloco';

import type { UIEditorBloco } from './components/ui-editor-bloco';

declare global {
  interface HTMLElementTagNameMap {
    'ui-editor-bloco': UIEditorBloco;
  }
}
