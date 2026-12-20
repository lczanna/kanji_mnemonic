'use strict';

// In STATIONS order. Some postcards show an excursion from the station.
const NIGHT_STOPS = [
  { landmark: 'Tokyo Station · Marunouchi', food: '江戸前ずし', reading: 'えどまえずし', gloss: 'Tokyo-style sushi',
    word: '赤れんが', kana: 'あかれんが', meaning: 'red brick',
    ja: '赤れんがの駅の前で、友達と写真を撮りました。', en: 'I took a picture with a friend in front of the red-brick station.',
    fact: 'The two domes on the Marunouchi side of Tokyo Station were restored to their 1914 shape.' },
  { landmark: 'Shinagawa-ura', food: '品川巻', reading: 'しながわまき', gloss: 'Rice crackers wrapped in nori',
    word: '屋形船', kana: 'やかたぶね', meaning: 'covered pleasure boat',
    ja: '屋形船の明かりが水に映っていました。', en: 'The lights of the boats were reflected in the water.',
    fact: 'Pleasure boats now moor in this former fishing village, once known for growing nori.' },
  { landmark: 'Shin-Yokohama Ramen Museum', food: '家系ラーメン', reading: 'いえけいらーめん', gloss: 'Thick noodles in pork and soy broth',
    word: '町並み', kana: 'まちなみ', meaning: 'streetscape',
    ja: '地下に降りると、昔の町並みが見えました。', en: 'When I went downstairs, I saw a street from the past.',
    fact: 'The museum recreates a neighborhood from 1958, the year instant ramen went on sale in Japan.' },
  { landmark: 'Odawara Castle', food: 'かまぼこ', reading: 'かまぼこ', gloss: 'Steamed fish cake',
    word: 'お城', kana: 'おしろ', meaning: 'castle',
    ja: 'お城の上から海が見えました。', en: 'I could see the sea from the top of the castle.',
    fact: 'Odawara’s traditional kamaboko is steamed on a little wooden board and sliced into half moons.' },
  { landmark: 'Atami Bay', food: '金目鯛の煮付け', reading: 'きんめだいのにつけ', gloss: 'Alfonsino simmered in soy sauce',
    word: '花火', kana: 'はなび', meaning: 'fireworks',
    ja: '温泉に入ってから、海で花火を見ました。', en: 'After a hot spring bath, I watched fireworks by the sea.',
    fact: 'Atami launches fireworks over the bay even in winter. The surrounding hills echo the explosions.' },
  { landmark: 'Genbei River', food: 'うな重', reading: 'うなじゅう', gloss: 'Grilled eel over rice in a lacquered box',
    word: '湧き水', kana: 'わきみず', meaning: 'spring water',
    ja: '夏でも、湧き水はとても冷たかったです。', en: 'Even in summer, the spring water was very cold.',
    fact: 'Mishima’s springs bring water from Mount Fuji to the surface. Local cooks keep eels in it before grilling.' },
  { landmark: 'Mount Fuji from the tea fields', food: '静岡おでん', reading: 'しずおかおでん', gloss: 'Skewered oden in dark broth',
    word: '茶畑', kana: 'ちゃばたけ', meaning: 'tea field',
    ja: '茶畑の向こうに富士山が見えました。', en: 'I could see Mount Fuji beyond the tea fields.',
    fact: 'Shizuoka oden often comes with a dusting of powdered fish and green seaweed.' },
  { landmark: 'Nakatajima kite festival', food: '浜松餃子', reading: 'はままつぎょうざ', gloss: 'Pan-fried dumplings with bean sprouts',
    word: '凧揚げ', kana: 'たこあげ', meaning: 'kite flying',
    ja: '海の近くで、凧揚げを見ました。', en: 'I watched people fly kites by the sea.',
    fact: 'At the May festival, families celebrate a new baby by flying a large kite with their neighborhood.' },
  { landmark: 'Nagoya Castle', food: '味噌カツ', reading: 'みそかつ', gloss: 'Breaded pork cutlet with miso sauce',
    word: '金のしゃちほこ', kana: 'きんのしゃちほこ', meaning: 'golden roof ornament',
    ja: '屋根の上で金のしゃちほこが光っていました。', en: 'Golden ornaments were shining on the roof.',
    fact: 'A pair of golden shachi, mythical creatures with fish bodies and tiger heads, crown the castle keep.' },
  { landmark: 'Yasaka Pagoda', food: '湯豆腐', reading: 'ゆどうふ', gloss: 'Tofu warmed in a pot of broth',
    word: '五重塔', kana: 'ごじゅうのとう', meaning: 'five-story pagoda',
    ja: '坂を上ると、五重塔が見えてきました。', en: 'As I climbed the hill, the five-story pagoda came into view.',
    fact: 'The pagoda that rises above the tiled roofs of Higashiyama is part of Hōkan-ji Temple.' },
  { landmark: 'Dōtonbori Canal', food: 'たこ焼き', reading: 'たこやき', gloss: 'Round griddle cakes with octopus',
    word: '看板', kana: 'かんばん', meaning: 'signboard',
    ja: '大きな看板の下で、たこ焼きを食べました。', en: 'I ate takoyaki under a huge sign.',
    fact: 'Some restaurants along Dōtonbori advertise with giant three-dimensional models of their food.' },
  { landmark: 'Kobe Port Tower', food: 'そばめし', reading: 'そばめし', gloss: 'Fried rice with chopped noodles',
    word: '港', kana: 'みなと', meaning: 'harbor',
    ja: '港を歩きながら、赤いタワーを見ました。', en: 'I looked at the red tower as I walked along the harbor.',
    fact: 'The red lattice of Kobe Port Tower curves like the sides of a traditional Japanese hand drum.' },
  { landmark: 'Kōraku-en Garden', food: 'きびだんご', reading: 'きびだんご', gloss: 'Soft, sweet millet dumplings',
    word: '庭園', kana: 'ていえん', meaning: 'landscaped garden',
    ja: '庭園の池のそばで、少し休みました。', en: 'I took a short rest beside the pond in the garden.',
    fact: 'In the tale of Momotarō, the hero shares kibi dango with a dog, a monkey and a pheasant.' },
  { landmark: 'Itsukushima Shrine · Miyajima', food: '広島風お好み焼き', reading: 'ひろしまふうおこのみやき', gloss: 'Layered savory pancake with noodles',
    word: '鳥居', kana: 'とりい', meaning: 'shrine gate',
    ja: '赤い鳥居が海に浮かんでいるように見えました。', en: 'The red shrine gate seemed to float on the sea.',
    fact: 'At high tide the gate appears to float. At low tide you can walk across the sand to its base.' },
  { landmark: 'Tokiwa Bridge · Kokura', food: '焼きうどん', reading: 'やきうどん', gloss: 'Stir-fried udon noodles',
    word: '紫川', kana: 'むらさきがわ', meaning: 'Murasaki River',
    ja: '木の橋を渡って、紫川の写真を撮りました。', en: 'I crossed the wooden bridge and took a picture of the Murasaki River.',
    fact: 'In the Edo period, this crossing connected the samurai and merchant quarters of Kokura.' },
  { landmark: 'Nakasu riverside stalls', food: '博多ラーメン', reading: 'はかたらーめん', gloss: 'Thin noodles in pork-bone broth',
    word: '屋台', kana: 'やたい', meaning: 'street food stall',
    ja: '屋台に座って、熱いラーメンを食べました。', en: 'I sat at a food stall and ate hot ramen.',
    fact: 'Ask for kaedama at a ramen shop to get another serving of noodles for the broth left in your bowl.' }
];

function stationArt(index) {
  const i = Number.isInteger(index) && NIGHT_STOPS[index] ? index : 0;
  // Each print uses flat layers and solid inks, with no external assets or SVG IDs.
  const [sky, haze, far, mid, ink, accent, light] = [
    '6f9cb7 f5b490 807a96 495776 253652 c65d44 ffe7ad',
    '4c5c99 f19b86 77719a 434c77 202b52 e75542 ffdb8b',
    '65518c f89869 995374 623b57 2f263d dc4334 ffd889',
    '87c4d8 ffe5cc 9aacc1 5a7b81 203e50 e99394 fff5de',
    '222653 794571 52416c 333460 151e43 ed6371 ffd581',
    '89caca ffe6af 87b59c 34877d 163f4b e97b45 fff9cf',
    '67afc5 fde5ba 84a5b1 38796a 184d51 c5cd54 fff5dc',
    '5b9fc1 ffd994 819eaa 377781 20445b dc4c3f fff6de',
    '876f96 ffc477 aa6b6a 356964 28384a d86735 ffdb67',
    'ac6b89 ffb277 b65f58 753c45 382a40 e94536 ffe2a3',
    '38305e a65684 604475 43325f 1c203e f35565 6fe3d9',
    '496890 f7a28c 7a7694 445878 192f50 e74f3c ffd699',
    '94c6b3 fde2ad 8aab8c 618658 243f46 cf6343 fff3d1',
    'f29370 ffc981 aa7180 675674 302e50 cc392a ffeeba',
    '6786a6 f8c0a5 8c829c 4f6281 24344f b65a44 ffde92',
    '2b4061 af6571 625071 37445d 172536 c54332 ffce79'
  ][i].split(' ').map(c => '#' + c);
  const paper = '#fff0cd', gold = '#ffc357', pine = '#223f40';
  const repeat = (n, fn) => Array.from({length: n}, (_, j) => fn(j)).join('');
  const p = (d, c = ink, o = 1) => `<path fill="${c}" opacity="${o}" d="${d}"/>`;
  const line = (d, c = ink, w = 1, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
  const r = (x, y, w, h, c = ink, o = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" opacity="${o}"/>`;
  const dot = (x, y, a, c, o = 1, b = a) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" opacity="${o}" fill="${c}"/>`;
  const at = (x, y, scale, art, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})">${art}</g>`;
  const sun = (x,y,a) => dot(x,y,a+6,light,.14) + dot(x,y,a,light);
  const cloud = (x,y,s) => at(x,y,s,p('M0 0Q5 -4 18 -3Q25 -12 40 -6Q46 -12 53 -7L60 -4H80L69 -2L99 0Z',paper,.55) + r(15,3,37,1,paper,.6));
  const birds = (x,y,s=1) => at(x,y,s,line('M0 0q5 -1 8 3q2 -5 8 -5M20 -10q4 0 6 3q3 -4 7 -4M28 6q3 0 5 2q1 -3 6 -3',ink,1.4));
  const hills = y => at(0,y,1,p('M0 0l35 -12 31 7 24 -4 30 10 58 -12 29 8 30 -5 41 5 40 -14 42 10v50H0Z',far)
      + p('M0 0L30 -3 89 9 128 6 173 15 201 10 222 9 301 0 332 3 360 -2V40H0Z',mid));
  const lights = (x,y,n,m,dx,dy,c=light) => repeat(n,j=>repeat(m,k=>r(x+dx*j,y+dy*k,dx*.52,dy*.52,c,(j*7+k*3)%5===2?.12:.82)));
  const city = (y,c,offset=0) => repeat(18,j=>{
    const h = 10 + ((j+offset)*37%49);
    return r(j*21-6,y-h,20,h,c) + r(j*21-4,y-h-3,9,3,c) + lights(j*21-3,y-h+5,3,Math.floor(h/7)-1,5,7,haze);
  });
  const sea = (y,c=mid) => r(0,y,360,156-y,c) + repeat(45,j=>r((j*59)%356,y+2+(j*17)%(154-y),5+j%22,1,j%3?light:ink,.12+j%4*.05));
  const reflection = (x,y,c) => repeat(10,j=>r(x-8+j%4*3,y+4*j,15-j%3*3,1.8,c,.77-j*.06));
  const eaves = (x,y,s,c=ink) => at(x,y,s,p('M-50 0Q-13 0 -4 -16H4Q14 -1 50 0L44 5H-44Z',c)+line('M-50 0Q0 8 50 0',paper,1,.6));
  const lantern = (x,y,s) => at(x,y,s,r(-4,-12,8,24)+dot(0,0,8,accent,1,10)+dot(-1,0,5,gold,.9,9)+
      repeat(4,j=>r(-7,-6+4*j,14,1,ink,.25)));
  const bowl = (x,y,s,c) => at(x,y,s,p('M-14 0H14Q12 8 5 10V12H-5V10Q-12 8 -14 0',c)+
    line('M-15 -2H15M-7 -5q-3 -3 0 -6t0 -6M0 -5q-3 -3 0 -6t0 -6M7 -5q-3 -3 0 -6t0 -6',c,2));
  const tree = (x,y,s,c=pine) => at(x,y,s,p('M-2 0l1 -20 -12 -7 12 4 5 -16 1 12 12 -6 -13 10 1 23Z')+
      repeat(4,j=>dot([-12,16,0,5][j],[-27,-31,-36,-42][j],[14,12,20,12][j],c,1,8)));
  const keep = (x,y,s,roof,body,n) => at(x,y,s,p('M-56 0L-40 -24H40L56 0Z',ink)+
      p('M-55 0L-40 -23H14L4 0Z',mid)+repeat(n,j=>{
        const w=40-j*5, h=-24-j*16;
        return r(-w,h-16,2*w,16,body) + r(w*.4,h-16,w*.6,16,ink,.25)
          + repeat(7,k=>r(-w+6+k*(2*w-10)/7,h-10,3,6,ink)) + eaves(0,h-16,(w+10)/50,roof)
          + (j%2?'':p(`M-15 ${h-12}l15 -10 15 10Z`,body)+line(`M-18 ${h-12}l18 -12 18 12`,roof,2));
      }));
  let art = r(0,0,360,156,sky) + repeat(48,j=>r(0,2*j+5,360,2,haze,(j+1)/48)) + r(0,101,360,55,haze);
  switch (i) {
    case 0: { // The twin domes and central gable
      const dome = at(0,0,1,r(-27,0,54,49,accent)+r(-29,2,58,3,paper)+p('M-30 0L-22 -7Q-20 -28 0 -27Q20 -28 22 -7L30 0Z')+
        line('M-12 -4Q-11 -25 0 -27Q12 -25 12 -4M0 -28V-3',mid,2)+r(-2,-33,4,7)+
        repeat(3,j=>r(-23+17*j,9,12,32,paper)+r(-21+17*j,11,8,28,ink)+lights(-20+17*j,12,1,3,7,10)));
      art += sun(118,42,23)+city(108,far)+r(0,78,360,46,accent)+r(0,75,360,6)+r(0,96,360,2,paper)+
        repeat(33,j=>r(j*11,84,6,9,ink)+r(j*11,103,6,14,light))+at(57,70,1,dome)+at(303,70,1,dome)+
        r(145,72,70,49,accent)+p('M136 74L180 51L224 74Z')+p('M145 74L180 56L215 74Z',paper)+dot(180,67,4,ink)+
        repeat(5,j=>r(151+12*j,80,10,39,paper)+r(153+12*j,83,6,36))+r(0,119,360,5)+r(0,124,360,32,mid)+
        p('M140 124H220L300 156H60Z',paper,.38)+tree(15,132,1.3)+tree(346,132,1.3);
      break;
    }
    case 1: {
      const boat=p('M0 0H162L141 13H13Z')+r(10,-4,139,5,accent)+r(21,-23,114,19,paper)+r(17,-28,122,6)+
        lights(26,-20,11,1,10,21,mid)+repeat(9,j=>lantern(29+j*12,-19,.41));
      art+=sun(244,51,25)+city(102,far)+city(117,mid,2)+sea(113)+reflection(230,115,light)+
        at(210,109,.7,boat)+at(24,125,1.13,boat)+reflection(80,140,gold)+reflection(145,139,accent)+birds(104,26);
      break;
    }
    case 2: {
      art+=city(107,far)+p('M0 156V0L119 46V120H242V52L360 8V156Z',mid)+p('M98 156L145 118H218L265 156Z',haze,.55);
      for (const side of [0,1]) art+=`<g transform="translate(${side*360} 0) scale(${side?-1:1} 1)">`+
        p('M0 42L129 73V124L0 156Z')+p('M0 71L133 84V119L0 145Z',light)+repeat(9,j=>r(j*15,76+j,3,65-j*4))+
        p('M0 49L122 73L137 86L0 79Z',accent)+repeat(6,j=>r(j*18,19+j*4,12,19,gold,.4))+lantern(29,86,1.3)+lantern(101,89,.75)+'</g>';
      art+=dot(307,56,22,ink)+dot(307,56,20,accent)+bowl(307,58,1,paper)+
        p('M140 156L161 122H199L227 156Z',light,.26)+repeat(4,j=>r(154-j*6,123+j*7,51+j*13,1,ink,.35))+
        line('M2 0Q166 93 360 5M2 11Q173 105 360 14',ink)+repeat(9,j=>lantern(50+j*32,34+26*Math.sin(j*.39),.48));
      break;
    }
    case 3:
      art+=sun(268,42,25)+cloud(42,32,.92)+hills(85)+keep(171,133,1.17,ink,paper,3)+p('M0 145Q197 108 360 135V156H0Z')+
        repeat(8,j=>tree([8,37,83,105,252,284,317,348][j],151,[2,1.5,1.2,.8,.9,1.3,1.2,2][j],j%2?'#ffd4ce':accent))+birds(76,49);
      break;
    case 4:
      art+=hills(94)+sea(114,ink)+repeat(39,j=>dot((j*67)%360,104+j%8,1.1,gold))+
        [[99,54,41,light],[262,51,38,accent],[193,78,19,paper]].map(([x,y,a,c])=>at(x,y,1,
          repeat(23,j=>at(0,0,1,line(`M0 -4V-${a*.55}M0 -${a*.64}L1 -${a*.84}M2 -${a*.97}l1 -2`,c,1.4),j*360/23)))+
          reflection(x,116,c)).join('')+p('M0 112L38 126L87 136Q145 149 299 156H0Z');
      break;
    case 5:
      art+=sun(245,36,20)+hills(69)+sea(91)+p('M0 81L161 99L99 116L27 156H0ZM360 78L202 97L254 121L301 156H360Z',pine)+
        r(98,87,160,7,accent)+r(98,77,160,3,accent)+repeat(12,j=>r(98+j*14,75,3,12,accent))+
        repeat(9,j=>dot(131+22*Math.sin(j),99+j*7,5+j*1.9,light,.85,2+j*.24))+
        repeat(7,j=>tree([14,43,87,116,240,277,340][j],113,[2.8,2,1.6,1.3,1.38,1.89,2.7][j],j%2?mid:pine))+
        repeat(11,j=>line(`M${j*7-18} 18q30 30 14 ${48+j%4*11}`,mid,3));
      break;
    case 6:
      art+=sun(76,46,23)+p('M39 98Q133 85 191 28L220 28Q263 77 360 97Z',mid)+
        p('M135 72L191 28H220L268 71L231 52L237 62L210 44L202 59L198 45L172 66L178 52Z',light)+
        cloud(228,63,1.27)+cloud(15,68,.9)+hills(99)+p('M0 96Q145 124 360 93V156H0Z',accent)+
        repeat(7,j=>p(`M${j*72-80} 156L${145+j*14} 110L${151+j*14} 110L${j*72-42} 156Z`,mid))+
        tree(27,118,1.4)+tree(60,116,.75);
      break;
    case 7:
      art+=cloud(198,54,1.5)+cloud(-12,84,1)+sea(111)+p('M0 120Q180 144 360 118V156H0Z',paper)+
        [[97,48,1.1,14],[186,72,.6,-8],[274,41,.96,-19],[38,91,.45,10]].map(([x,y,s,a])=>
        line(`M${x} ${y}Q${x+4} 100 ${x+50} 147`,ink,.8)+at(x,y,s,r(-24,-24,48,48,ink)+r(-22,-22,44,44,paper)+
        p('M-21 0L0 -21L21 0L0 21Z',accent)+dot(0,0,13,ink)+dot(0,0,8,gold)+line('M-24 -24L24 24M-24 24L24 -24',paper,.6),a)).join('');
      break;
    case 8:
      art+=sun(97,51,33)+cloud(46,60,1.1)+hills(106)+keep(217,139,1.12,mid,paper,5)+
        p('M191 30q-6 -7 -3 -14l-7 -6 13 3q-5 8 5 17ZM243 30q6 -7 3 -14l7 -6 -13 3q5 8 -5 17Z',light)+
        p('M0 136Q75 125 184 135T360 134V156H0Z',pine)+
        repeat(10,j=>tree(j*39,162,[1.7,2,1.5,.9,.6,.59,.5,.7,1.2,1.9][j],j%2?accent:pine));
      break;
    case 9:
      art+=sun(138,51,29)+hills(85)+r(209,10,2,55)+repeat(7,j=>dot(210,17+j*3,3,ink,1,.94))+
        repeat(5,j=>r(197-j*2,43+j*15,26+j*4,17,accent)+r(202-j*2,43+j*15,16+j*4,17)+eaves(210,44+j*15,.49+j*.093))+
        p('M0 41L146 101V124L42 156H0ZM360 33L239 104V125L299 156H360Z')+
        p('M0 72L132 107V124L0 143ZM360 70L250 107V124L360 146Z',mid)+
        line('M0 65L133 105M360 62L248 106',haze,2)+line('M0 71L133 108M360 67L248 108',ink,5)+
        repeat(2,j=>at(j?360:0,0,1,repeat(15,k=>r((j?-1:1)*(10+k*7),84+k*2,3,49-k*2.6,light,.68))))+
        lantern(37,104,1.23)+lantern(304,107,.9)+p('M59 156L150 125H227L287 156Z',light,.36);
      break;
    case 10:
      art+=city(116,far)+sea(115,ink)+repeat(9,j=>{
        const x=j*42, y=16+j*17%40,c=[accent,gold,light][j%3];
        const sign=j%3===0 ? bowl(x+18,y+23,.82,ink) : j%3===1 ?
          dot(x+18,y+21,10,ink,.8)+dot(x+18,y+21,6,c) :
          p(`M${x+18} ${y+9}l4 8 8 4 -8 4 -4 8 -4 -8 -8 -4 8 -4Z`);
        return r(x,y,37,98-y,j%2?ink:mid)+r(x+4,y+5,28,31,c)+sign+
          lights(x+4,87,4,3,8,6,c)+reflection(x+13,118,c);
      })+line('M-8 115Q168 78 368 115',ink,12)+line('M-8 108Q168 71 368 108',paper,2);
      break;
    case 11:
      art+=sun(256,52,23)+hills(74)+city(127,mid)+sea(122,ink)+reflection(110,125,accent)+reflection(260,126,light)+
        p('M171 117L186 83L213 110L234 69L270 112L298 91L319 117Z',paper)+
        repeat(10,j=>line(`M${190+j*12} 117L234 69`,mid,1.2))+
        repeat(9,j=>line(`M${90+j*5} 40Q${110+(j-4)*2} 77 ${82+j*7} 118`,accent,2))+
        repeat(8,j=>line(`M${90+j*5} 40L${138-j*8} 118`,accent,1.35))+
        r(89,20,42,25,paper)+r(88,24,44,4)+r(88,32,44,5)+r(87,16,46,5,accent)+r(109,7,2,9);
      break;
    case 12:
      art+=cloud(78,41,1.3)+hills(73)+r(0,99,360,57,mid)+sea(116,'#538d8d')+keep(266,95,.64,ink,'#50464b',4)+
        p('M0 130Q77 96 166 143L148 156H0Z',pine)+p('M360 99Q268 105 240 124L360 135Z',pine)+
        r(97,75,76,31,'#955c42')+lights(101,78,7,1,10,38,paper)+eaves(135,72,1.1)+
        tree(59,119,1.94)+tree(177,112,1.25)+tree(308,118,1.6)+tree(337,120,1.8)+
        repeat(10,j=>dot(169+j*27%172,132+j*13%24,8,light,.77,1.2));
      break;
    case 13:
      art+=sun(90,64,36)+cloud(14,76,1.1)+hills(90)+sea(109)+reflection(91,111,light)+
        repeat(2,j=>at(180+j*91,0,1,p('M-5 42L-9 123H9L5 42Z',accent)+r(-23,85,5,39,accent)+r(18,85,5,39,accent)+
          r(-26,84,52,6,accent)+reflection(0,125,accent)))+
        r(155,62,141,8,accent)+r(219,42,13,22,accent)+r(217,48,17,13,ink)+r(141,36,169,10,accent)+
        p('M127 23Q222 38 324 23L316 35Q224 46 134 35Z')+birds(33,22,.88);
      break;
    case 14:
      art+=sun(246,42,24)+city(105,far)+keep(103,103,.82,ink,paper,3)+sea(105)+
        repeat(9,j=>r(9+j*43,90+Math.pow(j-4,2)*1.65,8,39)+reflection(12+j*43,133,ink))+
        line('M-15 123Q180 43 375 123',ink,12)+line('M-15 118Q180 38 375 118',accent,5)+
        line('M-15 101Q180 21 375 101',ink,4)+repeat(19,j=>r(j*20,57+Math.pow(j-9,2)*.43,3,24))+
        tree(2,133,1.6)+tree(353,135,1.7);
      break;
    case 15:
      art+=city(105,mid)+sea(109)+repeat(5,j=>reflection(217+j*33,110,j%2?accent:gold))+
        p('M0 105H211L333 156H0Z')+at(199,68,.49,r(0,0,94,92)+r(7,3,80,49,gold)+r(-7,-10,109,24,accent))+
        r(26,53,164,76)+r(32,61,152,50,light)+r(18,105,181,7,accent)+p('M9 52L36 26H173L203 52Z')+
        repeat(7,j=>r(13+j*27,51,25,22,accent)+r(19+j*27,50,2,23,gold,.4))+
        repeat(4,j=>r(40+j*38,126,7,25,mid)+r(32+j*38,124,24,6,accent)+dot(50+j*33,104,11,paper,1,4))+
        bowl(107,43,.74,paper)+repeat(3,j=>r(46+j*36,101,8,4,mid))+
        lantern(19,77,1.5)+lantern(183,77,1.5)+line('M62 98q-7 -5 1 -12t0 -11M102 98q-7 -5 1 -12t0 -11',paper,2);
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 156" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${art}</svg>`;
}
