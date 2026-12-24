// Temporary mobile audit helper — removed after use.
// Usage: node scripts/mobile-check.mjs (requires playwright + chromium installed)
import { chromium } from 'playwright';

const url = process.env.URL || 'http://localhost:3100/';
const tabs = ['Studio', 'Comparer', 'Outils IA', 'Paramètres'];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1500);

for (const name of tabs) {
  try {
    await page.locator('nav button', { hasText: name }).first().click();
    await page.waitForTimeout(1200);
  } catch { /* ignore */ }
  const info = await page.evaluate(() => {
    const de = document.documentElement;
    const overflowX = de.scrollWidth - window.innerWidth;
    // find elements whose right edge exceeds the viewport
    const bad = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 2 && r.height > 0) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed') continue;
        bad.push({ tag: el.tagName, cls: (el.className || '').toString().slice(0, 60), right: Math.round(r.right), text: (el.textContent || '').trim().slice(0, 30) });
        if (bad.length > 8) break;
      }
    }
    return { overflowX, title: document.querySelector('h1')?.textContent, bad };
  });
  console.log(JSON.stringify({ tab: name, ...info }));
  await page.screenshot({ path: `C:/Users/daew2/AppData/Local/Temp/opencode/mobile-${name.replace(/\s/g, '')}.png`, fullPage: false });
}
await browser.close();
