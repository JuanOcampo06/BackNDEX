// Las tres categorias de la pestana Noticias de la app
export const CATEGORIAS_NOTICIA = ['seguridad', 'movilidad', 'otras'] as const;
export type CategoriaNoticia = (typeof CATEGORIAS_NOTICIA)[number];

import { esMedioColombiano } from './medios-colombianos';
import { esMismaHistoria, palabrasImportantes, pesosDePalabras, TituloComparable } from './misma-historia';

const MS_POR_DIA = 86_400_000;

// Maximo de noticias que se devuelven: las mas recientes
export const MAXIMO_NOTICIAS = 60;

// Noticia tal como llega de la fuente, antes de filtrarla y clasificarla
export interface NoticiaCruda {
  id: string;
  titulo: string;
  // Medio que la publico, ej: "El Tiempo"
  fuente: string;
  // Dominio del medio, ej: "eltiempo.com": dice si es un medio colombiano
  dominio: string;
  // Enlace a la noticia completa en el sitio del medio
  url: string;
  publicadoEn: Date;
}

export interface Noticia {
  id: string;
  titulo: string;
  fuente: string;
  url: string;
  publicadoEn: string;
  categoria: CategoriaNoticia;
  // Tema dentro de la categoria, ej: "Robos" o "Ciclorrutas"
  tema: string;
}

// Solo quedan las noticias que de verdad hablan de micromovilidad: la busqueda de la fuente a veces trae otras
const DE_MICROMOVILIDAD = [
  'bici',
  'ciclo',
  'ciclista',
  'patineta',
  'patinete',
  'monopatin',
  'scooter',
  'micromovilidad',
  'tembici',
  'movilidad sostenible',
  'movilidad activa',
];

// Reglas para clasificar por palabras del titulo, en orden: la primera que coincide decide
const TEMAS: { categoria: CategoriaNoticia; tema: string; palabras: string[] }[] = [
  { categoria: 'seguridad', tema: 'Robos', palabras: ['robo', 'roba', 'hurt', 'ladron', 'asalt', 'atraco'] },
  {
    categoria: 'seguridad',
    tema: 'Siniestros',
    palabras: ['accidente', 'siniestro', 'muert', 'murio', 'fallec', 'atropell', 'herid', 'choque', 'arrollad', 'victima'],
  },
  { categoria: 'seguridad', tema: 'Seguridad vial', palabras: ['seguridad', 'casco', 'peligro', 'riesgo', 'imprudencia'] },
  { categoria: 'movilidad', tema: 'Normas', palabras: ['norma', 'regla', 'ley ', 'decreto', 'multa', 'placa', 'registro', 'prohib', 'regulac', 'sancion'] },
  { categoria: 'movilidad', tema: 'Bicicletas compartidas', palabras: ['tembici', 'compartida', 'prestamo de bici', 'sistema de bici'] },
  { categoria: 'movilidad', tema: 'Obras y cierres', palabras: ['obra', 'cierre', 'desvio', 'construccion', 'mantenimiento'] },
  { categoria: 'movilidad', tema: 'Ciclorrutas', palabras: ['ciclorruta', 'ciclovia', 'cicloinfraestructura', 'carril'] },
];

// Deja solo noticias de micromovilidad de medios colombianos, cada historia una sola vez (la version mas reciente),
// las clasifica y deja las mas recientes primero
export function armarNoticias(crudas: NoticiaCruda[]): Noticia[] {
  const candidatas = [...crudas]
    .filter((cruda) => esMedioColombiano(cruda.dominio))
    .map((cruda) => ({ cruda, titulo: normalizar(cruda.titulo) }))
    .filter(({ titulo }) => DE_MICROMOVILIDAD.some((palabra) => titulo.includes(palabra)))
    .map((candidata) => ({ ...candidata, comparable: { palabras: palabrasImportantes(candidata.titulo), fecha: candidata.cruda.publicadoEn.getTime() } }))
    .sort((a, b) => b.comparable.fecha - a.comparable.fecha);
  const pesos = pesosDePalabras(candidatas.map(({ comparable }) => comparable));
  const elegidas: TituloComparable[] = [];
  const noticias: Noticia[] = [];
  for (const { cruda, titulo, comparable } of candidatas) {
    if (elegidas.some((otra) => esMismaHistoria(comparable, otra, pesos, MS_POR_DIA))) {
      continue;
    }
    elegidas.push(comparable);
    noticias.push({
      id: cruda.id,
      titulo: cruda.titulo,
      fuente: cruda.fuente,
      url: cruda.url,
      publicadoEn: cruda.publicadoEn.toISOString(),
      ...clasificar(titulo),
    });
  }
  return noticias.slice(0, MAXIMO_NOTICIAS);
}

function clasificar(titulo: string): { categoria: CategoriaNoticia; tema: string } {
  const regla = TEMAS.find(({ palabras }) => palabras.some((palabra) => empiezaPalabra(titulo, palabra)));
  return regla === undefined ? { categoria: 'otras', tema: 'General' } : { categoria: regla.categoria, tema: regla.tema };
}

// La palabra tiene que estar al inicio de una palabra del titulo: asi "robo" no coincide dentro de "aprobo"
function empiezaPalabra(titulo: string, palabra: string): boolean {
  return ` ${titulo.replace(/[^a-z0-9 ]/g, ' ')}`.includes(` ${palabra}`);
}

// Minusculas y sin tildes para comparar palabras sin importar como se escribieron
function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
