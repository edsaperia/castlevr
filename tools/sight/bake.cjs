// Draws the labyrinth from many places in every area, each mesh in a colour of its own, and writes down which are seen from there.
// Usage: node bake.cjs <address of the page> <part> <of how many> <where to write>
const { chromium } = require('playwright');
const [address, part, parts, out] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 64, height: 64 } });
  page.on('pageerror', (error) => console.log(String(error)));
  await page.goto(address);
  await page.waitForFunction(() => window.vrChurch, null, { timeout: 90000 });
  const result = await page.evaluate(([part, parts]) => window.vrChurch.bakeSight(part, parts), [Number(part), Number(parts)]);
  require('fs').writeFileSync(out, JSON.stringify(result));
  await browser.close();
})().catch((error) => { console.error(String(error)); process.exit(1); });
