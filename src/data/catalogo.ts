import atrativosRaw from './atrativos.json';
import categoriasRaw from './categorias.json';
import fontesRaw from './fontes.json';
import fotosRaw from './fotos.json';
import odsRaw from './ods.json';
import regioesRaw from './regioes.json';
import roteirosRaw from './roteiros.json';
import type {
  Atrativo,
  CategoriaId,
  CategoriaMeta,
  FonteReferencia,
  FotoRegistro,
  OdsCodigo,
  OdsInfo,
  Regiao,
  RegiaoId,
  Roteiro,
} from '../types';

export const ATRATIVOS = atrativosRaw as Atrativo[];
export const CATEGORIAS = categoriasRaw as CategoriaMeta[];
export const REGIOES = regioesRaw as Regiao[];
export const ROTEIROS = roteirosRaw as Roteiro[];
export const ODS_LISTA = odsRaw as OdsInfo[];
export const FONTES = fontesRaw as FonteReferencia[];
export const FOTOS = (fotosRaw as { fotos: FotoRegistro[] }).fotos;
if ((import.meta as ImportMeta & {env?: {PROD: boolean}}).env?.PROD) {
  for (const f of FOTOS) f.arquivoThumb = 'fotos/thumbs/' + f.id + '.webp';
}
export const POLITICA_FOTOS = (fotosRaw as { politica: string }).politica;

export const ATRATIVOS_POR_ID = new Map<string, Atrativo>(ATRATIVOS.map((a) => [a.id, a]));
export const ATRATIVOS_IDS = new Set<string>(ATRATIVOS.map((a) => a.id));
export const CATEGORIAS_POR_ID = new Map<CategoriaId, CategoriaMeta>(CATEGORIAS.map((c) => [c.id, c]));
export const REGIOES_POR_ID = new Map<RegiaoId, Regiao>(REGIOES.map((r) => [r.id, r]));
export const ODS_POR_CODIGO = new Map<OdsCodigo, OdsInfo>(ODS_LISTA.map((o) => [o.codigo, o]));
export const FOTOS_POR_ID = new Map<string, FotoRegistro>(FOTOS.map((f) => [f.id, f]));

export function fotoDoAtrativo(atrativo: Atrativo): FotoRegistro | undefined {
  if (atrativo.fotoPrincipal) {
    return FOTOS_POR_ID.get(atrativo.fotoPrincipal);
  }
  return undefined;
}

export function todasFotosDoAtrativo(atrativo: Atrativo): FotoRegistro[] {
  const lista: FotoRegistro[] = [];
  const principal = fotoDoAtrativo(atrativo);
  if (principal) lista.push(principal);
  for (const id of atrativo.fotosExtras || []) {
    const f = FOTOS_POR_ID.get(id);
    if (f) lista.push(f);
  }
  return lista;
}

export function urlComoChegar(atrativo: Atrativo, app: 'google' | 'waze' | 'osm' = 'google'): string {
  if (atrativo.modoLeitura) return '';
  const [lng, lat] = atrativo.coords;
  if (app === 'waze') {
    return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
  }
  if (app === 'osm') {
    return `https://www.openstreetmap.org/directions?to=${lat}%2C${lng}#map=16/${lat}/${lng}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function urlRoteiroGoogleMaps(roteiro: Roteiro): string {
  if (roteiro.somenteLeitura || roteiro.paradas.some(id => ATRATIVOS_POR_ID.get(id)?.modoLeitura)) return '';
  const pontos = roteiro.paradas
    .map((id) => ATRATIVOS_POR_ID.get(id))
    .filter((a): a is Atrativo => Boolean(a));
  if (pontos.length === 0) return 'https://www.google.com/maps/place/Londrina,+PR';
  const origem = `${pontos[0].coords[1]},${pontos[0].coords[0]}`;
  const destino = `${pontos[pontos.length - 1].coords[1]},${pontos[pontos.length - 1].coords[0]}`;
  const intermediarios = pontos
    .slice(1, -1)
    .map((p) => `${p.coords[1]},${p.coords[0]}`)
    .join('|');
  const travel = roteiro.modo.toLowerCase().includes('pé')
    ? 'walking'
    : roteiro.modo.toLowerCase().includes('bicicleta')
      ? 'bicycling'
      : 'driving';
  const qs = new URLSearchParams({
    api: '1',
    origin: origem,
    destination: destino,
    travelmode: travel,
  });
  if (intermediarios) qs.set('waypoints', intermediarios);
  return `https://www.google.com/maps/dir/?${qs.toString()}`;
}

export const WHATSAPP_EQUIPE = '5543996719999';

export function urlWhatsAppTexto(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

export function urlWhatsAppEquipe(texto: string): string {
  return `https://wa.me/${WHATSAPP_EQUIPE}?text=${encodeURIComponent(texto)}`;
}
