"""Teste de regressão no site local ou publicado. Não envia eventos externos."""
import sys
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3009'
screens = Path(__file__).resolve().parents[2] / 'outputs' / 'busca-20261202'
screens.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,channel='chrome')
    page=browser.new_page(viewport={'width':1440,'height':1000})
    page.set_default_timeout(90000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    def goto(path):
        page.goto(base+path,wait_until='networkidle',timeout=120000)
    def code_result(code):
        assert page.locator('main article').count()==1, page.locator('main').inner_text()[:1000]
        assert f'cód. {code}' in page.locator('main article').inner_text().casefold()
    goto('/produtos?montadora=mercedes-benz&q=2362')
    code_result('2362')
    assert page.get_by_role('button',name='Remover filtro Mercedes-Benz',exact=True).count()==0
    goto('/produtos?montadora=mercedes-benz')
    assert page.locator('main article').count()>=619
    assert 'cód. 2363' in page.locator('main').inner_text().casefold()
    field=page.get_by_role('searchbox',name='Buscar código, nome ou referência da peça',exact=True)
    field.fill('2362')
    field.press('Enter')
    page.wait_for_url('**/produtos?q=2362',timeout=30000)
    page.wait_for_load_state('networkidle')
    code_result('2362')
    page.screenshot(path=str(screens/'busca-desktop.png'),full_page=True)
    for sku in ['1548','001548']:
        field.fill(sku)
        field.press('Enter')
        page.wait_for_url('**/produtos?q='+sku,timeout=30000)
        page.wait_for_load_state('networkidle')
        code_result('1548')
    goto('/produtos?montadora=scania')
    assert page.locator('main article').count()>500
    assert 'cód. 2362' in page.locator('main').inner_text().casefold()
    page.set_viewport_size({'width':390,'height':844})
    goto('/produtos?montadora=mercedes-benz&categoria=miudezas-diesel')
    field.fill('002362')
    field.locator('..').get_by_role('button',name='Buscar',exact=True).click()
    page.wait_for_url('**/produtos?q=002362',timeout=30000)
    page.wait_for_load_state('networkidle')
    code_result('2362')
    page.screenshot(path=str(screens/'busca-mobile.png'),full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    browser.close()
print('PASS: montadoras completas; 2362/002362/1548/001548; filtros removidos; desktop/mobile')
