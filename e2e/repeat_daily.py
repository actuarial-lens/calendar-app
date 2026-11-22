"""每日重複（0.34.0）：選項順序、提示、排出 31 筆（今天＋30 天）、只刪這一次不會排回來、刪除所有重複。
先 npm run build 並用 4173 埠提供 dist，再 python3 e2e/repeat_daily.py"""
import asyncio, datetime
from playwright.async_api import async_playwright

fails = []
def check(name, ok, extra=''):
    print(('OK  ' if ok else 'FAIL'), name, extra)
    if not ok: fails.append(name)

ROWS = """async()=>{const r=indexedDB.open('blue-week');return await new Promise(res=>{r.onsuccess=()=>{const t=r.result.transaction('tasks').objectStore('tasks').getAll();t.onsuccess=()=>res(t.result.filter(x=>x.title==='每日測試'&&!x.deletedAt).map(x=>x.date).sort())}})}"""

async def main():
    today = datetime.date.today()
    iso = lambda n: (today + datetime.timedelta(days=n)).isoformat()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='zh-TW', timezone_id='Asia/Taipei')
        page = await ctx.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto('http://localhost:4173/?demo=1'); await page.wait_for_selector('.card')
        await page.locator('.btn-new').click(); await page.wait_for_selector('.sheet'); await page.wait_for_timeout(500)
        await page.fill('#ed-title', '每日測試')
        labels = await page.locator('[aria-labelledby="ed-rep-l"] .chips').first.locator('.chip').all_inner_texts()
        check('重複選項順序', labels == ['不重複', '每日', '每週', '每月'], str(labels))
        await page.locator('.chip', has_text='每日').click()
        check('提示', '每天重複' in await page.locator('.field-hint').first.inner_text())
        await page.locator('.btn-primary').click(); await page.wait_for_timeout(900)
        dates = await page.evaluate(ROWS)
        check('排出今天＋30 天共 31 筆', dates == [iso(i) for i in range(31)], f'{len(dates)} 筆 {dates[:1]}…{dates[-1:]}')
        check('卡片標記「↻ 每日」', '↻ 每日' in await page.locator('.rep').all_inner_texts())

        # 刪除所有重複：全部不見
        swipe = lambda: page.locator('.card-wrap', has_text='每日測試').locator('.swipe-actions button', has_text='刪除')
        await swipe().dispatch_event('click'); await page.wait_for_selector('.del-actions'); await page.wait_for_timeout(500)
        check('刪除詢問寫「每日重複」', '每日重複' in await page.locator('.del-text').inner_text())
        await page.locator('.btn-danger', has_text='刪除所有重複').click(); await page.wait_for_timeout(700)
        check('刪除所有重複後一筆不剩', len(await page.evaluate(ROWS)) == 0)
        await page.reload(); await page.wait_for_selector('.card'); await page.wait_for_timeout(700)
        check('重新整理後仍然不剩（不會排回來）', len(await page.evaluate(ROWS)) == 0)

        # 再建一組：只刪這一次，少一筆，重新整理也不會排回來
        await page.locator('.btn-new').click(); await page.wait_for_selector('.sheet'); await page.wait_for_timeout(500)
        await page.fill('#ed-title', '每日測試'); await page.locator('.chip', has_text='每日').click()
        await page.locator('.btn-primary').click(); await page.wait_for_timeout(900)
        check('再建一組仍是 31 筆', len(await page.evaluate(ROWS)) == 31)
        await swipe().dispatch_event('click'); await page.wait_for_selector('.del-actions'); await page.wait_for_timeout(500)
        await page.locator('.btn-ghost', has_text='只刪這一次').click(); await page.wait_for_timeout(700)
        check('只刪這一次後剩 30 筆', len(await page.evaluate(ROWS)) == 30)
        await page.wait_for_timeout(300)
        await page.reload(); await page.wait_for_selector('.card'); await page.wait_for_timeout(700)
        d2 = await page.evaluate(ROWS)
        check('重新整理後沒有把刪掉的排回來', len(d2) == 30 and iso(0) not in d2, f'{len(d2)} 筆')
        await b.close()
    check('沒有 JS 錯誤', not errs, str(errs))
    print('FAILS:', fails)
asyncio.run(main())
