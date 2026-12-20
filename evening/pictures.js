'use strict';

// Original vector miniatures. The art contains no text, answer metadata or external assets.
const NIGHT_PICTURES = (() => {
  const ink = '#253454', cream = '#fff6dc', gold = '#ffcf69', pink = '#fc846c', teal = '#57cbc3';
  const oval = (x,y,w,h,c) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}"/>`;
  const dot = (x,y,r,c) => oval(x,y,r,r,c);
  const box = (x,y,w,h,c,r=0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`;
  const shape = (c,d) => `<path fill="${c}" d="${d}"/>`;
  const line = (c,w,d) => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" d="${d}"/>`;
  const group = (position,items) => `<g transform="${position}">${items}</g>`;
  const repeat = (n,f) => Array.from({length:n},(_,i) => f(i)).join('');
  const cloud = (x,y,s,c=cream) => group(`translate(${x} ${y}) scale(${s})`,
    box(-51,-16,102,30,c,15)+dot(-24,-13,19,c)+dot(0,-19,26,c)+dot(23,-9,18,c));
  const pin = (x,y,s=1) => group(`translate(${x} ${y}) scale(${s})`,shape(cream,'M0 -8 Q1 -1 7 0 Q1 1 0 8 Q-1 1 -7 0 Q-1 -1 0 -8'));
  const sky = cloud(34,61,.56,'#ffe9cc')+cloud(298,40,.76,'#ffe9cc');
  const ridge = shape('#6b73a2','M0 91 Q61 45 122 92 T320 74V140H0Z')+
    shape('#414e80','M0 110 Q91 83 164 108 T320 92 V140H0Z');
  const water = box(0,101,320,39,'#346589')+repeat(14,i=>box((i*79)%313,106+i*13%33,12+i%4*8,2,'#6ba9bc',1));
  const shore = shape('#233c62','M0 112 Q50 115 101 143H0M320 111 Q285 109 210 144H320');
  const leaves = (x,y,s) => group(`translate(${x} ${y}) scale(${s} 1)`,
    shape('#337976','M0 0Q-42 -23 -39 -32Q-12 -31 0 0M0 0Q-11 -53 2 -53Q17 -47 0 0M0 0Q24 -38 33 -29Q31 -11 0 0'));
  const grass = shape('#80c398','M0 105Q112 91 200 101T320 97V140H0Z')+
    oval(165,121,86,8,'#549884')+leaves(24,142,1.5)+leaves(305,143,-1.3)+
    repeat(6,i=>dot(i<3?40+i*12:222+i*10,110+i*19%25,2.5,gold));
  const desk = box(0,96,320,44,'#ae6675') + box(0,96,320,4,'#e89482')+
    line('#94546a',2,'M0 107h72 M278 112h48 M45 133h55 M236 129h48')+
    oval(164,116,77,10,'#844a63')+pin(53,42,.7)+pin(272,65,.85)+pin(253,24,.48);
  const stars = repeat(21,i=>dot((i*137+19)%320,8+(i*i*29+i*37)%83,i%3===0?1.5:.8,cream));
  const palette = {
    night:['#252758','#b16c89'], dawn:['#506ea5','#ffb682'], blue:['#388ebd','#f5c7ac'],
    jade:['#305981','#77c6b6'], plum:['#493f75','#e59081'], sea:['#65c7cf','#224f81']
  };
  let serial = 0;
  function card(word,reading,gloss,wrong,theme,scene) {
    const [a,b] = palette[theme], id = 'np' + ++serial;
    const art = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 140" aria-hidden="true"><defs><linearGradient id="${id}" x2="0%" y2="100%"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${box(0,0,320,140,'url(#'+id+')')}${scene}</svg>`;
    return { word, reading, gloss, wrong, art };
  }
  return [
    card('月','つき','moon',['雲','雪'],'night',
      stars+dot(161,57,52,'#ffce8022')+dot(161,57,43,'#ffce8022')+
      shape('#ffe695','M176 21 A39 39 0 1 0 199 72 A34 34 0 0 1 176 21')+
      ridge+water+line('#ffc786',3,'M136 106h43 M154 113h35 M144 121h26 M157 132h11')+shore),
    card('星','ほし','star',['月','雲'],'night',
      stars+pin(81,61)+pin(254,26,.8)+pin(231,82,.6)+dot(160,61,53,'#ffd37318')+
      shape(gold,'M160 12L175 44L211 49L185 74L191 109L160 92L129 109L135 74L109 49L145 44Z')+
      shape(cream,'M160 12L160 64L145 44 M109 49L160 64L135 74 M160 64L191 109L160 92')+
      shape('#ec9456','M160 64L211 49L185 74 M160 64L129 109L135 74')+shore),
    card('雲','くも','cloud',['星','雨'],'blue',
      line('#fce7c8',2,'M19 58h35 M238 37h59 M264 46h15')+ridge+
      cloud(160,79,1.38,'#bed9e8')+cloud(158,72,1.38)+cloud(46,32,.35)+cloud(287,76,.49)),
    card('山','やま','mountain',['島','橋'],'dawn',
      sky+dot(230,50,24,gold)+shape('#404e89','M14 125Q85 101 149 17H171Q224 95 316 125Z')+
      shape('#647eb1','M149 17H171L151 59L121 94L64 114L83 94Q122 53 149 17')+
      shape(cream,'M149 17H171Q183 35 207 60L175 45L166 57L156 42L135 65L141 46L110 63Q136 35 149 17')+
      shape('#244866','M0 94Q69 120 157 110T320 92V140H0Z')+cloud(228,86,.45)),
    card('魚','さかな','fish',['鳥','猫'],'sea',
      shape('#a7e4df77','M36 0L0 100V140H37L89 0M113 0L62 140H81L124 0')+
      leaves(37,145,1)+leaves(285,146,-1.7)+oval(152,131,85,5,'#235c74')+
      shape('#d95454','M132 46Q133 7 181 28L196 56M130 93Q144 138 181 101M201 70Q228 34 248 41L239 69L248 100Q228 107 201 70')+
      oval(154,70,63,37,pink)+shape(cream,'M130 36Q156 68 130 104L151 107Q175 69 151 33ZM180 36Q198 68 179 104L194 98Q210 69 194 41Z')+
      dot(116,63,10,cream)+dot(115,62,6,ink)+dot(117,60,2,cream)+line(ink,2,'M95 76Q102 81 108 76')+
      line(cream,2,'M76 56a4 4 0 1 0 0 .1M60 39a7 7 0 1 0 0 .1M88 21a3 3 0 1 0 0 .1')),
    card('鳥','とり','bird',['魚','兎'],'blue',
      sky+ridge+line('#603f54',10,'M-5 116Q173 124 331 94')+line(ink,4,'M145 93V115h-9M164 89V114h-9')+
      shape('#223969','M135 72L78 93L121 98L145 86')+oval(153,74,41,34,'#274777')+
      oval(163,77,31,29,'#ffb159')+dot(178,48,27,'#274777')+shape(gold,'M203 45L222 54L201 58')+
      dot(187,46,8,cream)+dot(188,46,4,ink)+shape('#5fbabf','M159 66Q125 48 100 84Q164 99 159 66')+
      line('#b0e5cf',3,'M116 79l10 -5M130 82l7 -5')+leaves(32,123,1)),
    card('猫','ねこ','cat',['犬','兎'],'plum',
      desk+line('#ea854c',16,'M172 104Q231 124 221 81Q217 65 231 62')+
      oval(158,89,37,32,'#ffaf5c')+oval(158,92,22,25,cream)+
      shape('#ffbc69','M116 58L116 14L144 32H172L200 14L200 58Q202 88 158 88Q113 88 116 58')+
      shape('#e5766a','M122 44L122 26L135 36M194 44L194 26L181 36')+
      shape('#c96741','M148 32L153 48L159 32L166 48L170 32')+dot(139,57,4,ink)+dot(177,57,4,ink)+
      line(ink,2,'M155 64h6l-3 3v3q-4 6 -9 1M158 70q4 6 9 1 M125 64l-24 -4M126 69l-22 4M191 64l24 -4M190 69l22 4')+
      oval(139,115,13,7,cream)+oval(177,115,13,7,cream)),
    card('兎','うさぎ','rabbit',['猫','馬'],'jade',
      grass+dot(199,90,14,cream)+oval(164,94,38,29,'#f7e2dc')+
      [134,166].map((x,i)=>group(`rotate(${i?8:-11} ${x} 54)`,oval(x,38,12,33,cream)+oval(x,38,6,23,'#f99e93'))).join('')+
      oval(150,71,39,30,cream)+dot(132,69,4,ink)+dot(168,69,4,ink)+oval(150,76,5,3,pink)+
      line(ink,1.8,'M150 79q-2 6 -7 3M150 79q2 6 7 3')+oval(137,116,15,7,cream)+oval(175,116,16,7,cream)),
    card('橋','はし','bridge',['島','船'],'plum',
      stars+ridge+water+shape('#233d5c','M0 93H97Q160 26 223 93H320V117H222Q160 46 98 117H0Z')+
      line('#f97959',8,'M14 104Q160 -25 306 104')+
      line('#ffb060',3,'M14 99Q160 -30 306 99')+
      repeat(11,i=>{const x=35+25*i, y=36+0.00305*(160-x)**2;
        return box(x-3,y-17,6,44,pink)+dot(x,y-18,5,gold)})+
      line('#d85b50',8,'M14 120Q160 -8 306 120')+leaves(10,143,2)+leaves(310,143,-2)),
    card('島','しま','island',['橋','船'],'blue',
      sky+box(0,76,320,64,'#497fa3')+water+oval(160,98,119,19,'#6bcdc2')+oval(160,92,88,18,'#ffdc93')+
      oval(155,84,63,15,'#6ca271')+line('#905650',9,'M172 81Q161 45 142 39')+
      shape('#226f63','M144 40Q94 3 78 53Q111 36 144 40Q87 41 103 76Q124 50 144 40Q181 42 199 71Q206 31 144 40Q178 8 214 30Q167 -6 144 40Q123 -1 110 16Z')+
      dot(149,40,6,'#8b5945')+dot(139,46,5,'#6b494a')),
    card('木','き','tree',['花','傘'],'dawn',
      sky+ridge+grass+shape('#713f4d','M146 116Q160 95 155 46H168Q166 105 180 116Z')+
      line('#713f4d',6,'M158 89L121 57M163 75L196 53')+
      dot(123,52,27,'#226c6c')+dot(198,48,27,'#226c6c')+dot(160,40,36,'#31877b')+
      dot(135,34,22,'#6dbd83')+dot(171,33,25,'#6dbd83')+
      repeat(8,i=>oval(116+i*13,37+(i*31)%19,4,2,'#ccdb7b'))),
    card('家','いえ','house',['城','駅'],'night',
      stars+ridge+grass+box(100,60,121,53,cream)+box(194,31,17,34,'#b8665d')+
      shape('#bd4b56','M82 65L160 14L239 65Z')+line('#f48c67',6,'M82 62L160 11L239 62')+
      box(146,73,28,40,'#874c50',3)+dot(166,94,3,gold)+
      [112,185].map(x=>box(x,75,23,25,ink)+box(x+2,77,19,21,gold)+line(ink,2,`M${x+11} 76v22M${x} 87h22`)).join('')+
      shape('#e5ae78','M146 113H174L202 140H123Z')),
    card('船','ふね','boat',['橋','車'],'dawn',
      sky+dot(74,73,22,gold)+box(0,90,320,50,'#3d6c8a')+
      line(ink,4,'M159 19V91')+shape(pink,'M161 18H188L161 27Z')+
      shape(cream,'M154 25L154 84H96ZM164 33Q198 46 221 84H164Z')+
      shape('#b44d4e','M75 87H245L219 111H100Z')+line(gold,4,'M77 88H243')+
      water+line(cream,3,'M79 103H119M214 103H240M135 114H174')),
    card('電車','でんしゃ','electric train',['自動車','自転車'],'jade',
      sky+ridge+line(ink,2,'M0 24H320M52 24V6M268 24V6M142 39l20 -15 20 15')+
      [67,105,219,257].map(x=>dot(x,101,10,ink)+dot(x,101,5,'#b2b6bc')).join('')+
      box(33,38,254,63,cream,12)+box(33,77,254,11,pink)+
      repeat(7,i=>box(44+i*34,47,28,24,ink,4)+line(teal,3,`M${49+i*34} 59l7 -7`))+
      line('#51738a',2,'M77 44V99M110 44V99M213 44V99M246 44V99')+
      dot(278,94,4,gold)+box(0,110,320,30,ink)+repeat(10,i=>box(i*34,115,16,25,'#475876'))),
    card('自転車','じてんしゃ','bicycle',['自動車','飛行機'],'dawn',
      sky+ridge+box(0,117,320,23,'#587386')+
      [100,218].map(x=>group(`translate(${x} 83)`,dot(0,0,35,ink)+dot(0,0,30,'#a3bbd4')+
        repeat(12,i=>group(`rotate(${i*30})`,line(cream,1,'M0 0V29')))+dot(0,0,5,ink))).join('')+
      line('#ed604e',6,'M100 83L134 40L194 43L154 83Z M154 83L128 28M154 83L194 43L218 83 M194 43L187 26')+
      line(ink,6,'M113 27h26 M187 26l15 -9h12 M154 83L166 95h9')+dot(154,83,8,gold)),
    card('飛行機','ひこうき','airplane',['自転車','電車'],'blue',
      sky+cloud(96,124,.9)+cloud(286,125,1)+
      group('rotate(-12 160 70)',shape('#1e567f','M166 68L100 9H122L199 64')+
        shape(cream,'M56 54L90 60H223Q249 60 266 80Q259 92 187 90H109Q69 86 56 77Z')+
        shape(pink,'M56 74L43 26H58L98 66Z')+shape('#e36057','M162 81L99 123H128L201 81Z')+
        repeat(8,i=>dot(106+i*15,72,4,'#244e7a'))+shape('#275275','M229 64H243L256 74H230Z'))),
    card('傘','かさ','umbrella',['靴','袋'],'jade',
      ridge+repeat(16,i=>line('#bedceb',1.5,`M${(i*31)%320} ${(i*19)%113}l-4 11`))+
      oval(164,129,68,5,'#3e6789')+line(ink,6,'M160 14V111a13 13 0 0 0 26 0')+
      shape(pink,'M75 76Q88 19 160 19Q232 19 245 76Q216 59 188 76Q160 59 132 76Q104 59 75 76')+
      shape(gold,'M132 76Q132 30 160 19Q188 30 188 76Q160 59 132 76')),
    card('時計','とけい','clock',['電話','眼鏡'],'night',
      desk+line(ink,7,'M129 97L119 116M191 97L201 116')+
      group('rotate(-32 119 28)',oval(119,28,25,12,pink))+group('rotate(32 201 28)',oval(201,28,25,12,pink))+
      dot(160,65,53,ink)+dot(160,65,50,teal)+dot(160,65,43,cream)+
      repeat(12,i=>group(`rotate(${i*30} 160 65)`,line(ink,i%3?2:4,'M160 28v4')))+
      line(ink,5,'M140 51L160 65L186 50')+line(pink,2,'M160 65L168 97')+dot(160,65,5,pink)),
    card('手紙','てがみ','letter',['切符','新聞'],'plum',
      desk+group('rotate(-7 160 70)',box(84,24,152,91,'#f7d0a0',6)+
        shape('#f9e8bd','M85 113L151 55H168L235 113Z')+
        shape(cream,'M84 26Q83 23 91 23H229Q236 23 236 26L166 80Q160 86 154 80Z')+
        dot(160,76,15,'#bb4656')+dot(160,75,11,pink)+
        shape(cream,'M160 81Q149 72 156 70Q158 69 160 72Q165 67 166 73Q166 76 160 81'))),
    card('眼鏡','めがね','glasses',['指輪','時計'],'blue',
      desk+line('#5e3449',5,'M74 72L117 27Q123 20 134 27M246 72L203 27Q197 20 186 27')+
      line(ink,8,'M67 65H80 M139 70Q160 56 181 70M240 65H253')+
      [113,207].map(x=>dot(x,75,38,ink)+dot(x,75,32,'#aedcee')+
        line(cream,4,`M${x-19} 75l21 -22M${x-12} 85l23 -23`)).join('')),
    card('本','ほん','book',['鍵','箱'],'jade',
      desk+box(72,43,176,73,'#b5414c',5)+
      shape('#f6cb8a','M78 42H242V109Q176 100 160 116Q135 100 78 109Z')+
      shape(cream,'M81 29Q122 14 160 38Q201 14 239 29V101Q191 88 160 111Q121 89 81 101Z')+
      line('#e6b678',3,'M160 41V108')+shape(pink,'M109 23Q117 21 126 24V68L117 60L109 68Z')),
    card('鉛筆','えんぴつ','pencil',['万年筆','切手'],'plum',
      desk+group('rotate(-22 160 70)',box(71,54,163,32,gold)+
        box(71,75,163,11,'#d8853f')+box(71,54,163,6,'#ffe492')+
        box(50,54,34,32,pink,8)+box(69,54,18,32,'#a3c6ca')+box(73,54,4,32,cream)+
        shape('#ffdaa2','M234 54L276 70L234 86Z')+shape(ink,'M261 64L276 70L261 76Z'))),
    card('靴下','くつした','socks',['手袋','帽子'],'night',
      desk+[119,192].map(x=>group(`translate(${x} 0) rotate(9 0 70)`,
        shape(teal,'M-11 18H32V91Q32 112 12 112H-28Q-52 112 -44 91Q-39 82 -11 75Z')+
        box(-16,14,53,20,cream,3)+box(-11,43,43,7,gold)+box(-11,58,43,7,gold)+
        shape(pink,'M-26 79Q-18 94 -26 112Q-48 113 -46 96Q-44 85 -26 79M32 85Q10 86 10 112Q32 115 32 85'))).join('')),
    card('手袋','てぶくろ','gloves',['靴下','帽子'],'jade',
      desk+[115,205].map((x,i)=>group(`translate(${x} 0) scale(${i?-1:1} 1)`,
        box(-26,40,54,61,pink,16)+group('rotate(-38 -26 70)',box(-34,45,17,45,pink,8))+
        repeat(4,j=>box(-26+j*14,[23,13,18,32][j],12,47,pink,6))+
        box(-25,94,53,22,cream,4)+box(-25,102,53,5,gold)+pin(1,70,1.4))).join(''))
  ];
})();
