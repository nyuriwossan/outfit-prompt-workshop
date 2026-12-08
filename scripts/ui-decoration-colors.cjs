// Run against a local HTTP server with Playwright / Chromium.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, isMobile: true,
      hasTouch: true, permissions: ['clipboard-read', 'clipboard-write']});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', dialog => dialog.accept());
    const rows = page.locator('[data-decoration-row]');
    const row = i => rows.nth(i);
    const items = () => page.evaluate(() => CPW.state.outfit.decorations.items);
    const outfit = () => page.evaluate(() => CPW.state.outfit);
    const finish = () => page.getByRole('link', {name: /プロンプトを完成させる/}).click();
    async function editAgain() {
      await page.getByRole('link', {name: '装飾を編集'}).click();
      await page.waitForFunction(() => document.activeElement.id === 'decoration-heading');
      assert(await page.locator('#decoration-heading').evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      }));
    }
    async function open(i) {
      if (!await row(i).evaluate(el => el.open)) await row(i).locator('.deco-summary').click();
    }
    async function layout() {
      const overflow = await page.evaluate(() => Array.from(document.querySelectorAll(
        '[data-decoration-row], [data-decoration-row] button, [data-decoration-row] select, [data-decoration-row] input'
      )).filter(el => el.checkVisibility() && el.getClientRects().length)
        .some(el => el.getBoundingClientRect().right > 390.5 || el.getBoundingClientRect().left < -0.5 ||
          el.scrollWidth > el.clientWidth + 1));
      assert(!overflow, 'A decoration row or control needs horizontal scrolling');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
    }
    async function swatch(key, id) {
      await page.locator('[data-color-picker="' + key + '"] summary').click();
      await layout();
      await page.locator('[data-color-option="' + key + ':' + id + '"]').click();
    }
    async function hex(key, value) {
      await page.locator('[data-hex-open="' + key + '"]').click();
      await page.locator('#hex-dialog-input').fill(value);
      await page.locator('#hex-apply').click();
    }
    async function add(i, type, place, id, code) {
      await page.getByRole('button', {name: /装飾を足す/}).click();
      await row(i).getByRole('combobox', {name: '種類', exact: true}).selectOption(type);
      await row(i).locator('[data-placement="' + place + '"]').click();
      await row(i).getByRole('combobox', {name: '色', exact: true}).selectOption('custom');
      await swatch('decoration-' + i, id);
      await hex('decoration-' + i, code);
      await layout();
    }

    await page.goto(process.argv[2] || 'http://127.0.0.1:3000');
    await page.getByRole('button', {name: /ゼロから/}).click();
    await page.locator('#quick-garment-category').selectOption('dress');
    await page.locator('#quick-decorations-focalMotif').selectOption('ribbon_bow');
    assert.equal(await rows.count(), 0);
    const base = await outfit();
    await add(0, 'lace_trim', 'cuffs', 'warm_ivory', '#F1E8D0');
    await add(1, 'ribbon_bow', 'chest', 'deep_crimson', '#800020');
    await row(1).getByRole('combobox', {name: '数量', exact: true}).selectOption('single');
    assert.equal(await rows.count(), 2);
    assert.deepEqual((await outfit()).palette, base.palette);
    assert.deepEqual((await outfit()).specialParts, base.specialParts);
    assert(/レース縁取り.*袖口.*生成り/s.test(await row(0).locator('summary').first().innerText()));
    const initial = await items();
    await finish();

    for (const withHex of [false, true]) {
      if (withHex) await page.locator('#palette-output-mode').click();
      for (const format of ['short', 'detailed', 'structure', 'markdown']) {
        await page.locator('[data-fkey="tab:' + format + '"]').click();
        await page.locator('[data-fkey="copy:' + format + '"]').click();
        const copied = await page.evaluate(() => navigator.clipboard.readText());
        const visible = format === 'structure'
          ? await page.locator('.struct dt').evaluateAll(labels => labels.map(dt =>
            dt.textContent + '：' + dt.nextElementSibling.textContent).join('\n'))
          : await page.locator('#prompt-text').innerText();
        assert.equal(copied, visible);
        if (format === 'structure') {
          assert.match(copied, /装飾 1：レース縁取り.*色：生成り.*位置：袖口/);
          assert.match(copied, /装飾 2：リボン.*色：深紅.*位置：胸元/);
        } else {
          assert(copied.includes('warm ivory' + (withHex ? ' (#F1E8D0)' : '') + ' lace trim around the cuffs'));
          assert(copied.includes('deep crimson' + (withHex ? ' (#800020)' : '') + ' ribbon bow'));
          assert.match(copied, /ribbon bows? at the chest/);
        }
        for (const code of ['#F1E8D0', '#800020']) assert.equal(copied.includes(code), withHex);
      }
    }
    await editAgain();
    assert.deepEqual(await items(), initial);
    await page.locator('[data-ui-level="advanced"]').click();
    await page.locator('[aria-controls="panel-material"]').click();
    await page.locator('[data-fold="decorations.items"]').click();
    await open(1);
    await row(1).getByRole('combobox', {name: '色', exact: true}).selectOption('linked');
    await row(1).getByRole('combobox', {name: '連動先', exact: true}).selectOption('accent');
    await finish();
    assert.equal(await page.locator('[data-fkey="tab:markdown"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#palette-output-mode').getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#prompt-text').innerText(), /- a single ribbon bow at the chest/);
    await editAgain();
    await swatch('accent', 'sky_blue');
    await hex('accent', '#4499CC');
    assert.match(await row(1).innerText(), /差し色と連動.*空色 #4499CC/);
    assert.deepEqual((await items())[0], initial[0]);

    // Introduce a second lace trim, change/clear/remove the first, then edit the shifted row.
    await add(2, 'lace_trim', 'collar', 'deep_crimson', '#A01133');
    const survivor = (await items())[2];
    await open(0);
    await hex('decoration-0', '#FFEEEE');
    assert.deepEqual((await items())[2], survivor);
    await row(0).getByRole('combobox', {name: '色', exact: true}).selectOption('');
    assert.equal((await items())[0].color, undefined);
    assert.deepEqual((await items())[2], survivor);
    await row(0).getByRole('button', {name: 'この装飾を外す'}).click();
    assert.deepEqual((await items())[1], survivor);
    await open(1);
    await row(1).getByRole('combobox', {name: '大きさ', exact: true}).selectOption('large');
    await page.locator('#outfit-name').fill('装飾の配色テスト');
    await page.getByRole('button', {name: '保存する', exact: true}).click();
    const saved = await outfit();
    await finish();
    await page.reload();
    assert.equal(await page.locator('[data-fkey="tab:markdown"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await outfit(), saved);
    const result = await page.locator('#prompt-text').innerText();
    assert.match(result, /a single sky blue \(#4499CC\) ribbon bow at the chest/);
    assert.match(result, /large deep crimson \(#A01133\) lace trim around the collar/);
    const download = page.waitForEvent('download');
    await page.getByRole('button', {name: 'この衣装をJSONで書き出す'}).click();
    const json = await fs.readFile(await (await download).path());
    assert.deepEqual(JSON.parse(json).outfit.decorations, saved.decorations);

    await editAgain();
    await page.locator('#workshop-topnav a').click();
    await page.getByRole('link', {name: /保存した衣装/}).click();
    await page.getByRole('button', {name: '開く', exact: true}).click();
    assert.deepEqual(await items(), saved.decorations.items);
    await page.locator('#workshop-topnav a').click();
    await page.getByRole('link', {name: /保存した衣装/}).click();
    await page.locator('#import-file').setInputFiles({name: 'colors.json', mimeType: 'application/json', buffer: json});
    await page.waitForFunction(() => CPW.store.listOutfits().length === 2);
    await page.getByRole('button', {name: '開く', exact: true}).first().click();
    assert.notEqual((await outfit()).id, saved.id);
    assert.deepEqual(await items(), saved.decorations.items);
    await finish();
    await page.locator('[data-fkey="tab:markdown"]').click();
    assert.equal(await page.locator('#prompt-text').innerText(), result);
    assert.deepEqual(errors, []);
    console.log('390px: both editors, duplicate rows, palette links, four clipboard formats, navigation, draft, library and JSON passed');
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
