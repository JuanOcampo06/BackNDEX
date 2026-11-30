import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { CiudadanoResponse } from './sesion.response';

// Perfil del ciudadano (solo para documentar en Swagger)
export class PerfilResponse extends CiudadanoResponse {
  @ApiProperty({ example: true })
  correoVerificado!: boolean;

  @ApiProperty({ example: 12, description: 'Reportes que ha hecho desde la app' })
  cantidadReportes!: number;

  @ApiProperty({ example: '2026-11-19T15:20:00.000Z', description: 'Cuando creo su cuenta' })
  creadoEn!: string;
}

// Cuerpo del PATCH /me: solo lo que se puede cambiar del perfil
// genero, fecha de nacimiento y correo se ven en la app pero no se cambian
export class ActualizarPerfilRequest {
  @ApiPropertyOptional({ example: 'Ana María López', description: 'Entre 1 y 120 caracteres' })
  @IsOptional()
  @IsString()
  nombreCompleto?: string;
}
