"""Teste ponta a ponta com um mod e uma roda SINTÉTICOS (não são arquivos reais do FS20)."""
import io, json, zipfile, pathlib, tempfile
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
tmp = pathlib.Path(tempfile.mkdtemp())
def z(name, files):
    with zipfile.ZipFile(tmp/name, 'w', zipfile.ZIP_DEFLATED) as f:
        for k, v in files.items(): f.writestr(k, v)
    return str(tmp/name)
I3D = '''<?xml version="1.0" encoding="utf-8"?>
<i3D name="{n}"><Files><File fileId="1" filename="{tex}"/></Files>
<Materials><Material name="m" materialId="1"><Texture fileId="1"/></Material></Materials>
<Shapes><IndexedTriangleSet shapeId="1" name="g"/></Shapes>
<Scene><TransformGroup name="root" nodeId="1"><Shape name="tire" nodeId="2" shapeId="1" materialIds="1" translation="0 1 0"/></TransformGroup></Scene></i3D>'''
VEH = '''<?xml version="1.0" encoding="utf-8" standalone="no" ?>
<vehicle type="tractor">
    <!-- comentário preservado & intacto -->
    <motorized><motor hp="100"  maxForwardSpeed='40'/></motorized>
    <wheels><wheel isLeft="true"><physics radius="0.5" width="0.3"/><tire filename="wheels/old.i3d" node="0|0"/></wheel></wheels>
</vehicle>'''
mod = z('FS20_teste.zip', {'modDesc.xml':'<modDesc descVersion="1"><storeItems><storeItem xmlFilename="v.xml"/></storeItems></modDesc>', 'v.xml':VEH,
  'wheels/old.i3d':I3D.format(n='old',tex='old.png'), 'wheels/old.png':b'PNGOLD', 'extra.bin':bytes(range(256))})
wheel = z('Roda Nova.zip', {'new.i3d':I3D.format(n='new',tex='tex/new.png'), 'tex/new.png':b'PNGNEW'})
broken = z('quebrada.zip', {'new.i3d':I3D.format(n='new',tex='falta.png')})
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for entry in ['index.html', 'dist/fs-mod-manager.html']:
        c = b.new_context(viewport={'width':390,'height':844}, accept_downloads=True); pg = c.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('dialog', lambda d: d.accept())
        pg.goto((root/entry).as_uri())
        nav = lambda t: pg.locator('#nav button', has_text=t).click()
        pg.locator('input[type=file][multiple]:not([webkitdirectory])').set_input_files(mod)
        pg.get_by_text('Abrir e analisar').click(); pg.get_by_text('Análise do mod').wait_for()
        assert pg.get_by_text('Referências de rodas (I3D) (1)').count()
        nav('XML'); pg.locator('summary', has_text='Potência').click()
        f = pg.locator('details', has=pg.locator('summary', has_text='Potência')).locator('input').first
        f.fill('250'); f.press('Tab'); pg.get_by_text('Alteração aplicada.').wait_for()
        def pick(path):
            nav('Rodas')
            if pg.get_by_text('Escolher outra roda').count(): pg.get_by_text('Escolher outra roda').click()
            pg.locator('label.btn', has_text='Importar roda').locator('input').set_input_files(path)
            pg.locator('#w0').check()
        verify = lambda: pg.get_by_text('3. Verificar compatibilidade').click()
        pick(broken); verify(); pg.get_by_text('Troca bloqueada').wait_for()
        assert pg.get_by_text('Dependência ausente no pacote da roda: falta.png').count()
        pick(wheel); pg.locator('select').nth(1).select_option('0>0')
        pg.locator('input[type=number]').nth(0).fill('0.72'); verify(); pg.get_by_text('Aplicar troca').click()
        pg.get_by_text('Validar e baixar novo ZIP').wait_for()
        with pg.expect_download() as d: pg.get_by_text('Validar e baixar novo ZIP').click()
        out = tmp/('out_'+d.value.suggested_filename); d.value.save_as(out)
        with zipfile.ZipFile(out) as o, zipfile.ZipFile(mod) as m:
            assert o.testzip() is None
            exp = VEH.replace('hp="100"','hp="250"').replace('wheels/old.i3d','fsmm_wheels/Roda_Nova/new.i3d').replace('node="0|0"','node="0>0"').replace('radius="0.5"','radius="0.72"')
            assert o.read('v.xml').decode() == exp, o.read('v.xml').decode()
            for n in m.namelist():
                if n != 'v.xml': assert o.read(n) == m.read(n), n
            assert o.read('fsmm_wheels/Roda_Nova/tex/new.png') == b'PNGNEW'
        # quebra de referência deve bloquear a exportação
        r = pg.evaluate("async()=>{const w=FS.ui.state.ws; w.write('v.xml',(await w.text('v.xml')).replace('new.i3d','nada.i3d')); try{await FS.exporter.exportZip(w);return 'ok'}catch(e){return e.message}}")
        assert 'bloqueada' in r, r
        assert pg.evaluate("()=>{try{FS.supabase.checkKey('sb_secret_x');return false}catch{return true}}")
        # Supabase SIMULADO (mesmo formato de caminhos do bucket real; conteúdo sintético)
        H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
        def fake(rt):
            u, m = rt.request.url, rt.request.method
            if m=='OPTIONS': return rt.fulfill(status=204, headers=H)
            if '/auth/' in u: return rt.fulfill(json={'access_token':'t'}, headers=H)
            if '/object/list/' in u:
                pre=rt.request.post_data_json['prefix']
                return rt.fulfill(json=[{'name':'marca','id':None}] if pre=='data/shared/wheels' else [{'name':'aro.i3d','id':'1','metadata':{'size':900}}], headers=H)
            if u.endswith('/marca/aro.i3d'): return rt.fulfill(body=I3D.format(n='a',tex='aro.png'), headers=H)
            if u.endswith('/marca/aro.ast'): return rt.fulfill(body=b'AST', headers=H)
            return rt.fulfill(status=400, json={'message':'not found'}, headers=H)
        pg.route('https://piskplionlvgrthmpzai.supabase.co/**', fake)
        nav('Rodas')
        if pg.get_by_text('Escolher outra roda').count(): pg.get_by_text('Escolher outra roda').click()
        pg.locator('input[type=email]').fill('a@b.c'); pg.locator('input[type=password]').fill('x'); pg.get_by_text('Entrar', exact=True).click()
        pg.get_by_text('📁 marca').click(); pg.get_by_role('button', name='Selecionar').click()
        pg.locator('#w0').check(); pg.locator('select').nth(1).select_option('0>0'); verify(); pg.get_by_text('Troca bloqueada').wait_for()
        pg.locator('#sub').check(); verify(); pg.get_by_text('Aplicar troca').wait_for()
        nav('I3D'); pg.get_by_text('Nós e transformações').wait_for()
        for t in ['Mods','Análise','Exportar']: nav(t)
        if entry == 'index.html':
            nav('Análise'); pg.wait_for_timeout(4000); pg.screenshot(path=str(root/'tests/tela.png'))
        c.close(); print('OK', entry)
    b.close()
assert not errors, errors
print('TODOS OS TESTES PASSARAM')
