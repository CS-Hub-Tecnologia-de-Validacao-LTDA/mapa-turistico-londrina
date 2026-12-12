# Te Amo Londrina — Guia & Mapa Turístico Interativo

**Acesso público:** https://teamolondrina.com.br/ *(espelho Cloudflare Pages: https://mapa-turistico-londrina.pages.dev/)*

Londrina é o berço do [Te Amo Paraná](https://teamoparana.com.br/?viagem=londrina). [Da estação à terra roxa](https://teamolondrina.com.br/?viagem=estacao) continua a viagem estadual em oito capítulos. Cada cena remete a uma atividade no atlas estadual. Para ir direto ao guia, use [?mapa=1](https://teamolondrina.com.br/?mapa=1).

Os dois repositórios mantêm a mesma tabela em `src/data/atlas-irmaos.json`. As chaves identificam lugares do Paraná e os valores apontam para as fichas municipais. Para acrescentar um par, sincronize a tabela, confira os dois destinos `?lugar=` e execute `pnpm test` em ambos os projetos. Preserve os identificadores das cenas de `src/data/travessia.json` usados nos QR codes dos postais. Cada site carrega seu acervo localmente e passa ao outro somente o identificador público na URL.

Guia e mapa turístico interativo, aberto e editorial de **Londrina (PR)**, construído em parceria entre a **Simprax** (`www.simprax.ai`), a **Nossa Comunidade Sustentável — NCS** (`www.ncs.org.br`) e a **Prof.ª Eliane Aparecida Candoti** (conselheira do COMTUR) como bem público digital aberto à governança compartilhada com o **COMTUR**, a **CODEL**, o **Londrina Convention & Visitors Bureau (LCVB)** e o trade turístico local. Nenhuma instituição pública apoiou ou validou formalmente o projeto até o momento.

## O que o guia entrega

- **Atlas Terra Roxa & Satélite Híbrido 60fps (MapLibre GL nativo em GPU + Fallback 2D automático sem WebGL):** mapa vetorial aberto recolorido em memória para identidade editorial própria de Londrina, pinos e clusters renderizados 100% em camadas nativas WebGL GPU com sprites HiDPI 2× (zero sobrecarga de DOM), alternador instantâneo para **Satélite Híbrido** (imagens aéreas Esri World Imagery carregadas sob demanda com a malha viária e nomes de ruas vetoriais OpenFreeMap sempre legíveis por cima — e overlays Esri Reference no modo 2D), spotlight municipal enxuto (`3,2 KB`), toponímia lazy-loaded dos 9 distritos (Lei nº 13.718 / IPPUL) e camada opcional da Ferrovia Histórica (1935).
- **Inventário turístico e gastronômico (121 lugares · 7 categorias):** 7 regiões e todos os 9 distritos oficiais (Lei 13.718), incluindo a categoria *Bares, Chope & Noite* e ampla curadoria independente de cafés especiais, comida de rua clássica, mercados, feiras, botecos raiz, cervejarias artesanais, culinária japonesa/árabe/tailandesa/italiana, padarias, gelaterias, vilas culturais, territórios de memória negra/indígena e turismo rural — com horários divulgados pelos lugares, faixa de preço, prato/experiência imperdível e selo de transparência *Curadoria Editorial Independente*.
- **13 roteiros reais por distância e deslocamento:** *Centro Histórico a Pé*, *1 Dia em Londrina*, *Orla dos Lagos & Zerão*, *Parques & Mata Atlântica*, *Terra de Todas as Gentes*, *Caminhos da Memória: Rota Negra e Indígena* (testado por 2 anos pela Prof.ª Eliane Candoti), *Capital do Café & Sabores*, *Manhã Colonial ao Norte*, *Expedição Sul Rural*, *Rota dos Cafés Especiais & Padarias*, *Noite Pé-Vermelho: Botecos, Chope & Música*, *Sabores Imigrantes & Cozinha Autoral* e *Pôr do Sol no Igapó, Cervejarias & Rooftop*.
- **93 Fotografias de Licença Aberta & Passaporte Pé-Vermelho:** galeria editorial respeitando fotos verticais com atribuição Creative Commons TASL clicável (zero imagens com copyright), Placa Editorial com link direto para fotos no Google Maps e envio gratuito de foto autorizada pelo trade, passaporte sem login com 7 geometrias autorais de carimbo + Cartão-Postal filatélico **3:2** e **Stories 9:16** em PNG.
- **Governança, Empresas, Display QR & Agenda 2030:** vitrine institucional para COMTUR/CODEL/LCVB (com proposta do Observatório Digital de Demanda Turística LGPD), cotas com ROI mensurável, **Gerador Instantâneo de Display QR Code A5/A4 imprimível** para recepções de hotéis/cafés/congressos, painel de alinhamento aos ODS (8, 10, 11, 12 e 15) e canal aberto de sugestões sem barreira técnica.

## Como rodar localmente

Requisitos: **Node.js 22.18+** e **pnpm 10+**.

```bash
pnpm install
pnpm dev
```

| Comando | O que faz |
| :--- | :--- |
| `pnpm dev` | Inicia o servidor local (`http://127.0.0.1:4380`) |
| `pnpm build` | Gera o site estático otimizado em `dist/` (pronto para Cloudflare Pages) |
| `pnpm typecheck` | Verificação estrita de TypeScript (`tsc --noEmit`) |
| `pnpm test` | Testes automáticos de coordenadas, roteiros, licenças TASL e integridade factual |
| `pnpm importar:base` | Reimporta camadas GeoJSON e fotografias do projeto irmão `londrina2d-vale` |

## Licenciamento

Ver [`LICENSE.md`](LICENSE.md): código sob MIT, cartografia sob OpenStreetMap ODbL 1.0 + Lei Municipal 13.718, camada opcional de Satélite Híbrido sob Esri Master Agreement (uso público não comercial com atribuição obrigatória) e 100% das fotografias publicadas sob licença aberta indicada na origem (`CC0 1.0`, Domínio Público, `CC BY`, `CC BY-SA`).

## Edição fotográfica

A galeria em `?galeria=1` aceita uma obra por `?foto=ID`. A exposição [Dois olhares](https://teamolondrina.com.br/?olhares=agua) tem oito pares. Cada site hospeda as próprias fotografias. A exposição consulta apenas imagens públicas da pasta `/fotos/` do domínio irmão, sem enviar o endereço de origem. A autoria, a licença e a fonte ficam ao lado da imagem. Ao editar uma obra exposta, sincronize as duas cópias de `src/data/olhares.json` e valide ambas com `pnpm test`.

A tipografia manuscrita Caveat é distribuída com a licença SIL Open Font License em `public/fontes/OFL-Caveat.txt`. Os carimbos são desenhos vetoriais do projeto.
