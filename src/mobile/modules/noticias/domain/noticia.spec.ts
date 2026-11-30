import { esMedioColombiano } from './medios-colombianos';
import { armarNoticias, NoticiaCruda } from './noticia';

const cruda = (id: string, titulo: string, dia: number, dominio = 'eltiempo.com'): NoticiaCruda => ({
  id,
  titulo,
  fuente: 'Medio',
  dominio,
  url: `https://ejemplo.co/${id}`,
  publicadoEn: new Date(Date.UTC(2026, 10, dia, 12)),
});

const ids = (crudas: NoticiaCruda[]) =>
  armarNoticias(crudas)
    .map((n) => n.id)
    .sort();

describe('armarNoticias', () => {
  it('clasifica por el titulo en seguridad, movilidad u otras', () => {
    const noticias = armarNoticias([
      cruda('a', 'Aumentan los robos de bicicletas en Chapinero', 20),
      cruda('a2', 'Violento asalto a un ciclista en Barrios Unidos', 20),
      cruda('b', 'Muere ciclista atropellado en la Avenida Boyacá', 19),
      cruda('c', 'Casco, luces y placa: las nuevas reglas para patinetas en Bogotá', 18),
      cruda('d', 'Abren nuevo tramo de ciclorruta en la Calle 26', 17),
      cruda('e', 'Festival de la bicicleta llega a Bogotá este domingo', 16),
      cruda('f', 'Concejo aprobó el plan de bicicletas para colegios', 15),
    ]);

    expect(noticias.map((n) => [n.id, n.categoria, n.tema])).toEqual([
      ['a', 'seguridad', 'Robos'],
      ['a2', 'seguridad', 'Robos'],
      ['b', 'seguridad', 'Siniestros'],
      ['c', 'seguridad', 'Seguridad vial'],
      ['d', 'movilidad', 'Ciclorrutas'],
      ['e', 'otras', 'General'],
      ['f', 'otras', 'General'],
    ]);
  });

  it('quita las que no son de micromovilidad y deja las mas recientes primero', () => {
    const noticias = armarNoticias([
      cruda('vieja', 'Tembici amplía sus estaciones', 1),
      cruda('otra', 'Sube el precio del dólar', 20),
      cruda('nueva', 'Nuevas reglas para bicicletas eléctricas', 15),
    ]);

    expect(noticias.map((n) => n.id)).toEqual(['nueva', 'vieja']);
    expect(noticias[0]).toMatchObject({ categoria: 'movilidad', tema: 'Normas', publicadoEn: '2026-11-15T12:00:00.000Z' });
  });

  it('solo deja medios colombianos', () => {
    expect(
      ids([
        cruda('el-tiempo', 'Robo de bicicleta en Suba', 20, 'citytv.eltiempo.com'),
        cruda('caracol', 'Nueva ciclorruta en Kennedy', 20, 'caracol.com.co'),
        cruda('alcaldia', 'Ciclovía de este domingo', 20, 'bogota.gov.co'),
        cruda('uruguay', 'Ciclista uruguayo recorre América en bici', 20, 'uruguayaldia.com.uy'),
        cruda('peru', 'Lima estrena ciclovías', 20, 'elcomercio.pe'),
        cruda('espana', 'Madrid prohíbe patinetes', 20, 'elpais.com'),
      ]),
    ).toEqual(['alcaldia', 'caracol', 'el-tiempo']);
    expect(esMedioColombiano('www.semana.com')).toBe(true);
    expect(esMedioColombiano('infobae.com')).toBe(false);
  });

  it('la misma historia contada por varios medios sale una sola vez, la mas reciente', () => {
    expect(
      ids([
        cruda('robo-1', 'Cuatro motociclistas empujaron a un ciclista para robarle su bicicleta en el norte de Bogotá', 24),
        cruda('robo-2', 'Ladrones en motocicleta empujaron a un hombre para robarle su bicicleta en el norte de Bogotá', 23),
        cruda('robo-3', 'Cuatro motociclistas empujaron a ciclista y robaron su bicicleta en Bogotá', 23),
        cruda('placa-1', 'Bicicletas y patinetas eléctricas tendrán placa obligatoria en Colombia desde 2027', 10),
        cruda('placa-2', 'Patinetas eléctricas en Colombia tendrán placa obligatoria desde 2027', 8),
        cruda('placa-3', 'Placa obligatoria para bicicletas y patinetas eléctricas: nuevas reglas', 6),
      ]),
    ).toEqual(['placa-1', 'robo-1']);
  });

  it('no junta historias distintas aunque se parezcan', () => {
    expect(
      ids([
        cruda('empujaron', 'Cuatro motociclistas empujaron a un ciclista para robarle su bicicleta en el norte', 24),
        cruda('destornillador', 'Atacan con un destornillador a un ciclista para robarle su bicicleta en Suba', 23),
        cruda('tembici', 'Tembici le debe a Bogotá $5.260 millones por uso del espacio público', 13),
        cruda('salitre', 'Alcalde recorrió El Salitre, donde se realizaron obras de ciclorruta y espacio público', 13),
      ]),
    ).toEqual(['destornillador', 'empujaron', 'salitre', 'tembici']);
  });

  it('la misma noticia el mismo dia con pocas palabras en comun sale una vez, y de la Ciclovia de cada domingo queda la mas reciente', () => {
    expect(
      ids([
        cruda('tembici-1', 'Tembici le debe a Bogotá $5.260 millones por uso del espacio público', 13),
        cruda('tembici-2', 'Tembici le debe $5.260 millones al Distrito de Bogotá', 13),
        cruda('ciclovia-22', 'Ciclovía de Bogotá este 22 de noviembre: actividades deportivas y bienestar', 21),
        cruda('ciclovia-8', 'Ciclovía de Bogotá este 8 de noviembre: actividades deportivas y bienestar', 7),
        cruda('escuela', 'Escuela de la Bici celebra diez años en Bogotá Ciclovía historias 2026', 21),
      ]),
    ).toEqual(['ciclovia-22', 'escuela', 'tembici-1']);
  });
});
