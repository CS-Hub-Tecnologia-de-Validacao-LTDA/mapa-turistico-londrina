import { readFileSync } from 'node:fs';

const geo = nome => JSON.parse(readFileSync('public/geo/'+nome+'.geojson','utf8')).features;
const projetar = (lon,lat,escala,x,y) => ([lng,l]) => [
  x+(lng-lon)*escala*Math.cos(lat*Math.PI/180), y+(lat-l)*escala,
];

// Desenho e pontos usam a mesma projeção local, com uma segunda escala para o centro.
const estado = projetar(-51.32,-24.62,91,300,224);
const municipio = projetar(-51.099,-23.475,617,146,224);
const cidade = projetar(-51.173,-23.316,2420,425,225);
const dentro = ([x,y]) => Math.hypot(x-425,y-225)<152;
export function posicao(coords,ld) {
  if (!ld) return estado(coords);
  const p = cidade(coords);
  return dentro(p) ? p : municipio(coords);
}
function caminho(g,proj) {
  const seg = (p,fechar=false)=>'M'+p.map(j=>proj(j).map(Math.round).join(',')).join(' ')+(fechar?'Z':'');
  const c=g.coordinates;
  switch(g.type) {
    case 'Polygon': return c.map(p=>seg(p,true)).join('');
    case 'MultiPolygon': return c.flat().map(p=>seg(p,true)).join('');
    case 'LineString': return seg(c);
    case 'MultiLineString': return c.map(p=>seg(p)).join('');
    default: throw Error(g.type);
  }
}

export function agrupar(lugares) {
  // Agrupamento apenas visual. O ponto escolhido conserva a posição original.
  const grupos=[];
  for (const lugar of lugares) {
    if (!lugar.xy) continue;
    const [x,y]=lugar.xy;
    const d = g=>Math.hypot(x-g.x,y-g.y);
    const perto=grupos.filter(g=>d(g)<55).sort((a,b)=>d(a)-d(b))[0];
    const g=perto||{x,y,locais:[],total:0};
    if (!perto) grupos.push(g);
    g.locais.push(lugar);
    g.total+=lugar.fotos.length;
  }
  return grupos;
}
const rosa = `<g transform="translate(546 56)" fill="#803816" stroke="#803816" stroke-width=".9">
 <circle r="18" fill="none"/><circle r="23" fill="none" stroke-dasharray="1.5 3"/>
 <path d="M-15-15 15 15M15-15-15 15"/><path fill="#fff6df" d="M0-33 5-5 28 0 5 5 0 31-5 5-28 0-5-5Z"/>
 <path d="M0-33V0L5-5ZM0 0 28 0 5 5ZM0 0V31L-5 5ZM0 0H-28L-5-5Z"/>
 <text x="-5" y="-37" stroke="none" font-size="15">N</text></g>`;
const pinheiro=`<path d="M0 0q-1-26 0-55m0 42q-15-1-22-19m22 9q15-2 24-18M0-36q-17-1-23-12m24 4q10 0 15-8M1-29q-12-1-16-8" stroke-width="2"/>
 <path d="M-29-46q3-9 8-6 3-5 7 1 10-11 20-3 7-8 14-1l6 5-23 5-2-4-3 4zM13-39q4-6 8-4 3-6 10 1l2 3zM-32-31q6-7 11-3 4-2 8 3zM-23-36q6-5 14-1l-4 2z" fill="currentColor"/>`;
function vinheta(ld) {
  return `<g transform="translate(${ld?355:415} 433)" fill="none" stroke="currentColor" opacity=".88" stroke-linecap="round">
    <path d="M-56 0q33-12 73-4t79-3M-39 4q20-5 65 0t45-2M-22 8h50m14-1h10"/>
    <g transform="translate(-13 -6) scale(.8)">${pinheiro}</g>
    <g transform="translate(17 -3) scale(.48)">${pinheiro}</g>
    <path d="M37-40q6 1 8 5 2-6 8-7M51-28q5-1 7 3 3-4 7-4"/>
  </g>`;
}
export function prancha(ld) {
  const proj=ld?municipio:estado;
  const borda=caminho(geo(ld?'contorno-londrina':'contorno-parana')[0].geometry,proj);
  const paleta=ld?['#e3bc86','#deb47f','#edca9b','#e8bb93','#edc788']:['#bad0b2','#b8cbaa','#c7d4a7','#a9c5ab','#d6d7a4'];
  const zonas=geo(ld?'distritos':'mesorregioes-parana').map((f,i)=>
    `<path fill="${paleta[i%paleta.length]}" d="${caminho(f.geometry,proj)}"/>`).join('');
  const camada=(nome,p)=>geo(nome).map(f=>caminho(f.geometry,p)).join('');
  const ferrovia=`<path d="${ld?camada('ferrovia-historica',cidade):''}" fill="none" stroke="#9d694f" stroke-width="2" stroke-dasharray="6 3"/>`;
  return `<svg viewBox="0 0 600 450" class="at-terra" aria-hidden="true" fill-rule="evenodd" stroke-linejoin="round">
    <defs>
      <pattern id="hachura" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5 5 0" stroke="#633822" stroke-width=".8"/></pattern>
      <path id="borda" d="${borda}"/>
      <clipPath id="recorte"><use href="#borda"/></clipPath>
      <clipPath id="lente"><circle cx="425" cy="225" r="159"/></clipPath>
    </defs>
    <use href="#borda" fill="url(#hachura)" transform="translate(3,6)" stroke-width="4" stroke="url(#hachura)"/>
    <use href="#borda" fill="${paleta[0]}" stroke="currentColor" stroke-width="3"/>
    <g clip-path="url(#recorte)">
      <g stroke="#734d37" stroke-width=".9" stroke-opacity=".48">${zonas}</g>
      <use href="#borda" stroke="url(#hachura)" stroke-width="24" fill="none" opacity=".48"/>
      ${ld?`<path d="${camada('aguas',municipio)}" fill="#387b83" stroke="#387b83"/>`:
      `<path d="${camada('rios-parana',proj)}" stroke="#458c96" opacity=".84" stroke-width="2" fill="none"/>`}
    </g>
    <use href="#borda" stroke="currentColor" stroke-width="1.3" fill="none"/>
    ${ld?`<path d="M102 84 403 65M102 175 364 373" fill="none" stroke="#914226" stroke-width="1.3" stroke-dasharray="5 6"/>
    <circle cx="104" cy="126" r="41" fill="none" stroke="currentColor" stroke-dasharray="4 4"/>
    <circle cx="427" cy="229" r="167" fill="url(#hachura)"/>
    <circle cx="425" cy="225" r="166" fill="#fff1d7" stroke="currentColor" stroke-width="1.8"/>
    <g clip-path="url(#lente)">
      <circle cx="425" cy="225" r="159" fill="#e9ce9f"/>
      <path d="${camada('areas-verdes',cidade)}" fill="#89a479" stroke="#739171"/>
      <path d="${camada('aguas',cidade)}" fill="#548e9c" stroke="#548e9c" stroke-width="1.4"/>
      ${ferrovia}
    </g>
    <circle cx="425" cy="225" r="159" fill="none" stroke="currentColor"/>
    <text x="299" y="46">Área urbana</text>
    <g class="at-rotulos">
      <text x="116" y="57">Warta</text><text x="178" y="369">Lerroville</text>
      <text x="479" y="215">Centro</text><text x="309" y="252">UEL</text>
      <text x="490" y="299">Igapó</text><text x="315" y="134">Ney Braga</text>
    </g>`:
    `<text x="477" y="414" transform="rotate(-18 477 414)">Atlântico</text>
      <path fill="none" stroke="#367a80" stroke-width="1.6" d="M492 424q6-6 12 0t12 0t12 0t12 0t12 0t12 0m-56 8q6-6 12 0t12 0t12 0"/>
      <g class="at-rotulos">
      <text x="12" y="361">Foz</text><text x="83" y="297">Cascavel</text>
      <text x="178" y="81">Maringá</text><text x="278" y="68">Londrina</text>
      <text x="202" y="271">Guarapuava</text><text x="332" y="183">Tibagi</text>
      <text x="437" y="341">Curitiba</text><text x="500" y="269">Litoral</text>
    </g>`}
    ${rosa}${vinheta(ld)}
  </svg>`;
}
