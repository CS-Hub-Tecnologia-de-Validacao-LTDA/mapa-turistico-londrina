import { memoriaDaFicha } from './lib/memoria';
import { carregarPassaporte } from './lib/passaporte';
import { safeStorageGet } from './lib/html';

const chave = (id: string) => 'te-amo:passeio:v1:' + id;
const guardado = (id: string) => safeStorageGet('local', chave(id)) === '1';
const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

export function montarPasseios(el: HTMLElement) {
  const id = el.dataset.passeios!;
  if (id) {
    const btn = el.querySelector<HTMLButtonElement>('[data-guardar]')!;
    const imprimir = el.querySelector<HTMLButtonElement>('[data-imprimir]')!;
    imprimir.hidden = btn.hidden = false;
    imprimir.addEventListener('click',()=>window.print());
    const pontos = el.querySelectorAll<HTMLElement>('[data-ponto]');
    const msg = el.querySelector<HTMLElement>('.bil-retorno')!;
    const salvos = el.querySelector<HTMLAnchorElement>('.bil-salvos')!;
    for (const ponto of pontos) {
      const memoria = memoriaDaFicha(ponto.dataset.ponto!);
      if (!memoria) continue;
      const link = document.createElement('a');
      link.href = memoria;
      link.className = 'bil-memoria';
      link.textContent = 'Ler a memória deste lugar';
      link.setAttribute('aria-label',link.textContent + ' · ' + ponto.dataset.nome);
      ponto.append(link);
    }
    const atualizar = () => {
      msg.textContent = '';
      const salvo = guardado(id);
      salvos.hidden = !salvo;
      btn.textContent = salvo ? 'Retirar dos guardados' : 'Guardar passeio';
      btn.setAttribute('aria-pressed',String(salvo));
      btn.title = salvo ? 'Tirar dos guardados' : 'Guardar neste navegador';
      const { visitados } = carregarPassaporte();
      let n = 0;
      pontos.forEach(ponto=>{
        const data = visitados[ponto.dataset.ponto!];
        const marca = ponto.querySelector<HTMLElement>('[data-carimbo]')!;
        marca.hidden = !data;
        if (data) {
          marca.textContent = 'Carimbado · ' + data.split('-').reverse().join('/');
          n++;
        }
      });
      const total = el.querySelector<HTMLElement>('[data-resumo-passaporte]')!;
      total.hidden = !n;
      total.textContent = 'Passaporte · '+n+' de '+pontos.length+' carimbos';
    };
    btn.addEventListener('click',()=>{
      const remover = guardado(id);
      try {
        if (remover) localStorage.removeItem(chave(id));
        else localStorage.setItem(chave(id),'1');
        atualizar();
        msg.textContent = remover ? 'Passeio retirado dos guardados.' : 'Passeio guardado.';
      } catch {
        msg.textContent = 'O navegador bloqueou o armazenamento. Você pode salvar o PDF.';
      }
    });
    atualizar();
    window.addEventListener('pageshow',atualizar);
    window.addEventListener('storage',atualizar);
    return;
  }
  const form = el.querySelector<HTMLElement>('.bil-filtro')!;
  const campo = form.querySelector('input')!;
  const opcoes = [...form.querySelectorAll('button[data-grupo]')] as HTMLButtonElement[];
  const itens = [...el.querySelectorAll<HTMLElement>('[data-bilhete]')].map(item=>({
    item, palavras:normal(item.dataset.busca+' '+item.querySelector('h2')!.textContent),
  }));
  const vazio = form.querySelector<HTMLElement>('.bil-vazio')!;
  const fragmento = (b: HTMLButtonElement) => b===opcoes[0] ? '' : '#'+normal(b.dataset.grupo!).replace(/\s+/g,'-');
  const peloEndereco = () => opcoes.find(b=>fragmento(b)===location.hash) || opcoes[0];
  let ativo = peloEndereco();
  const filtrar = () => {
    let n = 0;
    const termos = normal(campo.value).split(/\s+/);
    opcoes.forEach(o=>o.setAttribute('aria-pressed',String(o===ativo)));
    const grupo = ativo.dataset.grupo;
    for (const {item,palavras} of itens) {
      const salvo = guardado(item.dataset.bilhete!);
      item.querySelector<HTMLElement>('.bil-favorito')!.hidden = !salvo;
      const atende = grupo==='Todos' || (grupo==='Guardados'?salvo:item.dataset.grupo===grupo);
      item.hidden = !atende || !termos.every(t=>palavras.includes(t));
      if (!item.hidden) n++;
    }
    form.querySelector('#quantos')!.textContent = n+(n===1?' passeio':' passeios');
    vazio.hidden = n>0;
    vazio.textContent = grupo==='Guardados' && !normal(campo.value) ?
      'Abra um passeio e toque em “Guardar passeio”. Ele aparecerá aqui neste navegador.' :
      'Nenhum passeio com essa combinação. Mude a busca ou escolha Todos.';
  };
  opcoes.forEach(b=>b.addEventListener('click',()=>{
    ativo=b;
    history.replaceState(history.state,'',location.pathname+location.search+fragmento(b));
    filtrar();
  }));
  window.addEventListener('hashchange',()=>{ativo=peloEndereco();filtrar();});
  campo.addEventListener('input',filtrar);
  form.hidden=false;
  filtrar();
  window.addEventListener('pageshow',filtrar);
  window.addEventListener('storage',filtrar);
}
