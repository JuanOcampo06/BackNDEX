export const SESIONES_REPOSITORY = Symbol('SESIONES_REPOSITORY');

// Puerto para saber que sesiones de la app se cerraron sin saber en que base de datos quedan
// en la base solo queda el hash del token
export interface SesionesRepositoryPort {
  // false si el ciudadano ya no existe o si cerro la sesion de ese token
  sigueActiva(usuarioId: number, token: string): Promise<boolean>;
  // El token deja de servir; tambien borra las sesiones cerradas cuyo token ya vencio
  cerrar(usuarioId: number, token: string, venceEn: Date, ahora: Date): Promise<void>;
}
