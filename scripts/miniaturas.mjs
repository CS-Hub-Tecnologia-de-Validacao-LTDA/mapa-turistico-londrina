import {createCanvas,loadImage} from '@napi-rs/canvas';
import {mkdirSync,writeFileSync} from 'node:fs';

export async function miniaturas(fotos) {
  mkdirSync('dist/fotos/thumbs', {recursive:true});
  for (const f of fotos) {
    const imagem = await loadImage('public/' + f.arquivo);
    const largura = Math.min(imagem.width, 280);
    const altura = Math.round(largura * imagem.height / imagem.width);
    const tela = createCanvas(largura, altura);
    const contexto = tela.getContext('2d');
    contexto.imageSmoothingQuality = 'high';
    contexto.drawImage(imagem, 0, 0, largura, altura);
    writeFileSync('dist/fotos/thumbs/' + f.id + '.webp', await tela.encode('webp', 78));
  }
}
