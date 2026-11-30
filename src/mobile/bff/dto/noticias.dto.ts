import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { CATEGORIAS_NOTICIA } from '../../modules/noticias';
import type { CategoriaNoticia } from '../../modules/noticias';

// Filtro opcional del GET /noticias, el mismo de los botones de la pestana
export class NoticiasQuery {
  @ApiPropertyOptional({ enum: CATEGORIAS_NOTICIA, example: 'seguridad', description: 'Sin el llegan todas' })
  @IsOptional()
  @IsIn(CATEGORIAS_NOTICIA)
  categoria?: CategoriaNoticia;
}

// Una noticia (solo para documentar en Swagger)
export class NoticiaResponse {
  @ApiProperty({ example: 'CBMizAFBVV95cUxQ...', description: 'Identificador de la noticia en la fuente' })
  id!: string;

  @ApiProperty({ example: 'Casco, luces y placa: las nuevas reglas para motos eléctricas y patinetas en Bogotá' })
  titulo!: string;

  @ApiProperty({ example: 'El Tiempo', description: 'Medio que la publico; la app lo muestra como fuente' })
  fuente!: string;

  @ApiProperty({ example: 'https://news.google.com/rss/articles/CBMi...', description: 'Abre la noticia completa en el sitio del medio (Ver fuente original)' })
  url!: string;

  @ApiProperty({ example: '2026-11-04T08:00:00.000Z' })
  publicadoEn!: string;

  @ApiProperty({ enum: CATEGORIAS_NOTICIA, example: 'movilidad' })
  categoria!: CategoriaNoticia;

  @ApiProperty({
    example: 'Normas',
    description: 'Seguridad: Robos, Siniestros o Seguridad vial; Movilidad: Normas, Bicicletas compartidas, Obras y cierres o Ciclorrutas; Otras: General',
  })
  tema!: string;
}

// Noticias de la pestana (solo para documentar en Swagger)
export class NoticiasResponse {
  @ApiProperty({ example: 42 })
  total!: number;

  @ApiProperty({ type: [NoticiaResponse], description: 'Las mas recientes primero, maximo 60' })
  noticias!: NoticiaResponse[];
}
