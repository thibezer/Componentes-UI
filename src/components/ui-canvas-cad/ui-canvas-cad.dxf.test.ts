import { describe, it, expect } from 'vitest';
import { UICanvasCAD } from './ui-canvas-cad';

const SIS = { tipo: 'geografico' } as const;
const DXF = ['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '8', 'vertices', '10', '-51.9', '20', '-23.4', '11', '-51.8', '21', '-23.3', '0', 'ENDSEC', '0', 'EOF'].join('\n');

describe('<ui-canvas-cad> DXF', () => {
  it('importa em camada própria, acumula sem sobrescrever e exporta com o nome original', async () => {
    const el = new UICanvasCAD();
    document.body.appendChild(el);
    await new Promise((r) => setTimeout(r, 30));
    const a = el.importarDxf(DXF, { sistema: SIS });
    el.importarDxf(DXF, { sistema: SIS });
    expect(a.camadasCanvas).toEqual(['dxf:vertices']);
    expect(a.total).toBe(1);
    expect(el.obterFeicoes('dxf:vertices')).toHaveLength(2);
    const e = el.exportarDxf({ sistema: SIS });
    expect(e.exportadas).toBe(2);
    expect(e.texto).toContain('vertices');
    expect(e.texto).not.toContain('dxf_');
    expect(el.exportarDxf({ camadas: ['outra'], sistema: SIS }).exportadas).toBe(0);
    el.remove();
  });

  it('não lança sem mapa inicializado nem com entrada ruim', () => {
    const el = new UICanvasCAD();
    expect(() => el.importarDxf(null as never, { sistema: SIS })).not.toThrow();
    expect(() => el.importarDxf(DXF, { sistema: SIS })).not.toThrow();
    expect(() => el.exportarDxf()).not.toThrow();
  });
});
