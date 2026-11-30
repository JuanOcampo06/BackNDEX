import type { Request } from 'express';

// Peticion HTTP a la que el guard le agrega el id del ciudadano o del usuario del dashboard que saco del token
// en la app tambien guarda el token y cuando vence para poder cerrar esa sesion
export type SolicitudAutenticada = Request & { usuarioId: number; sesion?: SesionDelToken };

export interface SesionDelToken {
  token: string;
  venceEn: Date;
}
