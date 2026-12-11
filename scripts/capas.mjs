import {imprimir,icone} from './gravura.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
// Regenerar com node scripts/capas.mjs na raiz. A geração das páginas usa somente as capas prontas.
import { execFileSync } from 'node:child_process';
const londrina = readFileSync('index.html','utf8').includes('data-atlas="londrina"');
const local = londrina ? 'Londrina':'Paraná';
const foto = JSON.parse(readFileSync('src/data/fotos.json','utf8')).fotos.find(f=>f.id===(londrina?'lago-igapo-entardecer-2026-prado':'pg-buraco-padre-cach'));
const caminho = 'public/og-'+(londrina?'visite-londrina':'te-amo-parana')+'.png';
const arte = await imprimir({local,foto,serie:'Caderno de viagem  /  0'+(londrina?1:2),etiqueta:londrina?'Da estação à terra roxa':'Do cais aos trilhos',capa:true});
writeFileSync(caminho,execFileSync('magick',['png:-','-strip','-dither','Riemersma','-colors','256','PNG8:-'],{input:arte}));
writeFileSync('public/icone-180.png',await icone());
