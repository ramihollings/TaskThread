import {coverImage, parseFeed} from '../feed';

const source = {name: 'Science', url: 'https://journal.example/rss.xml'};
const item = (markup: string) =>
  parseFeed(
    '<rss><channel><item><title>Research</title><link>/stories/1</link>' +
      markup +
      '</item></channel></rss>',
    source,
  )[0];

it('prefers a cover-sized Media RSS image to a thumbnail or a huge original', () => {
  expect(
    item(`
      <media:group>
        <media:thumbnail url="small.jpeg" width="128" />
        <media:content url="print.jpg" width="3600" height="2100"/>
        <media:content url="//cdn.example/wide.png?w=1200&amp;h=675" width="1200" type="image/png"/>
        <media:content url="movie" medium="video"/>
      </media:group>
    `).image,
  ).toBe('https://cdn.example/wide.png?w=1200&h=675');
});

it('uses a video poster, nested thumbnail or iTunes cover without loading media', () => {
  expect(
    item(
      '<media:content medium="video" url="/movie"><media:thumbnail url="/poster.jpg"/></media:content>',
    ).image,
  ).toBe('https://journal.example/poster.jpg');
  expect(item('<itunes:image href="cover.jpg"/>').image).toBe(
    'https://journal.example/stories/cover.jpg',
  );
  expect(
    item(
      '<enclosure url="/news.mp3" type="audio/mpeg"/><image><url>/episode.webp</url></image>',
    ).image,
  ).toBe('https://journal.example/episode.webp');
});

it('reads responsive and lazy images, skips trackers and keeps a text fallback', () => {
  const story = item(`<content:encoded><![CDATA[
    <p>Research &amp; discoveries</p>
    <img src="/spy" width="1" height="1">
    <img src="/pixel.gif">
    <img src="/placeholder.png" data-srcset="/s.jpg 300w, /m.jpg 1024w, /l.jpg 2048w">
  ]]></content:encoded>`);
  expect(story.image).toBe('https://journal.example/m.jpg');
  expect(story.summary).toBe('Research & discoveries');
  expect(
    item(
      '<description><![CDATA[<img src="/blank.png" data-original=/art.jpg>]]></description>',
    ).image,
  ).toBe('https://journal.example/art.jpg');
});

it('handles Atom XHTML and explicit XML bases', () => {
  const [entry] = parseFeed(
    `
    <feed xml:base="https://updates.example/archive/">
      <entry xml:base="papers/"><title>Reading</title>
        <link href="study"/>
        <summary>Short version</summary>
        <content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml">
          <figure><img src="covers/chart.jpg" /></figure>
        </div></content>
      </entry>
    </feed>`,
    source,
  );
  expect(entry).toMatchObject({
    url: 'https://updates.example/archive/papers/study',
    image: 'https://updates.example/archive/papers/covers/chart.jpg',
    summary: 'Short version',
  });
});

it('skips unsafe or unsupported previews before considering subsequent candidates', () => {
  expect(
    item(`
    <enclosure type="image/svg+xml" url="/art.svg"/>
    <media:thumbnail url="http://unsafe.example/image.jpg"/>
    <description><![CDATA[
      <script>var img = '<img src="https://ignore.example/">'</script>
      <img src="data:image/png;base64,bad">
      <img src="https://user:pw@private.example/b.jpg">
      <picture><source srcset="https://static.example/real.webp 1x, https://static.example/hd.webp 2x"></picture>
    ]]></description>
  `).image,
  ).toBe('https://static.example/hd.webp');
  expect(
    item('<description><![CDATA[<img src="/tracker" height=1>]]></description>')
      .image,
  ).toBe('');
});

it('uses a video poster rather than its stream and ignores hidden inline art', () => {
  expect(
    item(
      '<description><![CDATA[<video src="/stream" poster="/cover.jpg"/>]]></description>',
    ).image,
  ).toBe('https://journal.example/cover.jpg');
  expect(
    coverImage({src: '/analytics', style: 'display: none'}, source.url),
  ).toBe('');
  expect(coverImage({srcset: '/cover.png'}, source.url)).toBe(
    'https://journal.example/cover.png',
  );
});

it('never resolves an inline data payload or fragment against the article URL', () => {
  expect(
    coverImage(
      {srcset: 'data:image/png;base64,AAAA 1x', src: '#photo'},
      source.url,
    ),
  ).toBe('');
});
