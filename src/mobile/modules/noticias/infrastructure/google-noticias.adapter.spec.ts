import { noticiasDelRss } from './google-noticias.adapter';

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>Casco y placa: reglas para patinetas en Bogot&#225; - El Tiempo</title>
<link>https://news.google.com/rss/articles/abc</link><guid isPermaLink="false">abc</guid>
<pubDate>Wed, 04 Nov 2026 08:00:00 GMT</pubDate><source url="https://www.eltiempo.com">El Tiempo</source></item>
<item><title>Sin fecha</title><link>https://news.google.com/rss/articles/x</link></item>
</channel></rss>`;

describe('noticiasDelRss', () => {
  it('lee titulo sin el medio al final, medio, enlace y fecha, e ignora las incompletas', () => {
    expect(noticiasDelRss(RSS)).toEqual([
      {
        id: 'abc',
        titulo: 'Casco y placa: reglas para patinetas en Bogotá',
        fuente: 'El Tiempo',
        dominio: 'eltiempo.com',
        url: 'https://news.google.com/rss/articles/abc',
        publicadoEn: new Date('2026-11-04T08:00:00Z'),
      },
    ]);
  });
});
