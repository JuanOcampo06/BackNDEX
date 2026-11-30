// Solo se muestran noticias de medios de Colombia: la busqueda de Google a veces trae medios de otros paises
// se acepta un medio si su dominio es colombiano (.co, .com.co, .gov.co...) o si esta en esta lista de medios colombianos con dominio .com
const MEDIOS_COLOMBIANOS_PUNTO_COM = [
  'eltiempo.com',
  'elespectador.com',
  'semana.com',
  'pulzo.com',
  'minuto30.com',
  'minuto60.com',
  'elcolombiano.com',
  'vanguardia.com',
  'elcarrocolombiano.com',
  'noticiascaracol.com',
  'noticiasrcn.com',
  'rcnradio.com',
  'bluradio.com',
  'kienyke.com',
  'lasillavacia.com',
  'cronicadelquindio.com',
  'elquindiano.com',
  'mioriente.com',
  'ifmnoticias.com',
  'hsbnoticias.com',
  'h13n.com',
  'revistamundociclistico.com',
  'federacioncolombianadeciclismo.com',
];

const DOMINIO_COLOMBIANO = /\.co$/;

// El dominio llega sin "www." ni ruta, ej: "citytv.eltiempo.com"
export function esMedioColombiano(dominio: string): boolean {
  const limpio = dominio.toLowerCase().replace(/^www\./, '');
  return DOMINIO_COLOMBIANO.test(limpio) || MEDIOS_COLOMBIANOS_PUNTO_COM.some((medio) => limpio === medio || limpio.endsWith(`.${medio}`));
}
