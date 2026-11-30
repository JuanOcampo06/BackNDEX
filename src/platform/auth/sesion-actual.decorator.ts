import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { SesionDelToken, SolicitudAutenticada } from './solicitud-autenticada';

// Entrega al controlador el token de la peticion y cuando vence, para cerrar esa sesion
// solo se usa en rutas con JwtAuthGuard, que es el que lo guarda
export const SesionActual = createParamDecorator((_dato: unknown, contexto: ExecutionContext): SesionDelToken => {
  const sesion = contexto.switchToHttp().getRequest<SolicitudAutenticada>().sesion;
  if (sesion === undefined) {
    throw new Error('@SesionActual() necesita JwtAuthGuard en la ruta');
  }
  return sesion;
});
