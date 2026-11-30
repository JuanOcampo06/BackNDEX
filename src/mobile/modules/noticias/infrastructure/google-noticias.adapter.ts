import { Injectable, Logger } from '@nestjs/common';
import { FuenteNoticiasPort } from '../application/fuente-noticias.port';
import { NoticiaCruda } from '../domain/noticia';

// Busquedas en Google Noticias para Colombia de los ultimos 30 dias: cada una trae hasta 100 noticias
const BUSQUEDAS = [
  'micromovilidad Bogotá',
  'ciclorruta OR ciclovía Bogotá',
  'ciclistas Bogotá',
  'robo bicicletas Bogotá',
  'patinetas eléctricas Colombia',
  'bicicletas eléctricas Colombia',
];

// Las noticias se guardan media hora en memoria para no consultar a Google en cada apertura de la app
const VIGENCIA_MS = 30 * 60 * 1000;
const ESPERA_MAXIMA_MS = 10_000;

// Trae noticias reales del feed RSS publico de Google Noticias (gratis y sin llave)
// solo se guarda titulo, medio, fecha y enlace: el texto completo se lee en el sitio del medio
@Injectable()
export class GoogleNoticiasAdapter implements FuenteNoticiasPort {
  private readonly registro = new Logger('Noticias');
  private guardadas: { noticias: NoticiaCruda[]; leidasEn: number } | null = null;

  async buscar(): Promise<NoticiaCruda[]> {
    if (this.guardadas !== null && Date.now() - this.guardadas.leidasEn < VIGENCIA_MS) {
      return this.guardadas.noticias;
    }
    const resultados = await Promise.allSettled(BUSQUEDAS.map((busqueda) => this.consultar(busqueda)));
    const noticias = resultados.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    if (noticias.length === 0) {
      // Si Google no responde se siguen mostrando las ultimas que se tenian
      this.registro.warn('Google Noticias no respondio: se devuelven las ultimas noticias guardadas');
      return this.guardadas?.noticias ?? [];
    }
    this.guardadas = { noticias, leidasEn: Date.now() };
    return noticias;
  }

  private async consultar(busqueda: string): Promise<NoticiaCruda[]> {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${busqueda} when:30d`)}&hl=es-419&gl=CO&ceid=CO:es-419`;
    const respuesta = await fetch(url, { signal: AbortSignal.timeout(ESPERA_MAXIMA_MS) });
    if (!respuesta.ok) {
      throw new Error(`Google Noticias respondio ${respuesta.status}`);
    }
    return noticiasDelRss(await respuesta.text());
  }
}

// Lee los <item> del RSS; los que no traen lo minimo se ignoran
export function noticiasDelRss(xml: string): NoticiaCruda[] {
  const noticias: NoticiaCruda[] = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const titulo = etiqueta(item, 'title');
    const url = etiqueta(item, 'link');
    const id = etiqueta(item, 'guid') ?? url;
    const fecha = new Date(etiqueta(item, 'pubDate') ?? '');
    if (titulo === null || url === null || id === null || Number.isNaN(fecha.getTime())) {
      continue;
    }
    const fuente = etiqueta(item, 'source') ?? '';
    noticias.push({ id, titulo: sinFuenteAlFinal(titulo, fuente), fuente, dominio: dominioDelMedio(item), url, publicadoEn: fecha });
  }
  return noticias;
}

// Google trae el sitio del medio en <source url="https://www.eltiempo.com">; sin el queda vacio y la noticia no pasa el filtro de medios colombianos
function dominioDelMedio(item: string): string {
  const sitio = item.match(/<source[^>]*url="([^"]+)"/);
  if (sitio === null) {
    return '';
  }
  try {
    return new URL(sitio[1]).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

// Google pone el medio al final del titulo ("... - El Tiempo") y en la app ya sale aparte
function sinFuenteAlFinal(titulo: string, fuente: string): string {
  const sufijo = ` - ${fuente}`;
  return fuente !== '' && titulo.endsWith(sufijo) ? titulo.slice(0, -sufijo.length) : titulo;
}

function etiqueta(item: string, nombre: string): string | null {
  const encontrada = item.match(new RegExp(`<${nombre}[^>]*>([\\s\\S]*?)</${nombre}>`));
  const texto = encontrada === null ? '' : decodificar(encontrada[1].replace(/^<!\[CDATA\[|\]\]>$/g, '')).trim();
  return texto === '' ? null : texto;
}

function decodificar(texto: string): string {
  return texto
    .replace(/&#(\d+);/g, (_, codigo: string) => String.fromCodePoint(Number(codigo)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}
