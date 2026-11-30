import { NoticiaCruda } from '../domain/noticia';

export const FUENTE_NOTICIAS = Symbol('FUENTE_NOTICIAS');

// Puerto para traer noticias reales de micromovilidad sin saber de que servicio vienen
export interface FuenteNoticiasPort {
  // Si la fuente no responde devuelve las ultimas que tenia o una lista vacia, nunca lanza error
  buscar(): Promise<NoticiaCruda[]>;
}
