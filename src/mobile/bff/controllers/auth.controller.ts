import { Body, Controller, HttpCode, HttpStatus, Post, UseFilters, UseGuards, ValidationPipe } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard, LimiteLogin, LimiteRegistro, SesionActual, UsuarioActual } from '../../../platform/auth';
import type { SesionDelToken } from '../../../platform/auth';
import {
  CerrarSesionUseCase,
  ConfirmarRestablecimientoUseCase,
  IniciarSesionUseCase,
  RegistrarCiudadanoUseCase,
  Sesion,
  SolicitarRestablecimientoUseCase,
  SolicitarVerificacionUseCase,
  VerificarCorreoUseCase,
} from '../../modules/auth';
import { DomainErrorFilter } from '../domain-error.filter';
import { IniciarSesionRequest } from '../dto/iniciar-sesion.request';
import { RegistroRequest } from '../dto/registro.request';
import { ConfirmarRestablecimientoMovilRequest, SolicitarRestablecimientoMovilRequest } from '../dto/restablecer-contrasena.request';
import { SesionResponse } from '../dto/sesion.response';
import { ReenviarCodigoRequest, VerificarCorreoRequest } from '../dto/verificar-correo.request';

// Convierte el cuerpo a su tipo y rechaza los campos que no existen
const validar = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });

const MENSAJE_SOLICITUD = 'Si el correo esta registrado se envio un codigo para restablecer la contrasena';
const MENSAJE_REENVIO = 'Si el correo esta registrado y sin verificar se envio un codigo de verificacion';
const MENSAJE_RESTABLECIDA = 'La contrasena se cambio y ya puedes iniciar sesion con ella';

// Registro, verificacion del correo, inicio y cierre de sesion y recuperacion de la contrasena de los ciudadanos de la app movil
// cuelgan de /api/mobile/v1/auth y responden en camelCase con un JWT
@ApiTags('App movil - Autenticacion')
@Controller('auth')
@UseFilters(DomainErrorFilter)
export class AuthController {
  constructor(
    private readonly registrarCiudadano: RegistrarCiudadanoUseCase,
    private readonly iniciarSesion: IniciarSesionUseCase,
    private readonly solicitarRestablecimiento: SolicitarRestablecimientoUseCase,
    private readonly confirmarRestablecimiento: ConfirmarRestablecimientoUseCase,
    private readonly solicitarVerificacion: SolicitarVerificacionUseCase,
    private readonly verificarCorreo: VerificarCorreoUseCase,
    private readonly cerrarSesion: CerrarSesionUseCase,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Registrar un ciudadano y dejarlo con la sesion abierta' })
  @ApiCreatedResponse({ type: SesionResponse })
  @ApiBadRequestResponse({ description: 'Datos invalidos' })
  @ApiConflictResponse({ description: 'Ya existe un ciudadano con ese correo' })
  @ApiTooManyRequestsResponse({ description: 'Mas de 3 registros en una hora desde la misma IP (DEMASIADOS_INTENTOS)' })
  @LimiteRegistro()
  registrar(@Body(validar) cuerpo: RegistroRequest): Promise<Sesion> {
    return this.registrarCiudadano.execute(cuerpo);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Iniciar sesion con correo y contrasena' })
  @ApiOkResponse({ type: SesionResponse })
  @ApiBadRequestResponse({ description: 'Correo con formato invalido o contrasena vacia' })
  @ApiUnauthorizedResponse({ description: 'Correo o contrasena incorrectos' })
  @ApiTooManyRequestsResponse({ description: 'Mas de 5 intentos en un minuto desde la misma IP (DEMASIADOS_INTENTOS)' })
  @LimiteLogin()
  login(@Body(validar) cuerpo: IniciarSesionRequest): Promise<Sesion> {
    return this.iniciarSesion.execute(cuerpo);
  }

  // Mismo limite que el login porque este endpoint envia o revisa un codigo y sin limite se podria adivinar o llenar el correo de mensajes
  @ApiTooManyRequestsResponse({ description: 'Mas de 5 intentos en un minuto desde la misma IP (DEMASIADOS_INTENTOS)' })
  @LimiteLogin()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verificar el correo con el codigo que llego al registrarse y recibir la sesion' })
  @ApiOkResponse({ type: SesionResponse })
  @ApiBadRequestResponse({ description: 'Codigo invalido, usado, vencido o con demasiados intentos (VERIFICACION_INVALIDA)' })
  verificarCorreoDelCiudadano(@Body(validar) cuerpo: VerificarCorreoRequest): Promise<Sesion> {
    return this.verificarCorreo.execute({ ...cuerpo, ahora: new Date() });
  }

  // Mismo limite que el login porque este endpoint envia o revisa un codigo y sin limite se podria adivinar o llenar el correo de mensajes
  @ApiTooManyRequestsResponse({ description: 'Mas de 5 intentos en un minuto desde la misma IP (DEMASIADOS_INTENTOS)' })
  @LimiteLogin()
  @Post('resend-code')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Reenviar el codigo para verificar el correo (llega al correo y dura 15 minutos; no se envia otro antes de un minuto)' })
  @ApiAcceptedResponse({ description: 'Siempre responde igual exista o no el correo' })
  @ApiBadRequestResponse({ description: 'Correo con formato invalido' })
  async reenviarCodigo(@Body(validar) cuerpo: ReenviarCodigoRequest): Promise<{ mensaje: string }> {
    await this.solicitarVerificacion.execute({ correo: cuerpo.correo, ahora: new Date() });
    return { mensaje: MENSAJE_REENVIO };
  }

  // Mismo limite que el login porque este endpoint envia o revisa un codigo y sin limite se podria adivinar o llenar el correo de mensajes
  @ApiTooManyRequestsResponse({ description: 'Mas de 5 intentos en un minuto desde la misma IP (DEMASIADOS_INTENTOS)' })
  @LimiteLogin()
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Pedir el codigo para restablecer la contrasena (llega al correo y dura 15 minutos)' })
  @ApiAcceptedResponse({ description: 'Siempre responde igual exista o no el correo' })
  @ApiBadRequestResponse({ description: 'Correo con formato invalido' })
  async olvideContrasena(@Body(validar) cuerpo: SolicitarRestablecimientoMovilRequest): Promise<{ mensaje: string }> {
    await this.solicitarRestablecimiento.execute({ correo: cuerpo.correo, ahora: new Date() });
    return { mensaje: MENSAJE_SOLICITUD };
  }

  // Mismo limite que el login porque este endpoint envia o revisa un codigo y sin limite se podria adivinar o llenar el correo de mensajes
  @ApiTooManyRequestsResponse({ description: 'Mas de 5 intentos en un minuto desde la misma IP (DEMASIADOS_INTENTOS)' })
  @LimiteLogin()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cambiar la contrasena con el codigo que llego al correo y el codigo ya no vuelve a servir' })
  @ApiOkResponse({ description: 'Contrasena cambiada y ya se puede iniciar sesion con ella' })
  @ApiBadRequestResponse({
    description: 'Codigo invalido, usado, vencido o con demasiados intentos (RESTABLECIMIENTO_INVALIDO) o contrasena que no cumple las reglas (CIUDADANO_INVALIDO)',
  })
  async restablecerContrasena(@Body(validar) cuerpo: ConfirmarRestablecimientoMovilRequest): Promise<{ mensaje: string }> {
    await this.confirmarRestablecimiento.execute({ ...cuerpo, ahora: new Date() });
    return { mensaje: MENSAJE_RESTABLECIDA };
  }

  // Al cerrar sesion la app tambien borra el token del celular; este endpoint hace que ese token ya no sirva aunque alguien lo haya copiado
  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cerrar la sesion en el servidor: el token deja de servir; las sesiones de otros celulares siguen abiertas' })
  @ApiNoContentResponse({ description: 'Sesion cerrada' })
  @ApiUnauthorizedResponse({ description: 'Falta el token, no es valido o la sesion ya estaba cerrada' })
  logout(@UsuarioActual() usuarioId: number, @SesionActual() sesion: SesionDelToken): Promise<void> {
    return this.cerrarSesion.execute(usuarioId, sesion);
  }
}
