# Castle VR

A great stone church to walk about in with a VR headset, and lightning to play with. It is a web page: open
**https://edsaperia.github.io/castlevr/** in the headset's browser and press Enter VR.

- **Left stick:** walk. Two stairs in the nave go up to the gallery.
- **Right stick:** turn, faster the further you push it.
- **Left trigger:** point at a cloud and press once, to draw out its lightning; you can walk on as it pours. A cloud gives three bolts, and you can hold nine.
- **Right trigger:** let a bolt go, wherever you point.

Mechs come for you, three at the most. They start out of your sight, walk slowly up and shoot; the guns glow first. One bolt breaks
one up. Being hit only shows red and shakes the controllers.

A day and a night pass in three minutes.

## Working on it

    npm install
    npm run dev         the page, on this machine
    npm test            the tests
    npm run typecheck

Every push to `main` is tested and goes live in a minute or two.

`src/vr/` is what is made for this page: where the walls are and where one can stand (`plan.ts`), the church as it is drawn
(`church.ts`), the clouds, the lightning and its sounds (`clouds.ts`, `storm.ts`, `arcs.ts`,
`crackle.ts`, `sounds.ts`), the mechs (`foes.ts` for what they do and `hunt.ts` for how they look), and the whole of it together
(`vrChurch.ts`). `src/mechs/` holds the shapes of the mechs, which
`tools/mechs/run.sh` takes out of [nightfactor](https://github.com/edsaperia/nightfactor). Everything else in `src/` is copied from [castle](https://github.com/edsaperia/castle), as it was on
30 December 2026: its stone, windows, vaults, candles, sky and sounds. A change there does not come here by itself.
