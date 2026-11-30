import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { crearPoolPostgres } from '../../../../platform/database/postgres';
import { ConsultaMapa, FiltrosReportes, ReportesRepositoryPort } from '../application/reportes.repository.port';
import { NuevoReporte, Reporte } from '../domain/reporte';
import { ReporteEnMapa, RespuestaReporte, VotosReporte } from '../domain/reporte-en-mapa';

const LIMITE_LISTADO = 100;

// Tope de reportes por zona del mapa para que la respuesta no crezca sin limite
const LIMITE_MAPA = 200;

// Votos de cada reporte: quien lo creo cuenta como un "sigue ahi" y cada ciudadano tiene una sola respuesta
const VOTOS = `
  (1 + count(x.usuario_id) FILTER (WHERE x.respuesta = 'sigue_ahi'))::int AS "votosSigueAhi",
  (count(x.usuario_id) FILTER (WHERE x.respuesta = 'ya_no_esta'))::int AS "votosYaNoEsta"`;

// Reportes de todos en la zona, sin los que la entidad descarto o dio por resueltos
const EN_MAPA = `
  SELECT r.id, r.categoria, r.subcategoria, r.descripcion, r.latitud, r.longitud, r.creado_en AS "creadoEn", ${VOTOS},
    coalesce(r.usuario_id = $5, false) AS "esMio",
    max(x.respuesta) FILTER (WHERE x.usuario_id = $5) AS "miRespuesta"
  FROM compartido.reportes r
  LEFT JOIN movil.respuestas_reporte x ON x.reporte_id = r.id
  WHERE r.latitud BETWEEN $1 AND $2 AND r.longitud BETWEEN $3 AND $4
    AND r.creado_en >= $6 AND r.estado NOT IN ('descartado', 'resuelto')
  GROUP BY r.id
  ORDER BY r.creado_en DESC, r.id DESC
  LIMIT ${LIMITE_MAPA}`;

interface FilaEnMapa extends Omit<ReporteEnMapa, 'creadoEn'> {
  creadoEn: Date;
}

// Columnas que se leen de la tabla con los nombres que usa el dominio
const COLUMNAS = `id, usuario_id AS "usuarioId", categoria, subcategoria, tipo_vehiculo AS "tipoVehiculo", descripcion, latitud, longitud, estado, creado_en AS "creadoEn"`;

interface FilaReporte extends Omit<Reporte, 'creadoEn'> {
  creadoEn: Date;
}

// La base entrega la fecha como Date y el dominio la maneja como texto ISO
function aReporte(fila: FilaReporte): Reporte {
  return { ...fila, creadoEn: fila.creadoEn.toISOString() };
}

// Guarda y lee los reportes en la tabla maestra compartido.reportes que tambien lee el dashboard
// los ciudadanos autores estan en movil.usuarios porque solo los usa la app
@Injectable()
export class PostgresReportesRepository implements ReportesRepositoryPort, OnModuleDestroy {
  private readonly pool = crearPoolPostgres();

  // Cierra las conexiones cuando la api se apaga
  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  async existeUsuario(usuarioId: number): Promise<boolean> {
    const resultado = await this.pool.query('SELECT 1 FROM movil.usuarios WHERE id = $1', [usuarioId]);
    return (resultado.rowCount ?? 0) > 0;
  }

  async guardar(reporte: NuevoReporte): Promise<Reporte> {
    // El dashboard agrupa por lugar y localidad asi que se guarda el lugar conocido mas cercano a las coordenadas
    const resultado = await this.pool.query<FilaReporte>(
      `INSERT INTO compartido.reportes (usuario_id, categoria, subcategoria, tipo_vehiculo, descripcion, latitud, longitud, lugar_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, compartido.lugar_mas_cercano($6, $7))
       RETURNING ${COLUMNAS}`,
      [reporte.usuarioId, reporte.categoria, reporte.subcategoria, reporte.tipoVehiculo, reporte.descripcion, reporte.latitud, reporte.longitud],
    );
    return aReporte(resultado.rows[0]);
  }

  async listar(filtros: FiltrosReportes): Promise<Reporte[]> {
    // Los valores van como parametros para no pegar texto del usuario dentro del SQL
    const condiciones: string[] = [];
    const valores: unknown[] = [];
    if (filtros.usuarioId !== undefined) {
      valores.push(filtros.usuarioId);
      condiciones.push(`usuario_id = $${valores.length}`);
    }
    if (filtros.categoria !== undefined) {
      valores.push(filtros.categoria);
      condiciones.push(`categoria = $${valores.length}`);
    }
    if (filtros.subcategoria !== undefined) {
      valores.push(filtros.subcategoria);
      condiciones.push(`subcategoria = $${valores.length}`);
    }
    const donde = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const resultado = await this.pool.query<FilaReporte>(
      `SELECT ${COLUMNAS} FROM compartido.reportes ${donde} ORDER BY creado_en DESC, id DESC LIMIT ${LIMITE_LISTADO}`,
      valores,
    );
    return resultado.rows.map(aReporte);
  }

  async buscarPorId(id: number): Promise<Reporte | null> {
    const resultado = await this.pool.query<FilaReporte>(`SELECT ${COLUMNAS} FROM compartido.reportes WHERE id = $1`, [id]);
    return resultado.rows.length > 0 ? aReporte(resultado.rows[0]) : null;
  }

  async listarEnMapa({ area, desde, usuarioId }: ConsultaMapa): Promise<ReporteEnMapa[]> {
    const resultado = await this.pool.query<FilaEnMapa>(EN_MAPA, [area.minLat, area.maxLat, area.minLon, area.maxLon, usuarioId, desde]);
    return resultado.rows.map((fila) => ({ ...fila, creadoEn: fila.creadoEn.toISOString() }));
  }

  async responder(reporteId: number, usuarioId: number, respuesta: RespuestaReporte, respondidoEn: Date): Promise<void> {
    await this.pool.query(
      `INSERT INTO movil.respuestas_reporte (reporte_id, usuario_id, respuesta, respondido_en) VALUES ($1, $2, $3, $4)
       ON CONFLICT (reporte_id, usuario_id) DO UPDATE SET respuesta = EXCLUDED.respuesta, respondido_en = EXCLUDED.respondido_en`,
      [reporteId, usuarioId, respuesta, respondidoEn],
    );
  }

  async votos(reporteId: number): Promise<VotosReporte> {
    const resultado = await this.pool.query<VotosReporte>(`SELECT ${VOTOS} FROM movil.respuestas_reporte x WHERE x.reporte_id = $1`, [reporteId]);
    return resultado.rows[0];
  }
}
