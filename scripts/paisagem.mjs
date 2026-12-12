// Ilustrações editoriais. As cores e os motivos indicam o tema, não reproduzem um local.
const vezes=(n,desenho)=>Array.from({length:n},(_,i)=>desenho(i)).join('');
const arvore = `<g fill="currentColor">
  <path d="M-5 7 -3-129 -54-149 -3-135 -1-194 -29-214 1-199 3-129 46-161 3-123 7 5Z"/>
  <path fill="none" stroke="currentColor" stroke-width="4" d="M1-66Q-80-73-92-120M1-104Q86-111 102-153M-1-125Q-68-133-73-166M-2-156Q37-157 71-205M-1-167Q-25-169-43-194M-1-99Q-47-112-49-142M0-73Q39-81 63-102"/>
  ${[[-93,-117,28],[104,-152,36],[52,-159,25],[-71,-164,36],[-48,-139,25],[68,-199,36],[-41,-192,45],[6,-212,44],[63,-100,33],[17,-174,26]].map(([x,y,w])=>
    `<path transform="translate(${x} ${y}) scale(${w/40})" d="M-40 0l8-6 2-8 10 2 6-6 6 1 5-5 8 4 8-2 3 5 12 1 2 6 11 4-23 4-7 6-8-2-9 3-5-7-6 5Z"/>`).join('')}
  </g>`;
const lua=`<path d="M819 103a85 85 0 1 0 61 148 88 88 0 0 1-61-148" fill="#ffdf9e"/>`;
const ceu=`<circle cx="761" cy="246" r="131" fill="#ffe2a3"/>
  ${vezes(9,i=>`<path d="M${440-i*13} ${235+i*10}h${270+i*11}M${861-i*5} ${230+i*9}h${211-i*17}" stroke="#ffe6b2" stroke-width="${i%3+1}"/>`)}
  <path d="M700 149q21 1 27 15q8-13 28-12-19 3-28 20-12-18-27-23m65 40q13-2 20 7 4-10 20-12-14 6-19 18-9-10-21-13m-206-22q20 4 24 14 12-13 29-9-15 0-29 16-5-12-24-21" fill="#3b3630"/>`;

function quadra(cor,altura) {
  return `<g fill="${cor}">${vezes(34,i=>{
    const h=(i*73)%altura+28,w=26+(i*117)%30;
    return `<g transform="translate(${i*37} ${384-h})">
      <path d="M0 0h6v-6h12v-9h2v9h3v6h${w-23}v${h+10}H0Z"/>
      <path fill="#ffcf8c" opacity=".66" d="${vezes(Math.floor(h/16),k=>k%5===0?'':`M${(i+k)%2*9+4} ${k*14+4}h5v7h-5ZM22 ${k*14+4}h3v6h-3Z`)}"/>
    </g>`;
  })}</g>`;
}
export function paisagem(categoria,ld) {
  const noite=categoria==='boemia', mesa=noite||categoria==='sabores';
  const campo=['natureza','rural'].includes(categoria);
  const [papel,frente,fundo,meio]=noite?['#183448','#141f2a','#456375','#263d4e']:
    ld?['#efa467','#492121','#bf6042','#8c3427']:['#e9aa60','#113d37','#ac7040','#437268'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800" color="${frente}">
    <rect width="1200" height="800" fill="${papel}"/>
    ${noite?lua+vezes(58,i=>`<circle fill="#ffe6bf" cx="${i*173%1200}" cy="${i*137%320}" r="${i%3*.8+1}"/>`):ceu}
    <path fill="${fundo}" d="M0 260L67 252 114 227 193 261 225 242 398 288 443 280 486 302 574 335 701 287 736 291 751 283 826 302 918 250 1020 242 1070 216 1200 239V800H0Z"/>
    ${campo ? vezes(31,i=>`<use href="#p" transform="translate(${i*41} ${360+28*Math.sin(i/3)}) scale(${.14+i%5*.038})" color="${meio}"/>`):quadra(meio,categoria==='lazer'?131:92)}
    <path fill="${meio}" d="M0 336Q334 298 646 369T1200 309V800H0Z"/>
    <g id="p" transform="translate(0 0)">${arvore}</g>
    <g fill="${frente}"><path d="M0 354q330 148 728 49t472-45v442H0Z"/>
    <path d="M0 368Q247 456 559 433T1200 372V800H0Z"/></g>
    ${mesa?
      `<g stroke="${frente}" fill="none" stroke-width="5"><path d="M0 88Q649 211 1200 61"/>
       ${[509,650,820,966].map((x,i)=>`<path d="M${x} ${135-i*6}v${i%2?55:100}l-32 23h64l-32-23Z" fill="${frente}"/><circle cx="${x}" cy="${263-i*6-(i%2?45:0)}" r="14" fill="#ffeac3"/>`).join('')}</g>
       <path fill="${frente}" d="M600 318h172l-9 43h9q20-56 51-32t-1 43q-19 11-61 5l-23 35H654Q603 377 600 318Zm163 49q26 3 45-6t7-23q-21-13-42 26Z" fill-rule="evenodd"/>
       <path d="M674 306c18-41-34-46-1-74-18 29 34 41 1 74m28 0c17-26-29-38 0-54-12 17 32 32 0 54" fill="#ffe8bc"/>`:
      `<use href="#p" transform="translate(${campo?597:555} 448) scale(${campo?1.28:1.08})"/><use href="#p" transform="translate(${campo?907:1035} 415) scale(.72)"/>
       <use href="#p" transform="translate(295 421) scale(.85)"/>
       ${vezes(72,i=>`<path d="M${i*97%1210-45} ${446+i*7%200}l${i%7*24+13} -4" stroke="#ffdda2" stroke-width="${1+i%3}" opacity=".36"/>`)}`}
    </svg>`;
}
