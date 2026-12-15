// Abre o HTML por file://, converte um ZIP nos dois modos e confere o download.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const [zip, outDir] = process.argv.slice(2), b = await chromium.launch(), errors = [];
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.goto('file://' + path.resolve(__dirname, '../dist/conversor-fs20.html'));
  await p.setInputFiles('#files', zip);
  for (const format of ['png', 'ast']) {
    await p.selectOption('#format', format); await p.click('#go');
    await p.waitForSelector('#download:not([hidden])', { timeout: 60000 });
    console.log(format, await p.textContent('#status'), '|', await p.textContent('#download'));
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#download')]);
    await d.saveAs(path.join(outDir, 'ui-' + format + '.zip'));
    await p.screenshot({ path: path.join(outDir, 'ui-' + format + '.png'), fullPage: true });
  }
  console.log('workers/erros:', await p.evaluate(() => navigator.hardwareConcurrency), errors);
  await b.close();
})();