import { DomainError } from '../../../../shared/domain-error';

// El ciudadano del token ya no tiene cuenta
export class CuentaNoEncontradaError extends DomainError {
  constructor(id: number) {
    super('USUARIO_NO_ENCONTRADO', `No existe el usuario ${id}`);
  }
}
