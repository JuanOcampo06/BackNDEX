import { CuentaNoEncontradaError } from '../domain/cuenta-no-encontrada.error';
import { CiudadanosRepositoryPort } from './ciudadanos.repository.port';

// El ciudadano borra su cuenta y sus datos personales, como prometen los terminos (proteccion de datos personales)
// se borran su cuenta, sus viajes con el recorrido GPS, preferencias, contactos de emergencia, respuestas, codigos, constancias y sesiones
// sus reportes y activaciones del boton de panico se quedan sin autor para que el tablero de la entidad no pierda las cifras
// no se puede deshacer y sus tokens dejan de servir porque la cuenta ya no existe
export class EliminarCuentaUseCase {
  constructor(private readonly ciudadanos: CiudadanosRepositoryPort) {}

  async execute(usuarioId: number): Promise<void> {
    if (!(await this.ciudadanos.eliminar(usuarioId))) {
      throw new CuentaNoEncontradaError(usuarioId);
    }
  }
}
