import {control} from '../../contexto.js';
export const vehicle=control.unidad, STOP=9;
export const voiceUrl=control.apiBase+'/voice/interpret?id_vehiculo='+encodeURIComponent(vehicle);
const response = await fetch(new URL('../catalogo.json', import.meta.url));
if (!response.ok) throw Error('No se pudo cargar el catálogo de laboratorio.');
export const rows = await response.json();
export const labels = new Map(rows.map(row => [row.codigo,row.nombre]));
