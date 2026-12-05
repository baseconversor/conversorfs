"""Testes da 0.2 com arquivos SINTÉTICOS no formato do XML de roda do FS19. Não são arquivos reais."""
import zipfile, pathlib, tempfile, json
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
tmp = pathlib.Path(tempfile.mkdtemp())
def I3D(files, shapes=True, ext=True):
    f=''.join(f'<File fileId="{i+1}" filename="{n}" relativePath="false"/>' for i,n in enumerate(files))
    sh = '<Shapes externalShapesFile="{S}"/>' if ext else '<Shapes><IndexedTriangleSet shapeId="1" name="g"/></Shapes>'
    return f'''<?xml version="1.0" encoding="utf-8"?>
<i3D><Files>{f}</Files><Materials><Material name="m" materialId="1"><Texture fileId="1"/></Material></Materials>{sh}
<Scene><TransformGroup name="r" nodeId="1"><Shape name="e" nodeId="2" shapeId="1" materialIds="1"/><Shape name="d" nodeId="3" shapeId="1" materialIds="1"/></TransformGroup></Scene></i3D>'''
W = 'data/shared/wheels/marca/modelo/'
def tire(name): return I3D(['$data/shared/wheels/marca/common.ast', name+'_normal.dds']).replace('{S}', name+'.i3d.shapes')
WXML = '''<?xml version="1.0" encoding="utf-8"?>
<wheel>
    <default>
        <physics radius="0.80" width="0.60" mass="0.4"/>
        <tire filename="$data/shared/wheels/marca/modelo/R30.i3d" nodeLeft="0|0" nodeRight="0|1"/>
    </default>
    <configurations><configuration id="larga"><physics width="0.70"/></configuration></configurations>
</wheel>'''
bucket = {W+'600_70R30.xml':WXML.encode(), W+'R30.i3d':tire('R30').encode(), W+'R30.i3d.shapes':b'\x00\x01BIN', W+'R30_normal.dds':b'DDS', 'data/shared/wheels/marca/common.ast':b'AST',
  W+'900_60R42.xml':WXML.replace('0.80','1.30').encode(), W+'quebrada.xml':WXML.replace('R30.i3d','R99.i3d').encode(),
  W+'semno.xml':WXML.replace('nodeRight="0|1"','nodeRight="0|7"').encode()}
VEH = '''<?xml version="1.0" encoding="utf-8"?>
<vehicle type="tractor">
  <base><filename>t.i3d</filename></base>
  <wheels><wheelConfigurations><wheelConfiguration saveId="STD"><wheels>
    <wheel filename="$data/shared/wheels/antiga.xml" isLeft="true"><physics repr="wheelL" radius="0.8" width="0.5" mass="0.9"/></wheel>
    <wheel filename="$data/shared/wheels/antiga.xml" isLeft="false" configId="x"><physics repr="wheelR"/></wheel>
    <wheel filename="$data/shared/wheels/antiga.xml"><physics repr="wheelL"/><tire filename="$data/x.i3d"/></wheel>
    <wheel><physics repr="wheelL" radius="0.8" width="0.5"/></wheel>
  </wheels></wheelConfiguration></wheelConfigurations></wheels>
  <ai node="meshL"/>
  <i3dMappings><i3dMapping id="wheelL" node="0>0"/><i3dMapping id="meshL" node="0>0|0"/><i3dMapping id="wheelR" node="0>1"/></i3dMappings>
</vehicle>'''
MAIN = '''<i3D><Files><File fileId="1" filename="t.png"/></Files><Materials><Material name="m" materialId="1"><Texture fileId="1"/></Material></Materials>
<Shapes><IndexedTriangleSet shapeId="1" name="g"/></Shapes><Scene><TransformGroup name="root"><TransformGroup name="wl"><Shape name="mesh" shapeId="1" materialIds="1"/></TransformGroup><TransformGroup name="wr"/></TransformGroup></Scene></i3D>'''
mod = tmp/'mod.zip'
with zipfile.ZipFile(mod,'w') as z:
    for k,v in {'modDesc.xml':'<modDesc/>','v.xml':VEH,'t.i3d':MAIN,'t.png':'P'}.items(): z.writestr(k,v)
H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
def fake(rt):
    u,m = rt.request.url, rt.request.method
    if m=='OPTIONS': return rt.fulfill(status=204, headers=H)
    if '/auth/' in u: return rt.fulfill(json={'access_token':'t'}, headers=H)
    if '/object/list/' in u:
        pre=rt.request.post_data_json['prefix']+'/'; seen={}
        for k,v in bucket.items():
            if k.startswith(pre):
                r=k[len(pre):].split('/'); seen[r[0]] = {'name':r[0],'id':None} if len(r)>1 else {'name':r[0],'id':'1','metadata':{'size':len(v)}}
        return rt.fulfill(json=list(seen.values()), headers=H)
    from urllib.parse import unquote
    k=unquote(u.split('/authenticated/biblioteca-rodas/')[-1])
    if k=='data/shared/wheels/antiga.xml': return rt.fulfill(body=WXML, headers=H)
    return rt.fulfill(body=bucket[k], headers=H) if k in bucket else rt.fulfill(status=400, json={'message':'not found'}, headers=H)
errors=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for entry in ['index.html','dist/fs-mod-manager.html']:
        c=b.new_context(viewport={'width':390,'height':844}, accept_downloads=True); pg=c.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.route('https://piskplionlvgrthmpzai.supabase.co/**', fake)
        pg.goto((root/entry).as_uri()); nav=lambda t: pg.locator('#nav button', has_text=t).click()
        pg.locator('input[type=file][multiple]:not([webkitdirectory])').set_input_files(str(mod))
        pg.get_by_text('Abrir e analisar').click(); pg.get_by_text('Rodas identificadas (4)').wait_for()
        # geometria interna: inventário e bloqueio
        inv=pg.evaluate("()=>{const s=FS.ui.state.scan;return FS.vehicle.inventory(s,FS.vehicle.identify(s)[3])}")
        assert inv['no']['nome']=='wl' and len(inv['geometrias'])==1 and inv['referenciasDoXml']==['vehicle/ai#node=meshL'], inv
        assert any('não está implementada' in x for x in inv['bloqueios'])
        d=pg.locator('details', has_text='geometria no I3D principal'); d.locator('summary').click(); d.get_by_text('Inventariar geometria interna').click(); d.get_by_text('Baixar inventário (JSON)').wait_for()
        nav('Rodas'); pg.locator('input[type=email]').fill('a@b.c'); pg.locator('input[type=password]').fill('x'); pg.get_by_text('Entrar', exact=True).click()
        pg.get_by_text('Busca em toda a biblioteca').click()
        def choose(name):
            if pg.get_by_text('Escolher outra roda').count(): pg.get_by_text('Escolher outra roda').click()
            pg.get_by_text('resultado(s)').wait_for(); s=pg.locator('input[type=search]'); s.fill(name)
            pg.get_by_text('1 resultado(s)').wait_for(); pg.get_by_role('button', name='Selecionar').click(); pg.get_by_text('Rodas do veículo a trocar').wait_for()
        def verify(): pg.get_by_role('button', name='Verificar compatibilidade').click()
        def boxes(*i):
            all_=pg.locator('input[id^=x]')
            for n in range(all_.count()): all_.nth(n).set_checked(n in i)
        def blocked(msg):
            verify(); pg.get_by_text('Troca bloqueada').wait_for(); assert pg.get_by_text(msg).count(), msg
            assert pg.evaluate("()=>FS.ui.state.ws.changes.size")==0
        choose('quebrada'); boxes(0); blocked('R99.i3d')
        choose('semno'); boxes(1); blocked('nó "0|7"')
        choose('900_60'); boxes(0); blocked('raio muda de 0.8 para 1.3')
        choose('600_70'); boxes(2); blocked('o veículo sobrepõe tire')
        boxes(0,1)
        pg.locator('select', has=pg.locator('option[value=larga]')).select_option('larga')
        blocked('raio atual desconhecido')
        pg.locator('#size').check(); verify(); pg.get_by_text('Aplicar troca').wait_for()
        if entry=='index.html': pg.screenshot(path=str(root/'tests/tela_v02.png'), full_page=False)
        pg.get_by_text('Aplicar troca').click(); pg.get_by_text('Validar e baixar novo ZIP').wait_for()
        with pg.expect_download() as dl: pg.get_by_text('Validar e baixar novo ZIP').click()
        out=tmp/('o'+dl.value.suggested_filename); dl.value.save_as(out)
        with zipfile.ZipFile(out) as o:
            base='fsmm_wheels/600_70R30/shared/wheels/marca/'
            v=o.read('v.xml').decode()
            exp=VEH.replace('<wheel filename="$data/shared/wheels/antiga.xml" isLeft="true"><physics repr="wheelL" radius="0.8" width="0.5" mass="0.9"/>',
                f'<wheel filename="{base}modelo/600_70R30.xml" isLeft="true" configId="larga"><physics repr="wheelL" radius="0.8" width="0.7" mass="0.9"/>').replace(
                '<wheel filename="$data/shared/wheels/antiga.xml" isLeft="false" configId="x">', f'<wheel filename="{base}modelo/600_70R30.xml" isLeft="false" configId="larga">')
            assert v==exp, v
            assert f'filename="{base}modelo/R30.i3d"' in o.read(base+'modelo/600_70R30.xml').decode()
            i=o.read(base+'modelo/R30.i3d').decode(); assert 'filename="../common.ast" relativePath="true"' in i, i
            assert o.read(base+'modelo/R30.i3d.shapes')==bucket[W+'R30.i3d.shapes'] and o.read(base+'common.ast')==b'AST'
        r=pg.evaluate("async()=>(await FS.exporter.validate(FS.ui.state.ws)).introduced"); assert r==[], r
        assert pg.evaluate("()=>['600_70R30.xml','650_65R30_5.xml','23x8_5R12.xml','10_R16_5.xml','hub_n8_1.xml'].map(n=>FS.library.sizeFromName(n)?.label??null)")==['600/70 R30','650/65 R30.5','23x8.5 R12','10 R16.5',None]
        # navegação por pastas, detalhes e categoria pessoal
        nav('Rodas'); pg.get_by_text('Navegar por pastas').click(); pg.get_by_text('📁 marca').click(); pg.get_by_text('📁 modelo').click()
        card=pg.locator('.card', has_text='600/70 R30').first; card.get_by_text('Detalhes e organização').click(); card.get_by_text('Ver dados e dependências').click(); card.get_by_text('larga: raio 0.80').wait_for()
        card.locator('select').select_option('tratores'); pg.get_by_text('Busca em toda a biblioteca').click(); pg.get_by_text('resultado(s)').wait_for(); pg.locator('input[type=search]').fill(''); pg.get_by_role('button', name='Tratores').click(); pg.get_by_text('4 resultado(s)').wait_for()
        assert 'null' not in pg.locator('#view').inner_text().split(); c.close(); print('OK 0.2', entry)
    b.close()
assert not errors, errors
print('TESTES 0.2 PASSARAM')
