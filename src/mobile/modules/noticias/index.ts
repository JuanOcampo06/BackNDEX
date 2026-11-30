// Unica puerta del modulo y lo unico que el BFF puede importar de aqui
export { NoticiasModule } from './noticias.module';
export { CATEGORIAS_NOTICIA } from './domain/noticia';
export type { CategoriaNoticia, Noticia } from './domain/noticia';
export { ObtenerNoticiasUseCase } from './application/obtener-noticias.use-case';
export { FUENTE_NOTICIAS } from './application/fuente-noticias.port';
export type { FuenteNoticiasPort } from './application/fuente-noticias.port';
