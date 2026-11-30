import { ReporteNoEncontradoError } from '../domain/reporte-no-encontrado.error';
import { RespuestaReporte, VotosReporte } from '../domain/reporte-en-mapa';
import { ReportePropioError } from '../domain/reporte-propio.error';
import { ReportesRepositoryPort } from './reportes.repository.port';

export interface ReporteRespondido extends VotosReporte {
  id: number;
  miRespuesta: RespuestaReporte;
}

// El ciudadano pasa por un reporte de otra persona y contesta "¿sigue ahi?"
// una respuesta por persona y reporte: si contesta otra vez se cambia la anterior
export class ResponderReporteUseCase {
  constructor(
    private readonly reportes: ReportesRepositoryPort,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async execute(usuarioId: number, reporteId: number, respuesta: RespuestaReporte): Promise<ReporteRespondido> {
    const reporte = await this.reportes.buscarPorId(reporteId);
    if (reporte === null) {
      throw new ReporteNoEncontradoError(reporteId);
    }
    if (reporte.usuarioId === usuarioId) {
      throw new ReportePropioError();
    }
    await this.reportes.responder(reporteId, usuarioId, respuesta, this.ahora());
    return { id: reporteId, ...(await this.reportes.votos(reporteId)), miRespuesta: respuesta };
  }
}
