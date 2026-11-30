import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, UseFilters, UseGuards, ValidationPipe } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard, UsuarioActual } from '../../../platform/auth';
import { ActualizarPerfilUseCase, EliminarCuentaUseCase, ObtenerPerfilUseCase, Perfil } from '../../modules/auth';
import { DomainErrorFilter } from '../domain-error.filter';
import { ActualizarPerfilRequest, PerfilResponse } from '../dto/perfil.dto';

// Cuenta del ciudadano: ver y cambiar su perfil y eliminar su cuenta
// cuelga de /api/mobile/v1/me, pide token y cada ciudadano solo ve y cambia la suya
@ApiTags('App movil - Mi cuenta')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token, no es valido, la sesion se cerro o la cuenta ya no existe' })
@Controller('me')
@UseGuards(JwtAuthGuard)
@UseFilters(DomainErrorFilter)
export class MeController {
  constructor(
    private readonly obtenerPerfil: ObtenerPerfilUseCase,
    private readonly actualizarPerfil: ActualizarPerfilUseCase,
    private readonly eliminarCuenta: EliminarCuentaUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Perfil del ciudadano con el numero real de reportes que ha hecho' })
  @ApiOkResponse({ type: PerfilResponse })
  obtener(@UsuarioActual() usuarioId: number): Promise<Perfil> {
    return this.obtenerPerfil.execute(usuarioId);
  }

  @Patch()
  @ApiOperation({ summary: 'Cambiar el nombre en la cuenta; responde el perfil como quedo' })
  @ApiOkResponse({ type: PerfilResponse })
  @ApiBadRequestResponse({ description: 'Nombre vacio o de mas de 120 caracteres (CIUDADANO_INVALIDO) o un campo que no se puede cambiar' })
  actualizar(
    @UsuarioActual() usuarioId: number,
    @Body(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true })) cambios: ActualizarPerfilRequest,
  ): Promise<Perfil> {
    return this.actualizarPerfil.execute(usuarioId, cambios);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Eliminar la cuenta y los datos personales del ciudadano (no se puede deshacer)',
    description:
      'Borra la cuenta, los viajes con su recorrido GPS, preferencias, contactos de emergencia, respuestas a "¿sigue ahi?", codigos, constancias y sesiones. ' +
      'Los reportes y activaciones del boton de panico se quedan sin autor para que el tablero de la entidad no pierda las cifras. ' +
      'Todos los tokens del ciudadano dejan de servir de inmediato',
  })
  @ApiNoContentResponse({ description: 'Cuenta eliminada' })
  eliminar(@UsuarioActual() usuarioId: number): Promise<void> {
    return this.eliminarCuenta.execute(usuarioId);
  }
}
