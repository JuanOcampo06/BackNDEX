import { Ciudadano } from './ciudadano';

// Lo que el ciudadano ve en la tarjeta de su perfil
export interface Perfil extends Ciudadano {
  correoVerificado: boolean;
  // Reportes que ha hecho desde la app (todos, sin importar en que estado esten)
  cantidadReportes: number;
  // Cuando creo su cuenta, en ISO
  creadoEn: string;
}
