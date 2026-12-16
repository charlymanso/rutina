const { chromium } = require('playwright');
// Prueba de interfaz (Playwright). La lanza `npm run test:e2e` (test/e2e/run.cjs), que sirve la app y fija BASE.
const BASE = process.env.BASE, SHOTS = process.env.SHOTS || require('os').tmpdir();
const ok = (c, t) => { console.log(c ? 'OK  ' : 'FALLO', t); if (!c) process.exitCode = 1; };
async function nuevo(b, movil) {
  const ctx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1180, height: 1000 } });
  await ctx.route(BASE + '/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const NUBE={url:'',anonKey:'',google:false};" }));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.addInitScript(() => { window.rutina = { platform: 'win32', load: async () => { try { return JSON.parse(localStorage.getItem('stub')); } catch { return null; } }, save: async (x) => { if (localStorage.getItem('congelar')) return; localStorage.setItem('stub', JSON.stringify(x)); }, version: async () => '0' }; });
  await p.goto(BASE + '/index.html'); await p.waitForSelector('.sheet'); await p.fill('input[placeholder="Tu nombre"]', 'Ana'); await p.click('text=Empezar con un plan de ejemplo'); await p.waitForSelector('h1.title');
  await p.waitForTimeout(600);
  await p.evaluate(() => { const f = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; const d = JSON.parse(localStorage.getItem('stub')); const hoy = f(new Date()); d.dias[hoy] = { ...(d.dias[hoy] || { hechos: {} }), entreno: 's2' }; localStorage.setItem('congelar', '1'); localStorage.setItem('stub', JSON.stringify(d)); });
  await p.reload(); await p.waitForSelector('#slot-gym'); await p.evaluate(() => localStorage.removeItem('congelar')); return p;
}
const swipe = async (p, sel, dx) => {   // gesto táctil real por CDP
  await p.locator(sel).evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(100); const box = await p.locator(sel).boundingBox(), c = await p.context().newCDPSession(p), x = box.x + box.width - 20, y = box.y + box.height / 2;
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 8, y }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(350);
};
const pulsarBorrar = async (p, sel) => { const bx = await p.locator(sel).boundingBox(); await p.locator(sel).click({ position: { x: bx.width - 40, y: bx.height / 2 } }); };
(async () => {
  const b = await chromium.launch(), p = await nuevo(b, false); await p.waitForTimeout(500);
  // un día anterior con otros ejercicios del mismo grupo que hoy
  const ses = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('stub')); const hoy = Object.keys(d.dias).pop(); const id = d.dias[hoy].entreno; const s = d.entreno.sesiones.find((x) => x.id === id);
    d.dias['2026-11-02'] = { entreno: id, ejExtra: [{ n: 'Cosa rara', s: '3×9', c: true }], gym: { 'cosa-rara': { kg: 33, hecho: true }, [s.ej[1].n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')]: { kg: 44, hecho: true } }, ejOrden: [] };
    localStorage.setItem('stub', JSON.stringify(d)); localStorage.setItem('congelar', '1'); return { t: s.t, segundo: s.ej[1].n, n: s.ej.length }; });
  await p.reload(); await p.waitForSelector('#slot-gym'); await p.evaluate(() => localStorage.removeItem('congelar'));
  // historial
  await p.click('nav >> text=Entreno'); await p.waitForSelector('#historial'); ok((await p.textContent('#historial')).includes('1 entreno guardado'), 'Entreno: hay un Historial con lo guardado');
  await p.click('#historial'); await p.waitForSelector('#historial-lista'); await p.locator('#historial-lista .row').first().click(); await p.waitForSelector('#historial-dia');
  const dia = await p.textContent('#historial-dia'); ok(dia.includes('Cosa rara') && dia.includes('33 kg') && dia.includes('44 kg'), 'Al tocar un día se ve qué hiciste y con cuánto peso');
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.click('nav >> text=Hoy'); await p.waitForSelector('#slot-gym');
  // la última vez y repetirla
  await p.click('#slot-gym'); await p.waitForSelector('#ej-elegir'); await p.click('#ej-elegir'); await p.waitForSelector('#ultima-vez');
  ok((await p.textContent('#ultima-lista')).includes('Cosa rara 33 kg'), 'Elegir ejercicios: enseña lo que hiciste la última vez (' + ses.t + ')');
  await p.click('#ultima-repetir'); await p.waitForTimeout(300); await p.locator('.sheet').last().locator('header .btn.plain').click(); await p.waitForTimeout(300);
  const fichas = await p.locator('.ficha').evaluateAll((l) => l.map((x) => x.id)); ok(fichas.length === 2 && fichas[0] === 'ficha-cosa-rara', 'Repetir deja hoy los mismos ejercicios y en el mismo orden: ' + fichas.join(', '));
  ok(p.errs.length === 0, 'Sin errores JS ' + p.errs.join('|')); await b.close();
})();
