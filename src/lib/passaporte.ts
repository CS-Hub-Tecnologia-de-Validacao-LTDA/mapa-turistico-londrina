import leituras from '../data/leituras.json' with { type: 'json' };
import type { EstadoPassaporte } from '../types.ts';
import { safeStorageGet, safeStorageSet } from './html.ts';

const CHAVE_STORAGE = 'visite-londrina-passaporte-v1';
export const IDS_LEITURA = new Set(leituras);

export function diaLocal(instante = new Date()): string {
  return instante.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
}

export function dataRegistro(estado: EstadoPassaporte, id: string): string | undefined {
  return IDS_LEITURA.has(id) ? estado.leituras?.[id] : estado.visitados[id];
}

const RE_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function carregarPassaporte(idsValidos?: Set<string>): EstadoPassaporte {
  const bruto = safeStorageGet('local', CHAVE_STORAGE);
  if (!bruto) return { visitados: {} };

  try {
    const parsed = JSON.parse(bruto) as Partial<EstadoPassaporte>;
    if (!parsed || typeof parsed.visitados !== 'object' || parsed.visitados === null) {
      return { visitados: {} };
    }
    const limpo: Record<string, string> = {};
    const lidos: Record<string, string> = {};
    for (const [chave, valor] of Object.entries(parsed.visitados)) {
      if (typeof valor !== 'string' || !RE_DATA_ISO.test(valor)) continue;
      if (idsValidos && !idsValidos.has(chave)) continue;
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(chave)) continue;
      if (IDS_LEITURA.has(chave)) lidos[chave] = valor;
      else limpo[chave] = valor;
    }
    return Object.keys(lidos).length ? { visitados: limpo, leituras: lidos } : { visitados: limpo };
  } catch {
    return { visitados: {} };
  }
}

// Mantém o formato v1 no disco. Uma versão anterior também consegue ler as datas.
export function salvarPassaporte(estado: EstadoPassaporte): boolean {
  const valor = JSON.stringify({ visitados: { ...estado.visitados, ...estado.leituras } });
  safeStorageSet('local', CHAVE_STORAGE, valor);
  return safeStorageGet('local', CHAVE_STORAGE) === valor;
}

export function alternarCarimbo(estado: EstadoPassaporte, atrativoId: string, dataIso = diaLocal()) {
  const campo = IDS_LEITURA.has(atrativoId) ? 'leituras' : 'visitados';
  const proximo = { ...estado[campo] };
  const carimbado = !proximo[atrativoId];
  if (carimbado) proximo[atrativoId] = RE_DATA_ISO.test(dataIso) ? dataIso : diaLocal();
  else delete proximo[atrativoId];
  const novo = { ...estado, [campo]: proximo };
  const salvo = salvarPassaporte(novo);
  return { estado: salvo ? novo : estado, carimbado: salvo ? carimbado : !carimbado, salvo };
}

export function nivelViajante(
  totalVisitados: number,
  totalAtrativos: number,
): { titulo: string; proximaMeta: number; descricao: string } {
  if (totalVisitados >= 20) {
    return {
      titulo: 'Embaixador Pé-Vermelho',
      proximaMeta: totalAtrativos,
      descricao: 'Você já percorreu Londrina do Centro Histórico aos distritos rurais.',
    };
  }
  if (totalVisitados >= 10) {
    return {
      titulo: 'Desbravador da Terra Roxa',
      proximaMeta: 20,
      descricao: 'Arquitetura, lagos, mercados e histórias da cidade já estão no seu caderno.',
    };
  }
  if (totalVisitados >= 4) {
    return {
      titulo: 'Viajante da Pequena Londres',
      proximaMeta: 10,
      descricao: 'Bom começo! Experimente explorar uma região nova ou um roteiro rural.',
    };
  }
  return {
    titulo: 'Recém-Chegado à Estação',
    proximaMeta: 4,
    descricao: 'Carimbe seus primeiros lugares no mapa para montar seu cartão-postal de Londrina.',
  };
}
