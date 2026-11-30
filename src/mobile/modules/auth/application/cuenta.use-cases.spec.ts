import { Perfil } from '../domain/perfil';
import { ActualizarPerfilUseCase } from './actualizar-perfil.use-case';
import { CerrarSesionUseCase } from './cerrar-sesion.use-case';
import { CiudadanosRepositoryPort } from './ciudadanos.repository.port';
import { EliminarCuentaUseCase } from './eliminar-cuenta.use-case';
import { ObtenerPerfilUseCase } from './obtener-perfil.use-case';
import { SesionesRepositoryPort } from './sesiones.repository.port';

const perfilDeAna = (): Perfil => ({
  id: 1,
  nombreCompleto: 'Ana Lopez',
  correo: 'ana@demo.local',
  fechaNacimiento: '1995-04-23',
  genero: 'femenino',
  correoVerificado: true,
  cantidadReportes: 3,
  creadoEn: '2026-11-01T00:00:00.000Z',
});

// Solo existe Ana (id 1)
function ciudadanos(): CiudadanosRepositoryPort & { ana: Perfil | null } {
  const repo = {
    ana: perfilDeAna() as Perfil | null,
    existeCorreo: async () => false,
    crear: async () => {
      throw new Error('no se usa');
    },
    buscarPorCorreo: async () => null,
    cambiarContrasena: async () => undefined,
    marcarCorreoVerificado: async () => undefined,
    perfil: async (id: number) => (id === 1 ? repo.ana : null),
    cambiarNombre: async (id: number, nombre: string) => {
      if (id === 1 && repo.ana) repo.ana = { ...repo.ana, nombreCompleto: nombre };
    },
    eliminar: async (id: number) => {
      if (id !== 1 || repo.ana === null) return false;
      repo.ana = null;
      return true;
    },
  };
  return repo;
}

describe('Cuenta del ciudadano', () => {
  it('el perfil trae el numero de reportes y si la cuenta no existe responde USUARIO_NO_ENCONTRADO', async () => {
    expect((await new ObtenerPerfilUseCase(ciudadanos()).execute(1)).cantidadReportes).toBe(3);
    await expect(new ObtenerPerfilUseCase(ciudadanos()).execute(9)).rejects.toMatchObject({ codigo: 'USUARIO_NO_ENCONTRADO' });
  });

  it('cambia el nombre limpio y rechaza uno vacio', async () => {
    const repo = ciudadanos();

    expect((await new ActualizarPerfilUseCase(repo).execute(1, { nombreCompleto: '  Ana María ' })).nombreCompleto).toBe('Ana María');
    await expect(new ActualizarPerfilUseCase(repo).execute(1, { nombreCompleto: ' ' })).rejects.toMatchObject({ codigo: 'CIUDADANO_INVALIDO' });
    expect((await new ActualizarPerfilUseCase(repo).execute(1, {})).nombreCompleto).toBe('Ana María');
  });

  it('elimina la cuenta una sola vez', async () => {
    const repo = ciudadanos();

    await new EliminarCuentaUseCase(repo).execute(1);

    expect(repo.ana).toBeNull();
    await expect(new EliminarCuentaUseCase(repo).execute(1)).rejects.toMatchObject({ codigo: 'USUARIO_NO_ENCONTRADO' });
  });

  it('cerrar sesion guarda el token con su vencimiento y la hora actual', async () => {
    const cerradas: unknown[][] = [];
    const sesiones: SesionesRepositoryPort = { sigueActiva: async () => true, cerrar: async (...args) => void cerradas.push(args) };
    const ahora = new Date('2026-11-24T12:00:00Z');
    const venceEn = new Date('2026-12-01T12:00:00Z');

    await new CerrarSesionUseCase(sesiones, () => ahora).execute(1, { token: 'abc', venceEn });

    expect(cerradas).toEqual([[1, 'abc', venceEn, ahora]]);
  });
});
