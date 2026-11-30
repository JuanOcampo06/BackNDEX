import { Reporte } from '../domain/reporte';
import { ReporteEnMapa, sigueEnElMapa } from '../domain/reporte-en-mapa';
import { ListarReportesEnMapaUseCase } from './listar-reportes-en-mapa.use-case';
import { ConsultaMapa, ReportesRepositoryPort } from './reportes.repository.port';
import { ResponderReporteUseCase } from './responder-reporte.use-case';

const ahora = new Date('2026-11-24T12:00:00Z');
const area = { minLat: 4.6, minLon: -74.1, maxLat: 4.7, maxLon: -74.0 };

const enMapa = (id: number, votosSigueAhi: number, votosYaNoEsta: number): ReporteEnMapa => ({
  id,
  categoria: 'danos_en_la_via',
  subcategoria: 'hueco',
  descripcion: null,
  latitud: 4.65,
  longitud: -74.05,
  creadoEn: ahora.toISOString(),
  votosSigueAhi,
  votosYaNoEsta,
  esMio: false,
  miRespuesta: null,
});

const reporteDe = (usuarioId: number): Reporte => ({
  id: 7,
  usuarioId,
  categoria: 'danos_en_la_via',
  subcategoria: 'hueco',
  tipoVehiculo: 'bicicleta',
  descripcion: null,
  latitud: 4.65,
  longitud: -74.05,
  estado: 'recibido',
  creadoEn: ahora.toISOString(),
});

// Repositorio en memoria con lo que cada prueba necesita
function repositorio(enLaZona: ReporteEnMapa[], reporte: Reporte | null = null) {
  const consultas: ConsultaMapa[] = [];
  const respuestas: unknown[][] = [];
  const puerto: ReportesRepositoryPort = {
    existeUsuario: async () => true,
    guardar: async () => {
      throw new Error('no se usa');
    },
    listar: async () => [],
    buscarPorId: async () => reporte,
    listarEnMapa: async (consulta) => {
      consultas.push(consulta);
      return enLaZona;
    },
    responder: async (...args) => void respuestas.push(args),
    votos: async () => ({ votosSigueAhi: 3, votosYaNoEsta: 1 }),
  };
  return { puerto, consultas, respuestas };
}

describe('Reportes en el mapa', () => {
  it('un reporte sale mientras la comunidad no diga que ya no esta', () => {
    expect(sigueEnElMapa({ votosSigueAhi: 1, votosYaNoEsta: 2 })).toBe(true);
    expect(sigueEnElMapa({ votosSigueAhi: 4, votosYaNoEsta: 3 })).toBe(true);
    expect(sigueEnElMapa({ votosSigueAhi: 1, votosYaNoEsta: 3 })).toBe(false);
  });

  it('pide los de la ultima semana y quita los que la comunidad dice que ya no estan', async () => {
    const { puerto, consultas } = repositorio([enMapa(1, 5, 0), enMapa(2, 1, 4)]);

    const resultado = await new ListarReportesEnMapaUseCase(puerto, () => ahora).execute(9, area);

    expect(resultado).toEqual({ total: 1, reportes: [enMapa(1, 5, 0)] });
    expect(consultas).toEqual([{ area, desde: new Date('2026-11-17T12:00:00Z'), usuarioId: 9 }]);
  });

  it('rechaza una zona sin sentido', async () => {
    await expect(new ListarReportesEnMapaUseCase(repositorio([]).puerto).execute(9, { ...area, minLat: 5 })).rejects.toMatchObject({ codigo: 'AREA_INVALIDA' });
  });

  it('guarda la respuesta y devuelve los votos', async () => {
    const { puerto, respuestas } = repositorio([], reporteDe(1));

    const resultado = await new ResponderReporteUseCase(puerto, () => ahora).execute(2, 7, 'sigue_ahi');

    expect(resultado).toEqual({ id: 7, votosSigueAhi: 3, votosYaNoEsta: 1, miRespuesta: 'sigue_ahi' });
    expect(respuestas).toEqual([[7, 2, 'sigue_ahi', ahora]]);
  });

  it('no deja contestar el reporte propio ni uno que no existe', async () => {
    await expect(new ResponderReporteUseCase(repositorio([], reporteDe(2)).puerto).execute(2, 7, 'sigue_ahi')).rejects.toMatchObject({
      codigo: 'REPORTE_PROPIO',
    });
    await expect(new ResponderReporteUseCase(repositorio([]).puerto).execute(2, 7, 'sigue_ahi')).rejects.toMatchObject({ codigo: 'REPORTE_NO_ENCONTRADO' });
  });
});
