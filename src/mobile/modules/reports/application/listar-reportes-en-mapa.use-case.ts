import { AreaReportes, DIAS_EN_EL_MAPA, ReporteEnMapa, sigueEnElMapa, validarArea } from '../domain/reporte-en-mapa';
import { ReportesRepositoryPort } from './reportes.repository.port';

const MS_POR_DIA = 86_400_000;

// Reportes de todas las personas en la zona del mapa con cuantas dicen que sigue ahi o que ya no esta
// solo los de la ultima semana y sin los que la comunidad ya dijo que no estan
export class ListarReportesEnMapaUseCase {
  constructor(
    private readonly reportes: ReportesRepositoryPort,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async execute(usuarioId: number, area: AreaReportes): Promise<{ total: number; reportes: ReporteEnMapa[] }> {
    const desde = new Date(this.ahora().getTime() - DIAS_EN_EL_MAPA * MS_POR_DIA);
    const todos = await this.reportes.listarEnMapa({ area: validarArea(area), desde, usuarioId });
    const reportes = todos.filter(sigueEnElMapa);
    return { total: reportes.length, reportes };
  }
}
