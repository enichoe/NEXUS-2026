"""Pruebas de interfaz. Requiere Python, Playwright y Chromium.
No escribe en Supabase. Las pruebas de backend real están en la guía.
"""
import contextlib, functools, http.server, pathlib, threading, os, io
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=ROOT))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    context=browser.new_context(viewport={'width':390,'height':844},service_workers='block')
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://**/*',lambda r:r.abort())
    page.goto(url+'#promocion');page.locator('.student-card').first.wait_for()
    assert page.locator('.student-card').count()==22
    page.locator('#student-search').fill('SALDANA');assert page.locator('.student-card').count()==1
    assert 'SALDAÑA' in page.locator('.student-card').inner_text()
    page.locator('#student-search').fill('no existe');assert page.locator('.student-card').count()==0
    page.locator('#student-search').fill('');page.locator('.student-card').first.click()
    page.locator('.student-banner').wait_for()
    assert 'ABIGAIL' in page.locator('.student-banner h1').inner_text()
    assert page.locator('#student-wish button').is_disabled()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.goto(url+'#alumno/no-existe');page.get_by_text('Alumno no encontrado').wait_for()
    page.goto(url+'#inicio');page.locator('.hero').wait_for()
    assert page.get_by_role('link',name='Explorar promoción').is_visible()
    page.set_viewport_size({'width':1440,'height':900})
    page.goto(url+'#promocion');page.locator('.student-card').first.wait_for()
    assert page.locator('.student-card').count()==22
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('OK: directorio, 22 tarjetas, búsqueda, ruta directa, error 404, móvil y escritorio')
    assert not errors,errors
    context.close()
    context=browser.new_context(viewport={'width':390,'height':844},service_workers='block')
    page=context.new_page()
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://**/*',lambda r:r.abort())
    page.route('**/assets/js/api.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body=(ROOT/'tests/mock-api.js').read_text()))
    page.goto(url+'#alumno/alfaro-mesahuanza-abigail')
    page.get_by_text('Mensaje aprobado de prueba').wait_for()
    page.locator('.student-picture').click()
    page.locator('.student-bigphoto img').wait_for()
    page.locator('#light-close').click()
    assert not page.locator('#student-lightbox').is_visible()
    wish=page.locator('#student-wish')
    wish.locator('[name=author]').fill('  ')
    wish.locator('[name=message]').fill('   ')
    wish.locator('[name=consent]').check()
    wish.locator('button[type=submit]').click()
    page.get_by_text('Completa tu nombre, mensaje y autorización.').wait_for()
    wish.locator('[name=author]').fill('Invitado')
    wish.locator('[name=message]').fill('Felicidades por la promoción')
    wish.locator('button[type=submit]').click()
    page.get_by_text('¡Gracias! Tu dedicatoria está pendiente de aprobación.').wait_for()
    assert page.evaluate('window.__submittedMessage.p_student')=='alfaro-mesahuanza-abigail'
    page.locator('#reload-messages').click()
    page.get_by_text('Mensaje aprobado de prueba').wait_for()
    assert page.get_by_text('Felicidades por la promoción',exact=True).count()==0
    page.locator('#jump-photos').click()
    upload=page.locator('#student-upload-form');upload.locator('[name=author]').fill('Invitado')
    # Imagen generada localmente, sin datos personales.
    buf=io.BytesIO();Image.new('RGB',(100,120),'navy').save(buf,'JPEG')
    page.locator('#student-pick-input').set_input_files({'name':'test.jpg','mimeType':'image/jpeg','buffer':buf.getvalue()})
    page.locator('#student-previews img').wait_for()
    upload.locator('[name=consent]').check()
    upload.locator('button[type=submit]').click()
    page.get_by_text('1 foto(s) enviada(s) al comité para revisión.').wait_for()
    assert page.evaluate('window.__submittedPhoto.student')=='alfaro-mesahuanza-abigail'
    assert page.evaluate('window.__submittedPhoto.size')>0
    page.goto(url+'#galeria');page.get_by_text('Código del evento',exact=True).wait_for()
    assert not errors,errors
    print('OK: galería pública simulada, lightbox, validación, dedicatoria, vista previa, compresión/envío, moderación pendiente y álbum privado')
    browser.close()
server.shutdown()
