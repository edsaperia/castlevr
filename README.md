# Castle VR

A great stone church to walk about in with a VR headset, and lightning to play with. It is a web page: open
**https://edsaperia.github.io/castlevr/** in the headset's browser and press Enter VR.

- **Left stick:** walk. Two stairs in the nave go up to the gallery.
- **Right stick:** turn.
- **Left trigger:** point at a cloud and pull it, to draw out its lightning. A cloud gives three bolts, and you can hold nine.
- **Right trigger:** let a bolt go, wherever you point.

A day and a night pass in three minutes.

## Working on it

    npm install
    npm run dev         the page, on this machine
    npm test            the tests
    npm run typecheck

Every push to `main` is tested and goes live in a minute or two.

`src/vr/` is what is made for this page: where the walls are and where one can stand (`plan.ts`), the church as it is drawn
(`church.ts`), the clouds, the lightning and its sounds (`clouds.ts`, `storm.ts`, `crackle.ts`), and the whole of it together
(`vrChurch.ts`). Everything else in `src/` is copied from [castle](https://github.com/edsaperia/castle), as it was on
30 December 2026: its stone, windows, vaults, candles, sky and sounds. A change there does not come here by itself.
