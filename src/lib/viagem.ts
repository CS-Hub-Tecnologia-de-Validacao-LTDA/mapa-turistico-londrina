import pares from '../data/atlas-irmaos.json' with { type: 'json' };
import percursos from '../data/percursos-irmaos.json' with { type: 'json' };
import { safeStorageGet, safeStorageSet } from './html.ts';

const chave = 'te-amo:continuar:v1';
const slug = /^[a-z0-9][a-z0-9_-]{0,89}$/;
type Marcador = { tipo: 'lugar'|'viagem'|'bussola'; id: string; nome: string;
  passeio?: string; verso?: boolean; tema?: string; ver?: string };

export function destino(m: Marcador) {
  if (!m || !['lugar','viagem','bussola'].includes(m.tipo) || typeof m.nome !== 'string'
      || typeof m.id !== 'string' || !slug.test(m.id)) return '';
  const base = '/' + m.tipo + '/' + m.id + '/';
  if (m.tipo === 'viagem' && m.verso) return base + 'verso/';
  if (m.tipo === 'lugar' && m.passeio && slug.test(m.passeio)) return base + '?passeio=' + m.passeio;
  if (m.tipo === 'bussola' && m.tema && m.ver && slug.test(m.tema) && slug.test(m.ver))
    return base + '?tema=' + m.tema + '&ver=' + m.ver;
  return base;
}

export function lembrar(m: Marcador) {
  if (!destino(m)) return;
  safeStorageSet('local', chave, JSON.stringify(m));
  if (m.passeio) safeStorageSet('local', chave + ':' + m.passeio, m.id);
}

export function ultimaParada(passeio: string) {
  return safeStorageGet('local', chave + ':' + passeio);
}

export function montarRetomada(bloco: HTMLElement) {
  const link = bloco.querySelector('a')!;
  const aviso = bloco.querySelector('small')!;
  const atualizar = () => {
    bloco.hidden = true;
    try {
      const m = JSON.parse(safeStorageGet('local', chave) || 'null');
      const url = destino(m);
      if (!url) return;
      link.href = url;
      aviso.textContent = m.nome;
      bloco.hidden = false;
    } catch { /* O caderno continua acessível com armazenamento restrito. */ }
  };
  bloco.querySelector('button')!.onclick = () => {
    try {
      for (const k of Object.keys(localStorage)) {
        if (k === chave || k.startsWith(chave + ':')) localStorage.removeItem(k);
      }
      atualizar();
      document.querySelector<HTMLElement>('.partida a')?.focus();
    } catch { aviso.textContent = 'O navegador não permitiu esquecer a viagem.'; }
  };
  atualizar();
  window.addEventListener('pageshow', atualizar);
  window.addEventListener('storage', atualizar);
}

// A passagem transmite apenas identificadores públicos do par e do percurso.
// Nunca aceita URL de retorno nem usa o histórico pessoal do outro domínio.
const rotas = new Map<string, string[]>(Object.entries(percursos));
const gemeos = new Map(Object.entries(pares).flatMap(([pr,ld]) => [[pr,ld],[ld,pr]] as [string,string][]));
export function ponte(id: string, passeio: string | null, params: URLSearchParams, mapa: boolean) {
  const outro = gemeos.get(id);
  if (!outro) return;
  const base = 'https://teamo' + (id.startsWith('lnd-') ? 'londrina' : 'parana') + '.com.br';
  const volta = params.get('dePasseio') || '';
  const retorna = rotas.get(outro)?.includes(volta) || params.get('deMapa') === '1';
  const noMapa = retorna ? params.get('deMapa') === '1' : mapa;
  const url = new URL(noMapa ? '/?lugar=' + outro : '/lugar/' + outro + '/', base);
  if (retorna) {
    if (noMapa) url.searchParams.set('retomarMapa','1');
    if (rotas.get(outro)?.includes(volta)) url.searchParams.set(noMapa ? 'roteiro' : 'passeio', volta);
  } else {
    if (passeio && rotas.get(id)?.includes(passeio)) url.searchParams.set('dePasseio', passeio);
    if (mapa) url.searchParams.set('deMapa','1');
  }
  return { href:url.href, volta:retorna, passeio:retorna && !!rotas.get(outro)?.includes(volta) };
}

export function ligarFicha(raiz: HTMLElement, id: string, passeio: string | null, mapa: boolean) {
  const params = new URLSearchParams(location.search);
  const destino = ponte(id, passeio, params, mapa);
  if (destino) for (const irma of raiz.querySelectorAll<HTMLAnchorElement>('.rede-irma, [data-irma]')) {
    irma.href = destino.href;
    if (destino.volta) {
      irma.textContent = destino.passeio ? '← Voltar ao meu passeio' : '← Voltar ao mapa de origem';
      irma.classList.add('volta-guia');
      if (!mapa) {
        const topo = raiz.querySelector<HTMLAnchorElement>('.rt-topo a')!;
        topo.href = destino.href;
        topo.textContent = destino.passeio ? '← Meu passeio' : '← Mapa de origem';
      }
    }
  }
  for (const link of raiz.querySelectorAll<HTMLAnchorElement>(mapa ? '.ler-historia' : 'a[href^="/?lugar="]')) {
    const url = new URL(link.href);
    if (passeio) url.searchParams.set(mapa ? 'passeio' : 'roteiro', passeio);
    if (mapa) url.searchParams.set('doMapa', '1');
    else if (params.get('doMapa') === '1') url.searchParams.set('daHistoria', '1');
    if (destino?.volta) {
      for (const k of ['dePasseio','deMapa']) {
        const valor = params.get(k);
        const outro = gemeos.get(id);
        if (valor && (k === 'deMapa' ? valor === '1' : outro && rotas.get(outro)?.includes(valor)))
          url.searchParams.set(k, valor);
      }
    }
    link.href = url.href;
  }
}

export function normalizar(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
export function relevancia(nomes: string[], texto: string, termo: string) {
  const palavras = termo.split(' ');
  if (!palavras.every(p => texto.includes(p))) return -1;
  if (nomes.includes(termo)) return 0;
  const chave = [...palavras].sort().join(' ');
  if (nomes.some(n => n.split(' ').sort().join(' ') === chave)) return 0.5;
  if (nomes.some(nome => nome.startsWith(termo))) return 1;
  if (nomes.some(nome => palavras.every(p => nome.includes(p)))) return 2;
  return 3;
}
