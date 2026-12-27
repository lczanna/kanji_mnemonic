# N3 Kanji Sprint

A spaced-repetition app for JLPT N3. The current decks contain 636 kanji, 135 component cards, 3,982 words and 159 grammar points.

**Try this branch locally.** From the repository root run `python3 -m http.server 8000`, then visit [localhost](http://localhost:8000/). Use a fresh browser profile to try the app with an empty history. To try your existing cards, export a JSON backup in More and restore a copy in the local profile. The published links below run their own versions.

**Use it here (syncs progress to your Claude account):** https://claude.ai/artifact/4zcASpfem692NjoQduRPuD

**Public copy (saves in the browser only):** https://lczanna.github.io/kanji_mnemonic/

## Study now

Tap **Start** for a session of about 15 minutes: speed match, recall cards, new cards, a sentence door, verb forms, one exam question, a boss fight with the words you miss most, a mystery box, then the next scene of an illustrated mystery in Japanese. You guess what happens next before you stop. Three sessions make a full day; one is fine. On a busy day tap **Short on time?** for a trip of at most five answers. No setup is needed after a break. The home screen shows your next stop instead of a deadline or the size of the queue.

1. Recall up to four cards. The path starts with something relatively familiar, makes room for an older review and tries to finish with another easier card. Tap **Show answer**, then **Missed it** or **Got it**. Only an actual review updates that card's schedule.
2. Finish with one everyday scene, a mystery clue or a picture. Where possible a scene uses a word from that round. This final question is practice. Miss two reviews and the app moves straight to the game. There are no extra retries.
3. Tap **Done**. You can stop after a single trip. Every new trip is optional. Earlier missed days never make the next trip longer.

With no eligible reviews, the path can introduce one card a day and quiz you on it. A long break can leave many cards due. Short trips prioritize a sustainable return and may leave some cards waiting a long time. The full queue and exam tools are still available in **More → Exam planner & drills**. Paused planner sessions can be resumed separately.

## A quiet evening routine

Try [one question](http://localhost:8000/#night) on the local server. **Just one question** picks a familiar word or kanji when possible, with illustrated questions available on a fresh deck. Choose **Done for tonight** after one answer, or try two more. Sound only plays on request. An answer counts toward your weekly goal. This practice leaves the review schedule, exam plan, graded statistics and station stamps alone.

Open **More** for the following activities.

- **Discover** gives you five prompts. Swipe left after answering or tap Next. Pick a topic or mix 60 short scenes, 24 picture questions, look-alike kanji and listening. Scenes cover public signs, nursery notes, work, everyday errands and kanji components. Tap **Read instead** to practise silently.
- **Daily mystery** follows Emi through 21 cases at Café Tsuki. Answer three clues to reveal an ending. Returning on the same day picks up your place. The next unsolved case is available the following day. Completed cases are collected in the Journal. Once you finish all 21, cases rotate for practice.
- **Journal** follows the train from Tokyo to Hakata. Delayed recall in Study unlocks 16 illustrated station pages with local food, vocabulary, a short Japanese entry and your own editable notes. Recovering difficult words earns illustrated keepsakes. Six badges and points reward distinct accomplishments. Points never expire for taking time off.
- **Stats → Everyday Japanese** shows results on these practice scenes, using the first try on the latest day you attempted each one in the last 90 days. Treat these as a sample. The word retention report uses delayed graded answers. The workload estimate compares next reviews against a 45-day interval cap. The optional social media comparison uses only minutes you enter yourself.

**More → Evening shortcuts** lets you choose a discovery topic and optionally open Night mode automatically on launch. The initial window is 20:30–23:00 local time. A saved study session takes priority. Explicit links such as `#pause` park a regular session for later. See [iPhone setup](evening/iphone.md) for a Home Screen shortcut, a scheduled Focus and an optional choice before scrolling.

Journal notes, practice history and manually entered minutes are part of progress backups. They also sync with the existing account on the Claude version. Local browser copies are separate. When hosting this branch, serve the JavaScript and CSS in `evening/` alongside the original app, keeping all relative paths.

The picture quiz includes five short origin notes. See the [Agency for Cultural Affairs kanji guide](https://www.bunka.go.jp/seisaku/kokugo_nihongo/kyoiku/handbook/pdf/en_zensho.pdf#page=167) and the [Japan Foundation moon example](https://classroomresources.sydney.jpf.go.jp/jpfmedia/Teachers_Notes_Kaguyahime.pdf#page=2). Other visual associations are memory aids.

## Optional exam practice

1. Open **More → Exam planner & drills → Short round**. By default you get five cards. Reviews with the lowest estimated recall come first, followed by new lessons if there is room. A lesson includes a quiz. Each miss gets at most one extra try in an exam short round.
2. **Try before revealing.** Say the answer, then reveal it and grade yourself. Reading and spelling choices start folded. Asking for choices during a free recall question, tapping a kanji hint or revealing a grammar translation counts as a miss. For a partially remembered word, mark which half you knew. The next check targets the missing skill.
3. **Collect station stamps.** Tokyo unlocks after your first unassisted recall of a word or bare kanji on a later day. A card counts once towards the route, with further recognition for successful gaps of 7 and 30 days. Choices, repeats and practice drills earn no stamps. Time off keeps your collection intact.
4. In **More → Review settings → Study routine**, choose 3, 5 or 10 cards for the planner's short rounds and a goal of 3–7 active days in the last seven. The default goal is five days. One review counts even on a difficult day. You can hide short rounds and stamps. The full Study plan stays available.
5. Open **Stats** for difficult cards. Repair practice revisits the story, offers progressively smaller hints and leaves the due date alone. Two successful delayed checks retire a card from recovery. Lifetime misses stay in its history.

## How to evaluate progress

- **Stats** separates first delayed answers from recognition and repeats. Compare results for reading, meaning, listening and other skills. The 1-day, 6–8-day and 27–33-day groups measure time since the previous scheduled answer.
- **Word recall after 30 days** measures time since the lesson. It counts a word once at its first full recall check on days 30–37. An optional spot check fills gaps without changing due dates. The rate divides successful words by the study time logged for tested words through that check. Check how many eligible words were tested before interpreting the result. The rate can be biased when coverage is low.
- **More → Review scheduling** keeps FSRS 4.5 as the default and offers FSRS 6, a 45/90/180-day interval limit (default 180) and optional listening. Switching affects future answers. Existing review dates stay in place. One word keeps one schedule across skills.
- **Compare models on my reviews** replays the same answers locally. Each card needs an initial logged grade before its later answers can be scored. The most recent 20% of eligible delayed answers are held out. With 150 earlier answers the app also fits three parameters controlling initial strength, growth and decay. Lower log loss means better predictions on that sample. Personal settings require explicit selection. Only studying over time can tell you whether the change improves learning speed.
- The journal keeps up to **12,000 recent events**. Old card summaries cannot reconstruct which skills you recalled. New reports fill in as you study. Very heavy use or low device storage can shorten coverage. **More** exports the journal as CSV and includes it in full JSON backups. Daily snapshots focus on card progress and retain the current journal when restored. The Claude version uses private account documents for sync. Other versions use local browser storage.

## Research behind the design

[Spaced practice in second-language learning](https://doi.org/10.1111/lang.12479) supports separating practice across days. [Stepwise multiple choice](https://doi.org/10.1037/edu0000810) informed the hidden options. [Diminishing cues](https://doi.org/10.1007/s10936-026-10275-4) informed recovery practice. That study used English–Chinese pairs, so the effect on Japanese still needs testing.

[Duolingo’s streak experiment](https://blog.duolingo.com/improving-the-streak/) measured return visits. [Research on interrupted streaks](https://www.insead.edu/faculty-research/publications/journal-articles/or-track-how-broken-streaks-affect-consumer) informed the flexible weekly target. A [gamification meta-analysis](https://doi.org/10.1007/s11423-023-10337-7) found a small average increase in intrinsic motivation. A [2026 vocabulary study](https://doi.org/10.1016/j.actpsy.2026.107416) found the extra engagement from badges and rankings faded. A [study of compulsive scrolling](https://doi.org/10.1145/3772318.3791716) explored how autoplay affects engagement. Short rounds have an explicit end. The route, thresholds and defaults are design choices to evaluate against actual return days and later recall.

## Build your own with Claude

This repo is made to be handed to Claude. Fork it, open your fork in [Claude Code](https://claude.ai/code), and ask
for what you want: "publish this as my own app", "add N2 kanji", "write stories in Spanish", "make the hooks
about football". `CLAUDE.md` tells Claude the rules that keep your progress safe through every change (same link,
same card keys, only add fields, run `node tests/regression.mjs` first), and the tools in `tools/` rebuild the
word data after each change.

**Copied this repo?** The two links above are the original owner's. Ask Claude Code to publish `index.html` as a new
artifact (it follows `CLAUDE.md`), then put your own link above; Claude publishes every update to it. For the public
copy, turn on GitHub Pages in your fork (Settings → Pages) and use `https://<your-username>.github.io/kanji_mnemonic/`.
Progress isn't in the repo: a copy starts from zero, with its own progress in your own account.

## How it works

- **Deck order:** N5 → N4 → N3. Within each level, the most frequent kanji come first, in groups of about 60. Any deck kanji used as a part (directly, or inside another part such as 土 inside 寺 "Buddhist temple") is moved forward so it is always learned before the kanji built from it.
- **Parts:** tap any part in a story, or a part chip on a card, to see it. A part that is a deck kanji shows its readings and links to its card; any other part shows what it is made of (寺 = soil + glue), and each piece can be tapped in turn.
- **Each card has:**
  - the Heisig keyword
  - a bizarre story built from named parts
  - a *sound cast* hook for the reading the exam uses
  - 2–3 real JLPT words, with readings checked against JMdict
- **Sound cast:** every on'yomi is played by one recurring character (ショウ = Showman, カン = Kangaroo). Voiced readings are that character's "muddy cousin": mud stands for ゛. The full list is in the app under More → Sound cast.
- **Studying:**
  - New cards are learned, quizzed again a few cards later, then checked the next day.
  - Review priority follows estimated recall. Bare kanji checks and exam-style word questions rotate through eligible examples.
  - During the last 14 days the interval limit is 45 days and the target is at least 95%. Reviews keep their natural dates instead of accumulating in exam week.
- **Triage:** one quick pass marks kanji you already know, so the daily plan only counts what's left.
- **Words** unlock as their component kanji pass a delayed check or are marked known. A word explicitly marked “Not yet” keeps its lesson. When a suitable example exists, the app reserves it for a later question in context. Words studied by sound are tested on meaning. Words studied in kanji can be tested on both reading and meaning.
- **Grammar:** each point has a meaning, formation, nuance note and examples. Quizzes alternate between fill-in-the-blank （　） and ★ sentence ordering. The sentences were written for this deck and have not had a native-speaker review; report anything that sounds off.
- **Audio:** ▶ buttons use the phone's built-in Japanese voice.
- **Daily plan in minutes:** set your study time for weekdays and weekends (More → Settings; default 30 and 60). Each day, reviews come first and the remaining time is filled with new cards: grammar, then kanji, then words (always at least 30% of the room once words are unlocked). Weekends get proportionally more. The plan recalculates daily from what's left, learns your real speed per card, and Today shows whether each deck is ahead of or behind schedule.
- **Memory hooks for words:** many words that you learn by sound (kanji above N3, or kana only) have a keyword-method hook: compounds reuse the sound cast (結婚 = Ketchup bottle + Conductor), native words an English sound-alike (準備 = June bees), and words built from N5 parts show how (どこか = どこ + か).
- **Most useful words first:** words are ranked by how often they appear in everyday Japanese; the top 1,200 are scheduled automatically, the rest only once those are all started. "Learn 5 more" adds a mix of kanji, words and grammar on top of the plan.
- **Rounds:** long sessions pause every 50 answers so you can stop at a natural point.
- **Exam plan:**
  - New cards finish 14 days before the exam (adjustable); the rest is review, practice tests and slack.
  - The daily pace recalculates after a missed day, and "Busy day: reviews only" keeps your memory intact on short days.
  - Target recall rises to 95% in the last 14 days, and "Weak spots" drills the 40 cards you're most likely to forget.
- **Exam formats:** 漢字読み multiple choice uses trap answers (long vowels, small っ, ゛), alongside 表記, fill-in-the-blank and ★ ordering. The listening drill plays words and sentences you've studied.
- **Reading help:** words in grammar and example sentences can be tapped for their reading, dictionary form and the meaning used in that sentence, kana words included. Grammar sentences use a hand-checked list of kana words (`tools/kana_glosses.py`) with per-sentence meanings; example sentences pick the dictionary sense that matches their English translation. When the sense can't be pinned down, a kana word shows nothing rather than a wrong meaning.
- **Translations:** every grammar question has its English behind a "Show translation" button, shown automatically once you answer.
- **Words in context:** word cards show 2–3 short example sentences that only use kanji from the deck.
- **Look back:** during a session, ‹ or swipe right shows the cards you just did.
- **Saving:**
  - On the Claude link, progress syncs to your private storage on claude.ai and works across devices.
  - Elsewhere it stays in the browser.
  - More → Your data downloads a full .json backup, per-card stats (.csv) and daily history (.csv).

## Files

| File | Contents |
|---|---|
| `index.html` | The app (no build step) |
| `kanji.json` | Kanji deck and sound cast |
| `vocab.json` | Words deck (`f` = kanji / mixed / kana, `k` = deck kanji in the word, `d` = 表記 distractors) |
| `grammar.json` | Grammar deck |
| `images/n3/` | One illustration per kanji card, drawn from its current story (`u<codepoint>.jpg`, 480×320) |
| `data/sound_cast.json`, `data/primitives.json` | Shared hook and part names used to write stories |
| `tools/build_parts.py` | Records what each story part is made of and reorders the deck so parts come first (needs CHISE `ids.txt`) |
| `tools/pack_images.py` | Bundles the pictures into ~20 packs for the Claude link, which caps its file count |
| `tools/gen_images.py` | Generates card illustrations from the current stories (needs `OPENAI_API_KEY`) |
| `examples.json` | 2–3 example sentences per word (Tanaka corpus, CC-BY), with tap-to-read glosses |
| `data/word_mnemonics.json` | Memory hooks for words learned by sound (kanji above N3 or kana only); merged into `vocab.json` by `tools/add_word_hooks.py` |
| `tools/rank_vocab.py` | Ranks words by everyday frequency (`p` in `vocab.json`), so the most useful are studied first |
| `tools/build_examples.py` | Builds `examples.json` from `examples.utf` and JMdict |
| `tools/gloss_grammar.py` | Builds the tap-to-read glosses in `grammar.json` |
| `lookalikes.json` | Look-alike kanji groups for the "Don't confuse with" panel, lessons, "Which one?" quiz and sprint; built by `tools/build_lookalikes.py` from `data/lookalike_groups.json` and KanjiVG stroke data (© Ulrich Apel, CC BY-SA 3.0, kanjivg.tagaini.net) |
| `images/lookalikes/` | One picture per look-alike group (`tools/gen_images.py --groups`) |
| `optimize_images.py` | Resizes generated images to 480×320 JPEG |

## Running the tests

Run `node tests/regression.mjs` from the repository root with Node.js, Playwright, Chromium and Python 3 installed. The suite runs the scheduler checks from `tests/scheduler.cjs` and drives the real app with synthetic learner data and a simulated Claude account. Set `CHROMIUM_PATH` to override the browser executable. Install the optional Python package `wordfreq` to include the English memory-hook check.

## Sources

Kanji levels, frequency and WaniKani parts come from [kanji-data](https://github.com/davidluzgouveia/kanji-data). Heisig keywords come from [kanjiapi.dev](https://kanjiapi.dev). RTK frame numbers come from [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project). JLPT vocabulary comes from [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks). Readings were checked against [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html). Stories were written for this deck. Example sentences come from the [Tanaka Corpus](https://tatoeba.org) (Tatoeba, CC BY). Look-alike stroke drawings come from [KanjiVG](https://kanjivg.tagaini.net) (© Ulrich Apel, CC BY-SA 3.0).

## License and credit

Built by [lczanna](https://github.com/lczanna). Code: MIT (`LICENSE`). Decks, stories, pictures and audio:
CC BY-SA 4.0 (`LICENSE-DATA.md`): copy and change them freely, credit this project, and share changes the same way.

<!-- Tip link: add a GitHub Sponsors or Ko-fi link here, e.g. "If this helped you, you can buy me a coffee: <link>" -->
