import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseFilters,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard, UsuarioActual } from '../../../platform/auth';
import {
  CrearReporteUseCase,
  ListarReportesEnMapaUseCase,
  ListarReportesUseCase,
  ObtenerReporteUseCase,
  Reporte,
  ReporteEnMapa,
  ReporteRespondido,
  ResponderReporteUseCase,
} from '../../modules/reports';
import { DomainErrorFilter } from '../domain-error.filter';
import { CrearReporteRequest } from '../dto/crear-reporte.request';
import { ListarReportesQuery } from '../dto/listar-reportes.query';
import { ReporteResponse } from '../dto/reporte.response';
import { ReporteRespondidoResponse, ReportesEnMapaQuery, ReportesEnMapaResponse, ResponderReporteRequest } from '../dto/reportes-en-mapa.dto';

// Convierte los parametros de la url a su tipo y rechaza los que no existen
const validar = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });

// Reportes ciudadanos de la app movil
// todos cuelgan de /api/mobile/v1/reports, responden en camelCase y piden token
// el ciudadano sale del token: en GET /reports y GET /reports/:id ve solo los suyos
// y en GET /reports/en-mapa ve los de todos en la zona del mapa para contestar "¿sigue ahi?"
@ApiTags('App movil - Reportes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token o no es valido' })
@Controller('reports')
@UseGuards(JwtAuthGuard)
@UseFilters(DomainErrorFilter)
export class ReportsController {
  constructor(
    private readonly crearReporte: CrearReporteUseCase,
    private readonly listarReportes: ListarReportesUseCase,
    private readonly obtenerReporte: ObtenerReporteUseCase,
    private readonly listarEnMapa: ListarReportesEnMapaUseCase,
    private readonly responderReporte: ResponderReporteUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Crear un reporte ciudadano' })
  @ApiCreatedResponse({ type: ReporteResponse })
  @ApiBadRequestResponse({ description: 'Datos invalidos' })
  @ApiNotFoundResponse({ description: 'El ciudadano no existe' })
  crear(@UsuarioActual() usuarioId: number, @Body(validar) cuerpo: CrearReporteRequest): Promise<Reporte> {
    return this.crearReporte.execute({ usuarioId, ...cuerpo });
  }

  @Get()
  @ApiOperation({ summary: 'Listar mis reportes (los mas recientes primero, maximo 100)' })
  @ApiOkResponse({ type: ReporteResponse, isArray: true })
  listar(@UsuarioActual() usuarioId: number, @Query(validar) consulta: ListarReportesQuery): Promise<Reporte[]> {
    return this.listarReportes.execute({ ...consulta, usuarioId });
  }

  // Va antes de :id para que "en-mapa" no se tome como un id
  @Get('en-mapa')
  @ApiOperation({
    summary: 'Reportes de todas las personas en la zona del mapa con cuantas dicen que sigue ahi o que ya no esta',
    description:
      'Solo los de los ultimos 7 dias, sin los que la entidad descarto o resolvio y sin los que la comunidad ya dijo que no estan (al menos 3 "ya no esta" y mas que los "sigue ahi"). Maximo 200, los mas recientes primero',
  })
  @ApiOkResponse({ type: ReportesEnMapaResponse })
  @ApiBadRequestResponse({ description: 'Faltan esquinas o minLat minLon maxLat maxLon no tienen sentido (AREA_INVALIDA)' })
  enMapa(@UsuarioActual() usuarioId: number, @Query(validar) area: ReportesEnMapaQuery): Promise<{ total: number; reportes: ReporteEnMapa[] }> {
    return this.listarEnMapa.execute(usuarioId, area);
  }

  @Post(':id/respuestas')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Contestar "¿sigue ahi?" sobre un reporte de otra persona; si ya habia contestado se cambia la respuesta' })
  @ApiOkResponse({ type: ReporteRespondidoResponse })
  @ApiBadRequestResponse({ description: 'Respuesta que no existe, o el reporte es del mismo ciudadano (REPORTE_PROPIO)' })
  @ApiNotFoundResponse({ description: 'No existe el reporte (REPORTE_NO_ENCONTRADO)' })
  responder(
    @UsuarioActual() usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body(validar) cuerpo: ResponderReporteRequest,
  ): Promise<ReporteRespondido> {
    return this.responderReporte.execute(usuarioId, id, cuerpo.respuesta);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Ver uno de mis reportes por su id' })
  @ApiOkResponse({ type: ReporteResponse })
  @ApiNotFoundResponse({ description: 'No existe un reporte mio con ese id' })
  obtener(@UsuarioActual() usuarioId: number, @Param('id', ParseIntPipe) id: number): Promise<Reporte> {
    return this.obtenerReporte.execute(id, usuarioId);
  }
}
