/* ====================================================
   UI Components Kit - Entrypoint Granular: Modal & Diálogo
   ==================================================== */

import './tokens/index.css';
export * from './components/ui-modal';
export * from './components/ui-paineis';

import type { UIModal, UIDialog } from './components/ui-modal';
import type { UIPaineis } from './components/ui-paineis';

declare global {
  interface HTMLElementTagNameMap {
    'ui-modal': UIModal;
    'ui-dialog': UIDialog;
    'ui-paineis': UIPaineis;
  }
}
