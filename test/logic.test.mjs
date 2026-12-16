import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
import { makeTemplate, emptyData, normalize } from '../src/template.js';

const d = makeTemplate();
const lun = L.parseISO('2026-10-26'); // lunes
d.menu.ancla = '2026-10-26';

// fechas
assert.equal(L.idxDia(lun), 0);
assert.equal(L.iso(L.lunesDe(L.parseISO('2026-10-31'))), '2026-10-26');
assert.equal(L.iso(L.lunesDe(L.parseISO('2026-11-01'))), '2026-10-26'); // domingo
assert.equal(L.slug('Elevación de gemelos'), 'elevacion-de-gemelos');

// ciclo de 1 y 2 semanas
assert.equal(L.semanaIdx(d, lun), 0);
d.menu.semanas.push(d.menu.semanas[0].map((x) => ({ ...x })));
assert.equal(L.semanaIdx(d, L.addDays(lun, 7)), 1);
assert.equal(L.semanaIdx(d, L.addDays(lun, 14)), 0);
assert.equal(L.semanaIdx(d, L.addDays(lun, -7)), 1);
d.menu.semanas.pop();

// días de gimnasio y objetivos
assert.equal(L.esDiaGym(d, lun), true);
assert.equal(L.esDiaGym(d, L.addDays(lun, 1)), false);

// ---- entrenos: varios días, cambio de un día concreto y datos antiguos ----
const sPush = d.entreno.sesiones[0];
assert.deepEqual(sPush.dias, [0]); sPush.dias = [0, 3];
assert.equal(L.sesionGym(d, 3).t, sPush.t, 'la misma sesión en dos días');
assert.equal(L.diasEntrenoSemana(d), 4, 'cuenta días distintos (lun, mié, jue, vie)');
const jueves = L.addDays(lun, 3);
assert.equal(L.objetivo(d, jueves).kcal, d.perfil.objetivos.gym.kcal, 'el jueves ya es día de entreno');
d.dias[L.iso(jueves)] = { entreno: 'descanso' };
assert.equal(L.esDiaGym(d, jueves), false); assert.equal(L.objetivo(d, jueves).kcal, d.perfil.objetivos.sin.kcal, 'cambiar a descanso baja el objetivo');
assert.equal(L.hayCambioDeEntreno(d, jueves), true);
const martes = L.addDays(lun, 1); d.dias[L.iso(martes)] = { entreno: 's2' };
assert.equal(L.sesionDelDia(d, martes).t, d.entreno.sesiones[1].t, 'un día de descanso puede llevar otra sesión'); assert.equal(L.objetivo(d, martes).kcal, d.perfil.objetivos.gym.kcal);
d.dias[L.iso(martes)] = { entreno: 'no-existe' }; assert.equal(L.sesionDelDia(d, martes), null, 'un cambio que apunta a una sesión borrada vuelve al plan (descanso)');
delete d.dias[L.iso(jueves)]; delete d.dias[L.iso(martes)]; sPush.dias = [0];
assert.equal(L.diasTexto([0, 2, 4]), 'Lunes, miércoles y viernes'); assert.equal(L.diasTexto([4]), 'Viernes'); assert.equal(L.diasTexto([]), 'Sin día fijo'); assert.equal(L.diasTexto([4, 0], true), 'Lun, Vie');
const viejaSesiones = normalize({ entreno: { sesiones: [{ dia: 2, t: 'A', ej: [] }, { dia: 0, t: 'B', ej: [] }, { t: 'C' }] } }).entreno.sesiones;
assert.deepEqual(viejaSesiones.map((x) => x.dias), [[2], [0], []], 'normalize convierte dia → dias'); assert.equal(new Set(viejaSesiones.map((x) => x.id)).size, 3, 'ids únicos'); assert.ok(viejaSesiones.every((x) => !('dia' in x)));
assert.equal(L.idSesionNueva(d), 's4');
assert.equal(L.objetivo(d, lun).kcal, 1700);

// nutrición: lunes = avena50+yogur150+plátano + manzana+almendras + pollo150/arroz80/brócoli150/aceite10 + huevo3/espinacas100/aceite5
const g = (id) => d.ingredientes[id];
const esperado = g('avena').k * .5 + g('yogur').k * 1.5 + g('platano').k + g('manzana').k + g('almendras').k * .2 + g('pollo').k * 1.5 + g('arroz').k * .8 + g('brocoli').k * 1.5 + g('aceite').k * .1 + g('huevo').k * 3 + g('espinacas').k + g('aceite').k * .05;
const t = L.totalDia(d, lun);
assert.ok(Math.abs(t.k - esperado) < 1, `kcal ${t.k} vs ${esperado}`);
assert.ok(t.p > 80 && t.p < 160, `proteína ${t.p}`);
assert.equal(t.completo, true, 'la plantilla trae hidratos y grasa de todos los ingredientes');
assert.ok(Math.abs(t.k - (t.p * 4 + t.c * 4 + t.f * 9)) < t.k * 0.12, 'las calorías cuadran con los macros (±12 %)');
const rp = L.repartoMacros(t); assert.ok(rp && rp.p + rp.c + rp.f >= 99 && rp.p + rp.c + rp.f <= 101, 'el reparto suma ~100 %');
// día con comida libre suma el valor de comida libre y se marca incompleto
const sab = L.totalDia(d, L.addDays(lun, 5));
assert.equal(sab.libre, true); assert.equal(sab.completo, false);
console.log('kcal lunes', Math.round(t.k), 'prot', Math.round(t.p), 'hidr', Math.round(t.c), 'grasa', Math.round(t.f), '| sábado', Math.round(sab.k), Math.round(sab.p));

// extras del día (diario tipo "comida fuera del plan")
const f0 = L.iso(lun); d.dias[f0] = { extras: [{ n: 'Barrita', q: 1, u: 'ud', k: 200, p: 10, c: 20, f: 8, tipo: 'snack' }] };
assert.equal(Math.round(L.totalDia(d, lun).k - t.k), 200); assert.equal(L.totalDia(d, lun, { extras: false }).k, t.k, 'el menú semanal no cuenta extras');
delete d.dias[f0];

// ingredientes sin macros (versión antigua) → incompleto; normalize los recupera si están en la base
const viejo = { ...d, ingredientes: { ...d.ingredientes, raro: { n: 'Cosa rara', u: 'g', k: 100, p: 5, s: 'despensa' } } };
viejo.menu = { ...d.menu, semanas: [[{ comida: { t: 'x', items: [['raro', 100]] }, cena: null }, ...d.menu.semanas[0].slice(1)]] };
assert.equal(L.totalDia(viejo, lun).completo, false);
const migrado = normalize({ ingredientes: { pollo: { n: 'Pechuga de pollo', u: 'g', k: 120, p: 23, s: 'carne' } } });
assert.equal(migrado.ingredientes.pollo.f, 2.6, 'normalize rellena grasa/hidratos desde la base');

// buscador local
import { BASE, buscarLocal } from '../src/alimentos.js';
assert.ok(BASE.length > 100);
assert.equal(buscarLocal('POLLO')[0].n, 'Pechuga de pollo'); assert.equal(buscarLocal('platano')[0].n, 'Plátano'); assert.deepEqual(buscarLocal('zzzz'), []);
assert.ok(buscarLocal('yogur gri').every((a) => a.n.toLowerCase().includes('griego')), 'varias palabras = todas deben aparecer');
for (const a of BASE.filter((x) => !/Cerveza|Vino/.test(x.n) && x.u !== 'ud')) assert.ok(Math.abs(a.k - (a.p * 4 + a.c * 4 + a.f * 9)) <= a.k * 0.2 + 15, `${a.n}: kcal no cuadra con macros`);

// desayuno por día: predeterminado + el propio de cada día
const lunD = lun; assert.equal(L.fijoDia(d, lunD, 'desayuno').propio, false); assert.equal(L.fijoDia(d, lunD, 'desayuno').texto, d.menu.fijos.desayuno.texto);
d.menu.semanas[0][2].desayuno = { t: 'Tostadas con aguacate', items: [['pan', 80], ['platano', 1]] };   // miércoles distinto
const mie = L.addDays(lun, 2), fMie = L.fijoDia(d, mie, 'desayuno'); assert.equal(fMie.propio, true); assert.equal(fMie.texto, 'Tostadas con aguacate'); assert.equal(fMie.hora, d.menu.fijos.desayuno.hora, 'la hora sigue siendo la general');
assert.notEqual(Math.round(L.totalDia(d, mie).k), Math.round(L.totalDia(d, L.addDays(lun, 1)).k), 'el desayuno propio cambia las calorías de ese día');
d.menu.fijos.merienda.on = false; assert.equal(L.fijoDia(d, mie, 'merienda'), null, 'una comida desactivada no aparece');
d.perfil.hogar = []; const cPropio = L.listaCompra(d, 0, lun); assert.equal(cPropio.avena, 300, 'avena: 6 días × 50 g (el miércoles lleva tostadas)'); assert.equal(cPropio.pan, 80 + 40 * 3, 'el pan del desayuno propio (80 g) se suma al de las 3 cenas con pan');
delete d.menu.semanas[0][2].desayuno; d.menu.fijos.merienda.on = false; d.menu.fijos.media.on = true;

// lista de la compra
d.perfil.hogar = [];
const c1 = L.listaCompra(d, 0, lun);
// huevos: 3 (lun) + 2 (jue) + 3 (dom) + 0 = 8 ; aceite incluido
assert.equal(c1.huevo, 8);
d.perfil.hogar = [{ id: 'h1', n: 'Pareja', f: 1, comidas: ['desayuno', 'media', 'comida', 'merienda', 'cena'] }];   // alguien que come igual que tú en todo: los platos ya llevan las cantidades de todos, la compra no cambia
assert.equal(L.listaCompra(d, 0, lun).huevo, 8);
assert.equal(L.listaCompra(d, 2, lun).huevo, 8 * 2); // dos semanas del mismo ciclo
// comida libre no aporta ingredientes; fijos cuentan los 7 días (7 × 50 g de avena)
d.perfil.hogar = [];
assert.equal(L.listaCompra(d, 0, lun).avena, 350);
d.menu.fijos.media.on = false;
assert.equal(L.listaCompra(d, 0, lun).manzana, undefined);
assert.equal(L.claveCompra(2, lun), 'dos-2026-10-26');

// formatos
assert.equal(L.cantidadCompra(d, 'huevo', 1), '1 Huevo');
assert.equal(L.cantidadCompra(d, 'huevo', 8), '8 huevos');
assert.equal(L.cantidadCompra(d, 'arroz', 1280), '1,28 kg');
assert.ok(L.textoCompra(d, 0).includes('CARNE Y CHARCUTERÍA'));

// registros y racha
const hoyF = L.hoy();
const cs = L.comidasDelDia(d);
d.dias[L.iso(hoyF)] = { hechos: Object.fromEntries(cs.map((c) => [c, true])) };
d.dias[L.iso(L.addDays(hoyF, -1))] = { hechos: Object.fromEntries(cs.map((c) => [c, true])) };
assert.equal(L.racha(d), 2);
d.dias['2026-10-20'] = { gym: { 'press-banca': { kg: 60 } } };
d.dias['2026-10-27'] = { gym: { 'press-banca': { kg: 62.5 } } };
assert.equal(L.ultimoPeso(d, 'press-banca', '2026-10-28').kg, 62.5);
assert.equal(L.ultimoPeso(d, 'press-banca', '2026-10-27').kg, 60);

// normalize tolera datos incompletos o corruptos
const n = normalize({ perfil: { nombre: 'Ana' }, menu: { semanas: [[{ comida: { t: 'x', items: [] } }]] } });
assert.equal(n.perfil.nombre, 'Ana'); assert.equal(n.menu.semanas[0].length, 7); assert.equal(n.perfil.objetivos.gym.kcal, 2400);
assert.ok(normalize(null).menu.semanas.length === 1);
assert.deepEqual(L.listaCompra(emptyData(), 2), {});
assert.equal(L.esVersionNueva('0.1.3', 'v0.1.4'), true);
assert.equal(L.esVersionNueva('0.1.4', 'v0.1.4'), false);
assert.equal(L.esVersionNueva('0.2.0', 'v0.1.9'), false);
assert.equal(L.esVersionNueva('0.9.9', 'v1.0.0'), true);
assert.equal(L.esVersionNueva('0.1.10', 'v0.1.9'), false);

// ---- con quién comes ----
// Los platos llevan las cantidades de TODOS los que comen; tus calorías y macros salen solo de tu parte.
{
  const h = makeTemplate(); h.menu.ancla = '2026-10-26'; const l0 = L.parseISO('2026-10-26');
  h.ingredientes.faj = { n: 'Fajita', u: 'ud', k: 150, p: 5, s: 'pan', pl: 'Fajitas' }; h.ingredientes.poll = { n: 'Pollo', u: 'g', k: 120, p: 23, c: 0, f: 3, s: 'carne' };
  h.menu.semanas[0].forEach((dm) => { dm.comida = null; dm.cena = null; }); h.menu.fijos.desayuno.on = true; h.menu.fijos.desayuno.items = [['poll', 50]]; ['media', 'merienda'].forEach((k) => { h.menu.fijos[k].on = false; });
  h.menu.semanas[0][0].comida = { t: 'Fajitas', items: [['faj', 4], ['poll', 340]] }; h.menu.semanas[0][1].cena = { t: 'Pollo', items: [['poll', 170]] };
  h.perfil.hogar = [];
  const solo = L.listaCompra(h, 0, l0), kSolo = L.totalDia(h, l0, { extras: false }).k;
  assert.equal(solo.faj, 4); assert.equal(solo.poll, 340 + 170 + 7 * 50);
  h.perfil.hogar = [{ id: 'h1', n: 'Pareja', f: 0.7, comidas: ['comida', 'cena'] }];
  assert.deepEqual(L.listaCompra(h, 0, l0), solo, 'la compra y "para cocinar" son las cantidades del plato, tal cual: no se multiplica nada');
  assert.ok(Math.abs(L.miCantidad(h, 'poll', 340, 'comida') - 200) < 1e-9, 'tu parte en gramos: 340 g con el 70 % → 200 g para ti');
  assert.equal(L.miCantidad(h, 'faj', 4, 'comida'), 2, 'por unidades: 4 fajitas entre dos = 2 cada uno');
  assert.equal(L.miCantidad(h, 'poll', 50, 'desayuno'), 50, 'lo que no compartís se queda igual');
  assert.deepEqual(L.repartoHogar(h, 'poll', 340, 'comida').map((x) => [x.n, Math.round(x.q)]), [['Tú', 200], ['Pareja', 140]]);
  assert.deepEqual(L.repartoHogar(h, 'faj', 4, 'comida').map((x) => [x.n, x.q]), [['Tú', 2], ['Pareja', 2]], 'las piezas se reparten enteras');
  assert.equal(L.repartoHogar(h, 'poll', 50, 'desayuno').length, 1);
  assert.ok(Math.abs(L.cantidadTotal(h, 'poll', 200, 'comida') - 340) < 1e-9, 'al revés: lo que has pensado para ti → lo que lleva el plato');
  // las calorías son solo tuyas
  const d1 = L.totalDia(h, l0, { extras: false }), esperado = (2 * 150) + (200 * 1.2) + 50 * 1.2;
  assert.ok(Math.abs(d1.k - esperado) < 1, `tus calorías del lunes salen de tu parte (${d1.k} ≈ ${esperado})`);
  assert.ok(d1.k < kSolo, 'con quien comparte, tus calorías son menos que las del plato entero');
  assert.equal(L.sumaItems(h, h.menu.semanas[0][0].comida.items).k > L.sumaItems(h, h.menu.semanas[0][0].comida.items, 'comida').k, true);
  h.perfil.hogar.push({ id: 'h2', n: 'Otra', f: 0.5, comidas: ['cena'] }); assert.ok(Math.abs(L.miCantidad(h, 'poll', 220, 'cena') - 100) < 1e-9, 'varias personas: 220 g entre 2,2 raciones = 100 g'); assert.ok(Math.abs(L.miCantidad(h, 'poll', 340, 'comida') - 200) < 1e-9);
  h.perfil.hogar = []; assert.equal(L.totalDia(h, l0, { extras: false }).k, kSolo, 'sin nadie, todo igual que siempre');
  // datos viejos: "personas en casa" = 2 -> aparece una persona para ajustar
  const viejo = normalize({ perfil: { listo: true, personas: 2 }, menu: null }); assert.equal(viejo.perfil.hogar.length, 1); assert.equal(viejo.perfil.hogar[0].f, 1); assert.equal(viejo.perfil.hogar[0].comidas.length, 5); assert.ok(!('personas' in viejo.perfil));
  assert.deepEqual(normalize({ perfil: { personas: 1 } }).perfil.hogar, []);
  assert.deepEqual(normalize({ perfil: { hogar: [{ n: 'Ana', f: 9, comidas: ['comida', 'x'] }, null, 5] } }).perfil.hogar, [{ id: 'h1', n: 'Ana', f: 2, comidas: ['comida'] }], 'normalize limpia');
}
// ---- cambios de un día, nutrición consumida, ejercicios de hoy y extras de la compra ----
{
  const t = makeTemplate(); t.menu.ancla = '2026-10-26'; const mar = L.parseISO('2026-10-27'), fm = L.iso(mar), plan = L.platoDelDia(t, mar, 'comida');
  assert.ok(plan && plan.items.length, 'hay plato de comida en el plan');
  const previsto = L.totalDia(t, mar, { extras: false }), nada = L.totalDia(t, mar, { soloHechos: true });
  assert.equal(nada.k, 0, 'sin marcar nada no se ha consumido nada');
  t.dias[fm] = { hechos: { comida: true } };
  const comida = L.sumaItems(t, plan.items), solo = L.totalDia(t, mar, { soloHechos: true });
  assert.equal(Math.round(solo.k), Math.round(comida.k), 'solo cuenta la comida marcada');
  t.dias[fm].extras = [{ n: 'Nueces', q: 20, u: 'g', k: 130, p: 3, c: 3, f: 13 }];
  assert.equal(Math.round(L.totalDia(t, mar, { soloHechos: true }).k), Math.round(comida.k + 130), 'los extras cuentan como consumidos');
  t.dias[fm].cambios = { comida: { t: 'Otra cosa', items: plan.items.map(([id, q]) => [id, q / 2]) } };
  assert.equal(L.platoDelDia(t, mar, 'comida').cambiado, true);
  assert.equal(L.platoDelDia(t, mar, 'comida', { cambios: false }).t, plan.t, 'el plan no se toca');
  assert.ok(Math.abs(L.totalDia(t, mar, { soloHechos: true }).k - (comida.k / 2 + 130)) < 1, 'con el cambio cuenta lo que comiste de verdad');
  assert.equal(Math.round(L.totalDia(t, mar, { extras: false, cambios: false }).k), Math.round(previsto.k), 'el menú ignora los cambios del día');
  t.dias[fm].cambios = { comida: { t: 'Comida libre', libre: true, items: [] } };
  assert.equal(L.totalDia(t, mar, { soloHechos: true, extras: false }).k, t.perfil.libre.kcal, 'comida libre cuenta sus kcal');
  assert.equal(L.platoDelDia(t, mar, 'desayuno').t, t.menu.fijos.desayuno.texto);
  t.menu.fijos.desayuno.on = false; assert.equal(L.platoDelDia(t, mar, 'desayuno'), null, 'un desayuno apagado no existe');
  // ejercicios de hoy
  const ses = L.sesionDelDia(t, L.parseISO('2026-10-26')), lunes = L.parseISO('2026-10-26'), fl = L.iso(lunes), n0 = ses.ej.length;
  assert.equal(L.ejerciciosDelDia(t, lunes).length, n0);
  t.dias[fl] = { hechos: {}, ejExtra: [{ n: 'Fondos', s: '4×12', c: true }], ejQuitar: [L.slug(ses.ej[0].n)] };
  const ej = L.ejerciciosDelDia(t, lunes); assert.equal(ej.length, n0, 'uno quitado y uno añadido'); assert.equal(ej[ej.length - 1].extra, true); assert.ok(!ej.some((e) => L.slug(e.n) === L.slug(ses.ej[0].n)));
  assert.equal(ses.ej.length, n0, 'la sesión del plan no se modifica');
  // sesiones sumadas (bloques)
  {
    const s1 = t.entreno.sesiones[0], s2 = t.entreno.sesiones[1], lunesD = L.parseISO('2026-10-26'), fL = L.iso(lunesD);
    const base = L.sesionDelDia(t, lunesD), otra = t.entreno.sesiones.find((x) => x.id !== base.id);
    t.dias[fL] = { hechos: {}, bloques: [otra.id, otra.id, 'no-existe', base.id] };
    assert.deepEqual(L.bloquesDelDia(t, lunesD).map((x) => x.id), [otra.id], 'sin repetidos, sin ids inexistentes y sin la propia sesión');
    assert.equal(L.tituloEntreno(t, lunesD), `${base.t} + ${otra.t}`);
    const todos = L.ejerciciosDelDia(t, lunesD), propios = new Set(base.ej.map((e) => L.slug(e.n))), deOtra = otra.ej.filter((e) => !propios.has(L.slug(e.n)));
    assert.equal(todos.length, base.ej.length + deOtra.length, 'suma los ejercicios de las dos sesiones');
    assert.ok(todos.filter((e) => e.bloque === otra.id).every((e) => e.origen === otra.t));
    t.dias[fL].ejQuitar = [L.slug(otra.ej[0].n)]; assert.ok(!L.ejerciciosDelDia(t, lunesD).some((e) => L.slug(e.n) === L.slug(otra.ej[0].n)), 'se puede quitar un ejercicio de un bloque');
    assert.equal(base.ej.length, L.sesionGym(t, 0).ej.length, 'las sesiones del plan no se modifican');
    t.dias[fL] = { hechos: {}, bloques: [otra.id], entreno: 'descanso' }; assert.deepEqual(L.bloquesDelDia(t, lunesD), [], 'sin sesión principal no hay bloques');
    // un ejercicio con el mismo nombre en dos sesiones sale una sola vez
    const copia = JSON.parse(JSON.stringify(otra)); copia.id = 'zz'; copia.ej = [{ ...base.ej[0] }, { n: 'Nuevo', s: '3×10', c: true }]; t.entreno.sesiones.push(copia);
    t.dias[fL] = { hechos: {}, bloques: ['zz'] }; const dd = L.ejerciciosDelDia(t, lunesD);
    assert.equal(dd.filter((e) => L.slug(e.n) === L.slug(base.ej[0].n)).length, 1, 'ejercicio repetido solo una vez'); assert.ok(dd.some((e) => e.n === 'Nuevo' && e.bloque === 'zz'));
    assert.deepEqual(normalize({ dias: { a: { bloques: ['x', 3, ''] }, b: { bloques: 'mal' } } }).dias, { a: { bloques: ['x'] }, b: {} }, 'normalize limpia los bloques');
  }
  // dos sesiones programadas el mismo día
  {
    const m = makeTemplate(); m.menu.ancla = '2026-10-26'; const [a, b, c] = m.entreno.sesiones, mar = L.parseISO('2026-10-27'), fM = L.iso(mar);
    assert.equal(L.sesionDelDia(m, mar), null, 'martes es descanso en la plantilla');
    a.dias = [...a.dias, 1]; b.dias = [...b.dias, 1];
    assert.deepEqual(L.sesionesGym(m, 1).map((x) => x.id), [a.id, b.id]); assert.equal(L.sesionDelDia(m, mar).id, a.id, 'la principal es la primera');
    assert.deepEqual(L.bloquesDelDia(m, mar).map((x) => x.id), [b.id], 'la otra se suma sola');
    assert.equal(L.tituloEntreno(m, mar), `${a.t} + ${b.t}`);
    assert.equal(L.ejerciciosDelDia(m, mar).length, new Set([...a.ej, ...b.ej].map((e) => L.slug(e.n))).size, 'ejercicios de las dos, sin repetir');
    m.dias[fM] = { hechos: {}, bloquesQuitar: [b.id] }; assert.deepEqual(L.bloquesDelDia(m, mar), [], 'se puede quitar la sesión programada solo ese día');
    m.dias[fM] = { hechos: {}, bloquesQuitar: [b.id], bloques: [b.id] }; assert.deepEqual(L.bloquesDelDia(m, mar).map((x) => x.id), [b.id], 'y volver a sumarla');
    m.dias[fM] = { hechos: {}, entreno: c.id }; assert.deepEqual(L.bloquesDelDia(m, mar), [], 'si hoy eliges otra sesión, las programadas dejan de sumarse');
    m.dias[fM] = { hechos: {}, entreno: c.id, bloques: [a.id] }; assert.deepEqual(L.bloquesDelDia(m, mar).map((x) => x.id), [a.id], 'solo las que sumes a mano');
    assert.equal(L.diasEntrenoSemana(m), new Set(m.entreno.sesiones.flatMap((x) => x.dias)).size, 'los días de entreno cuentan días distintos');
    assert.deepEqual(normalize({ dias: { a: { bloquesQuitar: ['x', 1] }, b: { bloquesQuitar: 3 } } }).dias, { a: { bloquesQuitar: ['x'] }, b: {} });
  }
  // ejercicios: catálogo agrupado y renombrar sin perder pesos
  {
    const m = makeTemplate(); m.entreno.sesiones = [{ id: 'a', t: 'Push 1', dias: [0], ej: [{ n: 'Press banca', s: '4×8', c: true }] }, { id: 'b', t: 'Sesión Fisio 2', dias: [], ej: [{ n: 'Plancha frontal', s: '3×30 s', c: false }] }, { id: 'c', t: 'Pierna', dias: [2], ej: [{ n: 'Prensa', s: '4×10', c: true }] }, { id: 'd', t: 'Pull', dias: [4], ej: [{ n: 'Remo con barra o máquina', s: '3×10', c: true }] }];
    m.dias = { '2026-10-26': { gym: { 'press-banca': { kg: 60, hecho: true }, 'remo-con-barra-o-maquina': { kg: 50, hecho: true }, 'dominadas': { kg: 5, hecho: true } } }, '2026-11-02': { gym: { 'press-banca': { kg: 62.5, hecho: true }, 'remo-con-barra': { kg: 70, hecho: false } }, ejQuitar: ['remo-con-barra-o-maquina'], ejExtra: [{ n: 'Dominadas', s: '3×6', c: true }] } };
    const cat = L.catalogoEjercicios(m), g = (k) => cat.find((x) => x.k === k);
    assert.equal(g('press-banca').grupo, 'push'); assert.equal(g('plancha-frontal').grupo, 'fisio'); assert.equal(g('prensa').grupo, 'pierna'); assert.equal(g('remo-con-barra-o-maquina').grupo, 'pull');
    assert.equal(g('dominadas').grupo, 'push', 'añadido solo un día (un lunes de Push): queda en el grupo de esa sesión, no se pierde');
    assert.equal(L.grupoEjercicio('Elevaciones laterales en máquina'), 'push'); assert.equal(L.grupoEjercicio('Sentadilla en pared unilateral con pelota'), 'fisio'); assert.equal(L.grupoEjercicio('Remo en T en máquina'), 'pull'); assert.equal(L.grupoEjercicio('Curl femoral'), 'pierna'); assert.equal(L.grupoEjercicio('Caminar inclinado'), null); assert.equal(g('dominadas').n, 'Dominadas');
    assert.deepEqual(g('press-banca').ultimo, { f: '2026-11-02', kg: 62.5, s: null, hecho: true }); assert.equal(g('press-banca').hist.length, 2);
    assert.equal(L.renombrarEjercicio(m, 'remo-con-barra-o-maquina', 'Remo con barra'), 'remo-con-barra');
    assert.equal(m.entreno.sesiones[3].ej[0].n, 'Remo con barra'); assert.deepEqual(m.dias['2026-11-02'].ejQuitar, ['remo-con-barra']);
    assert.equal(m.dias['2026-10-26'].gym['remo-con-barra'].kg, 50, 'el peso antiguo pasa al nombre nuevo'); assert.ok(!('remo-con-barra-o-maquina' in m.dias['2026-10-26'].gym));
    assert.equal(m.dias['2026-11-02'].gym['remo-con-barra'].kg, 70, 'si ya existía ese nombre, se unen sin perder nada');
    L.seriesEjercicio(m, 'press-banca', '5×5'); assert.equal(m.entreno.sesiones[0].ej[0].s, '5×5');
    assert.equal(L.renombrarEjercicio(m, 'prensa', '  '), null);
    // lo que añades solo un día va al grupo de la sesión de ese día
    const lunes = '2026-11-09', mie = '2026-11-11';   // lunes: Push 1; miércoles: Pierna
    m.dias[lunes] = { ejExtra: [{ n: 'Cruces raros', s: '3×12', c: true }] }; m.dias[mie] = { ejExtra: [{ n: 'Hack squat', s: '3×10', c: true }, { n: 'Cosa nueva', s: '3×10', c: true }], gym: { 'hack-squat': { kg: 80, hecho: true } } };
    m.dias['2026-11-05'] = { entreno: 'b', bloques: ['c'], ejExtra: [{ n: 'Hack squat', s: '3×8', c: true }] };   // un día de fisio al que sumaste pierna
    let c2 = L.catalogoEjercicios(m), g2 = (k) => c2.find((x) => x.k === k);
    assert.equal(g2('cruces-raros').grupo, 'push', 'añadido en un día de push: queda en Push'); assert.equal(g2('cosa-nueva').grupo, 'pierna');
    assert.equal(g2('hack-squat').grupo, 'pierna', 'si un día mezclaste fisio y pierna, cuenta dónde lo haces más'); assert.equal(g2('hack-squat').s, '3×10', 'se queda con las series más recientes');
    L.fijarGrupoEjercicio(m, 'cosa-nueva', 'pull'); assert.equal(L.catalogoEjercicios(m).find((x) => x.k === 'cosa-nueva').grupo, 'pull', 'el grupo elegido a mano manda');
    L.renombrarEjercicio(m, 'cosa-nueva', 'Cosa vieja'); assert.equal(m.entreno.grupos['cosa-vieja'], 'pull'); L.fijarGrupoEjercicio(m, 'cosa-vieja', null); assert.ok(!('cosa-vieja' in m.entreno.grupos));
    assert.ok(!('grupos' in normalize({ entreno: { grupos: [1] } }).entreno)); assert.deepEqual(normalize({ entreno: { grupos: { a: 'pull' } } }).entreno.grupos, { a: 'pull' });
  }
  // sincronización por partes
  {
    const base0 = normalize(makeTemplate()); base0.dias = { '2026-11-01': { hechos: { comida: true } } };
    const hs = L.huellas(base0), copia = () => JSON.parse(JSON.stringify(base0));
    const movil = copia(); movil.dias['2026-11-02'] = { hechos: { cena: true } }; movil.entreno.hora = '07:00';
    const pc = copia(); pc.menu.horas.comida = '14:00'; pc.dias['2026-11-01'].hechos.cena = true;
    const m = L.fusionar(movil, pc, hs); assert.deepEqual(m.conflictos, [], 'cambios en partes distintas se juntan sin preguntar');
    assert.equal(m.datos.entreno.hora, '07:00'); assert.equal(m.datos.menu.horas.comida, '14:00'); assert.ok(m.datos.dias['2026-11-02'].hechos.cena && m.datos.dias['2026-11-01'].hechos.cena);
    pc.entreno.hora = '20:00'; const c1 = L.fusionar(movil, pc, hs); assert.deepEqual(c1.conflictos, ['Entrenos'], 'la misma parte cambiada en los dos lados es conflicto');
    assert.equal(L.fusionar(movil, pc, hs, 'nube').datos.entreno.hora, '20:00'); assert.equal(L.fusionar(movil, pc, hs, 'local').datos.entreno.hora, '07:00');
    assert.equal(L.fusionar(movil, pc, hs, 'nube').datos.dias['2026-11-02'].hechos.cena, true, 'lo que no choca se conserva aunque elijas la nube');
    const borra = copia(); delete borra.dias['2026-11-01']; assert.ok(!('2026-11-01' in L.fusionar(borra, copia(), hs).datos.dias), 'un día borrado en un lado se borra');
    assert.equal(L.fusionar(movil, pc, null), null); assert.equal(L.huella({ a: 1, b: [1, 2] }), L.huella({ b: [1, 2], a: 1 }), 'la huella no depende del orden de las claves');
  }
  // unir ingredientes repetidos
  {
    const m = normalize(makeTemplate()); m.ingredientes.a1 = { n: 'Ñoquis', u: 'g', k: 150, p: 4, s: 'despensa' }; m.ingredientes.a2 = { n: 'Gnocchi', u: 'g', k: 167, p: 4.4, s: 'despensa', code: '123' }; m.ingredientes.u1 = { n: 'Cosa', u: 'ud', k: 1, p: 1, s: 'otros' };
    m.platosPropios = [{ t: 'P', items: [['a2', 400], ['arroz', 50]] }, { t: 'Q', items: [['a1', 100], ['a2', 50]] }]; m.menu.semanas[0][0].comida = { t: 'P', items: [['a2', 400]] };
    m.dias = { '2026-11-02': { cambios: { comida: { t: 'P', items: [['a2', 200]] } } } }; m.compra = { x: { marcados: { a2: true } } };
    assert.equal(L.unirIngredientes(m, 'a2', 'u1'), false, 'no se unen si se miden distinto'); assert.equal(L.unirIngredientes(m, 'a2', 'a1'), true);
    assert.ok(!('a2' in m.ingredientes) && m.ingredientes.a1.code === '123'); assert.deepEqual(m.platosPropios[0].items, [['a1', 400], ['arroz', 50]]); assert.deepEqual(m.platosPropios[1].items, [['a1', 150]], 'si un plato llevaba los dos, se suman');
    assert.deepEqual(m.menu.semanas[0][0].comida.items, [['a1', 400]]); assert.deepEqual(m.dias['2026-11-02'].cambios.comida.items, [['a1', 200]]); assert.deepEqual(m.compra.x.marcados, { a1: true });
  }
  // ¿ya lo tenías?: parecidos a un producto nuevo
  {
    const m = normalize(makeTemplate()); m.ingredientes = { a: { n: 'Carne picada', u: 'g', k: 180, p: 19, s: 'carne' }, b: { n: 'Pavo (embutido)', u: 'g', k: 105, p: 22, s: 'carne' }, c: { n: 'Leche semidesnatada', u: 'ml', k: 46, p: 3, s: 'lacteos' }, d: { n: 'Arroz', u: 'g', k: 350, p: 7, s: 'despensa' } };
    const ids = (n, u = 'g') => L.ingredientesParecidos(m, { n, u }).map((x) => x.id);
    assert.deepEqual(ids('Carne picada mixta (Lidl)'), ['a']); assert.deepEqual(ids('Pechuga de pavo en lonchas (ElPozo)'), ['b']); assert.deepEqual(ids('Arroces redondos (SOS)'), ['d'], 'plurales');
    assert.deepEqual(ids('Leche semidesnatada (Pascual)'), [], 'no se mezcla lo que se mide distinto'); assert.deepEqual(ids('Leche semidesnatada (Pascual)', 'ml'), ['c']); assert.deepEqual(ids('Chocolate negro'), []);
  }
  // orden de los ejercicios de un día
  {
    const m = normalize(makeTemplate()), d = L.parseISO('2026-12-07'), f = '2026-12-07';   // lunes
    m.entreno.sesiones = [{ id: 'a', t: 'Push', dias: [0], ej: [{ n: 'Press banca', s: '4×8', c: true }, { n: 'Fondos', s: '3×10', c: false }] }];
    m.dias[f] = { ejExtra: [{ n: 'Aperturas', s: '3×12', c: true }] };
    assert.deepEqual(L.ejerciciosDelDia(m, d).map((e) => e.n), ['Press banca', 'Fondos', 'Aperturas']);
    m.dias[f].ejOrden = ['aperturas', 'press-banca']; assert.deepEqual(L.ejerciciosDelDia(m, d).map((e) => e.n), ['Aperturas', 'Press banca', 'Fondos'], 'el orden de hoy manda; lo que no está va detrás');
    assert.deepEqual(m.entreno.sesiones[0].ej.map((e) => e.n), ['Press banca', 'Fondos'], 'el plan no cambia');
    assert.deepEqual(normalize({ dias: { [f]: { ejOrden: ['x', 3, ''] } } }).dias[f].ejOrden, ['x']);
  }
  // historial y "la última vez"
  {
    const m = normalize(makeTemplate());
    m.entreno.sesiones = [{ id: 'p', t: 'Push', dias: [], ej: [{ n: 'Press banca', s: '4×8', c: true }] }, { id: 'f1', t: 'Sesión Fisio 1', dias: [], ej: [{ n: 'Plancha frontal', s: '3×30 s', c: false }] }];
    m.dias = { '2026-12-01': { entreno: 'p', gym: { 'press-banca': { kg: 70, hecho: true }, 'aperturas': { kg: 10, hecho: true } }, ejExtra: [{ n: 'Aperturas', s: '3×12', c: true }], ejOrden: ['aperturas', 'press-banca'] },
      '2026-12-03': { entreno: 'f1', gym: { 'plancha-frontal': { hecho: true } } }, '2026-12-05': { gym: { 'press-banca': { kg: 75, hecho: false } } }, '2026-12-08': { gym: { 'press-banca': { kg: 80, hecho: true } } } };
    const hst = L.historialEntrenos(m);
    assert.deepEqual(hst.map((x) => x.f), ['2026-12-08', '2026-12-03', '2026-12-01'], 'solo días con algo hecho, del más reciente al más antiguo');
    assert.equal(hst[1].titulo, 'Sesión Fisio 1'); assert.equal(hst[0].titulo, 'Push', 'sin sesión elegida, el título sale de lo que hiciste');
    assert.deepEqual(hst[2].ejs.map((e) => e.k), ['aperturas', 'press-banca'], 'en el orden de aquel día');
    const u = L.ultimaVezGrupo(m, 'push', '2026-12-08'); assert.equal(u.f, '2026-12-01'); assert.deepEqual(u.ejs.map((e) => [e.n, e.kg]), [['Aperturas', 10], ['Press banca', 70]]);
    assert.equal(L.ultimaVezGrupo(m, 'pierna', '2026-12-09'), null); assert.equal(L.historialEntrenos(m, '2026-12-02').length, 1);
  }
  // extras de la compra
  const c = makeTemplate(); c.extrasCompra = [{ id: 'x1', n: 'Papel de cocina', q: '2 packs', s: 'otros', ok: false }, { id: 'x2', n: 'Pollo extra', q: '', s: 'carne', ok: false }];
  { const ls = L.lineasCompra(c, 2); assert.ok(ls.includes('Papel de cocina (2 packs)') && ls.includes('Pollo extra') && ls.every((x) => !x.startsWith('-') && x === x.trim()), 'para Recordatorios: una cosa por línea, sin títulos');
    const n = ls.length; c.extrasCompra[0].ok = true; assert.equal(L.lineasCompra(c, 2).length, n - 1, 'lo ya comprado no se exporta'); c.extrasCompra[0].ok = false; }
  const txt = L.textoCompra(c, 2); assert.ok(txt.includes('OTROS') && txt.includes('- Papel de cocina: 2 packs') && txt.includes('- Pollo extra'), 'copiar lista incluye extras');
  // normalize arregla formas raras
  const roto = normalize({ perfil: { listo: true }, dias: { '2026-10-27': { cambios: 5, ejExtra: 'x', ejQuitar: {}, extras: 3 }, '2026-10-28': null, '2026-10-29': { cambios: { comida: { t: 'A', items: 'mal' }, cena: null } } }, extrasCompra: [null, { n: ' ', s: 'x' }, { n: 'Sal', s: 'inventada' }], platosPropios: [{ t: 'Bowl', items: [['arroz', 80], null] }, { t: '', items: [] }, 'x'] });
  assert.deepEqual(roto.dias['2026-10-27'], {}, 'campos de día con forma rara se descartan');
  assert.deepEqual(roto.dias['2026-10-28'], { hechos: {} }); assert.deepEqual(roto.dias['2026-10-29'].cambios, { comida: { t: 'A', items: [] } });
  assert.equal(roto.extrasCompra.length, 1); assert.equal(roto.extrasCompra[0].s, 'otros');
  assert.deepEqual(roto.platosPropios, [{ t: 'Bowl', items: [['arroz', 80]] }]);
  assert.ok(!('agenda' in normalize({ agenda: { x: 1 }, clima: {} })) && !('clima' in normalize({ clima: {} })), 'tiempo y recordatorios antiguos se limpian');
}
console.log('OK: logic tests');
