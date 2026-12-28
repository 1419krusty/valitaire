# Putting Valitaire on an iPhone

Do this once, on Wi-Fi. The game's address is: **https://1419krusty.github.io/valitaire/**

1. Open the address in **Safari**.
2. Tap the **Share** button (square with an arrow; on newer iPhones it is behind the **...** button). Tap **More** if you need to, then **Add to Home Screen**. Leave **Open as Web App** on and tap **Add**.
3. Open the game **from its new icon** while still on Wi-Fi, and wait about 30 seconds. This step matters: the icon keeps its own copy and its own scores, separate from Safari's.
4. To check it works without internet, turn on **Airplane Mode**, swipe the game away, and open it from the icon again.

Removing the icon also erases the saved game, wins and streak.

# Changing the game later

- Words, the endings (what the cards do and spell after a win), colors and the card back are in `js/personal.js`. The page and this repo are public, so keep private things out.
- To see the ending without playing, open https://1419krusty.github.io/valitaire/tools/win.html and tap **Finish**. The endings take turns, so open it again for the next one. It replaces the saved game in that browser and counts as a win there, so don't open it on Valerie's phone.
- Run `tests/run.sh` after any change. It takes about ten seconds.
- Raise `VERSION` in `sw.js` each time you publish, or phones keep the old copy. A phone picks up the new version when the game is opened on Wi-Fi, and shows it the next time after that.
- Changing the shuffle in `js/engine.js` changes every deal, so `js/deals.js` has to be made again. `tools/solve.js` says how. It takes about three minutes.
