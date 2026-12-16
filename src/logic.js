// Lógica pura del plan (sin DOM): fechas, kcal/proteína, lista de la compra.
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const SECC = [['carne', 'Carne y charcutería'], ['pescado', 'Pescadería'], ['verdura', 'Fruta y verdura'], ['lacteos', 'Huevos, lácteos y refrigerados'], ['despensa', 'Despensa'], ['pan', 'Panadería'], ['congelados', 'Congelados'], ['otros', 'Otros']];

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const mediodia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const idxDia = (d) => (d.getDay() + 6) % 7;
export const lunesDe = (d) => addDays(mediodia(d), -idxDia(d));
export const hoy = () => mediodia(new Date());
export const minutos = (h) => { const [a, b] = String(h).split(':'); return (+a) * 60 + (+b || 0); };
export const fechaLarga = (d) => `${DIAS[idxDia(d)]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
export const fechaCorta = (d) => `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
export const miles = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const slug = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
export const kgTxt = (n) => String(n).replace('.', ',');

// ---- ciclo de menú ----
export function semanaIdx(data, lunes) {
  const n = data.menu.semanas.length || 1;
  const ancla = lunesDe(parseISO(data.menu.ancla));
  const w = Math.round((lunes - ancla) / (7 * 864e5));
  return ((w % n) + n) % n;
}
export const semanaDe = (data, lunes) => data.menu.semanas[semanaIdx(data, lunes)] || [];
export const diaMenu = (data, d) => semanaDe(data, lunesDe(d))[idxDia(d)] || null;

// ---- entreno ----
// Una sesión tiene uno o varios días fijos (dias) o ninguno (se usa cuando quieras). Un día concreto puede cambiarse
// sin tocar el plan: data.dias[fecha].entreno = id de otra sesión, o 'descanso'.
export const sesionPorId = (data, id) => data.entreno.sesiones.find((x) => x.id === id) || null;
export const sesionesGym = (data, i) => data.entreno.sesiones.filter((x) => (x.dias || []).includes(i));   // un día puede tener varias sesiones: se hacen juntas
export const sesionGym = (data, i) => sesionesGym(data, i)[0] || null; // la principal del plan fijo de un día de la semana
export function sesionDelDia(data, d) {
  const o = data.dias[iso(d)] && data.dias[iso(d)].entreno;
  if (o === 'descanso') return null;
  if (o) { const x = sesionPorId(data, o); if (x) return x; }
  return sesionGym(data, idxDia(d));
}
export const hayCambioDeEntreno = (data, d) => !!(data.dias[iso(d)] && data.dias[iso(d)].entreno);
export const esDiaGym = (data, d) => !!sesionDelDia(data, d);
export const diasEntrenoSemana = (data) => new Set(data.entreno.sesiones.flatMap((x) => x.dias || [])).size;
export const idSesionNueva = (data) => `s${Math.max(0, ...data.entreno.sesiones.map((x) => parseInt(String(x.id).replace(/\D/g, ''), 10) || 0)) + 1}`;
export function diasTexto(dias, corto = false) {
  const d = [...dias].sort((a, b) => a - b), n = d.map((i) => (corto ? DIAS[i].slice(0, 3) : DIAS[i]));
  if (!n.length) return 'Sin día fijo'; if (n.length === 1) return n[0];
  return corto ? n.join(', ') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1].toLowerCase()}`.replace(/, ([A-ZÁÉÍÓÚ])/g, (m, c) => `, ${c.toLowerCase()}`);
}

// ---- ingredientes y nutrición ----
export const ing = (data, id) => data.ingredientes[id] || { n: id, u: 'g', k: 0, p: 0, s: 'despensa' };
const porUnidad = (g, q) => (g.u === 'ud' ? q : q / 100);
export const kcalDe = (data, id, q) => ing(data, id).k * porUnidad(ing(data, id), q);
export const protDe = (data, id, q) => ing(data, id).p * porUnidad(ing(data, id), q);
export const carbDe = (data, id, q) => (ing(data, id).c || 0) * porUnidad(ing(data, id), q);
export const grasaDe = (data, id, q) => (ing(data, id).f || 0) * porUnidad(ing(data, id), q);
export const tieneMacros = (g) => g.c != null && g.f != null;
// Suma calorías y macros de una lista [[id, cantidad], ...]. `completo` = false si algún ingrediente no tiene hidratos/grasa.
export function sumaItems(data, items, m) {   // m: comida a la que pertenece el plato; si se indica, solo cuenta TU parte cuando la compartes
  const r = { k: 0, p: 0, c: 0, f: 0, completo: true };
  for (const [id, q0] of items || []) {
    const q = m ? miCantidad(data, id, q0, m) : q0;
    r.k += kcalDe(data, id, q); r.p += protDe(data, id, q); r.c += carbDe(data, id, q); r.f += grasaDe(data, id, q);
    if (!tieneMacros(ing(data, id))) r.completo = false;
  }
  return r;
}
// Extras: lo que has comido fuera del plan ese día (ya con sus valores totales calculados).
export const extrasDe = (data, f) => (data.dias[f] && data.dias[f].extras) || [];
export const sumaExtras = (extras) => extras.reduce((a, e) => ({ k: a.k + e.k, p: a.p + e.p, c: a.c + (e.c || 0), f: a.f + (e.f || 0) }), { k: 0, p: 0, c: 0, f: 0 });
// Reparto de la energía entre proteína, hidratos y grasa, en %
export function repartoMacros(t) {
  const p = t.p * 4, c = t.c * 4, f = t.f * 9, tot = p + c + f;
  return tot > 0 ? { p: Math.round((p / tot) * 100), c: Math.round((c / tot) * 100), f: Math.round((f / tot) * 100) } : null;
}
export const fijoOn = (data, clave) => { const f = data.menu.fijos[clave]; return f && f.on ? f : null; };
// Desayuno, media mañana y merienda: hay un plato predeterminado (menu.fijos) y cada día puede tener el suyo (semana[i].desayuno…).
export function fijoDia(data, d, clave) {
  const f = fijoOn(data, clave); if (!f) return null;
  const dm = diaMenu(data, d), propio = dm && dm[clave];
  return propio ? { texto: propio.t, items: propio.items || [], hora: f.hora, propio: true } : { texto: f.texto, items: f.items || [], hora: f.hora, propio: false };
}
export const FIJAS = ['desayuno', 'media', 'merienda'];
export const comidasDelDia = (data) => ['desayuno', 'media', 'merienda'].filter((c) => fijoOn(data, c)).concat(['comida', 'cena']);

// Lo que de verdad toca (o se ha elegido) para una comida de un día concreto: el cambio de ese día si lo hay, si no el plan.
export const cambioDe = (data, f, k) => (data.dias[f] && data.dias[f].cambios && data.dias[f].cambios[k]) || null;
export function platoDelDia(data, d, k, { cambios = true } = {}) {
  if (FIJAS.includes(k) && !fijoOn(data, k)) return null;
  const c = cambios ? cambioDe(data, iso(d), k) : null; if (c) return { ...c, items: c.items || [], cambiado: true };
  if (FIJAS.includes(k)) { const fj = fijoDia(data, d, k); return { t: fj.texto, items: fj.items, hora: fj.hora }; }
  const dm = diaMenu(data, d); return dm && dm[k] ? dm[k] : null;
}
// soloHechos: suma únicamente lo que ya has marcado como hecho (más tus extras). cambios:false ignora los cambios de ese día (vista del menú).
export function totalDia(data, d, { extras = true, soloHechos = false, cambios = true } = {}) {
  const dm = diaMenu(data, d); if (!dm) return null;
  const hechos = soloHechos ? hechosDe(data, iso(d)) : null;
  let k = 0, p = 0, c = 0, f = 0, libre = false, completo = true;
  const suma = (s) => { k += s.k; p += s.p; c += s.c; f += s.f; if (!s.completo) completo = false; };
  for (const m of ['desayuno', 'media', 'comida', 'merienda', 'cena']) {
    if (hechos && !hechos[m]) continue;
    const pl = platoDelDia(data, d, m, { cambios }); if (!pl) continue;
    if (pl.libre) { libre = true; k += data.perfil.libre.kcal; p += data.perfil.libre.prot; completo = false; continue; }
    suma(sumaItems(data, pl.items, m));
  }
  const ex = extras ? sumaExtras(extrasDe(data, iso(d))) : { k: 0, p: 0, c: 0, f: 0 };
  return { k: k + ex.k, p: p + ex.p, c: c + ex.c, f: f + ex.f, libre, completo, extras: ex.k };
}
export const objetivo = (data, d) => (esDiaGym(data, d) ? data.perfil.objetivos.gym : data.perfil.objetivos.sin);

// ---- textos ----
export function linea(data, [id, q]) {
  const g = ing(data, id);
  if (g.u === 'ud') return `${q} ${q > 1 ? (g.pl || g.n) : g.n}`;
  return `${g.n} ${q} ${g.u}`;
}
export function gramos(q, u) {
  if (q >= 1000) return `${(q / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} ${u === 'ml' ? 'L' : 'kg'}`;
  return `${Math.round(q)} ${u}`;
}
export function cantidadCompra(data, id, q) {
  const g = ing(data, id);
  if (g.u === 'ud') return `${q} ${q === 1 ? g.n : (g.pl || g.n)}`;
  return gramos(q, g.u);
}

// ---- lista de la compra ----
// sel: 0 esta semana, 1 la siguiente, 2 las dos. Devuelve { id: cantidad }
// ---- con quién comes ----
// Los platos llevan las cantidades de TODOS los que comen ese plato (lo que se cocina y se compra, tal cual).
// Cada persona de perfil.hogar come una parte (f) de tu ración en las comidas que comparte; tus calorías y macros salen solo de tu parte.
export const COMIDAS_HOGAR = [['desayuno', 'Desayuno'], ['media', 'Media mañana'], ['comida', 'Comida'], ['merienda', 'Merienda'], ['cena', 'Cena']];
export const hogar = (data) => (Array.isArray(data.perfil.hogar) ? data.perfil.hogar : []);
export const comensales = (data, m) => hogar(data).filter((p) => (p.comidas || []).includes(m));
const aPiezas = (x) => (x >= 1.5 ? Math.round(x) : Math.max(0.5, Math.round(x * 2) / 2));   // por unidades nadie se come 1,4: se redondea
export function miCantidad(data, id, q, m) {
  const cs = comensales(data, m); if (!cs.length) return q;
  const x = q / (1 + cs.reduce((a, p) => a + p.f, 0)); return ing(data, id).u === 'ud' ? aPiezas(x) : x;
}
// Al revés: si has pensado la cantidad para ti, cuánto lleva el plato completo
export function cantidadTotal(data, id, qMia, m) {
  const cs = comensales(data, m); if (!cs.length) return qMia;
  const x = qMia * (1 + cs.reduce((a, p) => a + p.f, 0)); return ing(data, id).u === 'ud' ? aPiezas(x) : x;
}
// Cómo se reparte la cantidad total de un ingrediente entre los que comen ese plato
export function repartoHogar(data, id, q, m) {
  const cs = comensales(data, m), mia = miCantidad(data, id, q, m), out = [{ n: 'Tú', q: mia }]; if (!cs.length) return out;
  const ud = ing(data, id).u === 'ud', suma = 1 + cs.reduce((a, p) => a + p.f, 0);
  cs.forEach((p) => out.push({ n: p.n, q: ud ? (cs.length === 1 ? q - mia : aPiezas(q * p.f / suma)) : q * p.f / suma }));
  return out;
}
export function listaCompra(data, sel, desde = hoy()) {
  if (sel === 2) {
    const a = listaCompra(data, 0, desde), b = listaCompra(data, 1, desde);
    for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k];
    return a;
  }
  const lun = addDays(lunesDe(desde), sel * 7), tot = {};
  const suma = (id, q) => { tot[id] = (tot[id] || 0) + q; };   // los platos ya llevan las cantidades de todos
  semanaDe(data, lun).forEach((dm, i) => {
    for (const m of ['comida', 'cena']) { const pl = dm[m]; if (pl && !pl.libre) (pl.items || []).forEach(([id, q]) => suma(id, q)); }
    for (const c of FIJAS) { const f = fijoDia(data, addDays(lun, i), c); if (f) f.items.forEach(([id, q]) => suma(id, q)); }
  });
  return tot;
}
export const claveCompra = (sel, desde = hoy()) => (sel === 2 ? `dos-${iso(lunesDe(desde))}` : iso(addDays(lunesDe(desde), sel * 7)));
export function textoCompra(data, sel) {
  const tot = listaCompra(data, sel), ids = Object.keys(tot), out = [];
  for (const [sc, nombre] of SECC) {
    const its = ids.filter((i) => ing(data, i).s === sc).sort((a, b) => ing(data, a).n.localeCompare(ing(data, b).n, 'es')), xs = (data.extrasCompra || []).filter((x) => x.s === sc);
    if (!its.length && !xs.length) continue;
    out.push(nombre.toUpperCase());
    its.forEach((i) => out.push(`- ${ing(data, i).n}: ${cantidadCompra(data, i, tot[i])}`));
    xs.forEach((x) => out.push(`- ${x.n}${x.q ? ': ' + x.q : ''}`));
    out.push('');
  }
  return out.join('\n').trim();
}

// Lo que falta por comprar, una línea por cosa y sin títulos: al pegarlo en Recordatorios del iPhone (o en Notas, Keep…) cada línea es un elemento.
export function lineasCompra(data, sel) {
  const tot = listaCompra(data, sel), marc = ((data.compra || {})[claveCompra(sel)] || {}).marcados || {}, out = [];
  for (const [sc] of SECC) {
    Object.keys(tot).filter((i) => ing(data, i).s === sc && !marc[i]).sort((a, b) => ing(data, a).n.localeCompare(ing(data, b).n, 'es')).forEach((i) => out.push(`${ing(data, i).n} (${cantidadCompra(data, i, tot[i])})`));
    (data.extrasCompra || []).filter((x) => x.s === sc && !x.ok).forEach((x) => out.push(x.q ? `${x.n} (${x.q})` : x.n));
  }
  return out;
}

// ---- registros ----
export const hechosDe = (data, f) => (data.dias[f] && data.dias[f].hechos) || {};
// Otras sesiones sumadas al entreno de hoy ("bloques", p. ej. Brazo o Cardio además de Pecho). Solo valen ese día; el plan no cambia.
export function bloquesDelDia(data, d) {
  const ses = sesionDelDia(data, d); if (!ses) return [];
  const r = data.dias[iso(d)] || {}, quitadas = Array.isArray(r.bloquesQuitar) ? r.bloquesQuitar : [];
  const plan = r.entreno ? [] : sesionesGym(data, idxDia(d)).filter((x) => !quitadas.includes(x.id));   // las demás sesiones programadas ese día (si hoy no elegiste otra)
  const suma = (Array.isArray(r.bloques) ? r.bloques : []).map((id) => sesionPorId(data, id));                // y las que sumaste solo para hoy
  const vistos = new Set([ses.id]);
  return [...plan, ...suma].filter((x) => x && !vistos.has(x.id) && vistos.add(x.id));
}
export const tituloEntreno = (data, d) => { const ses = sesionDelDia(data, d); return ses ? [ses, ...bloquesDelDia(data, d)].map((x) => x.t).join(' + ') : ''; };
// Ejercicios de un día: los de la sesión, los de los bloques sumados, menos los que quitaste hoy, y los que añadiste solo para hoy. El plan no se toca.
export function ejerciciosDelDia(data, d) {
  const ses = sesionDelDia(data, d); if (!ses) return [];
  const r = data.dias[iso(d)] || {}, quitar = r.ejQuitar || [], extra = r.ejExtra || [], vistos = new Set(), out = [];
  for (const s of [ses, ...bloquesDelDia(data, d)]) for (const e of s.ej) {
    const k = slug(e.n); if (quitar.includes(k) || vistos.has(k)) continue;   // un ejercicio repetido en dos sesiones sale una sola vez
    vistos.add(k); out.push(s === ses ? e : { ...e, bloque: s.id, origen: s.t });
  }
  const todos = out.concat(extra.map((e) => ({ ...e, extra: true })));
  if (!Array.isArray(r.ejOrden) || !r.ejOrden.length) return todos;
  const pos = (e) => { const i = r.ejOrden.indexOf(slug(e.n)); return i < 0 ? Infinity : i; };   // el orden que pusiste hoy; lo nuevo va al final
  return todos.map((e, i) => [e, i]).sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1]).map(([e]) => e);
}
export const regGym = (data, f) => (data.dias[f] && data.dias[f].gym) || {};
export function ultimoPeso(data, k, antesDe) {
  let best = null;
  for (const f of Object.keys(data.dias)) {
    if (antesDe && f >= antesDe) continue;
    const g = data.dias[f].gym && data.dias[f].gym[k];
    if (g && g.kg != null && (!best || f > best.f)) best = { f, kg: g.kg };
  }
  return best;
}
export function racha(data, d = hoy()) {
  const total = comidasDelDia(data).length, hechas = (x) => comidasDelDia(data).filter((c) => hechosDe(data, iso(x))[c]).length;
  let n = 0, r = d;
  if (hechas(r) < total) r = addDays(r, -1);
  while (hechas(r) === total && n < 400) { n++; r = addDays(r, -1); }
  return n;
}

// ---- versiones ----
// true si `remota` (p. ej. "v0.1.4") es más nueva que `actual` (p. ej. "0.1.3")
export function esVersionNueva(actual, remota) {
  const n = (v) => String(v).replace(/^v/, '').split('-')[0].split('.').map((x) => parseInt(x, 10) || 0);
  const a = n(actual), b = n(remota);
  for (let i = 0; i < 3; i++) { if ((b[i] || 0) !== (a[i] || 0)) return (b[i] || 0) > (a[i] || 0); }
  return false;
}

// ---- ejercicios: todo lo que has hecho de cada uno, agrupado por tipo de sesión ----
export const GRUPOS_EJ = [['push', 'Push'], ['pull', 'Pull'], ['pierna', 'Pierna'], ['fisio', 'Fisio'], ['otros', 'Otros']];
export function grupoSesion(titulo) {
  const t = String(titulo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/fisio|rehab|pubalgia/.test(t)) return 'fisio';
  if (/pull|tiron|espalda|dorsal/.test(t)) return 'pull';
  if (/push|empuje|pecho/.test(t)) return 'push';
  if (/pierna|leg|gluteo|cuadri/.test(t)) return 'pierna';
  return 'otros';
}
// Para un ejercicio que no está en ninguna sesión: se coloca por lo que es (y, si no se sabe, por la sesión que tocaba los días que lo hiciste)
export function grupoEjercicio(nombre) {
  const t = String(nombre || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/aductor|aduccion|psoas|movilidad|plancha|dead ?bug|bird ?dog|pallof|copenhague|cosaca|estiramiento|hollow|rotacion interna|isometric|\biso\b|pared|fisio|rehab/.test(t)) return 'fisio';
  if (/sentadilla|prensa|zancada|peso muerto|hip ?thrust|femoral|gemelo|cuadriceps|gluteo|abductor|pierna|\bleg\b|step ?up/.test(t)) return 'pierna';
  if (/jalon|\bremo\b|biceps|martillo|face ?pull|dominada|rotacion externa|pajaro|encogimiento|\bpull|dorsal|espalda|\bcurl\b/.test(t)) return 'pull';
  if (/press|banca|apertura|\bfly\b|triceps|elevacion|fondos|flexion|militar|push|pecho|hombro/.test(t)) return 'push';
  return null;
}
const bonito = (k) => { const t = k.replace(/-/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
export function catalogoEjercicios(data) {
  const mapa = new Map();
  const toma = (k, n, base) => { if (!mapa.has(k)) mapa.set(k, { k, n, s: '', c: false, sesiones: [], grupo: null, extra: false, hist: [] }); const x = mapa.get(k); Object.assign(x, base); return x; };
  for (const ses of data.entreno.sesiones) for (const e of ses.ej) {
    const k = slug(e.n); if (!k) continue; const x = toma(k, e.n, {}); if (!x.s) { x.s = e.s; } x.c = x.c || !!e.c;
    x.sesiones.push(ses.t); if (!x.grupo) x.grupo = grupoSesion(ses.t);
  }
  const diasExtra = new Map();
  for (const f of Object.keys(data.dias).sort()) {
    const r = data.dias[f];
    for (const e of (r.ejExtra || [])) { const k = slug(e.n); if (!k) continue; if (!mapa.has(k)) toma(k, e.n, { extra: true }); const x = mapa.get(k); if (x.extra) { x.s = e.s; x.c = x.c || !!e.c; (diasExtra.get(k) || diasExtra.set(k, []).get(k)).push(f); } }
    for (const [k, g] of Object.entries(r.gym || {})) {
      const x = mapa.get(k) || toma(k, bonito(k), { extra: true });
      if (g && (g.kg != null || g.hecho)) x.hist.push({ f, kg: g.kg == null ? null : g.kg, s: g.s || null, hecho: !!g.hecho, ...(Array.isArray(g.kgs) ? { kgs: g.kgs } : {}) });
    }
  }
  const out = [...mapa.values()];
  for (const x of out) {
    x.hist.sort((a, b) => (a.f < b.f ? 1 : -1));   // más reciente primero
    const conPeso = x.hist.find((h) => h.kg != null); x.ultimo = conPeso || null; if (conPeso && !x.c) x.c = true;
    x.mejor = x.hist.reduce((m, h) => (h.kg != null && (m == null || h.kg > m) ? h.kg : m), null); x.nota = notaEjercicio(data, x.k);
    const fijado = (data.entreno.grupos || {})[x.k];
    if (fijado && GRUPOS_EJ.some(([g]) => g === fijado)) x.grupo = fijado;   // el que elegiste a mano manda
    else if (!x.grupo) {
      // Añadido solo algún día: va al grupo de la sesión de esos días (si ese día mezclaste varias, decide lo que es el ejercicio)
      const cuenta = {}, dias = diasExtra.get(x.k) || x.hist.map((r) => r.f);
      for (const f of dias) { try { const d = parseISO(f), ses = sesionDelDia(data, d); if (ses) for (const z of new Set([ses, ...bloquesDelDia(data, d)].map((y) => grupoSesion(y.t)))) if (z !== 'otros') cuenta[z] = (cuenta[z] || 0) + 1; } catch { /* día sin sesión */ } }
      const orden = Object.entries(cuenta).sort((a, b) => b[1] - a[1]), nombre = grupoEjercicio(x.n);
      x.grupo = !orden.length ? (nombre || 'otros') : orden.length > 1 && orden[0][1] === orden[1][1] ? (orden.some(([g]) => g === nombre) ? nombre : orden[0][0]) : orden[0][0];
    }
  }
  return out.sort((a, b) => a.n.localeCompare(b.n, 'es'));
}
// Cambia el nombre de un ejercicio en todas partes sin perder sus pesos: sesiones, ejercicios de un día, ejercicios quitados e historial. Si ya existía otro con ese nombre, se unen.
export function renombrarEjercicio(data, k, nuevo) {
  const n = String(nuevo || '').trim(), k2 = slug(n); if (!n || !k2) return null;
  for (const s of data.entreno.sesiones) for (const e of s.ej) if (slug(e.n) === k) e.n = n;
  for (const r of Object.values(data.dias)) {
    for (const e of (r.ejExtra || [])) if (slug(e.n) === k) e.n = n;
    if (Array.isArray(r.ejQuitar)) r.ejQuitar = r.ejQuitar.map((x) => (x === k ? k2 : x));
    if (r.gym && k2 !== k && r.gym[k]) { r.gym[k2] = r.gym[k2] ? { ...r.gym[k], ...Object.fromEntries(Object.entries(r.gym[k2]).filter(([, v]) => v != null)) } : r.gym[k]; delete r.gym[k]; }
  }
  for (const gs of [data.entreno.grupos, data.entreno.notas]) if (gs && k2 !== k && gs[k]) { if (!gs[k2]) gs[k2] = gs[k]; delete gs[k]; }
  return k2;
}
// Fija a mano el grupo de un ejercicio (null: vuelve al automático)
export function fijarGrupoEjercicio(data, k, g) { const gs = (data.entreno.grupos = data.entreno.grupos || {}); if (g) gs[k] = g; else delete gs[k]; }
// Cambia las series/repeticiones de un ejercicio en todas las sesiones que lo llevan
export function seriesEjercicio(data, k, s) { for (const ses of data.entreno.sesiones) for (const e of ses.ej) if (slug(e.n) === k) e.s = s; }

// Nota y vídeo de un ejercicio (lo que te dijo el fisio, un truco de técnica…): valen en todas las sesiones
export const notaEjercicio = (data, k) => (data.entreno.notas || {})[k] || null;
export function ponerNotaEjercicio(data, k, t, v) {
  const ns = (data.entreno.notas = data.entreno.notas || {}), txt = String(t || '').trim(), url = String(v || '').trim();
  if (!txt && !url) delete ns[k]; else ns[k] = { ...(txt ? { t: txt } : {}), ...(url ? { v: url } : {}) };
}
export const esEnlace = (u) => /^https?:\/\/[^\s]+$/i.test(String(u || '').trim());
// Mejor peso anotado de un ejercicio antes de una fecha (para avisar de una marca nueva)
export function mejorPeso(data, k, antesDe) {
  let m = null;
  for (const f of Object.keys(data.dias)) { if (antesDe && f >= antesDe) continue; const g = data.dias[f].gym && data.dias[f].gym[k]; if (g && g.kg != null && (m == null || g.kg > m)) m = g.kg; }
  return m;
}

// ---- sincronización por partes ----
// Si cambias cosas en dos dispositivos, se juntan: cada parte (menú, entreno, cada día…) se queda con la versión del lado que la cambió.
// Solo hay conflicto de verdad si la MISMA parte cambió en los dos lados.
export const PARTES = [['perfil', 'Perfil y objetivos'], ['ingredientes', 'Ingredientes'], ['menu', 'Menú'], ['platosPropios', 'Platos'], ['extrasCompra', 'Lista de la compra'], ['entreno', 'Entrenos'], ['compra', 'Compra marcada'], ['pesos', 'Peso corporal']];
const canon = (x) => (Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}' : JSON.stringify(x === undefined ? null : x));
export function huella(x) { if (x === undefined) return '-'; const t = canon(x); let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + t.length.toString(36); }
export function huellas(d) { return { s: Object.fromEntries(PARTES.map(([k]) => [k, huella(d[k])])), d: Object.fromEntries(Object.entries(d.dias || {}).map(([f, r]) => [f, huella(r)])) }; }
// base: huellas de la última versión sincronizada. preferir: 'local' | 'nube' para las partes en conflicto (sin él, se queda lo local y se avisa).
export function fusionar(local, remoto, base, preferir) {
  if (!base || !base.s || !base.d) return null;
  const out = { ...remoto, ...local }, conflictos = [];
  const elige = (l, r, hb, nombre) => { const hl = huella(l), hr = huella(r); if (hl === hr || hr === hb) return l; if (hl === hb) return r; conflictos.push(nombre); return preferir === 'nube' ? r : l; };
  for (const [k, nombre] of PARTES) { const v = elige(local[k], remoto[k], base.s[k], nombre); if (v === undefined) delete out[k]; else out[k] = v; }
  out.dias = {};
  for (const f of new Set([...Object.keys(local.dias || {}), ...Object.keys(remoto.dias || {})])) { const v = elige((local.dias || {})[f], (remoto.dias || {})[f], f in base.d ? base.d[f] : '-', 'Día ' + f); if (v !== undefined) out.dias[f] = v; }
  return { datos: out, conflictos };
}

// ---- unir dos ingredientes que son lo mismo ----
// Todo lo que usaba `de` pasa a usar `a` (menú, comidas fijas, platos, cambios de un día y marcas de la compra); si un plato llevaba los dos, se suman. `de` se borra.
export function unirIngredientes(data, de, a) {
  const x = data.ingredientes[de], y = data.ingredientes[a]; if (!x || !y || de === a || x.u !== y.u) return false;
  const pasa = (items) => { if (!Array.isArray(items) || !items.some((it) => it[0] === de)) return; let suma = 0; for (const it of items) if (it[0] === de || it[0] === a) suma += it[1];
    const i = items.findIndex((it) => it[0] === de || it[0] === a); items.splice(0, items.length, ...items.filter((it, j) => j === i || (it[0] !== de && it[0] !== a))); items.find((it) => it[0] === de || it[0] === a).splice(0, 2, a, suma); };
  for (const w of data.menu.semanas) for (const d of w) for (const m of Object.keys(d)) if (d[m]) pasa(d[m].items);
  for (const f of Object.values(data.menu.fijos || {})) pasa(f.items);
  for (const p of data.platosPropios || []) pasa(p.items);
  for (const r of Object.values(data.dias)) for (const c of Object.values(r.cambios || {})) if (c) pasa(c.items);
  for (const c of Object.values(data.compra || {})) if (c && c.marcados && de in c.marcados) { if (c.marcados[de]) c.marcados[a] = true; delete c.marcados[de]; }
  if (!y.code && x.code) y.code = x.code; if ((x.uso || 0) > (y.uso || 0)) y.uso = x.uso;
  delete data.ingredientes[de]; return true;
}

// ---- ¿este producto ya lo tienes con otro nombre? ----
// Ingredientes tuyos que se parecen a un alimento nuevo: se miden igual y comparten alguna palabra con peso (sin marcas entre paréntesis ni palabras de relleno).
const RELLENO = new Set(['para', 'con', 'sin', 'los', 'las', 'del', 'natural', 'light', 'bajo', 'baja', 'grasa', 'azucar', 'azucares', 'fresco', 'fresca', 'frescos', 'entero', 'entera', 'tipo', 'estilo', 'sabor', 'pack', 'extra', 'clasico', 'clasica', 'original']);
const palabras = (n) => new Set(String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\([^)]*\)/g, ' ').split(/[^a-z]+/).filter((w) => w.length >= 4 && !RELLENO.has(w)).map((w) => w.replace(/ces$/, 'z').replace(/s$/, '').replace(/e$/, '')));   // plurales: arroces → arroz, tomates → tomat
export function ingredientesParecidos(data, a, max = 3) {
  const pa = palabras(a.n); if (!pa.size) return [];
  return Object.entries(data.ingredientes).filter(([, g]) => g.u === a.u).map(([id, g]) => { const pg = palabras(g.n); let comunes = 0; for (const w of pg) if (pa.has(w)) comunes++; return { id, g, comunes, peso: pg.size ? comunes / pg.size : 0 }; })
    .filter((x) => x.comunes > 0).sort((x, y) => y.peso - x.peso || y.comunes - x.comunes || (y.g.uso || 0) - (x.g.uso || 0)).slice(0, max);
}

// ---- historial de entrenos ----
// Cada día con algún ejercicio hecho o con kilos anotados, del más reciente al más antiguo. El título sale de la sesión que elegiste ese día
// o, si no la elegiste, de los grupos de lo que hiciste (el plan semanal puede haber cambiado desde entonces).
export function historialEntrenos(data, antesDe) {
  const cat = new Map(catalogoEjercicios(data).map((x) => [x.k, x])), out = [];
  for (const f of Object.keys(data.dias).sort().reverse()) {
    if (antesDe && f >= antesDe) continue;
    const r = data.dias[f], g = r.gym || {}, orden = Array.isArray(r.ejOrden) ? r.ejOrden : [];
    const ejs = Object.entries(g).filter(([, v]) => v && (v.hecho || v.kg != null)).map(([k, v]) => { const x = cat.get(k); return { k, n: x ? x.n : k, grupo: x ? x.grupo : 'otros', kg: v.kg == null ? null : v.kg, kgs: Array.isArray(v.kgs) ? v.kgs : null, s: v.s || (x && x.s) || '', hecho: !!v.hecho }; });
    if (!ejs.some((e) => e.hecho)) continue;
    const pos = (k) => { const i = orden.indexOf(k); return i < 0 ? Infinity : i; }; ejs.sort((a, b) => pos(a.k) - pos(b.k));
    const elegidas = [r.entreno, ...(Array.isArray(r.bloques) ? r.bloques : [])].map((id) => id && sesionPorId(data, id)).filter(Boolean);
    const grupos = GRUPOS_EJ.map(([gr]) => gr).filter((gr) => ejs.some((e) => e.hecho && e.grupo === gr));
    const titulo = elegidas.length ? elegidas.map((x) => x.t).join(' + ') : grupos.filter((gr) => gr !== 'otros' || grupos.length === 1).map((gr) => GRUPOS_EJ.find(([y]) => y === gr)[1]).join(' + ');
    out.push({ f, titulo, grupos, ejs });
  }
  return out;
}
// La última vez (antes de un día) que hiciste ejercicios de un grupo: qué hiciste de ese grupo y con cuánto peso
export function ultimaVezGrupo(data, grupo, antesDe) {
  const dia = historialEntrenos(data, antesDe).find((x) => x.ejs.some((e) => e.hecho && e.grupo === grupo)); if (!dia) return null;
  return { f: dia.f, ejs: dia.ejs.filter((e) => e.hecho && e.grupo === grupo) };
}
