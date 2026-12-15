// Renders the splash screen's "TReader" wordmark (Literata 600) to PNGs, light and dark.
// node art/splash-brand.mjs <literata.woff2> <light.png> <dark.png>
import { chromium } from '@playwright/test'
import fs from 'node:fs'
const font = fs.readFileSync(process.argv[2]).toString('base64')
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {})
for (const [color, out] of [['#8FE0B9', process.argv[3]], ['#5CCB97', process.argv[4]]]) {
  const page = await browser.newPage({ viewport: { width: 200, height: 80 }, deviceScaleFactor: 4 })
  await page.setContent(`<style>@font-face{font-family:L;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:200 900}
  html,body{margin:0;background:transparent}div{width:200px;height:80px;display:flex;align-items:center;justify-content:center;
  font-family:L;font-size:22px;font-weight:600;letter-spacing:.04em;color:${color}}</style><div>TReader</div>`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out, omitBackground: true })
}
await browser.close()
