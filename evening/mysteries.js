'use strict';

// Each case stands alone. The first choice is the answer before the UI shuffles it.
const NIGHT_STORIES = [
  {
    id: 'm01', title: 'The Fourth Guest',
    intro: 'At Café Tsuki by Tokyo’s Sumida River, Emi counts four wet trails on the floor but only three guests.',
    clues: [
      {
        ja: '一番細い足跡は、窓から始まっている。',
        ask: 'Where does the narrowest trail start?',
        choices: ['At the window', 'At the front door', 'Under a table'],
        note: '足跡（あしあと）means footprints. 窓（まど）is a window.'
      },
      {
        ja: 'いすの下に、小さな鈴が落ちていた。',
        ask: 'What did someone lose under a chair?',
        choices: ['A little bell', 'A small key', 'A silver coin'],
        note: '鈴（すず）is a small bell. 落ちていた means it was lying there.'
      },
      {
        ja: '魚を焼き始めると、棚の上で「ニャー」と声がした。',
        ask: 'Where should Emi look for the fourth guest?',
        choices: ['On top of the shelf', 'Behind the stove', 'Inside the cupboard'],
        note: '棚（たな）の上（うえ）means on top of the shelf. The smell of grilled fish drew a meow.'
      }
    ],
    ending: 'A striped cat peers over the plates. His collar says Sora. Emi clips the bell back on and adds a fourth seat by the window.'
  },
  {
    id: 'm02', title: 'A Letter with No Address',
    intro: 'A letter on the café counter has directions where the address should be.',
    clues: [
      {
        ja: '橋を渡らずに、川に沿って歩いてください。',
        ask: 'Which route should Emi take?',
        choices: ['Stay on this bank and follow the river', 'Cross the bridge and turn right', 'Walk away from the river'],
        note: '渡らずに（わたらずに）means without crossing. 川に沿って means along the river.'
      },
      {
        ja: '二つ目の角を左に曲がると、赤い屋根が見えます。',
        ask: 'Which turn reveals the red roof?',
        choices: ['The second left', 'The first left', 'The second right'],
        note: '二つ目（ふたつめ）means the second one. 角（かど）is a corner.'
      },
      {
        ja: 'その家の向かいで、毎朝パンを焼く人へ。',
        ask: 'Who should get the letter?',
        choices: ['The baker opposite the red roof', 'The family under the red roof', 'The baker next door to the café'],
        note: '向かい（むかい）means across from. 焼く（やく）here means to bake.'
      }
    ],
    ending: 'Ren the baker recognizes his daughter’s handwriting. She just walked home alone for the first time and wanted to see if her directions worked.'
  },
  {
    id: 'm03', title: 'The Silent Piano',
    intro: 'Every night a tune drifts out of the closed music shop between Café Tsuki and the station.',
    clues: [
      {
        ja: '店のピアノは先週、全部売れた。',
        ask: 'What happened to the shop’s pianos?',
        choices: ['They all sold last week', 'They arrived last week', 'They are all being repaired'],
        note: '全部（ぜんぶ）means all of them. 売れた（うれた）means sold.'
      },
      {
        ja: '曲が始まると、駅の前に人が集まる。',
        ask: 'Where does a crowd gather as the tune starts?',
        choices: ['In front of the station', 'Inside the music shop', 'Behind the café'],
        note: '集まる（あつまる）means to gather. 駅の前 is in front of the station.'
      },
      {
        ja: '最後の音が聞こえると、電車のドアが閉まった。',
        ask: 'What is the tune most likely signaling?',
        choices: ['A train is about to leave', 'A concert is about to start', 'The café is about to close'],
        note: '最後（さいご）の音 is the last note. 閉まった（しまった）means the doors closed.'
      }
    ],
    ending: 'Emi waits on the platform. There it is, the departure melody. The empty shop across the street makes a wonderful echo chamber.'
  },
  {
    id: 'm04', title: 'The Extra Slice',
    intro: 'Ren brings a cake for six to Café Tsuki and finds seven empty plates waiting.',
    clues: [
      {
        ja: '今夜のお客さんは六人だけです。',
        ask: 'How many people are actually coming?',
        choices: ['Exactly six', 'At least seven', 'Fewer than six'],
        note: 'お客さん（おきゃくさん）means guests. 六人だけ（ろくにんだけ）means only six people.'
      },
      {
        ja: '七枚目の皿だけ、フォークが二本ある。',
        ask: 'What is different about the seventh plate?',
        choices: ['It has two forks', 'It has no fork', 'It has two slices'],
        note: '七枚目（ななまいめ）is the seventh flat object. 二本（にほん）counts two long objects.'
      },
      {
        ja: '「今夜は二人で店を閉めるから、少し残してね。」',
        ask: 'Who will share the extra slice?',
        choices: ['The two people closing the café', 'Two guests arriving late', 'Two friends waiting outside'],
        note: '店を閉める（みせをしめる）means to close up shop. 残してね means save some.'
      }
    ],
    ending: 'After the guests leave, Emi and Ren split the last slice. Each insists the other take the strawberry. They cut that in half too.'
  },
  {
    id: 'm05', title: 'Rain on a Clear Night',
    intro: 'Three customers arrive at Café Tsuki with wet shoulders under a cloudless Tokyo sky.',
    clues: [
      {
        ja: '三人とも同じ花屋の前を通った。',
        ask: 'What do all three routes have in common?',
        choices: ['They passed the same flower shop', 'They crossed the same bridge', 'They stopped at the same bakery'],
        note: '三人とも（さんにんとも）means all three. 通った（とおった）means passed by.'
      },
      {
        ja: '道の片側だけがぬれている。',
        ask: 'Where is the pavement wet?',
        choices: ['On just one side of the street', 'Only down the middle', 'On both sides of the street'],
        note: '片側（かたがわ）means one side. だけ limits the wet patch to that side.'
      },
      {
        ja: '二階のベランダから、植木鉢の水が落ちてくる。',
        ask: 'What explains the wet shoulders?',
        choices: ['Water draining from the pots above', 'A hose spraying across the road', 'A leak in a street pipe'],
        note: '植木鉢（うえきばち）means flowerpot. 落ちてくる is falling down toward you.'
      }
    ],
    ending: 'Upstairs, the florist’s son has watered every plant twice. He sets saucers under the pots and offers three very small bouquets.'
  },
  {
    id: 'm06', title: 'The Backward Sign',
    intro: 'The new sign at Café Tsuki is impossible to read from the riverside path.',
    clues: [
      {
        ja: '看板は川のほうを向いている。',
        ask: 'Which way does the sign face?',
        choices: ['Toward the river', 'Toward the station', 'Into the café'],
        note: '看板（かんばん）means sign. ～のほうを向く means to face toward something.'
      },
      {
        ja: '文字は上下が逆で、左右はそのままだ。',
        ask: 'How are the letters flipped?',
        choices: ['Top and bottom reversed', 'Left and right reversed', 'Both directions reversed'],
        note: '上下（じょうげ）means top and bottom. 逆（ぎゃく）means reversed.'
      },
      {
        ja: '船が通った後、波が消えるまで待ってください。',
        ask: 'Where will the letters look right once the waves settle?',
        choices: ['In the reflection on the river', 'On the passing boat', 'In the café window behind the sign'],
        note: '波（なみ）means waves. 消えるまで（きえるまで）means until they disappear.'
      }
    ],
    ending: 'The ripples settle. Floating in the reflection are the words “Hot coffee.” A boatman on the pier raises his empty cup.'
  },
  {
    id: 'm07', title: 'The Last Page',
    intro: 'A customer returns a detective novel to the café bookshelf, but nobody can turn the last page.',
    clues: [
      {
        ja: '最後のページは破れていない。のりでくっついている。',
        ask: 'What has happened to the page?',
        choices: ['It is glued to another page', 'It was torn out', 'It was folded in half'],
        note: '破れていない（やぶれていない）means it is intact. のり here means glue.'
      },
      {
        ja: '二枚の間に何か固い物が入っている。',
        ask: 'What can Emi feel between the pages?',
        choices: ['Something hard', 'Something wet', 'Something soft'],
        note: '間（あいだ）means between. 固い（かたい）means hard or firm.'
      },
      {
        ja: '表紙の裏に「答えは駅の三番ロッカーに」と書いてある。',
        ask: 'What hidden object would help finish the story?',
        choices: ['A key to station locker 3', 'A ticket for platform 3', 'A key to hotel room 3'],
        note: '表紙（ひょうし）の裏 is the inside of the cover. 答え（こたえ）means answer.'
      }
    ],
    ending: 'A tiny key slips out. Locker 3 holds the last chapter and a note from the author asking whether the ending was worth the walk.'
  },
  {
    id: 'm08', title: 'The Empty Frame',
    intro: 'A new exhibit at Café Tsuki consists of an empty frame hanging in the window.',
    clues: [
      {
        ja: '絵の代わりに、丸い穴が一つある。',
        ask: 'What takes the place of a painting?',
        choices: ['A single round opening', 'A round mirror', 'A sheet of glass'],
        note: '代わりに（かわりに）means instead of. 穴（あな）is a hole.'
      },
      {
        ja: '奥の席に座ると、穴から空だけが見える。',
        ask: 'What fills the opening from the back seat?',
        choices: ['Only the sky', 'Only the river', 'Only the rooftops'],
        note: '奥（おく）の席 is the seat at the back. 空（そら）means sky.'
      },
      {
        ja: '今夜は満月です。東の空をご覧ください。',
        ask: 'What is the artist waiting to frame?',
        choices: ['The full moon', 'The setting sun', 'A shooting star'],
        note: '満月（まんげつ）means full moon. 東（ひがし）is east.'
      }
    ],
    ending: 'The moon slips perfectly into the circle. The artist writes “Sold” on the label, then gives the back seat to a little boy.'
  },
  {
    id: 'm09', title: 'A Cup for Yesterday',
    intro: 'A caller orders a birthday coffee at Café Tsuki for a date Emi has already crossed off her calendar.',
    clues: [
      {
        ja: '東京ではもう火曜日ですが、こちらはまだ月曜日です。',
        ask: 'What day is it for the caller?',
        choices: ['Monday', 'Tuesday', 'Wednesday'],
        note: 'もう means already. まだ means still. 月曜日（げつようび）is Monday.'
      },
      {
        ja: '兄は毎朝、開店と同時にそちらに着きます。',
        ask: 'When should Emi expect the caller’s older brother?',
        choices: ['As the café opens', 'Just before lunch', 'As the café closes'],
        note: '開店（かいてん）means opening for business. 同時に（どうじに）means at the same time.'
      },
      {
        ja: '兄と私は同じ年の同じ日に生まれました。',
        ask: 'Why can the caller celebrate the same birthday overseas?',
        choices: ['The two are twins', 'The caller is his parent', 'The caller is a year younger'],
        note: '同じ年（おなじとし）means the same year. 生まれました means was born.'
      }
    ],
    ending: 'Emi serves the coffee with a video call from Hawaii. Across two dates, the twins blow out their candles together.'
  },
  {
    id: 'm10', title: 'The Vanishing Bicycle',
    intro: 'The bicycle painted on a wall near Café Tsuki disappears every afternoon.',
    clues: [
      {
        ja: '朝は青い自転車が見えるのに、昼は白い壁しか見えない。',
        ask: 'What remains visible at noon?',
        choices: ['Only a white wall', 'Only the blue wheels', 'A white bicycle'],
        note: '壁（かべ）means wall. のに sets up a surprise or contrast.'
      },
      {
        ja: '雨の日は一日中、自転車が見える。',
        ask: 'When does the bicycle stay visible all day?',
        choices: ['On rainy days', 'On hot days', 'On holidays'],
        note: '雨の日（あめのひ）means rainy days. 一日中（いちにちじゅう）means all day.'
      },
      {
        ja: '晴れた日は、店の人が壁の前に白い布を広げる。',
        ask: 'What hides the bicycle?',
        choices: ['A white cloth spread in front of it', 'White paint washed away by rain', 'A shadow moving over the wall'],
        note: '布（ぬの）is cloth. 広げる（ひろげる）means to spread something out.'
      }
    ],
    ending: 'At sunset the shopkeeper rolls up the sunshade. The painted bicycle reappears, right down to the tiny blue bell.'
  },
  {
    id: 'm11', title: 'Two Left Shoes',
    intro: 'A dancer rushes into Café Tsuki carrying two left shoes minutes before a riverside show.',
    clues: [
      {
        ja: '楽屋には同じ大きさの靴が四つあった。',
        ask: 'How many individual shoes were backstage?',
        choices: ['Four', 'Two', 'Eight'],
        note: '楽屋（がくや）is a dressing room. 四つ（よっつ）counts four individual things.'
      },
      {
        ja: 'もう一人のダンサーは先に駅へ向かった。',
        ask: 'Where did the other dancer head?',
        choices: ['Toward the station', 'Toward the stage', 'Back to the dressing room'],
        note: '先に（さきに）means first or ahead. 向かった（むかった）means headed toward.'
      },
      {
        ja: '「残りの二つは私が持ってるよ。交換しよう！」',
        ask: 'What exchange will give each dancer a pair?',
        choices: ['Trade one left shoe for one right', 'Swap both bags of shoes', 'Trade one left shoe for another left'],
        note: '残り（のこり）means the rest. 交換しよう（こうかんしよう）means let’s swap.'
      }
    ],
    ending: 'They meet halfway on the bridge, swap a shoe apiece and dance back to the stage. The audience thinks it is the opening number.'
  },
  {
    id: 'm12', title: 'The Missing Minute',
    intro: 'At exactly eight each evening, every customer in Café Tsuki stops talking.',
    clues: [
      {
        ja: '時計が八時を指すと、店の音楽も止まる。',
        ask: 'What else goes quiet at eight?',
        choices: ['The café music', 'The traffic outside', 'The clock itself'],
        note: '指す（さす）here means to point to a time. 音楽（おんがく）means music.'
      },
      {
        ja: '窓の外で、女の子が小さな楽器を持っている。',
        ask: 'What is the girl outside holding?',
        choices: ['A small musical instrument', 'A little radio', 'A music book'],
        note: '楽器（がっき）means musical instrument. 持っている means is holding.'
      },
      {
        ja: '一分後、笛の音が止むと、みんなが拍手した。',
        ask: 'Why did everyone fall silent?',
        choices: ['To hear a short flute performance', 'To wait for the clock to chime', 'To listen to a radio announcement'],
        note: '笛（ふえ）means flute here. 拍手（はくしゅ）means applause.'
      }
    ],
    ending: 'The girl bows through the glass. Last week she could play only twenty seconds in front of people. Tonight she finishes the whole piece.'
  },
  {
    id: 'm13', title: 'Return to Sender',
    intro: 'Ren tosses a gift over the garden fence next door, then finds it back on the bakery steps.',
    clues: [
      {
        ja: '箱には歯の跡が二つある。',
        ask: 'What marks are on the box?',
        choices: ['Two tooth marks', 'Two footprints', 'Two round stamps'],
        note: '歯（は）means tooth. 跡（あと）is a trace or mark.'
      },
      {
        ja: '中には犬のおもちゃが入っている。',
        ask: 'What had Ren packed?',
        choices: ['A dog toy', 'A bag of dog treats', 'A toy cat'],
        note: '犬（いぬ）のおもちゃ is a toy for a dog. 中（なか）means inside.'
      },
      {
        ja: '隣の犬は、投げた物を必ず持って帰ってくる。',
        ask: 'Who probably brought back the gift?',
        choices: ['The dog next door', 'A postal worker', 'The neighbor’s child'],
        note: '必ず（かならず）means always or without fail. 持って帰ってくる means to bring back.'
      }
    ],
    ending: 'Ren opens the birthday gift himself. The dog ignores the ball inside and drops the empty box at his feet for another throw.'
  },
  {
    id: 'm14', title: 'Table for One',
    intro: 'A quiet regular at Café Tsuki asks Emi to set out an extra cup every Thursday.',
    clues: [
      {
        ja: 'もう一つのカップには、何も入れないでください。',
        ask: 'How should Emi prepare the second cup?',
        choices: ['Leave it empty', 'Fill it with hot water', 'Add milk only'],
        note: '何も入れないで（なにもいれないで）means please don’t put anything in.'
      },
      {
        ja: '取っ手を右に向けて、窓の近くに置いてください。',
        ask: 'Which way should the handle point?',
        choices: ['To the right', 'To the left', 'Toward the ceiling'],
        note: '取っ手（とって）is a handle. 右（みぎ）means right.'
      },
      {
        ja: '「今日は影の形がうまく描けました。」',
        ask: 'What has the regular been doing?',
        choices: ['Sketching the cup’s shadow', 'Making a replacement handle', 'Taking the cup’s measurements'],
        note: '影（かげ）means shadow. 描けました（かけました）means managed to draw.'
      }
    ],
    ending: 'He shows Emi twelve sketches of the same cup. Its shadow stretches a little farther each Thursday, a calendar made of coffee and light.'
  },
  {
    id: 'm15', title: 'A Race at Dusk',
    intro: 'Two children ask Emi to judge a boat race at the park pond, but neither racer gets in the water.',
    clues: [
      {
        ja: '二人は古い新聞を一枚ずつ持ってきた。',
        ask: 'What did each child bring?',
        choices: ['One sheet of old newspaper', 'One new notebook', 'Two sheets of old newspaper'],
        note: '一枚ずつ（いちまいずつ）means one sheet each. 新聞（しんぶん）is a newspaper.'
      },
      {
        ja: '紙を何度も折って、池に浮かべた。',
        ask: 'What are they racing?',
        choices: ['Folded paper boats', 'Wooden toy boats', 'Boats made of leaves'],
        note: '折る（おる）means to fold. 浮かべる（うかべる）means to set afloat.'
      },
      {
        ja: '赤い船より先に、青い船が向こう岸に着いた。',
        ask: 'Which boat should Emi declare the winner?',
        choices: ['Blue', 'Red', 'Both tied'],
        note: '～より先に（さきに）means before. 向こう岸（むこうぎし）is the opposite bank.'
      }
    ],
    ending: 'Emi lifts the winning boat out of the pond. Across its bow, an old sports headline already says “Blue wins!”'
  },
  {
    id: 'm16', title: 'The Late Photograph',
    intro: 'In a photograph of the café staff, even the photographer is smiling at the camera.',
    clues: [
      {
        ja: '写真を撮ったとき、店には私たち三人しかいなかった。',
        ask: 'How many people were in the café?',
        choices: ['Three in total', 'Three plus a customer', 'Two in total'],
        note: '写真を撮る（しゃしんをとる）means to take a photo. 三人しかいなかった means only three were there.'
      },
      {
        ja: 'カメラは本を五冊重ねた上に置いてあった。',
        ask: 'What held the camera steady?',
        choices: ['Five books stacked together', 'A pile of plates', 'A customer’s hand'],
        note: '五冊（ごさつ）counts five books. 重ねる（かさねる）means to stack.'
      },
      {
        ja: 'ボタンを押してから、十秒後に光った。',
        ask: 'How did the photographer get into the picture?',
        choices: ['A timer gave them ten seconds', 'They stood behind a mirror', 'A fourth person pressed the button'],
        note: '十秒後（じゅうびょうご）means ten seconds later. 光った（ひかった）means flashed.'
      }
    ],
    ending: 'Emi shows you the first attempt. Ten seconds is plenty of time to get into the picture unless Sora the cat steals your chair.'
  },
  {
    id: 'm17', title: 'The Order in Blue Ink',
    intro: 'A note smudged with blue fingerprints slips under the café door with three instructions for a drink.',
    clues: [
      {
        ja: '紅茶とコーヒーなら、紅茶のほうが好きです。',
        ask: 'Which base should Emi use?',
        choices: ['Black tea', 'Coffee', 'Green tea'],
        note: '紅茶（こうちゃ）is black tea. ～のほうが好き means I prefer it.'
      },
      {
        ja: '砂糖は入れずに、牛乳を少し足してください。',
        ask: 'What should she add?',
        choices: ['A little milk only', 'Sugar only', 'Both milk and sugar'],
        note: '入れずに（いれずに）means without putting in. 足す（たす）means to add.'
      },
      {
        ja: '氷がとける前に取りに行きます。',
        ask: 'Which finished drink goes by the door?',
        choices: ['Unsweetened iced milk tea', 'Sweet iced milk tea', 'Unsweetened hot milk tea'],
        note: '氷（こおり）means ice. とける前に means before it melts.'
      }
    ],
    ending: 'Ren arrives with both hands covered in blue icing from a birthday cake. Emi gives him his usual drink and a very long straw.'
  },
  {
    id: 'm18', title: 'The Long Way Home',
    intro: 'Ren usually cycles home in ten minutes, but tonight his ride from Café Tsuki took half an hour.',
    clues: [
      {
        ja: 'いつもの橋は工事中で、通れなかった。',
        ask: 'Why was his usual route blocked?',
        choices: ['Work on the bridge', 'A parade on the bridge', 'Flooding under the bridge'],
        note: '工事中（こうじちゅう）means under construction. 通れなかった means could not get through.'
      },
      {
        ja: '次の橋まで行くと、片道で十分余計にかかる。',
        ask: 'How much time does the detour add in one direction?',
        choices: ['Ten minutes', 'Twenty minutes', 'Thirty minutes'],
        note: '片道（かたみち）means one way. 十分（じゅっぷん）here means ten minutes.'
      },
      {
        ja: 'その上、途中で友達と十分話した。',
        ask: 'What accounts for the full half hour?',
        choices: ['Usual ride, detour and a chat', 'Two detours and no stops', 'An extra twenty minutes chatting'],
        note: 'その上（そのうえ）means on top of that. 途中で（とちゅうで）means along the way.'
      }
    ],
    ending: 'The friend he met was another baker from across the river. Tomorrow they are trying a new loaf together, the first good thing to come out of the roadworks.'
  },
  {
    id: 'm19', title: 'The Silver Key',
    intro: 'Emi finds a silver key beside a row of three locked boxes at the café flea market.',
    clues: [
      {
        ja: 'この鍵は、木の箱の鍵です。',
        ask: 'What kind of box does the key fit?',
        choices: ['A wooden box', 'A metal box', 'A paper box'],
        note: '鍵（かぎ）means key. 木の箱（きのはこ）is a box made of wood.'
      },
      {
        ja: '真ん中の箱だけは鉄でできている。',
        ask: 'Which box can she rule out?',
        choices: ['The middle one', 'The one on the left', 'The one on the right'],
        note: '真ん中（まんなか）means the middle. 鉄（てつ）means iron.'
      },
      {
        ja: '右の木箱の鍵は、二本とも金色だ。',
        ask: 'If the key fits one of the three, which should she try?',
        choices: ['The left box', 'The middle box', 'The right box'],
        note: '二本とも（にほんとも）means both keys. 金色（きんいろ）means gold in color.'
      }
    ],
    ending: 'The left box clicks open. Inside is a collection of keys, each tied to a tiny drawing of the door it once opened.'
  },
  {
    id: 'm20', title: 'Six O’Clock Sharp',
    intro: 'Sora the cat runs to the café door whenever a familiar voice calls, but nobody is there.',
    clues: [
      {
        ja: '声は毎日、午後六時ちょうどに聞こえる。',
        ask: 'When does Sora hear the voice?',
        choices: ['Exactly 6 pm every day', 'A little after 6 pm', 'Exactly 6 am every day'],
        note: '午後（ごご）means pm. ちょうど means exactly.'
      },
      {
        ja: '「ご飯だよ」と言った後、必ず同じせきが二回聞こえる。',
        ask: 'What repeats after the call to dinner?',
        choices: ['Two identical coughs', 'Two soft knocks', 'Two little sneezes'],
        note: 'せき means a cough. 二回（にかい）means twice.'
      },
      {
        ja: '玄関の時計には、声を録音する機能がある。',
        ask: 'Where is the voice coming from?',
        choices: ['A recording on the entryway clock', 'A neighbor behind the door', 'A caller on the café phone'],
        note: '玄関（げんかん）is the entrance. 録音（ろくおん）means recording sound.'
      }
    ],
    ending: 'It is the previous owner’s dinner alarm. Emi keeps the recording and moves Sora’s bowl beside the clock.'
  },
  {
    id: 'm21', title: 'Lights Across the River',
    intro: 'On the anniversary of Café Tsuki, tiny lights appear across the Sumida one by one.',
    clues: [
      {
        ja: '明かりは一つずつ、川の向こうの窓にともった。',
        ask: 'Where are the lights appearing?',
        choices: ['In windows across the river', 'On boats along the river', 'On the bridge overhead'],
        note: '明かり（あかり）means light. 一つずつ（ひとつずつ）means one at a time.'
      },
      {
        ja: '窓ごとに違う文字が一つずつ、全部で五文字見える。',
        ask: 'How is the message arranged?',
        choices: ['Five windows with a character each', 'Five characters in each window', 'One character repeated in every window'],
        note: '窓ごとに（まどごとに）means in each window. 五文字（ごもじ）means five characters.'
      },
      {
        ja: '右から読むと「う・と・が・り・あ」。左から読んでみて！',
        ask: 'What do the neighbors want to tell Emi?',
        choices: ['Thank you', 'Good night', 'Welcome back'],
        note: '左（ひだり）is left. Reverse the order to read ありがとう, thank you.'
      }
    ],
    ending: 'Emi switches the café sign off and on five times in reply. Across the water, five windows fill with waving hands.'
  }
];
