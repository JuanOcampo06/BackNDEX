import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CONSULTA_SESION_MOVIL, firmarToken } from '../src/platform/auth';
import { REPORTES_REPOSITORY, ReportesRepositoryPort } from '../src/mobile/modules/reports/application/reportes.repository.port';
import { Reporte } from '../src/mobile/modules/reports/domain/reporte';
import { RespuestaReporte } from '../src/mobile/modules/reports/domain/reporte-en-mapa';

// Repositorio falso para probar la puerta HTTP sin necesitar PostgreSQL
function crearRepositorioFalso(): ReportesRepositoryPort {
  const guardados: Reporte[] = [];
  // respuestas por reporte: usuarioId -> respuesta
  const respuestas = new Map<number, Map<number, RespuestaReporte>>();
  const votos = (id: number) => {
    const delReporte = [...(respuestas.get(id)?.values() ?? [])];
    return { votosSigueAhi: 1 + delReporte.filter((r) => r === 'sigue_ahi').length, votosYaNoEsta: delReporte.filter((r) => r === 'ya_no_esta').length };
  };
  return {
    existeUsuario: async (id) => id === 1,
    guardar: async (nuevo) => {
      const reporte: Reporte = { id: guardados.length + 1, ...nuevo, estado: 'recibido', creadoEn: '2026-10-22T18:00:00.000Z' };
      guardados.push(reporte);
      return reporte;
    },
    listar: async () => guardados,
    buscarPorId: async (id) => guardados.find((r) => r.id === id) ?? null,
    listarEnMapa: async ({ area, usuarioId }) =>
      guardados
        .filter((r) => r.latitud >= area.minLat && r.latitud <= area.maxLat && r.longitud >= area.minLon && r.longitud <= area.maxLon)
        .map((r) => ({
          id: r.id,
          categoria: r.categoria,
          subcategoria: r.subcategoria,
          descripcion: r.descripcion,
          latitud: r.latitud,
          longitud: r.longitud,
          creadoEn: r.creadoEn,
          ...votos(r.id),
          esMio: r.usuarioId === usuarioId,
          miRespuesta: respuestas.get(r.id)?.get(usuarioId) ?? null,
        })),
    responder: async (reporteId, usuarioId, respuesta) => {
      const delReporte = respuestas.get(reporteId) ?? new Map<number, RespuestaReporte>();
      delReporte.set(usuarioId, respuesta);
      respuestas.set(reporteId, delReporte);
    },
    votos: async (reporteId) => votos(reporteId),
  };
}

describe('Reportes de la app movil (e2e)', () => {
  const ruta = '/api/mobile/v1/reports';
  const cuerpo = { categoria: 'danos_en_la_via', subcategoria: 'hueco', tipoVehiculo: 'bicicleta', descripcion: 'Hueco', latitud: 4.65, longitud: -74.08 };
  let app: INestApplication;
  // El ciudadano 1 es el dueno de los reportes de estas pruebas
  const autorizacion = (usuarioId = 1): string => `Bearer ${firmarToken(usuarioId)}`;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'secreto-de-pruebas-con-mas-de-32-caracteres';
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      // Sin base de datos en las pruebas: todas las sesiones siguen abiertas (el cierre se prueba en auth-viajes-movil)
      .overrideProvider(CONSULTA_SESION_MOVIL)
      .useValue({ sigueActiva: async () => true })
      .overrideProvider(REPORTES_REPOSITORY)
      .useValue(crearRepositorioFalso())
      .compile();
    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('crea un reporte y responde 201 en camelCase', async () => {
    const respuesta = await request(app.getHttpServer()).post(ruta).set('Authorization', autorizacion()).send(cuerpo);

    expect(respuesta.status).toBe(201);
    expect(respuesta.body).toEqual({ id: 1, usuarioId: 1, ...cuerpo, estado: 'recibido', creadoEn: '2026-10-22T18:00:00.000Z' });
  });

  it('responde 400 si falta un dato o sobra uno', async () => {
    const sinCategoria = await request(app.getHttpServer()).post(ruta).set('Authorization', autorizacion()).send({ latitud: 4.65, longitud: -74.08 });
    const conDatoExtra = await request(app.getHttpServer()).post(ruta).set('Authorization', autorizacion()).send({ ...cuerpo, extra: 'x' });
    // El ciudadano sale del token y ya no se puede mandar en el cuerpo
    const conUsuarioEnElCuerpo = await request(app.getHttpServer()).post(ruta).set('Authorization', autorizacion()).send({ ...cuerpo, usuarioId: 2 });

    expect(sinCategoria.status).toBe(400);
    expect(conDatoExtra.status).toBe(400);
    expect(conUsuarioEnElCuerpo.status).toBe(400);
  });

  it('responde 400 si falta la subcategoria o no es de la categoria elegida', async () => {
    const faltante = await request(app.getHttpServer()).post(ruta).set('Authorization', autorizacion()).send({ ...cuerpo, subcategoria: undefined });
    const deOtraCategoria = await request(app.getHttpServer()).post(ruta).set('Authorization', autorizacion()).send({ ...cuerpo, categoria: 'seguridad' });

    expect(faltante.status).toBe(400);
    expect(deOtraCategoria.status).toBe(400);
  });

  it('responde 404 con codigo y mensaje si el ciudadano no existe', async () => {
    const respuesta = await request(app.getHttpServer()).post(ruta).set('Authorization', autorizacion(99)).send(cuerpo);

    expect(respuesta.status).toBe(404);
    expect(respuesta.body).toEqual({ codigo: 'USUARIO_NO_ENCONTRADO', mensaje: 'No existe el usuario 99' });
  });

  it('lista los reportes y busca uno por id', async () => {
    const lista = await request(app.getHttpServer()).get(ruta).set('Authorization', autorizacion());
    const uno = await request(app.getHttpServer()).get(`${ruta}/1`).set('Authorization', autorizacion());
    const noExiste = await request(app.getHttpServer()).get(`${ruta}/50`).set('Authorization', autorizacion());
    const deOtroCiudadano = await request(app.getHttpServer()).get(`${ruta}/1`).set('Authorization', autorizacion(2));

    expect(lista.status).toBe(200);
    expect(lista.body).toHaveLength(1);
    expect(uno.status).toBe(200);
    expect(noExiste.status).toBe(404);
    expect(noExiste.body.codigo).toBe('REPORTE_NO_ENCONTRADO');
    expect(deOtroCiudadano.status).toBe(404);
  });

  it('responde 401 sin token y con un token que no es valido', async () => {
    const sinToken = await request(app.getHttpServer()).get(ruta);
    const tokenFalso = await request(app.getHttpServer()).get(ruta).set('Authorization', 'Bearer abc.def.ghi');

    expect(sinToken.status).toBe(401);
    expect(sinToken.body).toMatchObject({ codigo: 'TOKEN_INVALIDO' });
    expect(tokenFalso.status).toBe(401);
  });

  describe('reportes en el mapa y "¿sigue ahi?"', () => {
    const area = { minLat: 4.6, minLon: -74.1, maxLat: 4.7, maxLon: -74.0 };
    const enMapa = (usuarioId: number) => request(app.getHttpServer()).get(`${ruta}/en-mapa`).query(area).set('Authorization', autorizacion(usuarioId));
    const responder = (usuarioId: number, id: number, respuesta: string) =>
      request(app.getHttpServer()).post(`${ruta}/${id}/respuestas`).set('Authorization', autorizacion(usuarioId)).send({ respuesta });

    it('otra persona ve el reporte con sus votos y puede contestar una sola vez (la segunda cambia la primera)', async () => {
      const vista = await enMapa(2);
      const reporte = vista.body.reportes[0];
      expect(vista.status).toBe(200);
      expect(reporte).toMatchObject({ votosSigueAhi: 1, votosYaNoEsta: 0, esMio: false, miRespuesta: null });
      expect(reporte.usuarioId).toBeUndefined();

      const primera = await responder(2, reporte.id, 'ya_no_esta');
      const cambio = await responder(2, reporte.id, 'sigue_ahi');

      expect(primera.body).toEqual({ id: reporte.id, votosSigueAhi: 1, votosYaNoEsta: 1, miRespuesta: 'ya_no_esta' });
      expect(cambio.body).toEqual({ id: reporte.id, votosSigueAhi: 2, votosYaNoEsta: 0, miRespuesta: 'sigue_ahi' });
      expect((await enMapa(2)).body.reportes[0].miRespuesta).toBe('sigue_ahi');
    });

    it('quien hizo el reporte lo ve como suyo y no puede contestar', async () => {
      const vista = await enMapa(1);
      const propio = await responder(1, vista.body.reportes[0].id, 'sigue_ahi');

      expect(vista.body.reportes[0].esMio).toBe(true);
      expect([propio.status, propio.body.codigo]).toEqual([400, 'REPORTE_PROPIO']);
    });

    it('deja de salir cuando la comunidad dice que ya no esta', async () => {
      const id = (await enMapa(2)).body.reportes[0].id;
      for (const usuarioId of [2, 3, 4]) {
        await responder(usuarioId, id, 'ya_no_esta');
      }

      expect((await enMapa(5)).body.reportes.find((r: { id: number }) => r.id === id)).toBeUndefined();
    });

    it('responde 400 con respuesta que no existe o zona sin sentido y 404 con reporte que no existe', async () => {
      const mala = await responder(2, 1, 'quizas');
      const zona = await request(app.getHttpServer()).get(`${ruta}/en-mapa`).query({ ...area, minLat: 5 }).set('Authorization', autorizacion(2));
      const noExiste = await responder(2, 999, 'sigue_ahi');

      expect(mala.status).toBe(400);
      expect([zona.status, zona.body.codigo]).toEqual([400, 'AREA_INVALIDA']);
      expect([noExiste.status, noExiste.body.codigo]).toEqual([404, 'REPORTE_NO_ENCONTRADO']);
    });
  });
});
