// El guard de la app pregunta por aqui si la sesion del token sigue abierta
// platform no conoce las tablas de la app asi que el BFF movil conecta esta consulta con su modulo auth
export const CONSULTA_SESION_MOVIL = Symbol('CONSULTA_SESION_MOVIL');

export interface ConsultaSesionMovil {
  // false si el ciudadano cerro esa sesion o si ya elimino su cuenta
  sigueActiva(usuarioId: number, token: string): Promise<boolean>;
}
