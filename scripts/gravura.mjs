// Matriz gráfica usada apenas durante o build. Nenhum canvas é enviado ao visitante.
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';

const fontes = {
  Livro: 'node_modules/@fontsource/fraunces/files/fraunces-latin-700-normal.woff',
  Tipo: 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff',
  Mao: 'public/fontes/caveat.woff',
};
for (const [nome, arquivo] of Object.entries(fontes)) {
  if (!GlobalFonts.registerFromPath(arquivo, nome)) throw new Error(arquivo);
}
const matriz = createCanvas(1200,630);
const ctx = matriz.getContext('2d');
const papel = '#fff1d9', sol = '#ffd087';
const svg = (nome, lado) => loadImage(Buffer.from(readFileSync('public/'+nome+'.svg','utf8')
  .replace('<svg ',`<svg width="${lado}" height="${lado}" `)));
const marca = await svg('favicon',180);
// As letras curvas do carimbo são compostas uma a uma para não depender de textPath.
const desenho = readFileSync('public/carimbo.svg','utf8').split('<g clip-path="url(#b)">')[1].split('</g>')[0];

export async function icone() {
  const tela = createCanvas(180,180);
  tela.getContext('2d').drawImage(marca,0,0,180,180);
  return tela.encode('png');
}

function texto(t, x, y, cor, fonte, tamanho, limite) {
  ctx.fillStyle = cor;
  ctx.font = tamanho+'px '+fonte;
  ctx.fillText(t,x,y,limite);
}

function titulo(t, cor) {
  let linhas;
  let tamanho = 87;
  for (; tamanho >= 39; tamanho-=2) {
    ctx.font = tamanho+'px Livro';
    linhas = [''];
    for (const s of t.split(/\s+/)) {
      const atual = linhas.at(-1);
      if (atual && ctx.measureText(atual+' '+s).width>540) linhas.push(s);
      else linhas[linhas.length-1] = atual ? atual+' '+s : s;
    }
    if (linhas.length*tamanho*1.11 <= 244) break;
  }
  linhas.forEach((s,i)=>texto(s,68,299+(i-(linhas.length-1)/2)*tamanho*1.11+tamanho*.32,cor,'Livro',tamanho,538));
}

function circulo(r, cor, fundo=false) {
  ctx.beginPath();
  ctx.arc(0,0,r,0,2*Math.PI);
  if (fundo) { ctx.fillStyle=cor; ctx.fill(); }
  else {ctx.strokeStyle=cor;ctx.stroke();}
}

function arco(s,r,inverso,cor) {
  const passo = (inverso ? -1 : 1)*2.66/s.length;
  ctx.save();
  ctx.rotate(-(s.length-1)*passo/2);
  ctx.font='13px Tipo';
  ctx.textAlign='center';
  ctx.fillStyle=cor;
  for (const ch of s) {
    ctx.fillText(ch,0,inverso ? r : -r);
    ctx.rotate(passo);
  }
  ctx.restore();
}
const matrizes = new Map();
async function selo(x,y,r,cor,nome) {
  if (!matrizes.has(cor)) {
    const svg = `<svg width="620" height="620" viewBox="0 0 160 160" fill="none" stroke="${cor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">${desenho}</svg>`;
    matrizes.set(cor, await loadImage(Buffer.from(svg)));
  }
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(.19);
  ctx.scale(r/80,r/80);
  circulo(80,papel,true);
  ctx.lineWidth=2;
  circulo(76,cor);
  circulo(54,cor);
  ctx.lineWidth=.65;
  circulo(73,cor);
  arco('TE AMO '+nome.toUpperCase(),59,false,cor);
  arco(nome==='Paraná' ? 'SUL DO BRASIL' : 'NORTE DO PARANÁ',68,true,cor);
  ctx.beginPath();
  ctx.arc(0,0,53,0,2*Math.PI);
  ctx.clip();
  ctx.drawImage(matrizes.get(cor),-80,-80,160,160);
  ctx.restore();
}

export async function imprimir({local, foto, titulo: nome, serie, etiqueta, capa=false}) {
  const tinta = local==='Londrina' ? '#7a2b1b' : '#0c3c33';
  const fundo = ctx.createLinearGradient(0,0,1200,630);
  fundo.addColorStop(0,tinta);
  fundo.addColorStop(1,local==='Londrina' ? '#4c190f' : '#062720');
  ctx.save();
  ctx.fillStyle=fundo;
  ctx.fillRect(0,0,1200,630);
  ctx.strokeStyle=sol+'65';
  ctx.lineWidth=1;
  ctx.beginPath();
  for (let i=0; i<16; i++) {
    ctx.moveTo(0,511+i*6);
    ctx.bezierCurveTo(210,426+i*7,445,669+i*6,764,465+i*7);
    ctx.quadraticCurveTo(987,342+i*7,1200,420+i*7);
  }
  ctx.stroke();
  ctx.strokeRect(22,22,1156,586);
  ctx.strokeRect(28,28,1144,574);
  texto(serie.toUpperCase(),71,92,sol,'Tipo',23,526);
  if (capa) {
    ctx.save();
    ctx.translate(81,247);
    ctx.rotate(-.1);
    texto('Te Amo',0,0,sol,'Mao',100,480);
    ctx.restore();
    texto(local,61,371,papel,'Livro',local==='Londrina'?118:148,546);
  } else titulo(nome,papel);
  texto(etiqueta,72,455,sol,'Mao',42,532);
  texto(capa ? 'teamo'+(local==='Londrina'?'londrina':'parana')+'.com.br' : 'Te Amo '+local,71,573,papel,'Tipo',24,530);
  if (foto) {
    const img = await loadImage('public/'+foto.arquivo);
    const s = Math.max(480/img.width,480/img.height);
    ctx.save();
    ctx.translate(883,303);
    ctx.beginPath();
    ctx.arc(0,0,240,Math.PI,Math.PI*2);
    ctx.lineTo(240,240);
    ctx.lineTo(-240,240);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,-img.width*s/2,-img.height*s/2,img.width*s,img.height*s);
    ctx.restore();
    ctx.strokeStyle=sol;
    ctx.lineWidth=3;
    ctx.stroke();
    ctx.restore();
    await selo(1094,498,68,tinta,local);
    texto(foto.autor+' · '+foto.licenca+' · recorte',642,581,papel,'Tipo',16,500);
  } else {
    // Sem fotografia licenciada, usar somente a xilogravura da coleção.
    await selo(898,310,212,tinta,local);
  }
  ctx.restore();
  return capa ? matriz.encode('png') : matriz.encode('jpeg',84);
}
