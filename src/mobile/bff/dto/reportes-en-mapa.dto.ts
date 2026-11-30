import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsNumber } from 'class-validator';
import { CATEGORIAS_REPORTE, RESPUESTAS_REPORTE, SUBCATEGORIAS_REPORTE } from '../../modules/reports';
import type { CategoriaReporte, RespuestaReporte, SubcategoriaReporte } from '../../modules/reports';

// Esquinas de la parte del mapa que se ve, las mismas de GET /ciclovias y GET /semaforos
export class ReportesEnMapaQuery {
  @ApiProperty({ example: 4.63, description: 'Latitud del borde sur del mapa visible' })
  @Type(() => Number)
  @IsNumber()
  minLat!: number;

  @ApiProperty({ example: -74.1, description: 'Longitud del borde oeste' })
  @Type(() => Number)
  @IsNumber()
  minLon!: number;

  @ApiProperty({ example: 4.68, description: 'Latitud del borde norte' })
  @Type(() => Number)
  @IsNumber()
  maxLat!: number;

  @ApiProperty({ example: -74.04, description: 'Longitud del borde este' })
  @Type(() => Number)
  @IsNumber()
  maxLon!: number;
}

// Cuerpo del POST /reports/:id/respuestas
export class ResponderReporteRequest {
  @ApiProperty({ enum: RESPUESTAS_REPORTE, example: 'sigue_ahi', description: 'Lo que contesta el ciudadano a "¿sigue ahi?"' })
  @IsIn(RESPUESTAS_REPORTE)
  respuesta!: RespuestaReporte;
}

// Votos de un reporte despues de responder (solo para documentar en Swagger)
export class ReporteRespondidoResponse {
  @ApiProperty({ example: 12 })
  id!: number;

  @ApiProperty({ example: 5, description: 'Personas que dicen que sigue ahi, contando a quien lo reporto' })
  votosSigueAhi!: number;

  @ApiProperty({ example: 1, description: 'Personas que dicen que ya no esta' })
  votosYaNoEsta!: number;

  @ApiProperty({ enum: RESPUESTAS_REPORTE, example: 'sigue_ahi' })
  miRespuesta!: RespuestaReporte;
}

// Un reporte en el mapa (solo para documentar en Swagger)
export class ReporteEnMapaResponse {
  @ApiProperty({ example: 12 })
  id!: number;

  @ApiProperty({ enum: CATEGORIAS_REPORTE, example: 'danos_en_la_via' })
  categoria!: CategoriaReporte;

  @ApiProperty({ enum: SUBCATEGORIAS_REPORTE, example: 'hueco' })
  subcategoria!: SubcategoriaReporte;

  @ApiProperty({ example: 'Hueco grande en la ciclorruta', nullable: true, type: String })
  descripcion!: string | null;

  @ApiProperty({ example: 4.6486 })
  latitud!: number;

  @ApiProperty({ example: -74.0818 })
  longitud!: number;

  @ApiProperty({ example: '2026-11-24T14:30:00.000Z' })
  creadoEn!: string;

  @ApiProperty({ example: 5, description: 'Personas que dicen que sigue ahi, contando a quien lo reporto' })
  votosSigueAhi!: number;

  @ApiProperty({ example: 1, description: 'Personas que dicen que ya no esta' })
  votosYaNoEsta!: number;

  @ApiProperty({ example: false, description: 'true si lo hizo el ciudadano del token: a el no se le pregunta "¿sigue ahi?"' })
  esMio!: boolean;

  @ApiProperty({ enum: RESPUESTAS_REPORTE, nullable: true, example: null, description: 'Lo que ya contesto el ciudadano del token o null' })
  miRespuesta!: RespuestaReporte | null;
}

// Reportes de la zona del mapa (solo para documentar en Swagger)
export class ReportesEnMapaResponse {
  @ApiProperty({ example: 1 })
  total!: number;

  @ApiProperty({ type: [ReporteEnMapaResponse], description: 'Los mas recientes primero' })
  reportes!: ReporteEnMapaResponse[];
}
