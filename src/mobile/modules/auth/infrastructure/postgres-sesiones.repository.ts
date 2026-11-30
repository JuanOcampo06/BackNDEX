import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { hashDeToken } from '../../../../platform/auth';
import { crearPoolPostgres } from '../../../../platform/database/postgres';
import { SesionesRepositoryPort } from '../application/sesiones.repository.port';

// Una sola consulta por peticion: la cuenta tiene que existir y esa sesion no puede estar cerrada
const SIGUE_ACTIVA = `
  SELECT EXISTS (SELECT 1 FROM movil.usuarios WHERE id = $1)
     AND NOT EXISTS (SELECT 1 FROM movil.sesiones_cerradas WHERE token_hash = $2) AS activa`;

// Guarda en movil.sesiones_cerradas el hash de los tokens de sesiones que el ciudadano cerro
@Injectable()
export class PostgresSesionesRepository implements SesionesRepositoryPort, OnModuleDestroy {
  private readonly pool = crearPoolPostgres();

  // Cierra las conexiones cuando la api se apaga
  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  async sigueActiva(usuarioId: number, token: string): Promise<boolean> {
    const resultado = await this.pool.query<{ activa: boolean }>(SIGUE_ACTIVA, [usuarioId, hashDeToken(token)]);
    return resultado.rows[0]?.activa === true;
  }

  async cerrar(usuarioId: number, token: string, venceEn: Date, ahora: Date): Promise<void> {
    // Un token vencido ya no sirve de todos modos, asi que su fila sobra
    await this.pool.query('DELETE FROM movil.sesiones_cerradas WHERE vence_en < $1', [ahora]);
    await this.pool.query(
      'INSERT INTO movil.sesiones_cerradas (token_hash, usuario_id, vence_en) VALUES ($1, $2, $3) ON CONFLICT (token_hash) DO NOTHING',
      [hashDeToken(token), usuarioId, venceEn],
    );
  }
}
