import { armarNoticias, CategoriaNoticia, Noticia } from '../domain/noticia';
import { FuenteNoticiasPort } from './fuente-noticias.port';

// Noticias reales de micromovilidad de medios de Colombia, clasificadas en las categorias de la app
// se puede pedir solo una categoria; sin ella llegan todas
export class ObtenerNoticiasUseCase {
  constructor(private readonly fuente: FuenteNoticiasPort) {}

  async execute(categoria?: CategoriaNoticia): Promise<{ total: number; noticias: Noticia[] }> {
    const todas = armarNoticias(await this.fuente.buscar());
    const noticias = categoria === undefined ? todas : todas.filter((noticia) => noticia.categoria === categoria);
    return { total: noticias.length, noticias };
  }
}
