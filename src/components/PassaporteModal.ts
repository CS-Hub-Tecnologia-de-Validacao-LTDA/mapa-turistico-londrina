import { IDS_LEITURA } from '../lib/passaporte';
import { ATRATIVOS, ATRATIVOS_POR_ID, CATEGORIAS_POR_ID, REGIOES } from '../data/catalogo';
import {
  type FormatoPostal,
  compartilharOuBaixarPostal,
  renderizarCartaoPostal,
} from '../lib/cartaoPostal';
import { escapeHtml } from '../lib/html';
import { seloCarimboSvg, uiIconSvg } from '../lib/icones';
import { nivelViajante } from '../lib/passaporte';
import type { Atrativo, EstadoPassaporte } from '../types';

export class PassaporteModal {
  private dialog: HTMLDialogElement;
  private onSelecionarAtrativo: (atrativo: Atrativo) => void;
  private onAbrirParceiros: () => void;
  private onToast: (msg: string) => void;
  private remetente = '';
  private mensagem = '';
  private formato: FormatoPostal = 'postal';

  constructor(
    dialog: HTMLDialogElement,
    onSelecionarAtrativo: (atrativo: Atrativo) => void,
    onAbrirParceiros: () => void,
    onToast: (msg: string) => void,
  ) {
    this.dialog = dialog;
    this.onSelecionarAtrativo = onSelecionarAtrativo;
    this.onAbrirParceiros = onAbrirParceiros;
    this.onToast = onToast;

    this.dialog.addEventListener('click', (ev) => {
      if (ev.target === this.dialog) this.fechar();
    });
  }

  public abrir(estado: EstadoPassaporte): void {
    this.render(estado);
    if (!this.dialog.open) this.dialog.showModal();
  }

  public fechar(): void {
    if (this.dialog.open) this.dialog.close();
  }

  private render(estado: EstadoPassaporte): void {
    const visitadosIds = Object.keys(estado.visitados).filter((id) => ATRATIVOS_POR_ID.has(id));
    const total = ATRATIVOS.length - IDS_LEITURA.size;
    const lidos = Object.entries(estado.leituras || {}).filter(([id]) => IDS_LEITURA.has(id));
    const leiturasHtml = `<section class="pass-leituras">
      <h4>Leituras · ${lidos.length} de ${IDS_LEITURA.size}</h4>
      ${lidos.length ? lidos.map(([id, data]) => `<a href="/lugar/${escapeHtml(id)}/">
        ${escapeHtml(ATRATIVOS_POR_ID.get(id)!.nomeCurto)} · ${escapeHtml(data.split('-').reverse().join('/'))}</a>`).join('')
        : '<p>Nas fichas de leitura, escolha “Marcar como lido”.</p>'}
    </section>`;
    const pct = total > 0 ? Math.round((visitadosIds.length / total) * 100) : 0;
    const nivel = nivelViajante(visitadosIds.length, total);

    const progressoRegioes = REGIOES.map((r) => {
      const daRegiao = ATRATIVOS.filter((a) => !a.modoLeitura && a.regiao === r.id);
      if (!daRegiao.length) return '';
      const feitos = daRegiao.filter((a) => Boolean(estado.visitados[a.id])).length;
      const p = daRegiao.length ? Math.round((feitos / daRegiao.length) * 100) : 0;
      return `
        <div class="pass-regiao-item">
          <div class="pass-regiao-topo">
            <span>${escapeHtml(r.nomeCurto)}</span>
            <strong class="mono-inline">${feitos}/${daRegiao.length}</strong>
          </div>
          <div class="pass-barra"><span style="width:${p}%; background:${r.cor}"></span></div>
        </div>
      `;
    }).join('');

    const carimbosHtml =
      visitadosIds.length > 0
        ? visitadosIds
            .map((id) => {
              const a = ATRATIVOS_POR_ID.get(id)!;
              const cat = CATEGORIAS_POR_ID.get(a.categoria);
              const dataIso = estado.visitados[id];
              return `
                <button type="button" class="pass-carimbo-card" data-abrir-atrativo="${escapeHtml(a.id)}" title="Ver ${escapeHtml(a.nome)} no mapa">
                  ${seloCarimboSvg(a.id, a.categoria, cat?.cor || '#983622', a.nomeCurto, dataIso)}
                </button>
              `;
            })
            .join('')
        : `
          <div class="pass-vazio">
            <p><strong>Nenhum carimbo ainda.</strong> Abra um lugar de visita no mapa e toque em <em>“Carimbar visita no Passaporte”</em> para colecionar selos de Londrina no seu navegador — sem login.</p>
          </div>
        `;

    this.dialog.innerHTML = `
      <div class="dialog-card modal-passaporte">
        <div class="modal-header">
          <div>
            <span class="modal-kicker">Caderno Pessoal · Sem Cadastro</span>
            <h2>Passaporte Pé-Vermelho</h2>
          </div>
          <button type="button" class="modal-fechar" aria-label="Fechar passaporte" data-fechar>
            ${uiIconSvg('close', 18)}
          </button>
        </div>

        <div class="filete-calcadao" aria-hidden="true"></div>

        <div class="modal-content">
          <div class="pass-resumo-banner">
            <div>
              <span class="pass-nivel-label">Seu título de viagem</span>
              <h3>${escapeHtml(nivel.titulo)}</h3>
              <p>${escapeHtml(nivel.descricao)}</p>
            </div>
            <div class="pass-placar">
              <strong class="mono-inline">${visitadosIds.length}<span>/${total}</span></strong>
              <small>${pct}% do guia</small>
            </div>
          </div>

          <section class="pass-secao">
            <h4>Progresso nas 7 regiões</h4>
            <div class="pass-regioes-grid">${progressoRegioes}</div>
          </section>

          <section class="pass-secao">
            ${leiturasHtml}
          <h4>Carimbos colecionados (${visitadosIds.length})</h4>
            <div class="pass-carimbos-grid">${carimbosHtml}</div>
          </section>

          <section class="pass-secao pass-postal-box">
            <div class="pass-postal-topo">
              <div>
                <h4>Cartão-Postal &amp; Stories de Londrina</h4>
                <p class="pass-postal-intro">
                  Monte sua lembrança com fotos reais dos lugares visitados, selo serrilhado e carimbos inclinados — pronta para WhatsApp, Instagram Stories ou impressão.
                </p>
              </div>
              <div class="postal-formato-toggle" role="group" aria-label="Formato do cartão-postal">
                <button type="button" class="chip-mini ${this.formato === 'postal' ? 'is-active' : ''}" aria-pressed="${this.formato === 'postal'}" data-formato="postal">
                  Cartão 3:2
                </button>
                <button type="button" class="chip-mini ${this.formato === 'stories' ? 'is-active' : ''}" aria-pressed="${this.formato === 'stories'}" data-formato="stories">
                  Stories 9:16
                </button>
              </div>
            </div>

            <div class="pass-postal-form">
              <label>
                <span>Seu nome ou assinatura</span>
                <input type="text" id="postal-remetente" maxlength="40" placeholder="Ex.: Ana em Londrina" value="${escapeHtml(this.remetente)}" />
              </label>
              <label>
                <span>Mensagem do cartão-postal</span>
                <input type="text" id="postal-mensagem" maxlength="140" placeholder="Ex.: Pôr do sol no Lago Igapó e café no Museu!" value="${escapeHtml(this.mensagem)}" />
              </label>
            </div>
            <div class="pass-postal-preview-wrap ${this.formato === 'stories' ? 'is-stories' : ''}" id="postal-preview-wrap">
              <canvas id="canvas-cartao-postal" aria-label="Prévia do cartão-postal digital de Londrina"></canvas>
            </div>
            <div class="pass-postal-acoes">
              <button type="button" class="btn-secundario" id="btn-baixar-postal">
                Baixar PNG
              </button>
              <button type="button" class="btn-primario" id="btn-compartilhar-postal">
                ${uiIconSvg('share', 16)} Compartilhar ${this.formato === 'stories' ? 'nos Stories' : 'postal'}
              </button>
            </div>
          </section>

          <div class="pass-anfitrioes-nota">
            <p>
              <strong>Rede de Pontos Anfitriões:</strong> em implantação junto a hotéis, cafeterias e museus de Londrina para oferecer gentilezas a quem coleciona carimbos no Passaporte.
            </p>
            <button type="button" class="link-editorial-sutil" id="btn-credenciar-anfitriao">
              Quer credenciar seu estabelecimento e gerar o display QR? ${uiIconSvg('arrowRight', 13)}
            </button>
          </div>
        </div>
      </div>
    `;

    const canvas = this.dialog.querySelector<HTMLCanvasElement>('#canvas-cartao-postal');
    const previewWrap = this.dialog.querySelector<HTMLElement>('#postal-preview-wrap');
    const inputRemetente = this.dialog.querySelector<HTMLInputElement>('#postal-remetente');
    const inputMensagem = this.dialog.querySelector<HTMLInputElement>('#postal-mensagem');
    const btnShare = this.dialog.querySelector<HTMLButtonElement>('#btn-compartilhar-postal');

    let timerDesenho: number | undefined;
    const desenharAgora = () => {
      if (!canvas) return;
      void renderizarCartaoPostal(canvas, {
        remetente: this.remetente,
        mensagem: this.mensagem,
        visitados: estado.visitados,
        formato: this.formato,
      });
    };

    const redesenharDebounced = () => {
      this.remetente = inputRemetente?.value || '';
      this.mensagem = inputMensagem?.value || '';
      window.clearTimeout(timerDesenho);
      timerDesenho = window.setTimeout(desenharAgora, 70);
    };

    desenharAgora();
    inputRemetente?.addEventListener('input', redesenharDebounced);
    inputMensagem?.addEventListener('input', redesenharDebounced);

    const btnsFormato = Array.from(this.dialog.querySelectorAll<HTMLButtonElement>('[data-formato]'));
    btnsFormato.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.formato = (btn.dataset.formato as FormatoPostal) || 'postal';
        btnsFormato.forEach((b) => {
          const ativo = b.dataset.formato === this.formato;
          b.classList.toggle('is-active', ativo);
          b.setAttribute('aria-pressed', String(ativo));
        });
        previewWrap?.classList.toggle('is-stories', this.formato === 'stories');
        if (btnShare) {
          btnShare.innerHTML = `${uiIconSvg('share', 16)} Compartilhar ${this.formato === 'stories' ? 'nos Stories' : 'postal'}`;
        }
        desenharAgora();
      });
    });

    this.dialog.querySelector('#btn-baixar-postal')?.addEventListener('click', async () => {
      if (!canvas) return;
      const msg = await compartilharOuBaixarPostal(canvas, 'baixar', this.formato);
      this.onToast(msg);
    });

    btnShare?.addEventListener('click', async () => {
      if (!canvas) return;
      const msg = await compartilharOuBaixarPostal(canvas, 'compartilhar', this.formato);
      this.onToast(msg);
    });

    this.dialog.querySelector('#btn-credenciar-anfitriao')?.addEventListener('click', () => {
      this.fechar();
      this.onAbrirParceiros();
    });

    this.dialog.querySelector('[data-fechar]')?.addEventListener('click', () => this.fechar());
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-abrir-atrativo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const a = ATRATIVOS_POR_ID.get(btn.dataset.abrirAtrativo || '');
        if (a) {
          this.fechar();
          this.onSelecionarAtrativo(a);
        }
      });
    });
  }
}
