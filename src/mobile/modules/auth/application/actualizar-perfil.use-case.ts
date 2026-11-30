import { validarNombre } from '../domain/ciudadano';
import { Perfil } from '../domain/perfil';
import { CiudadanosRepositoryPort } from './ciudadanos.repository.port';
import { ObtenerPerfilUseCase } from './obtener-perfil.use-case';

// Cambia en la cuenta lo que el ciudadano puede editar de su perfil: por ahora solo el nombre
// genero, fecha de nacimiento y correo se ven pero no se cambian, igual que en la app
export class ActualizarPerfilUseCase {
  private readonly obtenerPerfil: ObtenerPerfilUseCase;

  constructor(private readonly ciudadanos: CiudadanosRepositoryPort) {
    this.obtenerPerfil = new ObtenerPerfilUseCase(ciudadanos);
  }

  async execute(usuarioId: number, cambios: { nombreCompleto?: string }): Promise<Perfil> {
    if (cambios.nombreCompleto !== undefined) {
      await this.ciudadanos.cambiarNombre(usuarioId, validarNombre(cambios.nombreCompleto));
    }
    return this.obtenerPerfil.execute(usuarioId);
  }
}
