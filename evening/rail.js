'use strict';

// A small travel poster. Layer the lake behind the bridge and the train
// behind the blossoms, so the same landscape works in daylight and at dusk.
function railArt(stop, night) {
  const i = Math.abs(Math.trunc(Number(stop) || 0)) % 16;
  const id = 'rail-' + (night ? 'dusk' : 'day') + i + '-';
  const fill = k => 'url(#' + id + k + ')';
  const repeat = (n, fn) => Array.from({length:n}, (_,j) => fn(j)).join('');
  const path = (c,d,a=1) => `<path fill="${c}" opacity="${a}" d="${d}"/>`;
  const box = (c,x,y,w,h,r=0) => `<rect fill="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  const dot = (c,x,y,r,a=1) => `<circle fill="${c}" cx="${x}" cy="${y}" r="${r}" opacity="${a}"/>`;
  const at = (x,y,s,art) => `<g transform="translate(${x} ${y}) scale(${s})">${art}</g>`;
  const gradient = (k,colors) => `<linearGradient id="${id+k}" x2="0" y2="1">` +
    colors.map((c,j) => `<stop offset="${j/(colors.length-1)}" stop-color="${c}"/>`).join('') + '</linearGradient>';
  const ink = '#152644', light = night ? '#ffdd92' : '#fff9d4';
  const sky = night ? ['#121d4b','#514d92','#ec8e95'] :
    [['#77bed6','#ffccb1','#ffefbb'],['#82cacf','#ffdeb8','#fff4cc'],['#84abd5','#ffbea4','#ffdb96']][i%3];
  const water = night ? ['#7873ac','#283c77','#19274c'] : ['#a6e2de','#5fb1c6','#3978a8'];
  const blue = night ? '#3f437e' : '#517eae';
  const cloud = (x,y,s) => at(x,y,s,path(night ? '#b483aa' : '#ffefd7',
    'M0 0Q5 -3 14 -3Q16 -9 29 -8Q37 -20 56 -11Q62 -6 67 -7Q77 -8 84 -3L103 0ZM20 4H72L40 6Z',.8));
  const town = repeat(31,j=>{
    const x = j*12-3, y = 91 - (j*13+i*3)%8;
    return box(night ? '#383c63' : ['#c68f87','#fee1be','#b2b2af'][j%3],x,y,12,96-y)
      + path(ink,`M${x-2} ${y}l4 -3h8l4 3Z`,.83)
      + box(light,x+2,y+1,3,2)+(j%3 ? box(light,x+8,y+1,2,2) : '');
  });
  const pier = x => at(x,0,1,
    path(night ? '#27305a' : '#687697','M-18 149H18L10 159V184H-10V159Z') +
    path(ink,'M-18 149H18L10 159V184H2V162L-10 159Z',.53) +
    box(ink,-13,180,26,5)+path(ink,'M-12 185H14L10 190L17 192H-2L1 194H10V196H-9L-5 190Z',.37));
  const shell = fill('body'), windowColor = night ? '#ffe6ab' : '#25486a';
  const train = box(ink,-6,124,253,14,5) + box(shell,-6,109,140,26,3)
    + path(shell,'M136 135V112Q136 109 140 109H230C248 109 253 113 265 120C277 126 303 126 303 131Q303 135 290 135Z')
    + path('#204895','M-5 125H134V128H-5ZM136 125H259L282 128H136ZM-5 129H134V130H-5ZM136 129H278L290 130H136Z')
    + repeat(2,k=>at(k*129-8,0,1,
      repeat(8,j=>box(windowColor,21+j*10,115,6.3,6.8,1.5)) +
      box('#93a6be',102,111,11,22,1.5)+box(shell,102.7,111.7,9.6,20.6,1)+box(windowColor,105,114,5,8,1.6)
      +box('#204895',102,125,11,3)))
    + box('#657e9e',133,111,3,23)
    + path(ink,'M236 112Q249 111 265 122L250 121L243 119Z')
    + path('#75b3cf','M251 115L260 120L255 119Z')
    + path(light,'M278 126L293 128L288 129Z')+box('#a6bed3',17,107,52,2,1);
  const flowers = () => {
    const colors = night ? ['#493561','#883f76','#c56a94','#fba5af'] : ['#973e63','#e56e89','#ffa6ad','#ffdfd6'];
    return repeat(4,k=>repeat(10,j=>dot(colors[k],(j*17+k*7)%39-19,3-k*4+(j*7%6),
      9-k*1.6+j%3))) + repeat(13,j=>dot(colors[3],(j*17)%47-21,j*11%20-10,1.2));
  };
  const blossom = (x,y,s) => at(x,y,s,`<use href="#${id}flowers"/>`);
  const xSun = 74+i%4*6;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 202" width="100%" style="display:block;height:auto" aria-hidden="true" focusable="false">
    <defs>
      ${gradient('sky',sky)}
      ${gradient('water',water)}
      ${gradient('body',night ? ['#ffeddf','#dddeef','#8d9dc4'] : ['#fffdf6','#ffffff','#a3bed1'])}
      <g id="${id}flowers">${flowers()}</g>
    </defs>
    ${box(fill('sky'),0,0,360,100)}
    ${night ? repeat(35,j=>dot('#fff6da',j*79%360,(j*43+i)%59,j%7 ? .53 : 1,.85)) : ''}
    ${dot(light,xSun,45,30,.11)+dot(light,xSun,45,24,.17)+dot(light,xSun,45,18)}
    ${cloud(-18,52,.97)+cloud(104,32,.48)+cloud(257,36,.85)}
    ${path(blue,'M39 89Q111 79 160 48L190 27L208 27Q259 67 338 83V97H39Z')}
    ${path(night ? '#7366a1' : '#94b2d0','M43 89Q111 79 160 48L190 27H204L186 42L191 42L162 63L172 60L143 82Z')}
    ${path(night ? '#cec3e8' : '#fff6ed','M140 60L190 27L197 28L201 26L208 27L244 52L217 40L226 52L205 39L209 50L199 38L185 56L190 41L165 56L175 44Z')}
    ${path(night ? '#b094c9' : '#d6e9f4','M200 30L208 27L244 52L217 40L226 52L203 36L199 38L185 56L193 39Z')}
    ${cloud(208,66,.68)+cloud(56,68,.88)+cloud(297,58,.75)}
    ${path(night ? '#383d72' : '#4a7698','M0 51L24 60L34 58L71 71L89 69L135 83L205 72L235 79L288 59L304 61L344 40L360 48V99H0Z')}
    ${path(night ? '#202e58' : '#27647a','M0 65Q44 67 103 87L121 84L150 90L214 83L263 76L275 79L333 61L360 56V99H0Z')}
    ${town+box(ink,0,94,360,3)+box(fill('water'),0,97,360,105)}
    ${repeat(74,j => box(j%4 ? (night ? '#9184be' : '#b7e9e6') : light,j*67%360,98+j*17%103,4+j*7%19,.8,.4))}
    ${repeat(26,j=>box(light,xSun-15+j*11%25,98+j*4,5+j*5%19,1.3,.7))}
    ${pier(68)+pier(170)+pier(272)}
    ${box(ink,0,137,360,14)+box('#7a95ad',0,138,360,3)+box('#426280',0,142,360,5)}
    ${repeat(30,j=>box(ink,j*12,142,1,5))}
    ${train}
    ${path(ink,'M360 114Q326 144 315 202H328Q331 171 360 146ZM360 150Q334 145 288 149Q332 151 341 161ZM0 190Q41 191 91 175Q69 187 0 202Z')}
    ${blossom(357,109,1.3)+blossom(331,123,.84)+blossom(308,148,1)+blossom(283,155,.64)+blossom(356,163,1.2)}
    ${blossom(11,164,1.2)+blossom(46,178,1.2)+blossom(86,180,.68)+blossom(0,195,1.7)}
    ${path(ink,'M0 202V180Q51 177 68 193Q109 189 137 202ZM210 202Q266 185 293 187L360 156V202Z')}
    ${blossom(323,198,1.2)+blossom(368,186,1.17)+blossom(275,201,.8)+blossom(74,205,1)}
    ${repeat(12,j=>at((j*37+110)%343,150+j*31%50,1,path(j%2?'#ffd2d6':'#fa8094','M0 0Q1 4 5 2L4 1Q2 -1 0 0')))}
  </svg>`;
}
