import { CuentaNoEncontradaError } from '../domain/cuenta-no-encontrada.error';
import { Perfil } from '../domain/perfil';
import { CiudadanosRepositoryPort } from './ciudadanos.repository.port';

// Datos de la cuenta del ciudadano para la tarjeta de su perfil, con el numero real de reportes que ha hecho
export class ObtenerPerfilUseCase {
  constructor(private readonly ciudadanos: CiudadanosRepositoryPort) {}

  async execute(usuarioId: number): Promise<Perfil> {
    const perfil = await this.ciudadanos.perfil(usuarioId);
    if (perfil === null) {
      throw new CuentaNoEncontradaError(usuarioId);
    }
    return perfil;
  }
}
