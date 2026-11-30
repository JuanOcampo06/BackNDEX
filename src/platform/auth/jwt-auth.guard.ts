import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { CONSULTA_SESION_MOVIL } from './consulta-sesion-movil';
import type { ConsultaSesionMovil } from './consulta-sesion-movil';
import { AUDIENCIA_DASHBOARD, tokenDeLaPeticion } from './jwt';
import { SolicitudAutenticada } from './solicitud-autenticada';

const MS_POR_SEGUNDO = 1000;

// Deja pasar solo las peticiones con el encabezado Authorization: Bearer <token> valido
// ademas revisa en la base que esa sesion no se haya cerrado y que el ciudadano no haya eliminado su cuenta
// guarda el id del ciudadano en la peticion para que el controlador lo lea con @UsuarioActual()
// un token del dashboard no sirve aqui porque su id no es el de un ciudadano
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(CONSULTA_SESION_MOVIL) private readonly sesiones: ConsultaSesionMovil) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const peticion = contexto.switchToHttp().getRequest<SolicitudAutenticada>();
    const payload = tokenDeLaPeticion(peticion.headers.authorization);
    const token = (peticion.headers.authorization ?? '').split(' ')[1] ?? '';
    if (payload === null || payload.aud === AUDIENCIA_DASHBOARD || !(await this.sesiones.sigueActiva(payload.sub, token))) {
      // Mismo formato de error que el resto de la api
      throw new UnauthorizedException({ codigo: 'TOKEN_INVALIDO', mensaje: 'Falta el token o no es valido' });
    }
    peticion.usuarioId = payload.sub;
    peticion.sesion = { token, venceEn: new Date(payload.exp * MS_POR_SEGUNDO) };
    return true;
  }
}
