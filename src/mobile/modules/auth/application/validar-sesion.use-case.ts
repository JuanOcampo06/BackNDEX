import { SesionesRepositoryPort } from './sesiones.repository.port';

// El guard de la app pregunta en cada peticion si la sesion del token sigue abierta y si la cuenta existe
export class ValidarSesionUseCase {
  constructor(private readonly sesiones: SesionesRepositoryPort) {}

  execute(usuarioId: number, token: string): Promise<boolean> {
    return this.sesiones.sigueActiva(usuarioId, token);
  }
}
