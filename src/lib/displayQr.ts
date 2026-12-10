import { encode } from 'uqr';
import { ATRATIVOS, ROTEIROS } from '../data/catalogo';

export interface DadosDisplayQr {
  nomeEstabelecimento: string;
  roteiroId: string;
  urlBase: string;
}

const sequenciaDisplay = new WeakMap<HTMLCanvasElement, number>();

function criarPrng(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function slugEstabelecimento(nome: string): string {
  return (nome || 'anfitriao')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30);
}

/**
 * Renderiza um display imprimível (A5 vertical — 1050x1485 PNG) alinhado integralmente
 * à identidade visual v3 (trama inclinada do Calçadão, 3 arcos simétricos de Artigas,
 * espelho d'água do Igapó, fibras de papel algodão e QR Code real escaneável com ?origem=).
 */
export async function renderizarDisplayQr(
  canvas: HTMLCanvasElement,
  dados: DadosDisplayQr,
): Promise<string> {
  const minhaSeq = (sequenciaDisplay.get(canvas) || 0) + 1;
  sequenciaDisplay.set(canvas, minhaSeq);

  if ('fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // fallback
    }
  }
  if (sequenciaDisplay.get(canvas) !== minhaSeq) return dados.urlBase;

  const W = 1050;
  const H = 1485;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dados.urlBase;

  const roteiro = dados.roteiroId ? ROTEIROS.find((r) => r.id === dados.roteiroId) : undefined;
  const slugOrigem = slugEstabelecimento(dados.nomeEstabelecimento);
  const urlObj = new URL(dados.urlBase);
  if (roteiro) urlObj.searchParams.set('roteiro', roteiro.id);
  if (slugOrigem) urlObj.searchParams.set('origem', slugOrigem);
  const urlDestino = urlObj.toString();

  // Fundo papel algodão + fibras sutis (Mulberry32)
  ctx.fillStyle = '#F7F0E2';
  ctx.fillRect(0, 0, W, H);
  const rand = criarPrng(19341210);
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 96, 62, 0.03)' : 'rgba(255, 253, 248, 0.06)';
    ctx.fillRect(rand() * W, rand() * H, 1.4, 1.4);
  }

  // Moldura editorial + trama inclinada do Calçadão (paralelogramos Terra Roxa & Areia)
  ctx.strokeStyle = '#983622';
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 42, W - 84, H - 84);

  const passo = 26;
  const qtd = Math.floor((W - 140) / passo);
  for (let i = 0; i < qtd; i++) {
    const px = 70 + i * passo;
    ctx.fillStyle = i % 3 === 0 ? '#983622' : i % 3 === 1 ? '#C79248' : '#D5C4AA';
    for (const ty of [64, H - 74]) {
      ctx.beginPath();
      ctx.moveTo(px + 4, ty);
      ctx.lineTo(px + passo - 2, ty);
      ctx.lineTo(px + passo - 7, ty + 8);
      ctx.lineTo(px - 1, ty + 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Emblema com 3 arcos parabólicos perfeitamente simétricos e modulares (16.8px cada) + Igapó
  const ex = W / 2 - 42;
  const ey = 112;
  ctx.fillStyle = '#983622';
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(ex, ey, 84, 84, 20);
  } else {
    ctx.rect(ex, ey, 84, 84);
  }
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 241, 231, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(ex + 7, ey + 7, 70, 70, 14);
  } else {
    ctx.rect(ex + 7, ey + 7, 70, 70);
  }
  ctx.stroke();

  ctx.strokeStyle = '#FFFDF8';
  ctx.lineWidth = 4.1;
  ctx.lineCap = 'round';
  const span = 16.8;
  const a0 = ex + 16.8;
  ctx.beginPath();
  ctx.moveTo(a0, ey + 52);
  ctx.quadraticCurveTo(a0 + span / 2, ey + 22, a0 + span, ey + 52);
  ctx.moveTo(a0 + span, ey + 52);
  ctx.quadraticCurveTo(a0 + span * 1.5, ey + 15, a0 + span * 2, ey + 52);
  ctx.moveTo(a0 + span * 2, ey + 52);
  ctx.quadraticCurveTo(a0 + span * 2.5, ey + 22, a0 + span * 3, ey + 52);
  ctx.stroke();

  // Espelho d'água do Lago Igapó (linha dourada + reflexo suave)
  ctx.strokeStyle = '#E5B95C';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(a0, ey + 59);
  ctx.quadraticCurveTo(ex + 42, ey + 62.5, a0 + span * 3, ey + 59);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 241, 231, 0.72)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(ex + 26, ey + 67);
  ctx.lineTo(ex + 58, ey + 67);
  ctx.stroke();

  // Cabeçalho editorial
  ctx.textAlign = 'center';
  ctx.fillStyle = '#983622';
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.fillText('GUIA & MAPA TURÍSTICO INTERATIVO', W / 2, 246);

  ctx.fillStyle = '#241914';
  ctx.font = '700 68px "Fraunces", Georgia, serif';
  ctx.fillText('O que fazer em', W / 2, 334, W - 160);
  ctx.fillText('Londrina hoje?', W / 2, 410, W - 160);

  ctx.fillStyle = '#4B3D33';
  ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
  const sub = roteiro
    ? `Comece pelo roteiro: ${roteiro.nome} (${roteiro.duracao})`
    : `${ATRATIVOS.length} lugares verificados, ${ROTEIROS.length} roteiros prontos e rotas no GPS`;
  ctx.fillText(sub, W / 2, 464, W - 160);

  // Quadro do QR Code real (uqr)
  const qr = encode(urlDestino, { ecc: 'M', border: 2 });
  const matriz = qr.data;
  const n = matriz.length;
  const qrArea = 468;
  const boxX = (W - qrArea - 48) / 2;
  const boxY = 514;

  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(boxX, boxY, qrArea + 48, qrArea + 48);
  ctx.strokeStyle = '#C6B59D';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(boxX, boxY, qrArea + 48, qrArea + 48);

  const cell = qrArea / n;
  const ox = boxX + 24;
  const oy = boxY + 24;
  ctx.fillStyle = '#241914';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matriz[r][c]) {
        ctx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }

  ctx.fillStyle = '#983622';
  ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Aponte a câmera do celular — grátis e sem baixar app', W / 2, 1082, W - 160);

  // Faixa do Ponto Anfitrião
  const host = dados.nomeEstabelecimento.trim() || 'Ponto Anfitrião em Londrina';
  ctx.fillStyle = '#ECE3D4';
  ctx.fillRect(108, 1130, W - 216, 138);
  ctx.strokeStyle = '#C6B59D';
  ctx.lineWidth = 2;
  ctx.strokeRect(108, 1130, W - 216, 138);

  ctx.fillStyle = '#69584C';
  ctx.font = '600 17px "IBM Plex Mono", monospace';
  ctx.fillText('CORTESIA PARA HÓSPEDES E CLIENTES', W / 2, 1176);

  ctx.fillStyle = '#241914';
  ctx.font = '700 34px "Fraunces", Georgia, serif';
  ctx.fillText(host, W / 2, 1232, W - 260);

  // Rodapé
  ctx.fillStyle = '#69584C';
  ctx.font = '500 17px "IBM Plex Mono", monospace';
  ctx.fillText(urlDestino.replace(/^https?:\/\//, ''), W / 2, 1334, W - 160);
  ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Visite Londrina · Simprax · NCS · Prof.ª Eliane Aparecida Candoti', W / 2, 1378, W - 160);

  return urlDestino;
}

export function baixarDisplayQrPng(
  canvas: HTMLCanvasElement,
  nomeEstabelecimento: string,
): Promise<boolean> {
  const slug = slugEstabelecimento(nomeEstabelecimento);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `display-qr-visite-londrina-${slug || 'host'}.png`;
      link.href = url;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      resolve(true);
    }, 'image/png');
  });
}
