import { Module } from '@nestjs/common';
import { FUENTE_NOTICIAS, FuenteNoticiasPort } from './application/fuente-noticias.port';
import { ObtenerNoticiasUseCase } from './application/obtener-noticias.use-case';
import { GoogleNoticiasAdapter } from './infrastructure/google-noticias.adapter';

// Noticias reales de micromovilidad para la pestana Noticias de la app
@Module({
  providers: [
    { provide: FUENTE_NOTICIAS, useClass: GoogleNoticiasAdapter },
    // Se arma con una fabrica porque la capa de aplicacion no conoce NestJS
    {
      provide: ObtenerNoticiasUseCase,
      useFactory: (fuente: FuenteNoticiasPort) => new ObtenerNoticiasUseCase(fuente),
      inject: [FUENTE_NOTICIAS],
    },
  ],
  exports: [ObtenerNoticiasUseCase],
})
export class NoticiasModule {}
