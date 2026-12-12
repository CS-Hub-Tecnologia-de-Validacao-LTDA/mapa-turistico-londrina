// Pré-renderização dos links. Executar depois do Vite, sem servidor, API ou fetch externo.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { lugaresDaEdicao } from './lugares.mjs';
import { miniaturas } from './miniaturas.mjs';
import { atlas } from './atlas.mjs';
import { passeios } from './passeios.mjs';
import { imprimir } from './gravura.mjs';
import assert from 'node:assert/strict';

const ler = n => JSON.parse(readFileSync('src/data/'+n+'.json','utf8'));
const h = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pagina = readFileSync('dist/index.html','utf8');
const ld = pagina.includes('data-atlas="londrina"');
const local = ld ? 'Londrina' : 'Paraná';
const dominio = ld ? 'https://teamolondrina.com.br' : 'https://teamoparana.com.br';
const fotos = new Map(ler('fotos').fotos.map(f=>[f.id,f]));
const lugares = new Map(ler('atrativos').map(a=>[a.id,a]));
const primeiro = id => fotos.get(lugares.get(id)?.fotoPrincipal);
const links = new Set(['/']);
const modelo = pagina.replace(/<main id="edicao">[\s\S]*?<\/main>/,'')
  .replace('<head>', '<head>\n    <base href="/" />');
const raiz = 'dist/previas';
mkdirSync(raiz,{recursive:true});

async function publicar(tipo, slug, serie, titulo, descricao, etiqueta, foto, {verso=false,html='',estilo='',chamada=titulo}={}) {
  const indice = ['passeios','atlas','lugares','bussola'].includes(tipo) && slug === '';
  if (!indice) assert.match(slug,/^[a-z0-9_-]+$/);
  assert(titulo && descricao && etiqueta, [tipo,slug,titulo,descricao,etiqueta].join(' '));
  const path = indice ? '/'+tipo+'/' : '/'+tipo+'/'+slug+(verso?'/verso/':'/');
  assert(!links.has(path),path);
  links.add(path);
  const destino = tipo+'='+slug+(verso?'&verso=1':'');
  const imagem = await imprimir({local, foto, serie, etiqueta, titulo:chamada});
  assert(imagem[0]===255 && imagem[1]===216 && imagem.length < 1024*1024,path);
  const hash = createHash('sha256').update(imagem).digest('hex').slice(0,14);
  writeFileSync(raiz+'/'+hash+'.jpg',imagem);
  const url = dominio+path;
  const arte = dominio+'/previas/'+hash+'.jpg';
  const alt = foto ? foto.legenda+' · '+foto.autor+' · '+foto.licenca+' · recorte' : 'Carimbo ilustrado do Te Amo '+local+' · '+titulo;
  const nome = titulo+' — Te Amo '+local;
  const resumo = descricao.length>220 ? descricao.slice(0,216).replace(/\s+\S*$/,'')+'…' : descricao;
  const campos = {
    description:resumo, 'og:description':resumo,'twitter:description':resumo,
    'og:title':nome,'twitter:title':nome,'og:type':'article','og:url':url,
    'og:image':arte,'og:image:secure_url':arte,'twitter:image':arte,'og:image:type':'image/jpeg',
    'og:image:alt':alt,'twitter:image:alt':alt,
  };
  let doc = modelo.replace(/<title>.*?<\/title>/,()=>'<title>'+h(nome)+'</title>')
    .replace(/<link rel="canonical" href="[^"]*"/,'<link rel="canonical" href="'+url+'"')
    .replace(/(<meta (?:property|name)="([^"]+)" content=")[^"]*"/g,
      (tag,antes,k)=>Object.hasOwn(campos,k) ? antes+h(campos[k])+'"' : tag);
  if (foto) doc = doc.replace('</head>',()=>`<link rel="license" href="${h(foto.licencaUrl)}" />
    <meta name="credit" content="${h(foto.autor+' · '+foto.origem)}" />
  </head>`);
  // Os fragmentos do SVG (contorno, lente e hachura) pertencem ao próprio atlas.
  // Só os arquivos do Vite, ícones e fontes precisam partir da raiz.
  if (['atlas','lugar','lugares','bussola'].includes(tipo)) {
    doc=doc.replace('<base href="/" />','').replaceAll('href="./','href="/').replaceAll('src="./','src="/');
    assert(!doc.includes('<base '), 'O desenho deve referenciar a própria página');
  }
  if (estilo) doc=doc.replace('</head>',()=>`<link rel="stylesheet" href="${h(estilo)}" /></head>`);
  if (html) {
    doc = doc.replace(/<body>[\s\S]*?<\/body>/,()=>'<body>'+html+'</body>');
    assert(!doc.includes('id="app"'));
  } else {
    doc = doc.replace('</head>',`<meta name="destino" content="${h(destino)}" />\n  </head>`)
      .replace('<body>',()=>`<body><noscript><h1>${h(titulo)}</h1><p>${h(descricao)}</p>
        ${foto?`<p><img src="/${h(foto.arquivo)}" width="310" alt="${h(foto.legenda)}"><br><a href="${h(foto.origem)}">${h(foto.autor)}</a> · <a href="${h(foto.licencaUrl)}">${h(foto.licenca)}</a></p>`:''}
        <p>Ative o JavaScript para abrir o mapa. <a href="/">Voltar à capa</a></p></noscript>`);
  }
  assert(doc.includes('property="og:image" content="'+arte+'"') && doc.includes('href="'+url+'"') && !doc.includes('class="frontispicio"'),path);
  mkdirSync('dist'+path,{recursive:true});
  writeFileSync('dist'+path+'index.html',doc);
}

await miniaturas(fotos.values());
await lugaresDaEdicao({ler,h,fotos,lugares,publicar,ld,dominio,local});
for (const r of ler('roteiros')) {
  await publicar('roteiro',r.id,'Roteiros  /  '+local,r.nome,r.subtitulo,r.paradas.length+' paradas',r.paradas.map(primeiro).find(Boolean));
}
for (const f of fotos.values()) {
  const a = lugares.get(f.espaco);
  await publicar('foto',f.id,'Fotografias  /  '+(a.cidade || local),f.legenda,f.legenda+' · '+f.autor+' · '+f.dataTexto,f.dataTexto,f,{chamada:a.nomeCurto || a.nome});
}
for (const e of ler('travessia')) {
  for (const id of [e.foto,e.outra].filter(Boolean)) {
    const verso = id !== e.foto;
    const f = fotos.get(id);
    const a = lugares.get(f.espaco);
    const assunto = verso ? a.nomeCurto : e.assunto;
    await publicar('viagem',e.slug,ld?'Da estação à terra roxa':'Do cais aos trilhos',
      (e.titulo || a.cidade)+' · '+assunto,verso ? e.reverso : e.texto,assunto,f,{verso,chamada:e.titulo || a.cidade});
  }
}
for (const e of ler('olhares')) {
  await publicar('olhares',e.slug,'Dois olhares',e.titulo,e.pergunta,e.imagens.map(i=>i.cidade).join(' e '),fotos.get(e.imagens[ld?1:0].id));
}

if (ld) {
  const { memorias } = await import('./memorias.mjs');
  await memorias({ler,h,fotos,lugares,publicar});
}

await atlas({ler,h,fotos,lugares,publicar,ld,dominio,local});
await passeios({ler,h,fotos,lugares,publicar,ld,dominio,local});

for (const m of pagina.matchAll(/href="(\/[a-z-]+\/[^"]+)"/g)) {
  const path = m[1].split('?')[0];
  assert(links.has(path) || existsSync('dist'+path), 'Link ausente na capa '+path);
}
writeFileSync('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
  [...links].map(k=>'<url><loc>'+dominio+k+'</loc></url>').join('\n')+'\n</urlset>\n');
writeFileSync('dist/robots.txt','User-agent: *\nAllow: /\nSitemap: '+dominio+'/sitemap.xml\n');
console.log(links.size+' páginas publicáveis em '+local);
