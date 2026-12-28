/* DXF (L2, puro): importação e exportação de feições. Sem DOM nem Leaflet. DWG não é suportado. */
export type * from './tipos';
export { importarDxf, importarDxfAsync, decodificarDxf } from './importar';
export { exportarDxf } from './exportar';
export { aciParaHex, hexParaAci } from './cores_aci';
