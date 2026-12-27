/** The learn readers' fixtures that are files: written here so that every known answer can be read. No real company's material. */
import zlib from 'node:zlib';

export function png(w: number, h: number, at: (x: number, y: number) => number[]): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(at(x, y), y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (type: string, data: Buffer) => { const o = Buffer.alloc(data.length + 12); o.writeUInt32BE(data.length, 0); o.write(type, 4, 'latin1'); data.copy(o, 8); o.writeUInt32BE(zlib.crc32(o.subarray(4, 8 + data.length)), 8 + data.length); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function noise() { let n = 7; return (most: number) => Math.floor(((n = (n * 16807) % 2147483647) / 2147483647) * most); }
/** An orange photograph, no two pixels alike. */
export const photo = (): Buffer => { const r = noise(); return png(48, 32, (x, y) => [230 - y * 2 + r(20), 90 + x + r(40), 20 + r(30)]); };
/** 60% paper, 25% navy, 10% blue painted flat; 5% speckle. */
export const picture = (): Buffer => { const r = noise(); return png(200, 100, (x) => (x < 120 ? [244, 246, 248] : x < 170 ? [16, 49, 79] : x < 190 ? [11, 95, 255] : [r(256), r(256), r(256)])); };

export function zip(parts: Record<string, string | Buffer>): Buffer {
  const files: Buffer[] = [], list: Buffer[] = []; let at = 0;
  for (const [name, body] of Object.entries(parts)) {
    const data = Buffer.from(body as string), packed = zlib.deflateRawSync(data), n = Buffer.from(name), head = Buffer.alloc(30), entry = Buffer.alloc(46), crc = zlib.crc32(data);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8); head.writeUInt32LE(crc, 14); head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(at, 42);
    files.push(head, n, packed); list.push(entry, n); at += 30 + n.length + packed.length;
  }
  const table = Buffer.concat(list), end = Buffer.alloc(22), count = Object.keys(parts).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(table.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...files, table, end]);
}

const A = 'xmlns:a="a" xmlns:p="p" xmlns:r="r"';
const rels = (...links: [id: string, type: string, target: string][]) => `<Relationships>${links.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const THEME = `<a:theme xmlns:a="a" name="Harbour"><a:themeElements><a:clrScheme name="Harbour">${Object.entries({ dk1: '14202B', lt1: 'F4F6F8', dk2: '10314F', lt2: 'E3EAF0', accent1: '0B5FFF', accent2: 'FFB800', accent3: '00FF7F' }).map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join('')}</a:clrScheme><a:fontScheme name="x"><a:majorFont><a:latin typeface="Harbour Serif" pitchFamily="18"/></a:majorFont><a:minorFont><a:latin typeface="Harbour Sans" pitchFamily="34"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`;
const emu = (px: number) => px * 9525;
const box = (x: number, y: number, w: number, h: number) => `<a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>`;
const sheet = (root: string, inside: string, bg = '') => `<p:${root} ${A}><p:cSld>${bg}<p:spTree>${inside}</p:spTree></p:cSld>${root === 'sldMaster' ? '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1"/><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4400" b="1"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle></p:txStyles>' : ''}</p:${root}>`;
const shape = (at: string, geometry: string, fill: string, words = '') => `<p:sp><p:nvSpPr><p:cNvPr id="1" name="x"/></p:nvSpPr><p:spPr>${at}${geometry}${fill}</p:spPr>${words && `<p:txBody><a:p><a:r><a:rPr sz="1800"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:rPr><a:t>${words}</a:t></a:r></a:p></p:txBody>`}</p:sp>`;

/** A 1280 x 720 slide: a quarter of it is an accent panel with a 24 px corner; slide 2 is shown before slide 1 and is navy. */
export const pptx = (): Buffer => zip({
  'ppt/presentation.xml': `<p:presentation ${A}><p:sldIdLst><p:sldId id="1" r:id="two"/><p:sldId id="2" r:id="one"/></p:sldIdLst><p:sldSz cx="${emu(1280)}" cy="${emu(720)}"/></p:presentation>`,
  'ppt/_rels/presentation.xml.rels': rels(['one', 'slide', 'slides/slide1.xml'], ['two', 'slide', 'slides/slide2.xml']),
  'ppt/theme/theme1.xml': THEME,
  'ppt/slideMasters/slideMaster1.xml': sheet('sldMaster', `<p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>${box(60, 40, 900, 90)}</p:spPr></p:sp>`, '<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>'),
  'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels(['t', 'theme', '../theme/theme1.xml']),
  'ppt/slideLayouts/slideLayout1.xml': sheet('sldLayout', ''),
  'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels(['m', 'slideMaster', '../slideMasters/slideMaster1.xml']),
  'ppt/slides/slide1.xml': sheet('sld', `<p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:p><a:r><a:t>Berths and tides</a:t></a:r></a:p></p:txBody></p:sp>${shape(box(60, 200, 640, 360), '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 6667"/></a:avLst></a:prstGeom>', '<a:solidFill><a:schemeClr val="accent1"/></a:solidFill>', 'Twelve vessels are due')}${shape(box(800, 200, 300, 100), '<a:prstGeom prst="rect"/>', '<a:solidFill><a:schemeClr val="accent1"><a:lumMod val="50000"/></a:schemeClr></a:solidFill>')}<p:graphicFrame><p:xfrm><a:off x="${emu(800)}" y="${emu(400)}"/><a:ext cx="${emu(400)}" cy="${emu(80)}"/></p:xfrm><a:graphic><a:graphicData><a:tbl><a:tblGrid><a:gridCol w="${emu(400)}"/></a:tblGrid><a:tr h="${emu(40)}"><a:tc><a:txBody><a:p><a:r><a:rPr b="1" sz="1400"/><a:t>Vessel</a:t></a:r></a:p></a:txBody><a:tcPr><a:solidFill><a:schemeClr val="bg2"/></a:solidFill></a:tcPr></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`),
  'ppt/slides/_rels/slide1.xml.rels': rels(['l', 'slideLayout', '../slideLayouts/slideLayout1.xml']),
  'ppt/slides/slide2.xml': sheet('sld', '', '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="10314F"/></a:solidFill></p:bgPr></p:bg>'),
  'ppt/slides/_rels/slide2.xml.rels': rels(['l', 'slideLayout', '../slideLayouts/slideLayout1.xml']),
});

/** A Word page with a title, a heading, a table and one rounded drawing of 400 x 100 px with a 10 px corner. */
export const docx = (): Buffer => zip({
  'word/document.xml': `<w:document xmlns:w="w" xmlns:a="a" xmlns:wp="wp" xmlns:wps="wps"><w:body><w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Harbour report</w:t></w:r></w:p><w:p><w:r><w:t>All moorings were in use this week.</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:fill="10314F"/></w:tcPr><w:p><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:t>Vessel</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Tern</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:drawing><wp:inline><wp:extent cx="${emu(400)}" cy="${emu(100)}"/><a:graphic><a:graphicData><wps:wsp><wps:spPr><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="FFB800"/></a:solidFill></wps:spPr></wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p><w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>`,
  'word/_rels/document.xml.rels': rels(['t', 'theme', 'theme/theme1.xml'], ['s', 'styles', 'styles.xml']),
  'word/theme/theme1.xml': THEME,
  'word/styles.xml': '<w:styles xmlns:w="w"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:asciiTheme="majorHAnsi"/><w:b/><w:color w:val="0B5FFF" w:themeColor="accent1"/><w:sz w:val="56"/></w:rPr></w:style></w:styles>',
});

/** Two 960 x 720 px pages. Page 1: a navy band, a blue box with a 12 px corner, a title. Page 2: all navy. `scan` is a page that is only a picture. */
export function pdf({ scan = false } = {}): Buffer {
  const r = 9, k = r * 0.5523, [x, y, w, h] = [90, 180, 300, 150];
  const rounded = `${x + r} ${y} m ${x + w - r} ${y} l ${x + w - r + k} ${y} ${x + w} ${y + r - k} ${x + w} ${y + r} c ${x + w} ${y + h - r} l ${x + w} ${y + h - r + k} ${x + w - r + k} ${y + h} ${x + w - r} ${y + h} c ${x + r} ${y + h} l ${x + r - k} ${y + h} ${x} ${y + h - r + k} ${x} ${y + h - r} c ${x} ${y + r} l ${x} ${y + r - k} ${x + r - k} ${y} ${x + r} ${y} c h f`;
  const navy = '0.0627 0.1922 0.3098 rg', one = `0.9569 0.9647 0.9725 rg 0 0 720 540 re f ${navy} 0 486 720 54 re f 0.0431 0.3725 1 rg ${rounded} BT /F1 36 Tf ${navy} 90 400 Td (Berths and tides) Tj /F2 12 Tf 0 -30 Td (Twelve vessels are due before noon today) Tj ET`;
  const image = png(8, 8, () => [200, 190, 180]);
  const pages = scan ? ['q 720 0 0 540 0 0 cm /I Do Q BT 3 Tr /F2 12 Tf 90 400 Td (hidden words) Tj ET'] : [one, `${navy} 0 0 720 540 re f`];
  const widths = Array(95).fill(500).join(' '), font = (name: string, about: number) => `<</Type/Font/Subtype/TrueType/BaseFont/${name}/FirstChar 32/LastChar 126/Widths[${widths}]/FontDescriptor ${about} 0 R/Encoding/WinAnsiEncoding>>`;
  const objects: (string | Buffer)[] = [
    '<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/MediaBox[0 0 720 540]/Kids[${pages.map((_, i) => `${20 + i} 0 R`).join(' ')}]/Count ${pages.length}/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<</I 7 0 R>>>>>>`,
    font('ABCDEF+HarbourSerif-Bold', 5), font('Helvetica', 6), '<</Type/FontDescriptor/FontName/HarbourSerif-Bold/Flags 34>>', '<</Type/FontDescriptor/FontName/Helvetica/Flags 32>>',
    `<</Subtype/Image/Width 8/Height 8/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/FlateDecode/DecodeParms<</Predictor 15/Colors 3/Columns 8>>/Length ${image.readUInt32BE(33)}>>\nstream\n${image.toString('latin1', 41, 41 + image.readUInt32BE(33))}\nendstream`,
  ];
  let out = '%PDF-1.7\n'; const at: [number, number][] = [];
  const add = (id: number, body: string | Buffer) => { at.push([id, out.length]); out += `${id} 0 obj\n${body.toString()}\nendobj\n`; };
  objects.forEach((o, i) => add(i + 1, o));
  pages.forEach((p, i) => { const data = zlib.deflateSync(Buffer.from(p)); add(20 + i, `<</Type/Page/Parent 2 0 R/Contents ${30 + i} 0 R>>`); add(30 + i, `<</Filter/FlateDecode/Length ${data.length}>>\nstream\n${data.toString('latin1')}\nendstream`); });
  const start = out.length;
  out += `xref\n${at.map(([id, from]) => `${id} 1\n${String(from).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Root 1 0 R/Size 40>>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
