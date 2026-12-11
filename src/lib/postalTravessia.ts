import { encode } from 'uqr';
import { ATRATIVOS_POR_ID } from '../data/catalogo';
import type { FotoRegistro } from '../types';

const londrina = document.documentElement.dataset.atlas === 'londrina';
const tinta = londrina ? '#822f1d' : '#123f36';
const rubrica = londrina ? '#185c48' : '#a43e20';
const papel = londrina ? '#fff3df' : '#faf4e5';
const host = londrina ? 'teamolondrina.com.br' : 'teamoparana.com.br';

function ondulacoesDoCarimbo(c: CanvasRenderingContext2D) {
  c.save();
  c.globalAlpha = .64;
  c.lineWidth = 2;
  c.strokeStyle = tinta;
  for (let n=0;n<4;n++) {
    const y = 83 + n*12;
    c.beginPath();
    c.moveTo(685,y);
    for (let i=0;i<4;i++) {
      const x = 685+i*58;
      c.bezierCurveTo(x+22,y-22,x+36,y+19,x+58,y);
    }
    c.stroke();
  }
  c.restore();
}

export async function baixar(f:FotoRegistro,slug:string,ordem:string,verso:boolean) {
  const local = ATRATIVOS_POR_ID.get(f.espaco)!;
  const cidade = 'cidade' in local ? String(local.cidade) : 'Londrina';
  const canvas = document.createElement('canvas');
  canvas.width=1080;
  canvas.height=1350;
  const c = canvas.getContext('2d')!;
  const img = new Image();
  img.src='./'+f.arquivo;
  const selo = new Image();
  selo.src='./carimbo.svg';
  // A foto e os créditos são indispensáveis. A perda de um ornamento não impede o download.
  const [ ,comSelo ] = await Promise.all([
    img.decode(), selo.decode().then(()=>true,()=>false),
    document.fonts.load('600 60px Caveat').catch(()=>[]),
  ]);
  c.fillStyle=papel;
  c.fillRect(0,0,1080,1350);
  c.lineWidth=1.5;
  c.strokeStyle=tinta;
  c.strokeRect(23,23,1034,1304);
  c.fillStyle=tinta;
  c.font='bold 48px Georgia,serif';
  c.fillText(londrina?'Te Amo Londrina':'Te Amo Paraná',60,103,440);
  c.font='22px monospace';
  c.fillText('Nº '+ordem+' / 08',510,100);

  // A imagem cabe inteira no papel. Não há recorte nem cobertura sobre a obra.
  const escala=Math.min(936/img.naturalWidth,708/img.naturalHeight);
  const w=img.naturalWidth*escala, altura=img.naturalHeight*escala;
  const y=555-altura/2;
  c.save();
  c.fillStyle='#fffef9';
  c.shadowColor='#45260045';
  c.shadowBlur=15;
  c.shadowOffsetY=5;
  c.fillRect(528-w/2,y-12,w+24,altura+24);
  c.restore();
  c.drawImage(img,540-w/2,y,w,altura);
  if(comSelo) {
    c.save();
    c.translate(935,106);
    c.rotate(.21);
    c.drawImage(selo,-78,-78,156,156);
    c.restore();
  }
  ondulacoesDoCarimbo(c);
  c.fillStyle=rubrica;
  c.font='600 61px Caveat,Georgia,serif';
  c.save();
  c.translate(58,208);
  c.rotate(-.036);
  c.fillText(londrina?'Da estação à terra roxa':'Do cais aos trilhos',0,-24,600);
  c.restore();
  c.fillStyle=tinta;
  c.font='bold 86px Georgia,serif';
  c.fillText(cidade,55,1024,715);
  c.font='600 48px Caveat,Georgia,serif';
  c.fillStyle=rubrica;
  c.fillText(local.nomeCurto,60,1090,715);
  c.fillStyle=tinta;
  c.font='23px monospace';
  c.fillText('Paraná, Brasil   /   '+(f.id==='sms-pery-historico'?'Década de 1920':f.dataTexto),60,1150,711);

  // O cartão impresso sempre volta ao domínio público, inclusive se foi gerado numa prévia.
  const link=new URL('https://'+host);
  link.searchParams.set('viagem',slug);
  if(verso) link.searchParams.set('verso','1');
  const codigo=encode(link.href,{border:4,ecc:'M'}).data;
  const modulo=Math.floor(225/codigo.length);
  codigo.forEach((linha,y)=>linha.forEach((v,x)=>{
    if(v)c.fillRect(1018-(codigo.length-x)*modulo,943+y*modulo,modulo,modulo);
  }));
  c.save();
  c.setLineDash([8,7]);
  c.beginPath(); c.moveTo(55,1187); c.lineTo(1025,1187); c.stroke();
  c.restore();
  c.font='22px Arial,sans-serif';
  c.fillText(f.autor+'  ·  '+f.acervo+'  ·  '+f.licenca+'  ·  Imagem redimensionada',60,1233,950);
  c.fillText(f.licencaUrl+'   /   Fonte e ficha no QR',60,1276,950);
  const arquivo=await new Promise<Blob>((resolver,rejeitar)=>
    canvas.toBlob(blob=>blob?resolver(blob):rejeitar(new Error('PNG indisponível')),'image/png'));
  const a=document.createElement('a');
  a.download=`${londrina?'londrina':'parana'}-${ordem}-${slug}${verso?'-verso':''}.png`;
  a.href=URL.createObjectURL(arquivo);
  a.click();
  window.setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
