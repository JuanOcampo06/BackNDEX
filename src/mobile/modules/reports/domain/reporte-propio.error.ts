import { DomainError } from '../../../../shared/domain-error';

// Quien hizo el reporte no contesta "¿sigue ahi?" sobre el: ya cuenta como un "sigue ahi"
export class ReportePropioError extends DomainError {
  constructor() {
    super('REPORTE_PROPIO', 'No puedes responder si sigue ahi un reporte que hiciste tu');
  }
}
