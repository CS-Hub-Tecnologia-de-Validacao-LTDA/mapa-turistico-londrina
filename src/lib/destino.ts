// Preserva inclusive a rota de recuperação usada em aparelhos sem WebGL.
const paginas = ['modo','mapa','viagem','lugar','regiao','roteiro','satelite','origem','cidade','olhares','foto','galeria','aula','escola','xr'];
export function abreAtlas(params: URLSearchParams) {
  return paginas.some(chave => params.has(chave));
}
