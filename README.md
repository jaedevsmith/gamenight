# Game Night

Turn-based card, tile, word and puzzle games for a household, played in the browser on phones, tablets and
computers. One computer runs it; everyone on the same network opens its address and takes their turn whenever
they like. Short on players? "Claude", a built-in computer opponent with Easy, Medium and Hard levels, fills
empty seats. Each Claude at a table gets a random old-West name (Wyatt, Doc, Annie, Clementine...) and a 🤖
next to it; the record counts them all as Claude.

This repository holds the **Windows and macOS versions**: a small launcher (`GameNight.exe` on Windows,
`GameNight` on a Mac) that carries the whole game inside it, plus the game itself (a dependency-free Node.js
server and a plain HTML/JS front end).

![The home screen: games waiting on you, with Claude seats marked](docs/screenshots/home.png)

| | |
| --- | --- |
| ![Pick a game, sorted onto shelves](docs/screenshots/pick-a-game.png) | ![Catan against Claude](docs/screenshots/catan.png) |
| ![Ticket to Ride](docs/screenshots/ticket-to-ride.png) | ![Texas Hold'em](docs/screenshots/poker.png) |
| ![UNO](docs/screenshots/uno.png) | ![Scrabble](docs/screenshots/scrabble.png) |
| ![Rummikub](docs/screenshots/rummikub.png) | ![Mexican Train on a phone](docs/screenshots/phone-mexican-train.png) |

## Games

177 games, sorted onto shelves like a game closet. The home screen shows a row per shelf plus "Played lately",
and the Pick a game page groups them by shelf and filters by how many are playing. Player counts are in brackets; the
one-player games on the Solitaire & puzzles shelf can also be raced head to head by up to six people.

| Shelf | Count | Games |
| --- | --- | --- |
| Cards | 49 | Five Crowns (2-7), Phase 10 (2-6), Monopoly Deal (2-5), UNO (2-10), Crazy Eights (2-7), Go Fish (2-6), War (2), Old Maid (2-8), Blackjack (1-7), Gin Rummy (2), Thirty-One (2-7), Six-Card Golf (2-6), Cheat (2-8), President (3-7), Sevens (2-8), Concentration (1-6), Kings in the Corners (2-4), Durak (2-6), Spite and Malice (2), Scopa (2, 4), Escoba (2, 4), Casino (2, 3, 4), Omaha Hold'em (2-9), Rummy 500 (2-4), Big Two (2-4), Thirteen (2-4), Switch (2-6), Getaway (3-8), Idiot (2-5), Flip 7 (2-8), Sushi Go! (2-5), Love Letter (2-4), Coup (2-6), Exploding Kittens (2-5), Dou Dizhu (3), Hanafuda (2), Lowball (2-6), Tichu (4), Pai Gow Poker (1-6), Beggar-my-Neighbour (2-4), Higher or Lower (1-6), Red Dog (1-6), Three Card Poker (1-6), Dirty Sevens (2-6), Cribbage (2-4), Hand and Foot (2-6), Canasta (2, 3, 4, 6), Texas Hold'em (2-10), Double Solitaire (2) |
| Trick-taking | 14 | Whist (4), German Whist (2), Briscola (2, 4), Sueca (4), Pitch (2-4), Manni (3), Tarneeb (4), Bridge (4), Pinochle (4), Skat (3), Spades (2-4), Hearts (3-6), Euchre (4), Oh Hell! (2-7) |
| Tiles & dominoes | 9 | Mexican Train (2-8), Rummikub (2-4), Dominoes (2-4), Qwirkle (2-4), Azul (2-4), Kingdomino (2-4), Fives and Threes (2-4), Sichuan Mahjong (2-4), Riichi Mahjong (4) |
| Board & strategy | 45 | Royal Game of Ur (2), Senet (2), Hus (2), Go (2), Chinese Checkers (2), Xiangqi (2), Blokus (2-4), Hive (2), Ludo (2-4), Trouble (2-4), Snakes and Ladders (2-6), Candy Land (2-4), Mastermind (2), Guess Who? (2), Bingo (2-8), Tock (2, 4), Stratego (2), Connect 4 (2), Checkers (2), Chess (2), Othello (2), Tic-Tac-Toe (2), Ultimate Tic-Tac-Toe (2), Gomoku (2), Dots and Boxes (2), Mancala (2), Oware (2), Nine Men's Morris (2), Hex (2), Pentago (2), Quoridor (2), Nim (2), Fox and Geese (2), Backgammon (2), Battleship (2), Sequence (2, 3, 4, 6), Sorry! (2-4), Splendor (2-4), Clue (2-6), The Game of Life (2-6), Monopoly (2-6), Risk (2-6), Ticket to Ride (2-5), Catan (2-4), Clank! (2-4) |
| Dice | 12 | Pig (2-6), Shut the Box (1-6), Ship Captain and Crew (2-6), Left Center Right (3-8), Bunco (2-8), Coin Flip (1-8), Rock Paper Scissors (2), Roulette (1-6), King of Tokyo (2-6), Five Dice (2-8), Farkle (2-8), Liar's Dice (2-6) |
| Words & trivia | 9 | Scrabble (2-4), Spelling Bee (1-8), Boggle (1-6), Wordle (1-6), Hangman (1-6), Bulls and Cows (1-6), Word Search (1-6), Connections (1-6), Office Trivia (2-8) |
| Team up | 2 | Hanabi (2-5), Codenames Duet (2) |
| Solitaire & puzzles | 37 | 2048 (1-6), FreeCell (1-6), Eight Off (1-6), Seahaven Towers (1-6), Baker's Dozen (1-6), Beleaguered Castle (1-6), Forty Thieves (1-6), Yukon (1-6), Russian Solitaire (1-6), Scorpion (1-6), Spider (1-6), Canfield (1-6), Crescent (1-6), La Belle Lucie (1-6), TriPeaks (1-6), Pyramid (1-6), Golf Solitaire (1-6), Clock (1-6), Addiction (1-6), Black Hole (1-6), Elevens (1-6), Aces Up (1-6), Monte Carlo (1-6), Poker Squares (1-6), Minesweeper (1-6), Lights Out (1-6), 15 Puzzle (1-6), Peg Solitaire (1-6), Simon (1-6), Nonograms (1-6), Queens (1-6), KenKen (1-6), Scoundrel (1-6), Dungeon Bounty (1-6), Mahjong Solitaire (1-6), Solitaire (1-6), Sudoku (1-6) |

A few house-favorite details: Five Crowns has a wilds-together button and a went-out banner; Phase 10 lets you
drag cards into the phase boxes; Mexican Train is double-12 with an optional whole-train-on-first-turn house
rule (on by default); Rummikub glows the newest tile and the latest change to the table; Scrabble checks words
against ENABLE with a live score preview; Texas Hold'em is a no-limit tournament with rising blinds and side
pots; Stratego uses classic US numbering (Marshal = 1). Hanabi is co-op and Claude can be a teammate;
Codenames Duet is people-only.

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

For Macs with Apple silicon or Intel chips running macOS 11 Big Sur or later. Ready-made downloads are on the
[Releases page](https://github.com/jaedevsmith/gamenight/releases) (pick Apple silicon or Intel under Apple menu >
About This Mac). They hold the version that was current when the release was made.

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

The ENABLE word list is in the public domain. Game names are trademarks of their owners and are used only to say which
game each one plays; this project isn't affiliated with or endorsed by any of them. The card, tile and board art is original.
