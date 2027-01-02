# Notes for working on this repo

## Never lose the learner's progress

Progress must survive every app update. Before changing `index.html` or the decks:

- **Publish to the same Claude link:** the one after "Use it here" in `README.md`. Cloud progress lives in that
  artifact's database (`data/users/<uid>/meta`, `cards0`–`cards3`). Update it in place; publishing a new artifact
  starts from zero. In a copy of this repo, that link is still the original owner's (you can't publish to it):
  publish once as a new artifact, with the files listed under Images, put its link in `README.md`, and use it from then on.
- **Keep the storage keys:** `localStorage` `kanji_srs_data` and `kanji_srs_snapshots`, and the database paths above.
  `kanji_srs_session` holds the session in progress (resumed after a reload or from Today); cards in it are
  stored by key, so keep `unpackItem` able to read old entries.
- **Keep the card keys:** kanji character, `v:<word>` for words, `g:<id>` for grammar, `p:<a>|<b>` for look-alike
  pairs, `c:<glyph>` for part cards (data/part_cards.json). Fixing a word's spelling
  or a grammar id orphans its progress, so carry the old key's entry over to the new key in `loadData`.
- **Only add fields.** `loadData` fills missing fields from `emptyData()`; never drop or rename existing ones.
  If a format change is unavoidable, migrate in `loadData` and bump `version`.
- **Test on old data** before publishing: load an existing backup (More → Download progress) and check the
  card count is unchanged.
- **Run `node tests/regression.mjs`** before every publish (faster in parallel: `for i in 1 2 3 4; do SHARD=$i/4 node tests/regression.mjs & done; wait`): loading progress from the account on an empty device,
  waiting for it before studying, the merge rule (more reviews wins), never overwriting a reviewed card, old data.
  Add a test for every progress bug found.

The app keeps the last 3 daily snapshots on each device (More → Back up progress) as a fallback.

## Deck order and parts

After changing stories or adding cards, run `tools/build_parts.py ids.txt`: it refreshes the `parts` map
and moves parts ahead of the kanji that use them. Progress is keyed by kanji, so reordering is safe.

## Word data

`python3 tools/rank_everyday.py` (needs `pip install wordfreq`; last, after the two below) sets the final order: only N3-list words in the top 1,200,
with every word of `data/everyday.txt` (picked by hand) among them. It moves words again each time, so start from `rank_vocab.py`.

Study order: `tools/rank_vocab.py` ranks words by how common they are; then `python3 tools/rank_by_level.py <dir with n5–n2.csv>`
(open-anki-jlpt-decks) puts N3-list words first and sends unmet N5/N4 words to the quick sort (field `jl`).

A kanji's own kun word (連れる for 連) has no hook of its own: `tools/add_word_hooks.py` gives it the kanji story's
`^sound-alike^` sentence and picture (field `ki`), so the learner memorises one mnemonic. A story can teach two kun readings (着: ^Kilt^ きる, ^Two-cookie^ つく);
each kun word (着る, 着く) gets its own reading's sentence. After changing a kanji story's
kun sentence, rerun `python3 tools/add_word_hooks.py`. Sound-alikes are real English words or phrases you can picture
(Two Rails, Minotaur), never the Japanese word with an animal glued on.
**One character, one picture, one story** (the learner: "why need to create a new image and description? It will confuse me"). A word written with one kanji and read as that kanji's story teaches (性, 正, 動かす: うご as in 動く)
shows the kanji's own picture and whole story (`kp`, set by `add_word_hooks.py`), plus one line (`br`): from `data/word_bridges.json` when it means something else than the keyword (性: nature). Not `ki`: a `ki` word counts as learned with its kanji.
Only a new sound (下る くだる) gets a picture of its own. A word of several kanji names the meaning of each of them in its story (`hookHtml` links them; a test checks all). Other words for a kanji go in `KANJI_SAY`.
`python3 tools/check_hooks.py` (needs `pip install wordfreq`; also run by the tests) lists any hook that isn't real English.

After adding words or changing a reading in `vocab.json`, run `python3 tools/kanji_readings.py` (how each kanji is
read inside each word) and `python3 tools/gloss_fixes.py` (checked meanings and readings in the sentences). Also `python3 tools/alt_readings.py JMdict_e.gz`:
the other readings each spelling has (空: から and そら), which the reading quiz never offers as wrong answers.
`tools/build_exam.py JMdict_e.gz` keeps what exam.json already has (hand-fixed tap meanings, word questions, both
practice exams) and builds only new or edited items; new words' questions need `--add-words` once checked, and `--fresh`
starts over (losing hand fixes). After a rebuild, the chain below should leave exam.json unchanged except for what you added.
After rebuilding examples, grammar glosses or exam.json, run `python3 tools/gloss_merge.py JMdict_e.gz` (joins words the
tokenizer split, like 不意 + 打ち; run it after gloss_fixes.py, whose fixes count tokens) and then `python3 tools/kana_fill.py`: it adds tap meanings for
kana words from `data/kana_meanings.json` (checked word by word; null marks tokenizer slips). Last, `python3 tools/na_glosses.py`: な-adjectives before に/な get their adverb or adjective meaning
(自由に: freely, not 'freedom'; `data/na_glosses.json`). Then `python3 tools/gloss_audit.py`: the hand-checked fixes from the
sentence audit (`data/gloss_audit.json`: `read` holds 226 wrong readings (お腹が空いた あいた, 高価 たか, 一日 ついたち), found by comparing each word's
reading with its dictionary form's; a test keeps them out; wrong senses and readings, keyed by word, reading and old meaning, plus a few
one-sentence fixes). Finally `python3 tools/kana_split.py JMdict_e.gz`: words the texts spell in kana that the
tokenizer cut up (かいさつ → かい "floor" + さつ) become one tappable word (改札); its SKIP list holds grammar endings that look like nouns.

After rebuilding `examples.json` or `exam.json`, run `python3 tools/en_fixes.py`: it applies `data/en_fixes.json`, closer English for
example sentences whose Tatoeba translation added, dropped or changed meaning.

## Images

`tools/gen_images.py` draws pictures from the stories. Never print or commit the OpenAI key.
After drawing kanji pictures, run `python3 tools/check_images.py --kanji "<those>"`: it lists pictures where the
Japanese-reading sound-alike (`^hook^`) is missing or too small; redraw those. Hooks must be drawable things. A picture may spell an English hook on a sign (MOTEL),
but never shows kanji, kana or other Japanese writing (it could give the answer away).

The Claude link holds at most 512 files, so it gets the pictures as packs, not one file per card:
run `python3 tools/pack_images.py <scratch dir> --keep <published images/packs/index.json> --quality 60` (read it from the link first)
and publish the packs that changed (built, not committed): pictures stay in their published packs and new ones go in new packs
together with `index.html`, `evening/`, `data/story.json`, `images/story/`, `kanji.json`, `vocab.json`, `grammar.json` and `examples.json`. Don't publish `images/n3/`.
The app tries `images/n3/` first and falls back to the packs, so GitHub Pages needs nothing extra.

`python3 tools/hook_pictures.py` lists pictures whose hook was rewritten after they were drawn (also a test); `gen_images.py` records each
picture it draws. `data/hook_queue.json` holds new hooks waiting for a picture: put the text in the card, redraw (`--word`, scenes are in
`PICTURE`), repack, and empty it. Use the sound cast in `kanji.json`: short コ is a Collie, コウ the Coach; short ホ a Hobbit, ホウ a Hobo.
Give each picture its own setting (three cards shared one boy-with-a-knee at sunset). `data/audio_queue.json` lists story lines waiting to be
recorded (`gen_story.py --audio`); until then the phone's voice reads them.

## Listening audio

`tools/gen_speech.py` records words and sentences; after recording sentences run `--readings JMdict_e.gz`: it checks each
sentence against the tap readings (the voice guesses readings: 古家 came out こいえ, not ふるや) and records misread ones
again with ambiguous words in kana (`--redo list.json`: exactly those sentences, after changing tap readings). `--accent` does the same for single words that sound foreign. For a new sentence or two use
`--run --redo list.json`: a bare `--run` also records the 870 clips that were left out on purpose, and costs money.

`gen_speech.py --broken` lists word clips that are too long or have a pause inside (今度 was recorded as 今、今度); record those again with `--redo`.

`tools/gen_audio.py` records the listening items with clearly male and clearly female voices and checks each line's
pitch. For the Claude link, read the published `audio/packs/clips.json` and run
`python3 tools/pack_audio.py <scratch dir> --keep <that index> --speech-kbps 20`: clips stay in their published packs, so only the packs
holding re-recorded clips need publishing. Packs are plain MP3 bytes (`c00.mp3`…), not base64: the link holds at most
256 MB a version: with --quality 60 and --speech-kbps 20 (word and sentence clips; listening items stay as recorded)
it was ~252 MB with the first data-team week (limit 256 MB): make room (lower quality, drop unused clips) before adding a fifth book. One publish sends at most 64 MB, so a full repack goes up in parts.

## Conjugation drill

After adding verbs to `vocab.json`, run `python3 tools/verb_classes.py JMdict_e.gz`: it sets each verb's class (`vc`), from
which the app builds every form (受身, 使役, 使役受身, 可能, 意向, 命令, ば, たら, て…). Verbs with no class stay out of the drill.

The eight forms whose names say nothing (`CONJ_NEW`: 命令形, 意向形…) are taught before they are asked: the form's card (`CONJ_CARD`: the name explained,
three uses, what to watch, and the picture and hook of its grammar point `g`), then the question; `conj['i:<form>']` records it, and unmet forms are never
asked. Questions are put as what you want to say ("Tie!"), not as a form's name. These questions test the form, so the verb and all choices always have
hiragana, and "Forgot 結ぶ?" opens the kanji card with its picture; it grades nothing, and the word opens the next day's session (`quest.forgot`).
Never use textbook terms (volitional, causative, potential, godan, ichidan) in an explanation: say “let's” form (〜よう), “make / let” form, “can” form, う-verb. After adding or rebuilding grammar.json or exam.json run
`python3 tools/plain_terms.py` (last; a test checks it). Hiragana is hidden only over kanji the learner probably still knows (`kanjiKnown`: estimated recall 85% or more, not just "once learned").

## One page, one thing

Every page teaches one thing (the learner: "confusing, multiple pictures"). At most one picture, one reason, one example. After an answer only the learner's answer and the right one stay
(`.opt.dim`, `.opt.gone`), with why, and why theirs was wrong; the picture and hook only if it was missed (`grammarAfter`, `conjAfter`). A new card shows picture, story and one example (`lessonHtml`, `formCardHtml`).
Everything else is folded or behind a button ("More about…", "The other answers"). A test opens every kind of page and counts pictures, answers and screens.

## Daily sessions: games and story

`evening/games.js` (`Quest`) builds the three 15-minute sessions: queue items `match`, `boss` and `story` next to normal cards, all in a
`session.path` session with `leg: n`. Rules to keep: a card is graded at most once a day (`canGrade`), a mixed-up match word is not graded
but asked again from memory, answer choices come from studied words only. **Picking an answer is not remembering it**: the bosses show
the word (or its meaning) with no choices and you say it, look and judge yourself; choices appear only to win back a missed word, ungraded.
Words missed 3+ times never go on a match board, and picked answers stay out of the calibration (`game` + `opts` in `schedule`).
(In the first version the eight hardest words were all "won" by multiple choice: 96% right against 67% from memory.)
A fight asks four hard words and four fading ones, all of them even with no hearts left, no word in more than two fights a week (`quest.fights`).
Seeing the picture first and then remembering is no lapse: the card comes back tomorrow, unchanged (`tomorrow`). Never reward a perfect
self-graded score. `basicTodo`: N5/N4 words sorted "not known" are taught too (481 were once locked out behind the top 1,200), with furigana
until their kanji have cards. The learner's own hooks are in `quest.hooks`, shown above the deck's.
The speed match must not be winnable without the meaning (the learner: "matching but often don't know the meaning, I just look at words that match some sounds"): the two boards are kanji to meaning (`m`) and sound to meaning (`s`, hiragana, spoken on tap); kanji to reading (`r`) is never built any more.
The speed match must not be solvable by exclusion (the learner: "too easy, I can by exclusion"; don't judge it by the event log, where mixed-up pairs are not recorded as choices): `hardBoard` puts eight words that are easy to confuse on a board (a shared kanji, look-alike kanji,
close meanings, close readings; at most two N5 words), three on show against six answers that stay six to the last pair. Spare answers belong to a word still to come or are made for a word on show. A new word never arrives with its own answer (that was a free pair): its answer is already among the spare ones. Meanings that
would both fit never meet: `data/near.json` ([close but different], [too close]; after adding words run `tools/near_words.py`, a few cents). A wrong pair costs two seconds and is named at the end. Records: `quest.best.m8`, `s8` (`r8`: the old reading board). The easy `board` stays for the first session after a break. (Simulated over 189 days: 1,153 N3 words known against 1,183 with the easy boards, three runs each.)
A word with `ki` shows its kanji's whole story (`wordHook`), and every answer shows picture and story, known cards too: the learner asked for it.
Every session carries one exam question (`practice`: dialogues and texts in turn, a quick reply one time in six, whole long texts only at weekends; `examReady`
adds it if exam.json came late). A session has 12 recall questions: four places for cards with three reviews or fewer (`young`, the latest relative
to their interval first, two of them kanji or grammar), the rest spread over what is due; the bosses take the words closest to being forgotten. 5 new cards, 4 while more than 25
checks wait. Simulated over 189 days at the learner's real accuracy (67% where the app predicts 82%), this keeps 20–35% more words and kanji known on exam day than 8 recalls
did; serving every check exactly on time, or slowing new cards harder, left fewer known. Simulate before changing these numbers.
Grammar recall is a gap to fill: you think, ask for the choices (`think`), pick, then say whether you had it before seeing them (`had`): only then does it count. A settled word is asked
inside its own sentence every other time (`gapFor`: the ending of an inflected word stays in view). Right only on sight is no lapse: back tomorrow. A wrong grammar answer shows the point's picture and hook, the full card folded.
Every grammar point has a hook and a picture (`mn` in grammar.json: `hook`, `picture`, `contrast` for a mix-up or `tip` for a form); keep the cast: なる Narwhal, する Surfer, こと Coat, よう Yo-yo, もらう More, くれる Cooler. With no headphones a text takes the dialogue's place.
The last answer can be undone (`rememberForUndo`), and a tap within 450 ms of the reveal is ignored. Door sentences with several right orders list them in `order.alt`.
Reading is a climb (`readOrder`, `readLevel` in index.html): each text is a little longer than the last one managed; from 300 characters on, long texts come too, first a paragraph at a time,
then in halves, then whole (`examItem`, `readParts`; a new long text needs its line in `LONG_AT`). Any text of 200 characters or more can be cut into parts by the reader. Four long texts too soon,
all missed, made the learner want to give up. Records: `practice[id]` = `{d, ok, q: [right, of], n: parts}`.
Judge changes by recall a day or more later in the event log, never by in-game scores.
Sessions done, scenes unlocked/read, choices and best times are in `appData.quest` (synced in `meta`, joined by `Quest.merge`): only add to it.

What brings the learner back: each scene has a `guess` (a question, and its answers from when it was asked): the question is shown when a session ends, and
only reading on answers it; the next picture stays veiled until then. Never ask for it: "I need to guess without knowing anything". After every boss a `find` item gives one random lost object
(two for a fight without a miss) from `finds` in the story file; three from one person open a secret letter once the scene in `after` is read.
Never name or show anyone before the scene in `start`. New scenes need a `guess` (its question is the teaser; the title stays hidden until read) and a `check`: one question answered
from the Japanese, first answer true, third entry the exact line that proves it. Put formal words (訪問, 使用, 価格) in narration, letters or Kurokawa's mouth, not in friends' dialogue. Threads book 5 must pick up:
the stamp book had other owners for a hundred years, the letter "Do not open the eighth page", the map of the sea on that page, and the postman on the flying bicycle. (Book 4: the three children built the silver train out of
milk cartons one rainy summer and never ended the game; the conductor is their paper doll, now living in the reader's flat, named Haru or Tsuzuki by the reader, so never write his name without `{"s81": n}`.) New cards take the words of unread scenes first, with the kanji they need (`storyWords`, `storyKanji`).
Before a scene, its three main new words are learned by picture and story, one a page, then asked from memory until you have them (`drawAhead`; the learner: "just reading them few times doesn't make them stick").
Never show new words as a bare list. The same goes for words you miss: the session ends with the card of the hardest word you remembered
(`proudCard`, a page of its own), a word in a result list opens its card (`openRow`), and a word won back from a boss shows its picture.
Pairs the learner mixes up: put them in `data/word_twins.json` (`other`, `note` built on both words' current hooks, `ask` = the other word when the learner named the pair), then run `tools/add_word_hooks.py`.
Each session brings one pair back (`mixPairs`, `drawMix`): named pairs first, then kanji picked wrongly (`confusions`, `p:` cards), then often-missed words with a near twin; `quest.mix` keeps the gaps, no card is graded.
Look-alikes (`looksItem`, `drawLooks`; the learner missed the old “Which one?” screens, which the daily sessions had dropped): ten questions against the clock over families from `lookalikes.json`, always four studied choices so none is a coin flip or left over, gaps in `quest.fam`.
A wrong pick shows the two drawings with the strokes that differ, and the pair comes back in `mixPairs`. `tellApart` gives a session one of the two: a named pair when due, else the day's look-alikes, else another pair.
A pair that sounds alike gets one card of its own (`pairCard`: `key` = the syllable that differs and what it stands for, `picture` and `img`, drawn with `gen_images.py --pairs`, packed as `m:<a>|<b>`). Build it on the sound that stays in
every form (つくる/つかう: く cook makes, か car is used; る/う is gone in つくって), not on the two stories: the learner's trouble was the sound, not the hooks.
`data/word_mnemonics.json` is the source of `mn`: change a hook there too, or `add_word_hooks.py` brings the old one back.
A hook that changes makes the notes about it stale (使う still spoke of a raccoon): check both words' notes. Nothing is graded; `quest.met` puts them at the front of the new cards.

Books: 1 = chapters 1–7 (easy, 36 N3 words), 2 = chapters 8–14, 3 = chapters 15–21 (32–50 N3 words a chapter, many of them book 2's again, so lighter to read;
466 of 2,071 in all), 4 = chapters 22–28 (ordinary city life, so everyday words; 605 of 2,071 in all, 140 of them new). Start a book from the list of words the story hasn't used yet. Aim for 30 or more N3 words a chapter.
The link holds 512 files and about 455 are used: before book 5, pack the scene pictures.

The story is `data/story.json`. Keep scene ids and add new scenes at the end (progress is stored by id). A line is `[speaker, ja, en, {when}]`;
`{"s15": 1}` shows it only after that choice. After changing text run `python3 tools/gen_story.py --gloss` (readings and meanings; fixes in
`data/story_gloss.json`; no JMdict needed), then `--audio` (one voice per character), `--pictures` (the traveller is the reader: hood up, seen from
behind), then `tools/pack_audio.py`. Publish `data/story.json`, `images/story/`, the new audio packs and `clips.json`, `speech/index.json` if it is on the link.

## The data-team story (default)

The train was "not so much my genre": sessions now follow `data/team.json` ("Data never sleeps"; `settings.story`: absent or `team`, or `train`), and go on with the train when it is
finished. Both keep their places in `appData.quest` by scene id (`d01`…); More → Stories switches. Genre: an office data thriller with SQL, charts, cloud bills and contracts; the reader works with data.
A scene: `lines`, then `look` (three sources, time for two: `chart`, `table` (`col: true` = tap a column), `sql`, `mail`, `talk`; each has a `hunt` question answered by tapping `key`), then `choices`
with `fx` on the three meters (trust, team, money; added up from the picks, never stored) and maybe `need` (the source that opens it), then `end`. `when` can test a pick (`{"d05": 1}`) or a meter (`{"trust": [7, 10]}`).
Every scene needs a fair answer without the clue, real consequences later, and its data trap must be true (an average with an outlier, a cut axis, a common cause). Stories show no English by default: each phrase has an EN button (`phrase`, `data-sub`) for its own English, hidden while a clue or a check question is open.
On every clue and answer all words are tappable where they stand (`cell`, `sqlText`; SQL words get their meaning from `SQL`), and a ○ (`.pick`) gives the answer, so a word tap never answers (the learner: "there should be a way for me to click on words I don't understand, even for queries").
A source with a `note` needs a `why`: two or three plain English sentences on why it is the clue, for someone who doesn't write SQL. A row of `code` without a query part is the timer that starts it (⏱), not a comment.
What you checked is in `quest.looks`. Bosses give back the eight messages of a deleted chat (`found.log0`…) instead of lost objects. Open threads for week two: whose name is on the three-year-old deletion (the reader's own),
who A and B in the chat are, the copy B kept, who opened the door for Shiraishi, the new station beside the harbour store, and the file "見るな".
Readings: `data/team_gloss.json` (numbers need whole phrases: 六百円 ろっぴゃくえん), then `gen_story.py --gloss|--audio|--pictures|--faces --file data/team.json`. Publish `data/team.json`, `images/story/d*.jpg`, `team-faces.jpg`, the audio packs, `clips.json`, `speech/index.json`.

More stays one screen: next stamp, Stories and the chat, "Surprise me", and two folded boxes (practice; settings and backup). New settings go in a box, never on the page.

## Publishing tool

Publish with the `claude-artifacts` tools (`publish_files` with the live `base_version`; files left out are kept). The server
puts one wrapper line before `index.html` (base style and safe-area padding), so the live file is 546 bytes longer than ours.
Before publishing, compare the live files' sha256 (`list_files`) with the last commit on main.
Per-user data paths need the user's id (`db_whoami`), not `me`.
