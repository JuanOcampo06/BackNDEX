import { SesionesRepositoryPort } from './sesiones.repository.port';

// Cierra la sesion en el servidor: el token deja de servir aunque alguien lo haya copiado del celular
// solo se cierra la sesion de ese token; las de otros celulares siguen abiertas
export class CerrarSesionUseCase {
  constructor(
    private readonly sesiones: SesionesRepositoryPort,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  execute(usuarioId: number, sesion: { token: string; venceEn: Date }): Promise<void> {
    return this.sesiones.cerrar(usuarioId, sesion.token, sesion.venceEn, this.ahora());
  }
}
