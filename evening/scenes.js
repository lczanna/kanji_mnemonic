'use strict';

const NIGHT_SCENES = [
  {
    id: 'sign01', kind: 'sign', ja: '次の急行は、この駅には止まりません。',
    ask: 'Which train will skip your station?',
    choices: ['The next express', 'The next local', 'The last train tonight'],
    note: '急行（きゅうこう）means express. 止まりません means it will pass without stopping.',
    word: '急行', reading: 'きゅうこう', gloss: 'express train'
  },
  {
    id: 'sign02', kind: 'sign', ja: 'まもなく電車が通過します。',
    ask: 'What is the train about to do?',
    choices: ['Pass through the station', 'Open its doors', 'End its run here'],
    note: '通過（つうか）means passing through. Listen for it before a train goes by.',
    word: '通過', reading: 'つうか', gloss: 'passing through'
  },
  {
    id: 'sign03', kind: 'sign', ja: '待ち合わせは渋谷駅の南改札前で。',
    ask: 'Where should you meet your friend?',
    choices: ['By the south ticket gates', 'At the south bus stop', 'On the southbound platform'],
    note: '改札（かいさつ）refers to the ticket gates. 前 means in front of them.',
    word: '改札', reading: 'かいさつ', gloss: 'ticket gates'
  },
  {
    id: 'sign04', kind: 'sign', ja: 'この電車は当駅始発です。',
    ask: 'What makes this train different?',
    choices: ['It starts its run here', 'It ends its run here', 'It skips the next stop'],
    note: '始発（しはつ）can mean the first train of the day. 当駅始発 means it starts here.',
    word: '始発', reading: 'しはつ', gloss: 'starting here'
  },
  {
    id: 'sign05', kind: 'sign', ja: '次は終点、池袋です。',
    ask: 'You want to stay on past Ikebukuro. Can you?',
    choices: ['No, the train ends there', 'Yes, it continues as a local', 'Yes, it skips Ikebukuro'],
    note: '終点（しゅうてん）is the final stop. 終 means end and 点 means point.',
    word: '終点', reading: 'しゅうてん', gloss: 'final stop'
  },
  {
    id: 'sign06', kind: 'sign', ja: '山手線は外回りに約10分の遅れが出ています。',
    ask: 'What is happening on the outer loop?',
    choices: ['Trains are about ten minutes late', 'Trains run every ten minutes', 'Service ends in ten minutes'],
    note: '遅れ（おくれ）means a delay. 約 before a number means about.',
    word: '遅れ', reading: 'おくれ', gloss: 'delay'
  },
  {
    id: 'sign07', kind: 'sign', ja: '西口は工事のため、東口をご利用ください。',
    ask: 'Why are passengers directed to the east exit?',
    choices: ['Work is underway at the west exit', 'The west exit closes at night', 'The east exit is less crowded'],
    note: '工事（こうじ）means construction work. のため gives the reason for the detour.',
    word: '工事', reading: 'こうじ', gloss: 'construction work'
  },
  {
    id: 'sign08', kind: 'sign', ja: '二子玉川では、右側のドアが開きます。',
    ask: 'Which doors will open at Futako-tamagawa?',
    choices: ['The doors on the right', 'The doors on the left', 'The doors on both sides'],
    note: '右側（みぎがわ）means the right side. Listen for 左側（ひだりがわ）on the left.',
    word: '右側', reading: 'みぎがわ', gloss: 'right side'
  },
  {
    id: 'sign09', kind: 'sign', ja: 'このバスは目黒駅経由、東京駅行きです。',
    ask: 'How does this bus get to Tokyo Station?',
    choices: ['Via Meguro Station', 'Directly, with no stops', 'By skipping Meguro Station'],
    note: '経由（けいゆ）means via. The place named before 経由 is on the way.',
    word: '経由', reading: 'けいゆ', gloss: 'via'
  },
  {
    id: 'sign10', kind: 'sign', ja: '運賃が足りない方は、改札を出る前にご精算ください。',
    ask: 'Your ticket falls short. What should you do?',
    choices: ['Pay the difference before exiting', 'Pay the difference on your next trip', 'Ask for a refund at the exit'],
    note: '精算（せいさん）means settling the amount owed. Look for 精算機, the fare adjustment machine.',
    word: '精算', reading: 'せいさん', gloss: 'fare adjustment'
  },
  {
    id: 'sign11', kind: 'sign', ja: '忘れ物のお問い合わせは駅員まで。',
    ask: 'You left a bag on the train. Who can help?',
    choices: ['Station staff', 'The train driver', 'A nearby shopkeeper'],
    note: '駅員（えきいん）means station staff. 忘れ物 is something you left behind.',
    word: '駅員', reading: 'えきいん', gloss: 'station staff'
  },
  {
    id: 'sign12', kind: 'sign', ja: '新宿行きの電車は、発車ホームが3番から5番に変更になりました。',
    ask: 'Where should you board for Shinjuku now?',
    choices: ['Platform 5', 'Platform 3', 'Either platform 3 or 5'],
    note: '変更（へんこう）means a change. 3番から5番に tells you the old platform first, then the new one.',
    word: '変更', reading: 'へんこう', gloss: 'change'
  },

  {
    id: 'nursery01', kind: 'nursery', ja: '雨のため、明日の遠足は来週に延期します。',
    ask: 'What happened to the nursery trip?',
    choices: ['It moved to next week', 'It was canceled altogether', 'It will be indoors tomorrow'],
    note: '延期（えんき）means postponement. 来週 tells you when the trip will happen.',
    word: '延期', reading: 'えんき', gloss: 'postponement'
  },
  {
    id: 'nursery02', kind: 'nursery', ja: '今日は暑いので、外遊びは中止します。',
    ask: 'What has the teacher called off?',
    choices: ['Outdoor play', 'The afternoon snack', 'The whole nursery day'],
    note: '中止（ちゅうし）means cancellation. 外遊び is playing outside.',
    word: '中止', reading: 'ちゅうし', gloss: 'cancellation'
  },
  {
    id: 'nursery03', kind: 'nursery', ja: 'お迎えが遅くなる場合は、園にご連絡ください。',
    ask: 'When should you contact the nursery?',
    choices: ['If you will pick up late', 'If you will drop off early', 'If your child misses lunch'],
    note: '迎え（むかえ）means pickup. お迎え is the polite form you often hear at nursery.',
    word: '迎え', reading: 'むかえ', gloss: 'pickup'
  },
  {
    id: 'nursery04', kind: 'nursery', ja: '靴下にもお名前を書いてください。',
    ask: 'What else needs a name label?',
    choices: ['Socks', 'Shoes', 'Slippers'],
    note: '名前（なまえ）means name. The も in 靴下にも adds socks to the list.',
    word: '名前', reading: 'なまえ', gloss: 'name'
  },
  {
    id: 'nursery05', kind: 'nursery', ja: '明日は給食がありません。お弁当をお願いします。',
    ask: 'What should you pack tomorrow?',
    choices: ['A lunch from home', 'A morning snack only', 'An empty lunch box'],
    note: '弁当（べんとう）is a packed lunch. 給食 is the meal the nursery usually serves.',
    word: '弁当', reading: 'べんとう', gloss: 'packed lunch'
  },
  {
    id: 'nursery06', kind: 'nursery', ja: '今日は公園まで散歩に行き、どんぐりを拾いました。',
    ask: 'How did the children get to the park?',
    choices: ['They went for a walk', 'They took the bus', 'They rode their bikes'],
    note: '散歩（さんぽ）means a walk. Their little treasures were どんぐり, acorns.',
    word: '散歩', reading: 'さんぽ', gloss: 'a walk'
  },
  {
    id: 'nursery07', kind: 'nursery', ja: '金曜日に帽子を持ち帰って、洗ってください。',
    ask: 'What should come home for a wash on Friday?',
    choices: ['A hat', 'A towel', 'A jacket'],
    note: '帽子（ぼうし）means hat. 持ち帰って asks you to take it home.',
    word: '帽子', reading: 'ぼうし', gloss: 'hat'
  },
  {
    id: 'nursery08', kind: 'nursery', ja: '親子遠足は9時に公園の入口に集合です。',
    ask: 'Where should families meet at nine?',
    choices: ['At the park entrance', 'Inside the nursery', 'By the station exit'],
    note: '集合（しゅうごう）means gathering in one place. 入口 marks the entrance.',
    word: '集合', reading: 'しゅうごう', gloss: 'meeting up'
  },
  {
    id: 'nursery09', kind: 'nursery', ja: '明日の行事には、保護者も参加できます。',
    ask: 'What can parents do tomorrow?',
    choices: ['Join the event too', 'Watch only from outside', 'Pick up only after the event'],
    note: '参加（さんか）means participation. 保護者も includes parents and guardians.',
    word: '参加', reading: 'さんか', gloss: 'participation'
  },
  {
    id: 'nursery10', kind: 'nursery', ja: '水遊び用のタオルは園で用意します。',
    ask: 'Who will provide towels for water play?',
    choices: ['The nursery', 'Each family', 'The swimming pool'],
    note: '用意（ようい）means preparation. 園で用意します tells you the nursery will have towels ready.',
    word: '用意', reading: 'ようい', gloss: 'preparation'
  },
  {
    id: 'nursery11', kind: 'nursery', ja: '来月の予定表は金曜日までにご提出ください。',
    ask: 'When is next month’s schedule due?',
    choices: ['By Friday', 'From Friday onward', 'On the first of next month'],
    note: '提出（ていしゅつ）means submission. までに sets a deadline, so Friday still counts.',
    word: '提出', reading: 'ていしゅつ', gloss: 'submission'
  },
  {
    id: 'nursery12', kind: 'nursery', ja: '明日は写真を撮るので、9時までに登園をお願いします。',
    ask: 'Why does the nursery want everyone there by nine?',
    choices: ['They are taking photos', 'They are leaving on a trip', 'They are having a birthday party'],
    note: '写真（しゃしん）means photo. 写真を撮る is how you say take a photo.',
    word: '写真', reading: 'しゃしん', gloss: 'photo'
  },

  {
    id: 'office01', kind: 'office', ja: '今月のクラウド費用は予算を5％超えました。',
    ask: 'How did cloud spending compare with the budget?',
    choices: ['5% over budget', '5% under budget', 'Exactly on budget'],
    note: '予算（よさん）means budget. 超えました tells you spending went over it.',
    word: '予算', reading: 'よさん', gloss: 'budget'
  },
  {
    id: 'office02', kind: 'office', ja: 'サーバーの台数は増えましたが、費用は下がりました。',
    ask: 'What happened after the server count went up?',
    choices: ['Costs went down', 'Costs went up too', 'Costs stayed flat'],
    note: '費用（ひよう）means cost. が introduces a contrast between more servers and lower costs.',
    word: '費用', reading: 'ひよう', gloss: 'cost'
  },
  {
    id: 'office03', kind: 'office', ja: '先月と今月のデータを比較してください。',
    ask: 'What should you do with the two months of data?',
    choices: ['Compare them', 'Combine them into one total', 'Replace last month’s figures'],
    note: '比較（ひかく）means comparison. AとBを比較する means to compare A and B.',
    word: '比較', reading: 'ひかく', gloss: 'comparison'
  },
  {
    id: 'office04', kind: 'office', ja: 'この合計には税金が含まれていません。',
    ask: 'Does this total include tax?',
    choices: ['No, tax is extra', 'Yes, tax is included', 'The figure shows only the tax'],
    note: '合計（ごうけい）means total. 含まれていません means something is excluded.',
    word: '合計', reading: 'ごうけい', gloss: 'total'
  },
  {
    id: 'office05', kind: 'office', ja: 'この表に去年の数字も追加できますか。',
    ask: 'What edit does your colleague want?',
    choices: ['Add last year’s figures', 'Remove last year’s figures', 'Replace the table with last year’s'],
    note: '追加（ついか）means an addition. も tells you to keep the figures already there.',
    word: '追加', reading: 'ついか', gloss: 'addition'
  },
  {
    id: 'office06', kind: 'office', ja: '申請はまだ部長の承認待ちです。',
    ask: 'What is the status of the request?',
    choices: ['It awaits the manager’s approval', 'The manager rejected it', 'It has already been approved'],
    note: '承認（しょうにん）means approval. Add 待ち to say what you are waiting for.',
    word: '承認', reading: 'しょうにん', gloss: 'approval'
  },
  {
    id: 'office07', kind: 'office', ja: 'システムは復旧しました。原因は調査中です。',
    ask: 'The system is back. What remains unknown?',
    choices: ['What caused the problem', 'Whether service is back', 'Whether anyone is investigating'],
    note: '原因（げんいん）means cause. 調査中 tells you the investigation is underway.',
    word: '原因', reading: 'げんいん', gloss: 'cause'
  },
  {
    id: 'office08', kind: 'office', ja: '修正したファイルだけ送ってください。',
    ask: 'Which file should you send?',
    choices: ['Only the corrected version', 'Only the original version', 'Both versions together'],
    note: '修正（しゅうせい）means correction. だけ limits the request to that one version.',
    word: '修正', reading: 'しゅうせい', gloss: 'correction'
  },
  {
    id: 'office09', kind: 'office', ja: 'データは毎朝6時に自動で更新されます。',
    ask: 'How does the data refresh?',
    choices: ['Automatically at 6 every morning', 'Manually at 6 every morning', 'Automatically every six hours'],
    note: '更新（こうしん）means an update. 自動で means automatically.',
    word: '更新', reading: 'こうしん', gloss: 'update'
  },
  {
    id: 'office10', kind: 'office', ja: '再起動する前に、作業中のファイルを保存してください。',
    ask: 'What should you do before restarting?',
    choices: ['Save the file you are working on', 'Delete the file you are working on', 'Send the file to the team'],
    note: '保存（ほぞん）means saving a file. 前に puts that step before the restart.',
    word: '保存', reading: 'ほぞん', gloss: 'saving a file'
  },
  {
    id: 'office11', kind: 'office', ja: '会議の資料はチャットに送りました。印刷は不要です。',
    ask: 'Where are the meeting materials?',
    choices: ['In the chat', 'In an email attachment', 'On the printer'],
    note: '資料（しりょう）means materials or documents. 印刷は不要 means no printing is needed.',
    word: '資料', reading: 'しりょう', gloss: 'materials'
  },
  {
    id: 'office12', kind: 'office', ja: '無料期間が終わると、毎月料金がかかります。',
    ask: 'What happens when the free trial ends?',
    choices: ['A monthly charge begins', 'A one-time charge applies', 'The service stays free'],
    note: '料金（りょうきん）means a fee. 毎月 tells you how often it comes due.',
    word: '料金', reading: 'りょうきん', gloss: 'fee'
  },

  {
    id: 'daily01', kind: 'daily', ja: 'お荷物は宅配ボックスに入れました。',
    ask: 'Where did the courier leave your parcel?',
    choices: ['In the parcel locker', 'With your neighbor', 'Outside your front door'],
    note: '荷物（にもつ）can mean a parcel or luggage. 宅配ボックス is a delivery locker.',
    word: '荷物', reading: 'にもつ', gloss: 'parcel'
  },
  {
    id: 'daily02', kind: 'daily', ja: '本日の配達は18時から20時の間です。',
    ask: 'When should you expect the delivery?',
    choices: ['Between 6 and 8 this evening', 'By 6 this evening', 'After 8 this evening'],
    note: '配達（はいたつ）means delivery. から and の間 frame the delivery window.',
    word: '配達', reading: 'はいたつ', gloss: 'delivery'
  },
  {
    id: 'daily03', kind: 'daily', ja: 'この割引は平日のみです。',
    ask: 'When can you use this offer?',
    choices: ['Only on weekdays', 'Only on weekends', 'Every day after lunch'],
    note: '割引（わりびき）means discount. 平日 means weekdays and のみ means only.',
    word: '割引', reading: 'わりびき', gloss: 'discount'
  },
  {
    id: 'daily04', kind: 'daily', ja: 'このクーポンは今月末まで有効です。',
    ask: 'How long can you use the coupon?',
    choices: ['Through the end of this month', 'Through the end of this week', 'Starting next month'],
    note: '有効（ゆうこう）means valid. 今月末 is the end of the current month.',
    word: '有効', reading: 'ゆうこう', gloss: 'valid'
  },
  {
    id: 'daily05', kind: 'daily', ja: 'ただいま、現金のみのお取り扱いです。',
    ask: 'How can you pay right now?',
    choices: ['Cash only', 'Card only', 'Cash or card'],
    note: '現金（げんきん）means cash. The little word のみ rules out other payment methods.',
    word: '現金', reading: 'げんきん', gloss: 'cash'
  },
  {
    id: 'daily06', kind: 'daily', ja: '予約の時間を30分遅らせてもいい？',
    ask: 'Your table is booked for 7 p.m. What time does your friend want?',
    choices: ['7:30 p.m.', '6:30 p.m.', '7:00 p.m.'],
    note: '予約（よやく）means reservation. 遅らせる moves it later.',
    word: '予約', reading: 'よやく', gloss: 'reservation'
  },
  {
    id: 'daily07', kind: 'daily', ja: '帰りに牛乳を買ってきてくれる？',
    ask: 'When should you pick up the milk?',
    choices: ['On the way home', 'Before leaving home', 'After dinner'],
    note: '帰り（かえり）means the way back. 帰りに is handy for a quick errand on the way home.',
    word: '帰り', reading: 'かえり', gloss: 'the way home'
  },
  {
    id: 'daily08', kind: 'daily', ja: '駅の向かいのパン屋で待ってるね。',
    ask: 'Which bakery should you look for?',
    choices: ['The one across from the station', 'The one inside the station', 'The one behind the station'],
    note: '向かい（むかい）means opposite. 駅の向かい is across from the station.',
    word: '向かい', reading: 'むかい', gloss: 'opposite'
  },
  {
    id: 'daily09', kind: 'daily', ja: 'サイズが合わない場合は、7日以内に交換できます。',
    ask: 'The shoes do not fit. What does the store offer?',
    choices: ['An exchange within seven days', 'A refund after seven days', 'An exchange starting on day eight'],
    note: '交換（こうかん）means exchange. 7日以内 gives you up to seven days.',
    word: '交換', reading: 'こうかん', gloss: 'exchange'
  },
  {
    id: 'daily10', kind: 'daily', ja: 'エレベーターは故障中です。奥の階段をご利用ください。',
    ask: 'Why do you need the stairs at the back?',
    choices: ['The elevator is broken', 'The elevator is for staff only', 'The front stairs are closed'],
    note: '故障（こしょう）means a breakdown. 中 here tells you the problem is still ongoing.',
    word: '故障', reading: 'こしょう', gloss: 'breakdown'
  },
  {
    id: 'daily11', kind: 'daily', ja: '大人は500円。小学生以下は無料です。',
    ask: 'Who gets in free?',
    choices: ['Elementary school children and younger', 'Only children below school age', 'Everyone under eighteen'],
    note: '無料（むりょう）means free of charge. 以下 includes the group named before it.',
    word: '無料', reading: 'むりょう', gloss: 'free of charge'
  },
  {
    id: 'daily12', kind: 'daily', ja: '通常は朝9時からですが、本日は朝8時から営業しています。',
    ask: 'What time does the shop open today?',
    choices: ['8 in the morning', '9 in the morning', '8 in the evening'],
    note: '営業（えいぎょう）means being open for business. 朝8時から means from 8 a.m.',
    word: '営業', reading: 'えいぎょう', gloss: 'open for business'
  },

  {
    id: 'kanji01', kind: 'kanji', ja: '木の下で少し休む。',
    ask: 'Picture the person 亻 beside the tree 木 in 休. What do they do?',
    choices: ['Rest for a bit', 'Wait for a friend', 'Take a short walk'],
    note: '休む（やすむ）means to rest. Picture yourself taking a break under that tree.',
    word: '休む', reading: 'やすむ', gloss: 'to rest'
  },
  {
    id: 'kanji02', kind: 'kanji', ja: '林の中に小さな家がある。',
    ask: 'Two trees 木 sit together in 林. Where is the little house?',
    choices: ['In a grove', 'By a river', 'In a rice field'],
    note: '林（はやし）means a grove or woods. Count two trees in 林 and three in 森.',
    word: '林', reading: 'はやし', gloss: 'grove'
  },
  {
    id: 'kanji03', kind: 'kanji', ja: 'この部屋は明るいね。',
    ask: 'Spot 日 and 月 in 明. How does the room look?',
    choices: ['Bright', 'Spacious', 'Dark'],
    note: '明るい（あかるい）means bright. Use the sun 日 and moon 月 as two sources of light.',
    word: '明るい', reading: 'あかるい', gloss: 'bright'
  },
  {
    id: 'kanji04', kind: 'kanji', ja: '門の前で鳥の声を聞く。',
    ask: 'There is an ear 耳 inside 聞. What are you doing?',
    choices: ['Listening to birds', 'Counting birds', 'Calling the birds'],
    note: '聞く（きく）means to hear or listen. Picture an ear 耳 at the gate 門.',
    word: '聞く', reading: 'きく', gloss: 'to listen'
  },
  {
    id: 'kanji05', kind: 'kanji', ja: '重いバッグを持つ。',
    ask: 'The hand 扌 distinguishes 持 from 待. What happens to the bag?',
    choices: ['Someone carries it', 'Someone waits for it', 'Someone looks for it'],
    note: '持つ（もつ）means to hold or carry. The left side is a compact form of 手, hand.',
    word: '持つ', reading: 'もつ', gloss: 'to carry'
  },
  {
    id: 'kanji06', kind: 'kanji', ja: '駅で友達を待つ。',
    ask: 'Look closely at 待, with 彳 on the left. What is the plan?',
    choices: ['Wait for a friend', 'Carry a friend’s bag', 'Walk home with a friend'],
    note: '待つ（まつ）means to wait. Swap 彳 for the hand 扌 and you get 持つ, to hold.',
    word: '待つ', reading: 'まつ', gloss: 'to wait'
  },
  {
    id: 'kanji07', kind: 'kanji', ja: '帰ったら手を洗う。',
    ask: 'The three dots 氵 are a water clue. What do you do at home?',
    choices: ['Wash your hands', 'Warm your hands', 'Raise your hand'],
    note: '洗う（あらう）means to wash. Look for the same water component in 海, sea, and 池, pond.',
    word: '洗う', reading: 'あらう', gloss: 'to wash'
  },
  {
    id: 'kanji08', kind: 'kanji', ja: '明日は晴れです。',
    ask: '晴 has the sun 日 on the left. What is tomorrow’s forecast?',
    choices: ['Clear skies', 'Light showers', 'Heavy fog'],
    note: '晴れ（はれ）means clear weather. Picture the sun 日 against a blue 青 sky.',
    word: '晴れ', reading: 'はれ', gloss: 'clear weather'
  },
  {
    id: 'kanji09', kind: 'kanji', ja: '川の近くで花火を見た。',
    ask: 'Flowers 花 and fire 火 appear together. What lit up the river?',
    choices: ['Fireworks', 'Floating lanterns', 'A bonfire'],
    note: '花火（はなび）means fireworks. Hear how 火 changes from ひ to び in this word.',
    word: '花火', reading: 'はなび', gloss: 'fireworks'
  },
  {
    id: 'kanji10', kind: 'kanji', ja: '週末は何をする？',
    ask: 'The top bar of 末 is longer. When is your friend asking about?',
    choices: ['The weekend', 'The start of the week', 'The end of the month'],
    note: '週末（しゅうまつ）means weekend. 週 is week and 末 is end. Compare 末 with 未.',
    word: '週末', reading: 'しゅうまつ', gloss: 'weekend'
  },
  {
    id: 'kanji11', kind: 'kanji', ja: '未来の車は空を飛ぶかな。',
    ask: 'In 未 the top bar is shorter. Which cars might fly?',
    choices: ['Cars of the future', 'Cars from the past', 'Cars on the road today'],
    note: '未来（みらい）means the future. 未 means not yet and 来 means come.',
    word: '未来', reading: 'みらい', gloss: 'future'
  },
  {
    id: 'kanji12', kind: 'kanji', ja: '道を教えてくれた人はとても親切だった。',
    ask: 'Read 親切 as a whole. How does the speaker describe the person who gave directions?',
    choices: ['Kind', 'Strict', 'In a hurry'],
    note: '親切（しんせつ）means kind. The common meanings of 親 and 切 alone make this one hard to guess.',
    word: '親切', reading: 'しんせつ', gloss: 'kind'
  }
];
