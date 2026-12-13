# Game Night

Turn-based card, tile, word and puzzle games for a household, played in the browser on phones, tablets and
computers. One computer runs it; everyone on the same network opens its address and takes their turn whenever
they like. Short on players? "Claude", a built-in computer opponent with Easy, Medium and Hard levels, fills
empty seats. Each Claude at a table gets a random old-West name (Wyatt, Doc, Annie, Clementine...) and a 🤖
next to it; the record counts them all as Claude.

This repository holds the **Windows and macOS versions**: a small launcher (`GameNight.exe` on Windows,
`GameNight` on a Mac) that carries the whole game inside it, plus the game itself (a dependency-free Node.js
server and a plain HTML/JS front end).

## Games

| Game | Players | Notes |
| --- | --- | --- |
| Five Crowns | 2-7 | Wilds-together button, went-out banner |
| Phase 10 | 2-6 | Drag cards into the phase boxes, pick who to Skip |
| Mexican Train | 2-8 | Double-12; optional whole-train-on-first-turn house rule (on by default) |
| Rummikub | 2-4 | Glow on the newest tile and the latest change to the table |
| Scrabble | 2-4 | Word checking against ENABLE (or honor system), live score preview |
| Monopoly Deal | 2-5 | Pay, Just Say No and say-no-back, Sly/Forced Deal, Deal Breaker |
| Cribbage | 2-4 | Automatic counting; 4 players in partnerships |
| Hand and Foot | 2-6 | Partnerships at 4 and 6 |
| Canasta | 2, 3, 4, 6 | Partnerships at 4 and 6 |
| Spades | 2-4 | 3 = cutthroat, 4 = partners |
| Texas Hold'em | 2-10 | No-limit tournament: rising blinds, side pots, play until one player has every chip |
| Five Dice | 2-8 | |
| Stratego | 2 | Classic US numbering (Marshal = 1) |
| Office Trivia | 2-8 | Multiple choice, four difficulties |
| Solitaire | 1 | Klondike, draw one, undo |
| Sudoku | 1 | Easy to Expert, three mistake modes, notes, hints, best times |

Also: chat with emoji and GIFs, a win/loss record and standings, ten card backs and ten table backgrounds,
a turn chime (five sounds), fanfares for the winner and a sad trombone for everyone else, and "tap-tap" when
you're down to your last tile.

## Running it on Windows

1. Build `GameNight.exe` (see below), or use one someone built for you.
2. Put it in a folder you'll keep it in and double-click it.
   - The exe isn't signed, so Windows SmartScreen may warn. Click "More info", then "Run anyway".
   - On the first run it downloads Node.js (about 30 MB, the newest LTS that's version 22 or later) from
     nodejs.org and checks it against nodejs.org's published SHA-256 checksums. After that it runs offline.
   - When Windows Firewall asks about "Node.js JavaScript Runtime", allow it on **private** networks so other
     devices can connect.
3. The console window lists this computer's addresses, e.g. `http://192.168.1.50:8614`. Anyone on the same
   network opens that in a browser. "Add to Home Screen" on a phone makes it feel like an app.
4. The first screen asks "Who's holding this device?". Each person types their name under
   "New here? Add yourself". There are no passwords: pick your name once per device.
5. Keep the console window open while playing. Closing it stops the game.

Everything is kept in a `GameNight-files` folder next to the exe (or `%LOCALAPPDATA%\GameNight` if that
folder isn't writable):

| | |
| --- | --- |
| `data\` | saved games, chat, records, players, best times |
| `settings.ini` | `PORT` (default 8614), `PLAYERS`, `GIPHY_API_KEY`, `OPEN_BROWSER` |
| `node\` | the downloaded Node.js |
| `app\` | the game, unpacked from the exe (refreshed when a newer exe runs) |

To update, replace the exe and start it again; saved games are kept. Command-line options:
`GameNight.exe -port 9000 -no-browser -dir D:\GameNight`.

`windows/Read me.txt` is a plain-English version of the above for the people you hand the exe to.

## Running it on a Mac

For Macs with Apple silicon (M1 or newer) on a current macOS (13.5 or later).

1. Build the Mac folder (see below), or use one someone built for you. Keep the whole `Game Night` folder
   together.
2. Double-click `Start Game Night.command`. A Terminal window opens and the game starts; this Mac's browser
   opens it.
   - The launcher isn't signed with an Apple developer account. If macOS refuses to open it, go to
     System Settings > Privacy & Security and click "Open Anyway", or run once:
     `xattr -dr com.apple.quarantine "<path to the Game Night folder>"`.
   - If macOS asks whether "node" may accept incoming connections, click Allow so other devices can connect.
3. Same as Windows from here: the Terminal window lists the addresses to share, everyone adds themselves on
   the first screen, and closing the window (or Ctrl+C) stops the game.

Data lives in `GameNight-files` next to the launcher (or `~/Library/Application Support/GameNight`).
`windows/Read me (Mac).txt` is the plain-English version that ships in the Mac folder.

## Building the Mac version

Needs Go 1.24 or newer. From the repository root:

```sh
# Optional: bundle Node.js so the Mac never downloads it. Get the darwin-arm64 .tar.gz for the newest LTS
# from nodejs.org/dist and check it against that release's SHASUMS256.txt first.
sh windows/build-mac.sh node-vXX.YY.Z-darwin-arm64.tar.gz
```

This makes `windows/dist/mac/Game Night/` with `GameNight` (the launcher, darwin/arm64; the Go linker signs
it ad hoc, which Apple silicon requires), `Start Game Night.command`, `Read me.txt` and, if you passed one,
`GameNight-files/node/node`. Without a bundled Node.js, the launcher downloads the newest LTS (22 or later)
for macOS on its first run and checks it against nodejs.org's SHA-256 checksums. For an Intel Mac, run it
with `GOARCH=amd64` and a `darwin-x64` Node.js.

## Building the exe

Needs Go 1.24 or newer (standard library only) and a POSIX shell. From the repository root:

```sh
sh windows/build.sh
```

The script copies `server.js`, `games/`, `bots/` and `public/` into `windows/app/`, embeds them with
`go:embed`, and cross-compiles `windows/dist/GameNight.exe` (amd64, about 7.5 MB). It builds fine from
Linux or macOS.

The same launcher source builds the Mac version (see above) and Linux (`sys_other.go`); a few environment
variables make it testable without Windows: `FGN_NODE_DIST` (where to download Node from),
`FGN_NODE_PLATFORM` (e.g. `linux-x64`), `FGN_NO_BROWSER`, `FGN_NO_PAUSE`.

## Running the game without the launcher

Any computer with Node.js 22 or newer:

```sh
node server.js
```

Then open `http://localhost:8765`. Settings are environment variables:

| Variable | Meaning |
| --- | --- |
| `PORT` | Port to listen on (default 8765) |
| `DATA_DIR` | Where saved games and records go (default `./data`) |
| `PLAYERS` | Optional comma-separated players who can't be deleted, e.g. `Player1,Player2`. Blank = none; everyone adds themselves |
| `TRAIN_COLORS` | Optional Mexican Train starting colors, e.g. `Player1=blue,Player2=brown` |
| `GIPHY_API_KEY` | Optional; turns on GIF search in chat (free key from developers.giphy.com) |
| `BOT_DELAY` | Milliseconds Claude waits between moves |

There are no accounts or passwords by design. Don't expose the port to the internet.

## Tests

```sh
for t in test/*.test.js; do node "$t" || echo "FAILED: $t"; done
```

Run them with any HTTP proxy variables unset. `test/levels.test.js` is slow (it plays many games at each
skill level).

## How it's put together

- `server.js`: the HTTP server (no dependencies). Games, chat, records, players and per-player looks are
  JSON files in `DATA_DIR`.
- `games/<type>.js`: one rules engine per game: `create`, `move`, `view` (what one player is allowed to see),
  `summary`, `currentPlayer`, `finalScores`, plus optional `waitingOn` for games where several people act at once.
- `bots/<type>.js`: Claude's play for each game, at three levels.
- `public/`: the front end. `app.js` is the shell (home screen, setup, record, settings, chat, sounds);
  `public/games/<type>.js` draws each game; `*-rules.js` files are shared between server and browser.
- `tools/`: `build-themes.py` (card backs and backgrounds), `sudoku-gen.js` (rebuilds the graded Sudoku bank).

### A few game notes

- **Scrabble** checks words against ENABLE (the public-domain Enhanced North American Benchmark Lexicon,
  2-15 letters) plus QI, ZA, KI, OI, OK and EW. A word that isn't in it is sent back with no penalty;
  a house rule turns checking off.
- **Monopoly Deal** uses the 106 playing cards. A player with no Just Say No and no real choice (they owe
  more than they have, or it's a steal) answers automatically so nobody waits on a foregone conclusion.
- **Sudoku** puzzles come from a bank of 150 per level, each with exactly one solution and graded by the
  techniques needed (Easy: singles; Medium: pairs and pointing; Hard: triples, X-wing, swordfish, XY-wing;
  Expert: one-step what-ifs). Each game shuffles a bank puzzle (digits, rows, columns), which keeps its grade.

## Credits

The ENABLE word list is in the public domain. Game names are used to describe the games; this project isn't
affiliated with or endorsed by their publishers. The card, tile and board art is original.
