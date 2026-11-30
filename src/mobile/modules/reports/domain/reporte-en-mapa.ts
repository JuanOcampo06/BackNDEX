import { DomainError } from '../../../../shared/domain-error';
import { Reporte } from './reporte';

// Lo que contesta un ciudadano que pasa por un reporte de otra persona: "¿sigue ahi?"
export const RESPUESTAS_REPORTE = ['sigue_ahi', 'ya_no_esta'] as const;
export type RespuestaReporte = (typeof RESPUESTAS_REPORTE)[number];

// En el mapa salen los reportes de la ultima semana: uno mas viejo ya no dice mucho de como esta la via
export const DIAS_EN_EL_MAPA = 7;

// Un reporte deja de salir cuando al menos 3 personas dicen que ya no esta y son mas que las que dicen que sigue
export const MINIMO_YA_NO_ESTA = 3;

const LATITUD_MAXIMA = 90;
const LONGITUD_MAXIMA = 180;

// Rectangulo de la parte del mapa que el ciudadano tiene en pantalla
export interface AreaReportes {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

// Conteo de respuestas de un reporte; quien lo creo ya cuenta como un "sigue ahi"
export interface VotosReporte {
  votosSigueAhi: number;
  votosYaNoEsta: number;
}

// Reporte tal como lo ve un ciudadano en el mapa
export interface ReporteEnMapa extends Omit<Reporte, 'usuarioId' | 'tipoVehiculo' | 'estado'>, VotosReporte {
  // true si lo hizo el ciudadano del token: a el no se le pregunta "¿sigue ahi?"
  esMio: boolean;
  // Lo que ya contesto el ciudadano del token, o null si no ha contestado
  miRespuesta: RespuestaReporte | null;
}

// Sale en el mapa mientras la comunidad no diga que ya no esta
export function sigueEnElMapa(votos: VotosReporte): boolean {
  return !(votos.votosYaNoEsta >= MINIMO_YA_NO_ESTA && votos.votosYaNoEsta > votos.votosSigueAhi);
}

// Las esquinas deben existir en el planeta y el minimo no puede pasar al maximo
export function validarArea(area: AreaReportes): AreaReportes {
  validarRango('latitud', area.minLat, area.maxLat, LATITUD_MAXIMA);
  validarRango('longitud', area.minLon, area.maxLon, LONGITUD_MAXIMA);
  return area;
}

function validarRango(eje: string, minimo: number, maximo: number, limite: number): void {
  const fueraDelPlaneta = [minimo, maximo].some((valor) => !Number.isFinite(valor) || Math.abs(valor) > limite);
  if (fueraDelPlaneta) {
    throw new DomainError('AREA_INVALIDA', `La ${eje} debe estar entre -${limite} y ${limite}`);
  }
  if (minimo > maximo) {
    throw new DomainError('AREA_INVALIDA', `La ${eje} minima no puede ser mayor que la maxima`);
  }
}
