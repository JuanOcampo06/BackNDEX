import { Controller, Get, Query, UseGuards, ValidationPipe } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../platform/auth';
import { Noticia, ObtenerNoticiasUseCase } from '../../modules/noticias';
import { NoticiasQuery, NoticiasResponse } from '../dto/noticias.dto';

// Noticias reales de micromovilidad para la pestana Noticias de la app
// cuelga de /api/mobile/v1/noticias, pide token y responde en camelCase
@ApiTags('App movil - Noticias')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Falta el token o no es valido' })
@Controller('noticias')
@UseGuards(JwtAuthGuard)
export class NoticiasController {
  constructor(private readonly obtenerNoticias: ObtenerNoticiasUseCase) {}

  @Get()
  @ApiOperation({
    summary: 'Noticias reales de micromovilidad de medios de Colombia de los ultimos 30 dias',
    description:
      'Salen de Google Noticias, se actualizan cada media hora y se clasifican en seguridad, movilidad u otras. Traen titulo, medio, fecha y enlace: la noticia completa se lee en el sitio del medio',
  })
  @ApiOkResponse({ type: NoticiasResponse })
  @ApiBadRequestResponse({ description: 'Categoria que no existe' })
  listar(@Query(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true })) consulta: NoticiasQuery): Promise<{ total: number; noticias: Noticia[] }> {
    return this.obtenerNoticias.execute(consulta.categoria);
  }
}
