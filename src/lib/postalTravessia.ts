import { encode } from 'uqr';
import { ATRATIVOS_POR_ID } from '../data/catalogo';
import type { FotoRegistro } from '../types';

export async function baixar(f: FotoRegistro, slug: string, ordem: string, verso: boolean) {
  const local = ATRATIVOS_POR_ID.get(f.espaco)!;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const c = canvas.getContext('2d')!;
  const img = new Image();
  img.src = './' + f.arquivo;
  await img.decode();
  await document.fonts.ready;
  c.fillStyle = '#f9f2e1';
  c.fillRect(0,0,1080,1350);
  const tinta = '#792a18';
  c.fillStyle = tinta;
  c.font = 'bold 38px Georgia,serif';
  c.fillText('Te Amo Londrina',52,78);
  c.font = '26px monospace';
  c.textAlign = 'right';
  c.fillText('DA ESTAÇÃO À TERRA ROXA  /  ' + ordem,1028,77);
  c.textAlign = 'left';
  const escala = Math.min(976/img.naturalWidth,795/img.naturalHeight);
  const w = img.naturalWidth * escala;
  const altura = img.naturalHeight * escala;
  c.fillStyle = '#152d29';
  c.fillRect(52,120,976,796);
  c.drawImage(img,540-w/2,518-altura/2,w,altura);
  c.fillStyle = tinta;
  c.font = 'bold 88px Georgia,serif';
  c.fillText('Londrina',52,1028,755);
  c.font = '32px Georgia,serif';
  c.fillText(local.nomeCurto,54,1090,750);
  c.font = '24px monospace';
  c.fillText('Paraná  /  Brasil      ' + f.dataTexto,54,1150,735);
  const link = new URL(location.protocol === 'https:' ? location.origin : 'https://teamolondrina.com.br');
  link.searchParams.set('viagem',slug);
  if (verso) link.searchParams.set('verso','1');
  const codigo = encode(link.href,{border:4,ecc:'M'}).data;
  const modulo = Math.floor(220/codigo.length);
  codigo.forEach((linha,y) => linha.forEach((v,x) => {
    if (v) c.fillRect(1028 - (codigo.length-x)*modulo, 950+y*modulo,modulo,modulo);
  }));
  c.fillStyle = '#b66a32';
  c.fillRect(52,1200,976,3);
  c.fillStyle = tinta;
  c.font = '23px Arial,sans-serif';
  c.fillText(f.autor + '  ·  Wikimedia Commons  ·  ' + f.licenca + '  ·  Imagem redimensionada',52,1252,970);
  c.fillText(f.licencaUrl + '   /   Fonte e ficha no QR',52,1294,970);
  const arquivo = await new Promise<Blob>((resolver,rejeitar) =>
    canvas.toBlob((blob) => blob ? resolver(blob) : rejeitar(new Error('PNG indisponível')),'image/png'));
  const a = document.createElement('a');
  a.download = `londrina-${ordem}-${slug}${verso ? '-verso' : ''}.png`;
  a.href = URL.createObjectURL(arquivo);
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href),60000);
}
