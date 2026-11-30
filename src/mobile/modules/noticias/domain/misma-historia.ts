// Detecta la misma historia contada por varios medios con titulos distintos
// ej: "Cuatro motociclistas empujaron a un ciclista para robarle su bicicleta" y "Ladrones en moto empujaron a un hombre para robarle su bicicleta"
// las reglas se midieron con noticias reales de Google Noticias: las copias quedan por encima del umbral y las historias distintas por debajo

// Parte del peso de las palabras del titulo mas corto que tiene que estar tambien en el otro
const PARECIDO_MINIMO = 0.4;
// Ademas tienen que compartir al menos estas palabras: con solo una o dos en comun se juntaban historias distintas
const PALABRAS_COMUNES_MINIMAS = 3;
// Una historia grande se sigue contando varias semanas (la placa para patinetas salio en decenas de notas durante un mes),
// asi que se compara contra todo lo que trae la fuente (30 dias)
export const DIAS_MISMA_HISTORIA = 30;

// Notas del mismo dia o del siguiente se juntan con menos palabras en comun si esas palabras son poco comunes
// ej: "Tembici le debe a Bogota $5.260 millones" y "Tembici le debe $5.260 millones al Distrito"
const DIAS_MISMA_NOTICIA = 2;
const PALABRAS_COMUNES_MISMA_NOTICIA = 2;
const PARECIDO_MISMA_NOTICIA = 0.5;
// Para esa regla no cuentan las palabras que salen en casi todas las noticias: dos robos distintos del mismo dia comparten "robo" y "bici"
// ni los años, que salen en notas que no tienen nada que ver ("... historias 2026")
const GENERICAS = new Set(['robo', 'bici', 'moto', 'patineta']);
const ANIO = /^20\d\d$/;

const LARGO_MINIMO_PALABRA = 4;
// Las palabras se comparan por su comienzo: "robaron" y "robarle" cuentan como la misma
const LARGO_RAIZ = 5;

// Palabras que estan en casi todos los titulos y no dicen de que se trata la noticia
const VACIAS = new Set([
  'para', 'como', 'esta', 'este', 'estos', 'estas', 'sobre', 'entre', 'desde', 'tras', 'ante', 'donde', 'cuando', 'luego', 'hace',
  'bogota', 'colombia', 'nuevo', 'nueva', 'nuevos', 'nuevas', 'tiene', 'tienen', 'tendra', 'tendran', 'debe', 'deben', 'debera', 'deberan',
  'sera', 'seran', 'puede', 'pueden', 'quiere', 'video', 'esto', 'todo', 'todos',
]);

// Distintas formas de decir lo mismo cuentan como una sola palabra, segun como empiezan: robo, hurto, asalto y atraco son robo
// ciclovia y ciclorruta no entran en "bici" porque dicen algo mas concreto de la noticia
const SINONIMOS: [string[], string][] = [
  [['rob', 'hurt', 'asalt', 'atrac', 'quita', 'ladro'], 'robo'],
  [['bicic', 'cicli'], 'bici'],
  [['moto'], 'moto'],
  [['patin', 'monop'], 'patineta'],
];

export interface TituloComparable {
  palabras: Set<string>;
  fecha: number;
}

// Palabras importantes del titulo ya normalizado (minusculas y sin tildes)
export function palabrasImportantes(titulo: string): Set<string> {
  const palabras = new Set<string>();
  // Las cifras cuentan enteras: "$5.260" es una sola palabra y no "5" y "260"
  for (const palabra of titulo.replace(/(\d)[.,](\d)/g, '$1$2').split(/[^a-z0-9]+/)) {
    if (palabra.length < LARGO_MINIMO_PALABRA || VACIAS.has(palabra)) {
      continue;
    }
    const sinonimo = SINONIMOS.find(([comienzos]) => comienzos.some((comienzo) => palabra.startsWith(comienzo)));
    palabras.add(sinonimo === undefined ? palabra.slice(0, LARGO_RAIZ) : sinonimo[1]);
  }
  return palabras;
}

// Una palabra que sale en pocos titulos pesa mas que una que sale en todos (como "bici")
export function pesosDePalabras(titulos: TituloComparable[]): Map<string, number> {
  const apariciones = new Map<string, number>();
  for (const { palabras } of titulos) {
    for (const palabra of palabras) {
      apariciones.set(palabra, (apariciones.get(palabra) ?? 0) + 1);
    }
  }
  return new Map([...apariciones].map(([palabra, veces]) => [palabra, Math.log((titulos.length + 1) / veces)]));
}

export function esMismaHistoria(a: TituloComparable, b: TituloComparable, pesos: Map<string, number>, msPorDia: number): boolean {
  const dias = Math.abs(a.fecha - b.fecha) / msPorDia;
  if (dias >= DIAS_MISMA_HISTORIA) {
    return false;
  }
  const comunes = [...a.palabras].filter((palabra) => b.palabras.has(palabra));
  const peso = (palabras: Iterable<string>) => [...palabras].reduce((total, palabra) => total + (pesos.get(palabra) ?? 0), 0);
  const menor = Math.min(peso(a.palabras), peso(b.palabras));
  const parecido = menor > 0 ? peso(comunes) / menor : 0;
  const mismaHistoria = comunes.length >= PALABRAS_COMUNES_MINIMAS && parecido >= PARECIDO_MINIMO;
  const comunesPropias = comunes.filter((palabra) => !GENERICAS.has(palabra) && !ANIO.test(palabra)).length;
  const mismaNoticia = dias < DIAS_MISMA_NOTICIA && comunesPropias >= PALABRAS_COMUNES_MISMA_NOTICIA && parecido >= PARECIDO_MISMA_NOTICIA;
  return mismaHistoria || mismaNoticia;
}
