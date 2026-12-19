/* Cesta: lista de la compra familiar. Frontend sin dependencias.
   Dentro de Google: la sirve el script de la hoja de la familia (backend/Code.gs) y habla con él con google.script.run.
   Fuera de Google (GitHub Pages) funciona en modo prueba, guardando solo en este móvil. */
(function () {
'use strict';

const GAS = !!(window.google && google.script && google.script.run);
// En tu propia web (p. ej. Dondominio): index.html define window.CESTA_API = 'api.php'
// (y aunque falte esa línea: fuera de GitHub Pages y del ordenador de pruebas, se usa api.php de la misma carpeta)
const SRV = !GAS && (!!window.CESTA_API || (/^https:$/.test(location.protocol) && !/(^|\.)github\.io$/.test(location.hostname)));
if (SRV && !window.CESTA_API) window.CESTA_API = 'api.php';
const DEMO = !GAS && !SRV;

/* ---------- utilidades ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem('cesta.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('cesta.' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('cesta.' + k); } catch (e) {} }
};
const uid = p => p + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6);
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
function ink(hex) {
  const n = parseInt(String(hex || '#000').slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? '#1b1b1b' : '#ffffff';
}
const initial = n => (String(n || '?').trim()[0] || '?').toUpperCase();
const clone = o => JSON.parse(JSON.stringify(o));

const BRANDS = {
  mercadona: { n: 'Mercadona', c: '#1E8E57' },
  lidl: { n: 'Lidl', c: '#0050AA' },
  aldi: { n: 'Aldi', c: '#1B3E8C' },
  alimerka: { n: 'Alimerka', c: '#E5A800' },
  froiz: { n: 'Froiz', c: '#E31E24' },
  gadis: { n: 'Gadis', c: '#3B1214' },
  elcorte: { n: 'El Corte Inglés', c: '#00843D' }
};
const LOGOS = window.CESTA_LOGOS || null;
const logoUrl = l => (l && BRANDS[l]) ? (LOGOS ? LOGOS[l] : 'logos/' + l + '.png') : '';
/* Tiendas que no son supermercados: se distinguen con un emoji */
const SHOPS = {
  fruteria: { n: 'Frutería', e: '🍎', c: '#4E9A2A' },
  pescaderia: { n: 'Pescadería', e: '🐟', c: '#1F7FB8' },
  carniceria: { n: 'Carnicería', e: '🥩', c: '#B23A3A' },
  panaderia: { n: 'Panadería', e: '🥖', c: '#C48A1C' },
  farmacia: { n: 'Farmacia', e: '💊', c: '#2E9E6A' },
  drogueria: { n: 'Droguería', e: '🧴', c: '#7A5BD6' }
};
const EMOJIS = ['🛒', '🏪', '🍎', '🥦', '🐟', '🥩', '🥖', '🧀', '🥚', '🍷', '💊', '🧴', '🐶', '🌿'];
const isEmoji = l => !!l && !BRANDS[l] && /[^\x00-\x7F]/.test(l);
const V = window.CestaVoz;
const MENUS_NO = ['aceite', 'sal', 'agua', 'ajo', 'huevo', 'pimienta', 'curry', 'curri', 'comino', 'orégano', 'pimentón', 'canela', 'romero', 'tomillo', 'laurel', 'cúrcuma', 'nuez moscada', 'especias', 'hierbas provenzales', 'cayena', 'jengibre en polvo'];
/* ---------- aprender poco a poco (web propia): cada día se desbloquea una función ---------- */
const MANUAL = 'https://antuanet71.github.io/cesta/manual/';
const AUTOR = { nombre: 'Toño', web: 'https://acercate.pro/apps/', texto: 'acercate.pro' };
const LEVELS = [
  { k: 'base', t: 'Lo básico', d: 'Toca un producto del catálogo para apuntarlo (cada toque suma uno). En la Lista, toca lo que metes en el carro y sale tachado.', m: 'apuntar' },
  { k: 'pop', t: 'Para quién, en qué súper y cuántos', d: 'Mantén pulsado un producto (o tócalo dos veces) y elige persona, súper y cantidad. Cesta lo recuerda para la próxima vez.', m: 'ventanita' },
  { k: 'desmarcar', t: 'Quitar marcas', d: 'Dos toques sobre un producto marcado lo desmarca. «✕ desmarcar» limpia una categoría y «✕ Todo» todo el catálogo.', m: 'desmarcar' },
  { k: 'compra', t: 'En el súper, más rápido', d: 'En la Lista: «✓ Comprado» tacha todo un súper, «✓ Todo comprado» la lista entera y «🧹 Vaciar» quita lo tachado.', m: 'super' },
  { k: 'ordenar', t: 'Ordenar los súpers', d: 'En la Lista, ▲ ▼ ordenan los súpers según tu ruta. Mantén pulsado un producto y arrástralo a otro súper.', m: 'ordenar' },
  { k: 'dictar', t: 'Dictar la lista', d: 'Toca «🎤 Dictar» y di lo que falta: «leche, dos ajos en Mercadona, papel higiénico…». Para terminar di «listo» o toca el botón.', m: 'dictar' },
  { k: 'tiendas', t: 'Personas, súpers y tiendas', d: 'En Ajustes ya puedes añadir personas y súpers o tiendas (frutería, farmacia…), cambiarles el color o quitarlos.', m: 'ajustes' },
  { k: 'organizar', t: 'Organizar el catálogo', d: 'Ajustes › Organizar: cambia nombres, mueve productos de categoría, crea categorías y ordénalas a tu manera.', m: 'organizar' }
];
function learnLevel() {
  if (!SRV || LS.get('todo', false)) return LEVELS.length - 1;
  let d = LS.get('desde', 0);
  if (!d) { d = startOfToday(); LS.set('desde', d); }
  return Math.min(LEVELS.length - 1, Math.max(0, Math.round((startOfToday() - d) / 86400000)));
}
// Quien ya usaba la app antes de esta versión no tiene que esperar: lo tiene todo
if (SRV && !LS.get('desde', 0) && LS.get('token', '')) LS.set('todo', true);
const can = k => LEVELS.findIndex(x => x.k === k) <= learnLevel();
/* Dentro de Google el micrófono está bloqueado: se dicta en esta página y vuelve a la app con el texto */
const VOZ_URL = SRV ? 'voz.html' : 'https://antuanet71.github.io/cesta/voz.html';
const VOZ_V = 8; // sube al cambiar voz.html, para que el móvil no use la copia vieja
const cap = t => { t = String(t || '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : t; };
const PALETTE = ['#3B6FD8', '#D9467A', '#E08A1E', '#2E9E6A', '#7A5BD6', '#0E9AA7', '#C8372D', '#8A6B4E', '#6B7A75', '#D4A20B', '#1E8E57', '#0050AA'];

/* Lista con la que empieza cada familia nueva (la de casa de Toño, sin lo apuntado ni las personas) */
const SEED = {"categorias": [{"id": "c1", "nombre": "Fruta", "color": "#4E9A2A", "orden": 1}, {"id": "ci6lq07t1", "nombre": "Verdura", "color": "#D9467A", "orden": 2}, {"id": "c4", "nombre": "Despensa", "color": "#C48A1C", "orden": 3}, {"id": "c2", "nombre": "Carne y embutido", "color": "#C94848", "orden": 4}, {"id": "c6d1scf7g", "nombre": "Lácteos", "color": "#7A5BD6", "orden": 5}, {"id": "c3", "nombre": "Pescado y conservas", "color": "#6B7A75", "orden": 6}, {"id": "c5", "nombre": "Pan, dulce, desayuno", "color": "#6B7A75", "orden": 7}, {"id": "c6", "nombre": "Higiene y limpieza", "color": "#3D6FC2", "orden": 8}, {"id": "c7", "nombre": "Varios", "color": "#1A8C93", "orden": 9}, {"id": "cm11mte3l", "nombre": "Farmacia", "color": "#8A6B4E", "orden": 10}], "productos": [{"id": "p001", "nombre": "Peras", "categoriaId": "c1", "superId": "s1", "orden": 1, "activo": true}, {"id": "p002", "nombre": "Kiwis", "categoriaId": "c1", "superId": "sax9tfzxa", "orden": 2, "activo": true}, {"id": "p003", "nombre": "Manzanas", "categoriaId": "c1", "superId": "sax9tfzxa", "orden": 3, "activo": true}, {"id": "p004", "nombre": "Plátanos", "categoriaId": "c1", "superId": "sax9tfzxa", "orden": 4, "activo": true}, {"id": "p005", "nombre": "Mandarinas", "categoriaId": "c1", "superId": "sax9tfzxa", "orden": 5, "activo": true}, {"id": "p007", "nombre": "Patatas", "categoriaId": "ci6lq07t1", "superId": "s1", "orden": 6, "activo": true}, {"id": "p008", "nombre": "Pimiento", "categoriaId": "ci6lq07t1", "superId": "s1", "orden": 7, "activo": true}, {"id": "p009", "nombre": "Calabacín", "categoriaId": "ci6lq07t1", "superId": "sax9tfzxa", "orden": 8, "activo": true}, {"id": "p010", "nombre": "Puerro", "categoriaId": "ci6lq07t1", "superId": "sax9tfzxa", "orden": 9, "activo": true}, {"id": "p011", "nombre": "Cebolla", "categoriaId": "ci6lq07t1", "superId": "s1", "orden": 10, "activo": true}, {"id": "p012", "nombre": "Ajos", "categoriaId": "ci6lq07t1", "superId": "s1", "orden": 11, "activo": true}, {"id": "p013", "nombre": "Leche avena", "categoriaId": "c6d1scf7g", "superId": "s3ua88nvu", "orden": 12, "activo": true}, {"id": "p014", "nombre": "Yogur pro", "categoriaId": "c6d1scf7g", "superId": "s1", "orden": 13, "activo": true}, {"id": "p016", "nombre": "Queso fresco", "categoriaId": "c6d1scf7g", "superId": "s3ua88nvu", "orden": 14, "activo": true}, {"id": "p017", "nombre": "Queso feta", "categoriaId": "c6d1scf7g", "superId": "s3ua88nvu", "orden": 15, "activo": true}, {"id": "p018", "nombre": "Jamón serrano", "categoriaId": "c2", "superId": "s1", "orden": 16, "activo": true}, {"id": "p019", "nombre": "Jamón York", "categoriaId": "c2", "superId": "s3sr33yl8", "orden": 17, "activo": true}, {"id": "p020", "nombre": "Solomillo", "categoriaId": "c2", "superId": "s1", "orden": 18, "activo": true}, {"id": "p021", "nombre": "Alas pollo", "categoriaId": "c2", "superId": "s1", "orden": 19, "activo": true}, {"id": "p022", "nombre": "Filete ternera", "categoriaId": "c2", "superId": "s1", "orden": 20, "activo": true}, {"id": "p023", "nombre": "Filetes de pollo", "categoriaId": "c2", "superId": "s1", "orden": 21, "activo": true}, {"id": "p024", "nombre": "Lubina o dorada", "categoriaId": "c3", "superId": "s3ua88nvu", "orden": 22, "activo": true}, {"id": "p026", "nombre": "Tomate frito", "categoriaId": "c4", "superId": "s1", "orden": 23, "activo": true}, {"id": "p030", "nombre": "Pan tostado", "categoriaId": "c5", "superId": "s1", "orden": 24, "activo": true}, {"id": "p035", "nombre": "Arroz", "categoriaId": "c4", "superId": "s1", "orden": 25, "activo": true}, {"id": "p037", "nombre": "Desodorante", "categoriaId": "c6", "superId": "s1", "orden": 26, "activo": true}, {"id": "p039", "nombre": "Papel higiénico", "categoriaId": "c6", "superId": "srlhyvsbq", "orden": 27, "activo": true}, {"id": "p043", "nombre": "Oxiaction", "categoriaId": "c6", "superId": "s1", "orden": 28, "activo": true}, {"id": "p044", "nombre": "Det. lavadora", "categoriaId": "c6", "superId": "s1", "orden": 29, "activo": true}, {"id": "p045", "nombre": "Suavizante", "categoriaId": "c6", "superId": "s1", "orden": 30, "activo": true}, {"id": "p046", "nombre": "Vinagre módena", "categoriaId": "c4", "superId": "s1", "orden": 31, "activo": true}, {"id": "p047", "nombre": "KH7", "categoriaId": "c6", "superId": "s1", "orden": 32, "activo": true}, {"id": "p048", "nombre": "Rollo cocina", "categoriaId": "c6", "superId": "s1", "orden": 33, "activo": true}, {"id": "p049", "nombre": "Servilletas", "categoriaId": "c6", "superId": "s1", "orden": 34, "activo": true}, {"id": "pfzhowu87", "nombre": "Salmón", "categoriaId": "c3", "superId": "s1", "orden": 35, "activo": true}, {"id": "phdsdwf44", "nombre": "Queso polvo", "categoriaId": "c6d1scf7g", "superId": "s1", "orden": 36, "activo": true}, {"id": "phlsxab0h", "nombre": "Bacon", "categoriaId": "c2", "superId": "s1", "orden": 37, "activo": true}, {"id": "phzex162a", "nombre": "Brócoli", "categoriaId": "ci6lq07t1", "superId": "sax9tfzxa", "orden": 38, "activo": true}, {"id": "p18w0fal8", "nombre": "Gnoquis", "categoriaId": "c4", "superId": "s1", "orden": 39, "activo": true}, {"id": "p23u8hln4", "nombre": "Leche vaca", "categoriaId": "c6d1scf7g", "superId": "s3ua88nvu", "orden": 40, "activo": true}, {"id": "p2gv309a1", "nombre": "Mozzarela", "categoriaId": "c6d1scf7g", "superId": "s1", "orden": 41, "activo": true}, {"id": "p2rxgx8rg", "nombre": "Levadura prensada", "categoriaId": "c4", "superId": "s1", "orden": 42, "activo": true}, {"id": "p33405tfy", "nombre": "Mantequilla", "categoriaId": "c6d1scf7g", "superId": "s1", "orden": 43, "activo": true}, {"id": "p3da6aw01", "nombre": "Anchoas", "categoriaId": "c3", "superId": "s1", "orden": 44, "activo": true}, {"id": "p3tbusnj0", "nombre": "Galletas", "categoriaId": "c5", "superId": "s1", "orden": 45, "activo": true}, {"id": "p7rykxc1m", "nombre": "Lavavajillas", "categoriaId": "c6", "superId": "s1", "orden": 46, "activo": true}, {"id": "p81vtu00x", "nombre": "Bolsa congelado", "categoriaId": "c7", "superId": "s1", "orden": 47, "activo": true}, {"id": "pnf5lcl4f", "nombre": "Tomate batido", "categoriaId": "ci6lq07t1", "superId": "s1", "orden": 48, "activo": true}, {"id": "pza6xli4a", "nombre": "Bacalao desalao", "categoriaId": "c3", "superId": "s1", "orden": 49, "activo": true}, {"id": "psyfp9odj", "nombre": "Bonito", "categoriaId": "c4", "superId": "s1", "orden": 50, "activo": true}, {"id": "pthga6qix", "nombre": "Leche sin lactosa", "categoriaId": "c6d1scf7g", "superId": "s1", "orden": 51, "activo": true}, {"id": "pw7490c42", "nombre": "Costillas cerdo", "categoriaId": "c2", "superId": "s1", "orden": 52, "activo": true}, {"id": "puwb4n2dw", "nombre": "Burrata", "categoriaId": "c6d1scf7g", "superId": "s3ua88nvu", "orden": 53, "activo": true}, {"id": "pd6lg3zg8", "nombre": "Espárragos", "categoriaId": "c4", "superId": "s1", "orden": 54, "activo": true}, {"id": "pdlol8c71", "nombre": "Café descafeinado", "categoriaId": "c4", "superId": "s1", "orden": 55, "activo": true}, {"id": "p8tedk7hg", "nombre": "Pañuelos papel", "categoriaId": "c6", "superId": "s1", "orden": 56, "activo": true}, {"id": "pm05s2dtf", "nombre": "Cerveza cero", "categoriaId": "c4", "superId": "s3ua88nvu", "orden": 57, "activo": true}, {"id": "pt2o27ihe", "nombre": "Limpiacristales", "categoriaId": "c6", "superId": "s1", "orden": 58, "activo": true}, {"id": "p1rfiom11", "nombre": "Cerveza Zero", "categoriaId": "c4", "superId": "s1", "orden": 59, "activo": true}, {"id": "p9yxxl91y", "nombre": "Arena de gato", "categoriaId": "c7", "superId": "s3sr33yl8", "orden": 60, "activo": true}, {"id": "pf767w79v", "nombre": "Regañas", "categoriaId": "c5", "superId": "s1", "orden": 61, "activo": true}, {"id": "pgqojqu47", "nombre": "Tostas para untar", "categoriaId": "c5", "superId": "s1", "orden": 62, "activo": true}, {"id": "pshggrgza", "nombre": "Paracetamol", "categoriaId": "cm11mte3l", "superId": "st3nml3bg", "orden": 63, "activo": true}, {"id": "pshgoglev", "nombre": "Ibuprofeno", "categoriaId": "cm11mte3l", "superId": "st3nml3bg", "orden": 64, "activo": true}, {"id": "pkg8s353b", "nombre": "Comida de gato", "categoriaId": "c7", "superId": "s1", "orden": 65, "activo": true}, {"id": "pus7gi1lg", "nombre": "Cherrys", "categoriaId": "ci6lq07t1", "superId": "s1", "orden": 66, "activo": true}, {"id": "pz1g0fr9b", "nombre": "Pasta dientes", "categoriaId": "c6", "superId": "soo9noswk", "orden": 67, "activo": true}, {"id": "pobkzrhl0", "nombre": "Muslitos de pollo", "categoriaId": "c2", "superId": "s1", "orden": 68, "activo": true}, {"id": "prywqlvcb", "nombre": "Tinto", "categoriaId": "c4", "superId": "s3ua88nvu", "orden": 69, "activo": true}, {"id": "psj341lse", "nombre": "Imprsiones", "categoriaId": "c4", "superId": "s3ua88nvu", "orden": 70, "activo": true}, {"id": "pbl97z0vk", "nombre": "Pan de molde", "categoriaId": "c5", "superId": "s3ua88nvu", "orden": 71, "activo": true}, {"id": "pl21mlylz", "nombre": "Tarta Celia", "categoriaId": "c6d1scf7g", "superId": "s1", "orden": 72, "activo": true}, {"id": "pldub4wtx", "nombre": "Pan cumpleaños", "categoriaId": "c5", "superId": "s1", "orden": 73, "activo": true}], "supers": [{"id": "s1", "nombre": "Mercadona", "color": "#1E8E57", "logo": "mercadona", "orden": 1, "activo": true}, {"id": "s3sr33yl8", "nombre": "Aldi", "color": "#1B3E8C", "logo": "aldi", "orden": 2, "activo": true}, {"id": "sax9tfzxa", "nombre": "Julia", "color": "#4E9A2A", "logo": "🍎", "orden": 3, "activo": true}, {"id": "srlhyvsbq", "nombre": "Alimerka", "color": "#E5A800", "logo": "alimerka", "orden": 4, "activo": true}, {"id": "s3ua88nvu", "nombre": "Froiz", "color": "#E31E24", "logo": "froiz", "orden": 5, "activo": true}, {"id": "soo9noswk", "nombre": "Avenida", "color": "#0E9AA7", "logo": "🧼", "orden": 6, "activo": true}, {"id": "st3nml3bg", "nombre": "Farmacia", "color": "#6B7A75", "logo": "💊", "orden": 7, "activo": true}]};
function newFamilyState(id, nombre, persona) {
  return {
    id, nombre, codigo: '', hojaUrl: '',
    categorias: clone(SEED.categorias), productos: clone(SEED.productos), supers: clone(SEED.supers),
    personas: [{ id: 'pe1', nombre: persona || 'Yo', color: PALETTE[0], orden: 1, activo: true }],
    lista: []
  };
}

/* ---------- cambios (el backend aplica los mismos) ---------- */
function applyOp(st, op, email) {
  // En la web propia cada cambio lleva su hora y su autor, para que todos los móviles lleguen al mismo resultado
  const now = op.t || Date.now();
  if (op.por) email = op.por;
  const row = id => st.lista.find(r => r.productoId === id);
  switch (op.op) {
    case 'setItem': {
      let r = row(op.productoId);
      if (!r) { r = { productoId: op.productoId }; st.lista.push(r); }
      Object.assign(r, { cantidad: op.cantidad, personaId: op.personaId || '', superId: op.superId, comprado: '', actualizado: now, por: email });
      break;
    }
    case 'removeItem': st.lista = st.lista.filter(r => r.productoId !== op.productoId); break;
    case 'buy': { const r = row(op.productoId); if (r) Object.assign(r, { comprado: op.value ? now : '', actualizado: now, por: email }); break; }
    case 'addProduct': st.productos.push({ id: op.id, nombre: op.nombre, categoriaId: op.categoriaId, superId: op.superId, orden: st.productos.length + 1, activo: true }); break;
    case 'setProductSuper': { const p = st.productos.find(x => x.id === op.productoId); if (p) p.superId = op.superId; break; }
    case 'menusEqAll': st.menusEq = {}; break;
    case 'menusEq': { st.menusEq = st.menusEq || {}; if (op.pid) st.menusEq[op.k] = op.pid; else delete st.menusEq[op.k]; break; }
    case 'menusNo': { const l = st.menusNo || MENUS_NO.slice(); st.menusNo = op.on ? (l.includes(op.w) ? l : l.concat(op.w)) : l.filter(x => x !== op.w); break; }
    case 'setProductPersona': { const p = st.productos.find(x => x.id === op.productoId); if (p) p.personaId = op.personaId || ''; break; }
    case 'moveProduct': { const p = st.productos.find(x => x.id === op.productoId); if (p) p.categoriaId = op.categoriaId; break; }
    case 'renameProduct': { const p = st.productos.find(x => x.id === op.productoId); if (p && op.nombre) p.nombre = op.nombre; break; }
    case 'renameCategory': { const c = st.categorias.find(x => x.id === op.id); if (c && op.nombre) c.nombre = op.nombre; break; }
    case 'addCategory': if (!st.categorias.some(c => c.id === op.id)) st.categorias.push({ id: op.id, nombre: op.nombre, color: op.color, orden: st.categorias.length + 1 }); break;
    case 'moveCategory': {
      const cs = st.categorias.slice().sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0));
      const i = cs.findIndex(c => c.id === op.id), j = i + op.dir;
      if (i >= 0 && j >= 0 && j < cs.length) { const t = cs[i]; cs[i] = cs[j]; cs[j] = t; }
      cs.forEach((c, k) => { c.orden = k + 1; });
      break;
    }
    case 'swapSupers': {
      const x = st.supers.find(y => y.id === op.a), y = st.supers.find(z => z.id === op.b);
      if (x && y) { const t = x.orden; x.orden = y.orden; y.orden = t; if (x.orden === y.orden) x.orden = Number(x.orden) + (op.dir || 1); }
      break;
    }
    case 'restoreProduct': { const p = st.productos.find(x => x.id === op.productoId); if (p) p.activo = true; break; }
    case 'removeProduct': { const p = st.productos.find(x => x.id === op.productoId); if (p) p.activo = false; st.lista = st.lista.filter(r => r.productoId !== op.productoId); break; }
    case 'upsertPersona': {
      const p = st.personas.find(x => x.id === op.id);
      if (p) Object.assign(p, { nombre: op.nombre, color: op.color, activo: true });
      else st.personas.push({ id: op.id, nombre: op.nombre, color: op.color, orden: st.personas.length + 1, activo: true });
      break;
    }
    case 'removePersona': {
      const p = st.personas.find(x => x.id === op.id); if (p) p.activo = false;
      st.lista.forEach(r => { if (r.personaId === op.id) r.personaId = ''; });
      st.productos.forEach(p => { if (p.personaId === op.id) p.personaId = ''; });
      break;
    }
    case 'upsertSuper': {
      const s = st.supers.find(x => x.id === op.id);
      if (s) Object.assign(s, { nombre: op.nombre, color: op.color, logo: op.logo || '', activo: true });
      else st.supers.push({ id: op.id, nombre: op.nombre, color: op.color, logo: op.logo || '', orden: st.supers.length + 1, activo: true });
      break;
    }
    case 'renameFamily': if (op.nombre) st.nombre = op.nombre; break;
    case 'importAll': ['categorias', 'productos', 'personas', 'supers', 'lista'].forEach(k => { if (op.data && Array.isArray(op.data[k])) st[k] = clone(op.data[k]); }); break;
    case 'removeSuper': {
      const s = st.supers.find(x => x.id === op.id); if (s) s.activo = false;
      st.lista.forEach(r => { if (r.superId === op.id) r.superId = op.moveTo; });
      st.productos.forEach(p => { if (p.superId === op.id) p.superId = op.moveTo; });
      break;
    }
  }
}
function cleanState(f) {
  const st = clone(f), t0 = startOfToday();
  st.lista = st.lista.filter(r => !r.comprado || Number(r.comprado) >= t0);
  return st;
}

/* ---------- modo prueba (sin servidor) ---------- */
const Demo = {
  async call(action, p) {
    await new Promise(r => setTimeout(r, 80));
    let f = LS.get('demo', null);
    if (!f) { f = newFamilyState('fam', 'Casa (prueba)', 'Yo'); LS.set('demo', f); }
    if (action === 'load') return { state: Object.assign(cleanState(f), { user: { email: 'prueba', nombre: 'Tú' } }) };
    if (action === 'ops') { p.ops.forEach(o => applyOp(f, o, 'prueba')); LS.set('demo', f); return { state: Object.assign(cleanState(f), { user: { email: 'prueba', nombre: 'Tú' } }) }; }
    throw new Error('Acción desconocida');
  }
};

/* ---------- tamaño de letra (se guarda en este móvil) ---------- */
const SIZES = [1, 1.25, 1.5, 1.8];
function applySize(k) { document.documentElement.style.setProperty('--k', k); }
applySize(LS.get('k', 1.25));
function applyTheme(t) { if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); }
applyTheme(LS.get('theme', 'auto'));
function applySoft(v) { if (v) document.documentElement.setAttribute('data-colors', 'soft'); else document.documentElement.removeAttribute('data-colors'); }
applySoft(LS.get('soft', false));

/* ---------- estado ---------- */
const FAM = 'fam';
const S = {
  user: null, fam: LS.get('fam', null), pending: LS.get('pending', []), inflight: false, offline: false,
  view: 'catalog', pop: null, sheet: null, adding: null, toast: null, err: '', noauth: '', flash: null
};

async function srvApi(action, payload) {
  let r;
  try {
    r = await fetch(window.CESTA_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify(Object.assign({ action, token: LS.get('token', '') }, payload || {})) });
  } catch (_) { const e = new Error('Sin conexión'); e.code = ''; throw e; }
  let j = null; try { j = await r.json(); } catch (_) {}
  if (r.ok && j && !j.error) return j;
  const e = new Error((j && j.error) || ('Error del servidor (' + r.status + ')'));
  e.code = j && j.kind === 'nofam' ? 'nofam' : r.status >= 500 && !j ? '' : 'error';
  throw e;
}
/* ---------- cifrado de extremo a extremo (web propia) ----------
   La llave va en el enlace de invitación detrás de «#k=» y se guarda solo en el móvil.
   El servidor recibe y guarda trozos cifrados: no puede leer las listas. */
const b64u = {
  enc(buf) { const a = new Uint8Array(buf); let x = ''; for (let i = 0; i < a.length; i += 0x8000) x += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(x).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(t) { t = String(t).replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; const b = atob(t), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
};
let ckey = null, ckeyFor = '';
const newKey = () => b64u.enc(crypto.getRandomValues(new Uint8Array(32)));
async function getKey() {
  const k = LS.get('key', '');
  if (!k) { const e = new Error('Falta la llave'); e.code = 'nokey'; throw e; }
  if (ckeyFor !== k) { ckey = await crypto.subtle.importKey('raw', b64u.dec(k), 'AES-GCM', false, ['encrypt', 'decrypt']); ckeyFor = k; }
  return ckey;
}
async function seal(obj) {
  const k = await getKey(), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj))));
  const o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12); return b64u.enc(o);
}
async function unseal(blob) {
  const k = await getKey(), a = b64u.dec(blob);
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.subarray(0, 12) }, k, a.subarray(12)))); }
  catch (_) { const e = new Error('La llave no abre esta lista'); e.code = 'nokey'; throw e; }
}
/* Lo comprado antes de hoy pasa al historial (para calcular más adelante cada cuánto se compra algo) */
function tidy(st) {
  const t0 = startOfToday(); st.historial = st.historial || [];
  st.lista = st.lista.filter(r => { if (r.comprado && Number(r.comprado) < t0) { st.historial.push({ productoId: r.productoId, cantidad: r.cantidad, superId: r.superId, personaId: r.personaId, fecha: r.comprado, por: r.por }); return false; } return true; });
  if (st.historial.length > 2000) st.historial = st.historial.slice(-2000);
}
S.conf = LS.get('conf', null); // lista confirmada por el servidor: { seq, st }
async function srvApply(r) {
  let c = S.conf;
  if (r.snap) c = { seq: r.snap.seq, st: await unseal(r.snap.data) };
  if (!c) { const e = new Error('Falta la lista'); e.code = 'error'; throw e; }
  c = { seq: c.seq, st: r.snap ? c.st : clone(c.st) };
  for (const o of r.ops || []) {
    if (o.seq <= c.seq) continue;
    const b = await unseal(o.data);
    (b.ops || []).forEach(op => applyOp(c.st, op, b.por || ''));
    c.seq = o.seq;
  }
  S.conf = c; LS.set('conf', c);
  if (r.snapSeq != null) S.snapSeq = r.snapSeq;
  if (r.plantilla) S.plantilla = r.plantilla;
  if (r.head != null) maybeSnapshot(r.head);
  if (S.plantilla === 'mia' && !S.tplPushed) pushTemplateSoon();
}
function srvAdopt() { const st = clone(S.conf.st); st.id = 'fam'; st.plantilla = S.plantilla || 'ninguna'; adopt(st); }
let snapBusy = false;
async function maybeSnapshot(head) {
  // Cada cierto número de cambios, un móvil guarda la lista completa cifrada y el servidor borra los cambios viejos
  if (snapBusy || !S.conf || S.conf.seq !== head || head - (S.snapSeq == null ? -1 : S.snapSeq) < 25) return;
  snapBusy = true;
  try {
    const st = clone(S.conf.st); tidy(st);
    const r = await srvApi('snap', { seq: head, data: await seal(st) });
    if (r.ok) { S.snapSeq = r.snapSeq; if (S.conf.seq === head) { S.conf = { seq: head, st }; LS.set('conf', S.conf); } }
  } catch (_) {} finally { snapBusy = false; }
}
function templateData() {
  const f = S.conf ? S.conf.st : F();
  return {
    categorias: f.categorias.map(c => ({ id: c.id, nombre: c.nombre, color: c.color, orden: c.orden })),
    productos: f.productos.filter(p => p.activo !== false).map(p => ({ id: p.id, nombre: p.nombre, categoriaId: p.categoriaId, superId: p.superId, orden: p.orden, activo: true })),
    supers: f.supers.filter(x => x.activo !== false).map(x => ({ id: x.id, nombre: x.nombre, color: x.color, logo: x.logo || '', orden: x.orden, activo: true }))
  };
}
let tplT = null;
function pushTemplateSoon() {
  // Si esta lista es la de inicio para familias nuevas, se manda su catálogo (sin nada personal)
  clearTimeout(tplT);
  tplT = setTimeout(() => { if (S.plantilla !== 'mia') return; S.tplPushed = true; srvApi('plantilla', { value: 1, data: templateData() }).catch(() => { S.tplPushed = false; }); }, 3000);
}
async function srvMigrate() {
  // Lista de la versión anterior (sin cifrar): este móvil crea la llave, la cifra y el servidor borra la copia legible
  const r = await srvApi('legacy');
  if (!r.legacy) { S.conf = null; LS.del('conf'); return srvLoad(); }
  if (!LS.get('key', '')) LS.set('key', newKey());
  const x = r.state, st = newFamilyState('fam', x.nombre || 'Casa', '');
  ['categorias', 'productos', 'personas', 'supers', 'lista'].forEach(k => { if (Array.isArray(x[k])) st[k] = x[k]; });
  st.historial = [];
  const m = await srvApi('snap', { migrate: 1, seq: 0, data: await seal(st) });
  if (!m.ok) { S.conf = null; LS.del('conf'); return srvLoad(); }
  S.conf = { seq: 0, st }; LS.set('conf', S.conf); S.snapSeq = 0; S.plantilla = r.plantilla || S.plantilla;
  S.migrated = true;
}
async function srvLoad() {
  const r = await srvApi('load', { since: S.conf ? S.conf.seq : -1 });
  if (r.legacy) { S.plantilla = r.plantilla; return srvMigrate(); }
  await srvApply(r);
}
async function srvCreate(nombre, yo, extra) {
  const t = await srvApi('template');
  LS.set('key', newKey()); LS.del('conf'); S.conf = null;
  const st = newFamilyState('fam', nombre, yo); st.historial = [];
  if (t.plantilla) { st.categorias = t.plantilla.categorias; st.supers = t.plantilla.supers; st.productos = t.plantilla.productos; }
  if (extra) {
    ['categorias', 'productos', 'personas', 'supers', 'lista'].forEach(k => { if (Array.isArray(extra[k])) st[k] = clone(extra[k]); });
    if (!personaByName(st, yo)) st.personas.push({ id: uid('pe'), nombre: yo, color: PALETTE[st.personas.length % PALETTE.length], orden: st.personas.length + 1, activo: true });
  }
  const r = await srvApi('create', { snap: await seal(st) });
  LS.set('token', r.token);
  S.conf = { seq: 0, st }; LS.set('conf', S.conf); S.snapSeq = 0; S.plantilla = 'ninguna';
}
const personaByName = (st, n) => st.personas.find(p => p.activo !== false && V.key(p.nombre) === V.key(n));

function api(action, payload) {
  if (DEMO) return Demo.call(action, payload || {});
  if (SRV) return srvApi(action, payload);
  return new Promise((resolve, reject) => {
    google.script.run
      .withSuccessHandler(resolve)
      .withFailureHandler(err => {
        const m = String((err && err.message) || err || '');
        const e = new Error(m.replace(/^.*NOAUTH:\s*/, ''));
        if (/NOAUTH/.test(m)) e.code = 'noauth';
        else if (/network|red|NetworkError|conexi/i.test(m)) e.code = '';
        else e.code = 'error';
        reject(e);
      })
      .api(action, payload || {});
  });
}

/* ---------- arranque y sincronización ---------- */
// La versión de Google abre esta web con #importar=… para traer su lista
function readImportHash() {
  const hm = location.hash.match(/[#&]importar=([^&]*)/); if (!hm) return false;
  try { S.importData = JSON.parse(decodeURIComponent(hm[1])); } catch (_) { S.importData = null; }
  history.replaceState(null, '', location.pathname + location.search);
  return !!S.importData;
}
function boot() {
  if (SRV) {
    // El enlace de invitación trae ?f=código: se guarda en este móvil y se quita de la barra
    const q = new URLSearchParams(location.search);
    const t = (q.get('f') || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const km = location.hash.match(/[#&]k=([A-Za-z0-9_-]{43})/), k = km ? km[1] : '';
    if (t && t !== LS.get('token', '')) { ['fam', 'pending', 'yo', 'conf', 'key'].forEach(x => LS.del(x)); LS.set('token', t); S.fam = null; S.pending = []; S.conf = null; }
    if (t && k && k !== LS.get('key', '')) { LS.set('key', k); LS.del('conf'); S.conf = null; S.needKey = false; }
    if (q.has('f')) { q.delete('f'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); }
    readPropHash();
    readImportHash();
    if (km) history.replaceState(null, '', location.pathname + location.search);
    window.addEventListener('hashchange', () => { if (readPropHash()) { S.prop = null; S.view = 'catalog'; if (S.sheet && S.sheet.type === 'learn') S.sheet = null; if (S.fam) propBuild(); render(); return; } if (readImportHash() && S.fam && !S.sheet) { S.sheet = { type: 'importConfirm' }; renderOverlay(); } });
    if (!LS.get('token', '')) { S.welcome = true; S.fam = null; render(); return; }
  }
  render(); refresh();
}
function pendingFor() { return S.pending; }
function forgetFamily(msg) {
  ['token', 'fam', 'pending', 'yo', 'key', 'conf'].forEach(k => LS.del(k));
  S.fam = null; S.pending = []; S.conf = null; S.needKey = false; S.plantilla = null; S.welcome = true; S.err = msg || ''; S.sheet = null; S.pop = null; render();
}
function adopt(state) {
  const st = state;
  if (st.user) S.user = st.user;
  if (SRV && S.importData && !S.sheet) setTimeout(() => { if (S.importData && !S.sheet) { S.sheet = { type: 'importConfirm' }; renderOverlay(); } }, 0);
  if (SRV) { S.user = { email: '', nombre: LS.get('yo', '') }; if (!LS.get('yo', '') && !S.sheet) setTimeout(() => { if (!LS.get('yo', '') && !S.sheet) { S.sheet = { type: 'whoami' }; renderOverlay(); } }, 0); }
  S.pending.forEach(p => applyOp(st, p.op, S.user && S.user.email));
  S.fam = st; LS.set('fam', st);
  if (vozBack) setTimeout(openVozBack, 0);
  if (LS.get('prop', null) && !S.prop) { S.view = 'catalog'; propBuild(); }
  if (SRV) setTimeout(checkLearn, 400);
}
async function refresh() {
  if (S.inflight) return;
  if (S.pending.length) return flush();
  try {
    if (SRV) {
      await srvLoad();
      S.offline = false; S.err = '';
      if (!S.inflight && !S.pending.length) { srvAdopt(); render(true); }
      if (S.migrated) { S.migrated = false; toast('Tu lista ya va cifrada. Reenvía el enlace a tu familia desde Ajustes › Invitar.'); }
      return;
    }
    const r = await api('load');
    S.offline = false; S.noauth = '';
    if (!S.inflight && !S.pending.length) { adopt(r.state); render(true); }
  } catch (e) {
    if (e.code === 'nokey') { S.needKey = true; S.fam = null; render(); return; }
    if (e.code === 'noauth') { S.noauth = e.message; S.fam = null; LS.del('fam'); render(); }
    else if (e.code === 'nofam') { forgetFamily(e.message); }
    else if (!e.code) { S.offline = true; render(true); }
    else { S.err = e.message; render(true); }
  }
}
function doOp(op) {
  if (!S.fam) return;
  if (SRV) { op.t = Date.now(); op.por = LS.get('yo', ''); }
  applyOp(S.fam, op, S.user && S.user.email);
  S.pending.push({ famId: FAM, op });
  LS.set('pending', S.pending); LS.set('fam', S.fam);
  render(true);
  flushSoon();
}
let flushT = null;
function flushSoon() { clearTimeout(flushT); flushT = setTimeout(flush, 600); }
async function flush() {
  if (S.inflight) return;
  const batch = S.pending.slice();
  if (!batch.length) return;
  S.inflight = true; render(true);
  try {
    if (SRV) {
      if (!S.conf) { S.inflight = false; await srvLoad(); S.inflight = true; }
      const blob = await seal({ ops: batch.map(b => b.op) });
      const r = await srvApi('ops', { ops: [blob], since: S.conf.seq });
      await srvApply(r);
      S.pending = S.pending.filter(p => !batch.includes(p)); LS.set('pending', S.pending);
      S.offline = false; S.inflight = false;
      srvAdopt();
      if (S.plantilla === 'mia' && batch.some(b => !['setItem', 'removeItem', 'buy', 'setProductPersona', 'upsertPersona', 'removePersona', 'renameFamily'].includes(b.op.op))) pushTemplateSoon();
    } else {
    const r = await api('ops', { ops: batch.map(b => b.op) });
    S.pending = S.pending.filter(p => !batch.includes(p)); LS.set('pending', S.pending);
    S.offline = false; S.inflight = false;
    adopt(r.state);
    }
  } catch (e) {
    S.inflight = false;
    if (e.code === 'nokey') { S.needKey = true; S.fam = null; render(); return; }
    if (e.code === 'nofam') { forgetFamily(e.message); return; }
    if (e.code) { S.pending = S.pending.filter(p => !batch.includes(p)); LS.set('pending', S.pending); toast('No se ha podido guardar: ' + e.message); refresh(); }
    else { S.offline = true; setTimeout(flush, 8000); }
  }
  render(true);
  if (S.pending.length) flushSoon();
}
setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 15000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
window.addEventListener('online', () => flush());

/* ---------- datos derivados ---------- */
const F = () => S.fam;
const act = arr => (arr || []).filter(x => x.activo !== false).sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0));
const personas = () => act(F().personas);
const supers = () => act(F().supers);
const superById = id => F().supers.find(s => s.id === id && s.activo !== false) || supers()[0];
const personaById = id => id ? F().personas.find(p => p.id === id && p.activo !== false) : null;
const rowOf = pid => F().lista.find(r => r.productoId === pid);
const inList = pid => { const r = rowOf(pid); return r && !r.comprado ? r : null; };
const listCount = () => F() ? F().lista.filter(r => !r.comprado && F().productos.some(p => p.id === r.productoId && p.activo !== false)).length : 0;

/* ---------- iconos ---------- */
const IC = {
  cat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5" width="8" height="5" rx="1.2"/><rect x="13" y="5" width="8" height="5" rx="1.2"/><rect x="3" y="12" width="5" height="5" rx="1.2"/><rect x="10" y="12" width="11" height="5" rx="1.2"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2.5l2 11h10.5l2-8H7"/><circle cx="9.5" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>'
};
const logoImg = (s, cls) => logoUrl(s.logo) ? `<img class="${cls || 'lg'}" src="${logoUrl(s.logo)}" alt="">` : isEmoji(s.logo) ? `<span class="emo">${esc(s.logo)}</span>` : '';

/* ---------- vistas ---------- */
function vWelcome() {
  return `<div class="hero">
    <div class="logo-wall">${['#4E9A2A', '#C94848', '#C48A1C', '#3D6FC2', '#1A8C93', '#1E8E57'].map((c, i) => `<span style="background:${c};width:${[54, 38, 70, 46, 30, 62][i]}px"></span>`).join('')}</div>
    <h1>Cesta</h1>
    <p>La lista de la compra de tu familia, compartida entre vuestros móviles.</p>
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ''}
    <div class="sheet" style="position:static;margin:0;max-width:440px;box-shadow:none">
      <h3 style="margin-top:0">${S.importData ? 'Traer tu lista de Google' : 'Empezar una lista nueva'}</h3>
      ${S.importData ? `<p class="hint" style="text-align:left;margin:0 0 10px">Se crea con tus ${(S.importData.productos || []).filter(p => p.activo !== false).length} productos, ${(S.importData.categorias || []).length} categorías, tus súpers y tus personas.</p>` : ''}
      <input class="in" id="wFam" value="${esc((S.importData && S.importData.nombre) || '')}" placeholder="Nombre de la lista (ej.: Casa)" autocomplete="off" style="width:100%;margin-bottom:8px">
      <input class="in" id="wYo" placeholder="Tu nombre" autocomplete="off" style="width:100%;margin-bottom:10px">
      <button class="btn pri" data-act="wCreate" style="width:100%"${S.creating ? ' disabled' : ''}>${S.creating ? 'Creando…' : 'Crear nuestra lista'}</button>
    </div>
    <p style="font-size:14px">¿Ya tiene tu familia una lista? Pide que te envíen el enlace de invitación (Ajustes › Invitar) y ábrelo en este móvil.</p>
    <a class="btn ghost" href="https://antuanet71.github.io/cesta/manual/" target="_blank" rel="noopener" style="align-self:flex-start;text-decoration:none">📖 Ver cómo funciona</a>
    <p style="font-size:13px">Hecha por <a href="${AUTOR.web}" target="_blank" rel="noopener" style="color:inherit;font-weight:700">${AUTOR.nombre}</a> · ${AUTOR.texto}</p>
  </div>`;
}
function inviteUrl() { return location.origin + location.pathname + '?f=' + (LS.get('token', '') || '') + '#k=' + (LS.get('key', '') || ''); }
async function shareInvite() {
  const url = inviteUrl(), t = `Te invito a nuestra lista de la compra «${F().nombre}». Ábrelo en el móvil: ${url}`;
  try { if (navigator.share) { await navigator.share({ title: 'Cesta', text: t }); return; } } catch (_) { return; }
  try { await navigator.clipboard.writeText(url); toast('Enlace copiado. Pégalo en WhatsApp.'); }
  catch (_) { location.href = 'https://wa.me/?text=' + encodeURIComponent(t); }
}
function vNoAuth() {
  return `<div class="hero">
    <div class="logo-wall">${['#4E9A2A', '#C94848', '#C48A1C', '#3D6FC2', '#1A8C93', '#1E8E57'].map((c, i) => `<span style="background:${c};width:${[54, 38, 70, 46, 30, 62][i]}px"></span>`).join('')}</div>
    <h1>Cesta</h1>
    <p class="err" style="font-size:15px">${esc(S.noauth)}</p>
    <p>Quien gestiona la hoja de tu familia tiene que escribir tu correo de Gmail en la pestaña <b>Config</b> y darte acceso. Luego vuelve a abrir esta página.</p>
    <button class="btn pri" data-act="retry">Probar otra vez</button>
  </div>`;
}
function syncDot() {
  const n = S.pending.length;
  if (S.offline) return '<span class="sync off" title="Sin conexión"></span>';
  if (n || S.inflight) return '<span class="sync wait" title="Guardando"></span>';
  return '<span class="sync" title="Guardado"></span>';
}
function brickCatalog(p) {
  const r = inList(p.id);
  const pr = !S.editCat && propOf(p.id);
  const sel = (S.pop && S.pop.type === 'item' && S.pop.id === p.id ? ' sel' : '') + (S.flash === p.id ? ' flash' : '') + (pr && pr.on ? ' dic' : pr ? ' dicno' : '');
  if (pr) return `<button class="b${r ? ' on' : ''}${sel}"${r ? ` style="--s:${(superById(r.superId) || { color: '#666' }).color};--t:${ink((superById(r.superId) || { color: '#666' }).color)}"` : ''} data-pid="${p.id}"${pr.on && pr.qty > 1 ? ` data-q="×${pr.qty}"` : ''} title="${esc(pr.platos.join(', '))}">${esc(p.nombre)}${r && Number(r.cantidad) > 1 ? `<span class="q">${r.cantidad}</span>` : ''}<span class="pl">${pr.on ? '✓' : '+'}</span></button>`;
  if (S.editCat) return `<span class="b kill${S.flash === p.id ? ' flash' : ''}" data-pid="${p.id}"><span class="grip">⠿</span>${esc(p.nombre)}<button class="pl x" data-kill="${p.id}" aria-label="Quitar ${esc(p.nombre)}">✕</button></span>`;
  if (!r) return `<button class="b${sel}" data-pid="${p.id}">${esc(p.nombre)}<span class="pl">+</span></button>`;
  const s = superById(r.superId) || { color: '#666' }, pe = personaById(r.personaId);
  return `<button class="b on${sel}" style="--s:${s.color};--t:${ink(s.color)}${pe ? ';--p:' + pe.color : ''}" data-pid="${p.id}">${pe ? '<span class="pd"></span>' : ''}${esc(p.nombre)}${Number(r.cantidad) > 1 ? `<span class="q">${r.cantidad}</span>` : ''}<span class="pl">+</span></button>`;
}
function vCatalog() {
  const f = F();
  let h = `<div class="top"><span class="fam-btn"><span class="fam-name">${esc(f.nombre)}</span>${DEMO ? '<span class="demo-tag">PRUEBA</span>' : ''}</span>${S.editCat ? '<button class="btn pri" data-act="editDone">Terminar</button>' : `<span class="count">${syncDot()}${listCount()} en la lista${listCount() && can('desmarcar') ? '<button class="mic clr" data-act="clearMarks" aria-label="Desmarcar todo">✕ Todo</button>' : ''}${can('dictar') ? vozBtn('lista', '🎤 Dictar', '') : ''}</span>`}</div>${S.editCat ? `<div class="tools">${vozBtn('productos', '🎤 Dictar productos nuevos', 'margin:0')}<button class="mic" style="margin:0" data-act="clasificar">Clasificar en categorías</button></div><p class="hint" style="margin:0 0 12px;text-align:left">Toca un producto o el nombre de una categoría (✎) para cambiarle el nombre. Arrastra un producto a otra categoría para moverlo. Toca ✕ para quitarlo. Ordena las categorías con ▲ ▼.</p>` : ''}${S.editCat ? '' : vPropBar()}<div class="frames">${S.editCat ? '' : vPropNew()}`;
  act(f.categorias.map(c => Object.assign({ activo: true }, c))).forEach(c => {
    const ps = act(f.productos).filter(p => p.categoriaId === c.id);
    h += `<div class="frame cat" data-cat="${c.id}" style="--c:${c.color}"><span class="frame-t">${S.editCat ? `<button class="mv" style="padding:0" data-act="clasRename" data-k="categorias" data-id="${c.id}">${esc(c.nombre)} ✎</button>` : esc(c.nombre)}</span>${S.editCat ? `<span class="frame-r"><button class="mv" data-act="catMove" data-id="${c.id}" data-v="-1" aria-label="Subir">▲</button><button class="mv" data-act="catMove" data-id="${c.id}" data-v="1" aria-label="Bajar">▼</button></span>` : ps.some(p => inList(p.id)) && can('desmarcar') ? `<span class="frame-r"><button class="mv" data-act="clearMarks" data-id="${c.id}" aria-label="Desmarcar ${esc(c.nombre)}">✕ desmarcar</button></span>` : ''}<div class="bricks">${ps.map(brickCatalog).join('')}<button class="b dash" data-act="newProduct" data-cat="${c.id}">Nuevo</button></div></div>`;
  });
  if (S.editCat) h += `<button class="b dash" data-act="newCategory" style="align-self:flex-start;font-size:calc(15px*var(--k))">+ Nueva categoría</button>`;
  return h + '</div><div style="height:12px"></div>';
}
function vList() {
  const f = F(); const t0 = startOfToday();
  const rows = f.lista.filter(r => (!r.comprado || Number(r.comprado) >= t0) && f.productos.some(p => p.id === r.productoId && p.activo !== false));
  const nBought = rows.filter(r => r.comprado).length;
  let h = `<div class="top"><span class="fam-name">Lista de la compra</span><span class="count">${syncDot()}${listCount()} por comprar${!can('compra') ? '' : listCount() ? '<button class="mic" data-act="buyAll">✓ Todo comprado</button>' : nBought ? '<button class="mic" data-act="emptyBought">🧹 Vaciar lista</button>' : ''}</span></div><div class="frames">`;
  let any = false;
  const shown = supers().filter(s => rows.some(r => (superById(r.superId) || {}).id === s.id));
  supers().forEach(s => {
    const mine = rows.filter(r => (superById(r.superId) || {}).id === s.id)
      .sort((a, b) => (a.comprado ? 1 : 0) - (b.comprado ? 1 : 0));
    if (!mine.length) return; any = true;
    const k = shown.indexOf(s), pend = mine.filter(r => !r.comprado).length;
    h += `<div class="frame sup" data-super="${s.id}" style="--c:${s.color}"><span class="frame-t">${logoImg(s, '')}${esc(s.nombre)}</span>${pend && can('compra') ? `<span class="frame-c"><button class="mv" data-act="buyAll" data-id="${s.id}">✓ Comprado</button></span>` : ''}${shown.length > 1 && can('ordenar') ? `<span class="frame-r">${k > 0 ? `<button class="mv" data-act="superMove" data-id="${s.id}" data-o="${shown[k - 1] && shown[k - 1].id}" aria-label="Subir">▲</button>` : '<button class="mv" style="visibility:hidden" tabindex="-1">▲</button>'}${k < shown.length - 1 ? `<button class="mv" data-act="superMove" data-id="${s.id}" data-o="${shown[k + 1] && shown[k + 1].id}" aria-label="Bajar">▼</button>` : '<button class="mv" style="visibility:hidden" tabindex="-1">▼</button>'}</span>` : ''}<div class="bricks">` +
      mine.map(r => {
        const p = f.productos.find(x => x.id === r.productoId), pe = personaById(r.personaId);
        return `<button class="b ${r.comprado ? 'done' : 'on'}" style="--s:${s.color};--t:${ink(s.color)}${pe ? ';--p:' + pe.color : ''}" data-buy="${r.productoId}">${pe ? '<span class="pd"></span>' : ''}${esc(p.nombre)}${Number(r.cantidad) > 1 ? `<span class="q">${r.cantidad}</span>` : ''}</button>`;
      }).join('') + `</div></div>`;
  });
  h += '</div>';
  if (nBought && listCount() && can('compra')) h += `<div style="text-align:center;margin-top:12px"><button class="mic clr" style="margin:0" data-act="emptyBought">🧹 Vaciar comprados (${nBought})</button></div>`;
  h += any ? '<p class="hint">Toca lo que metes en el carro: sale tachado y vuelve al catálogo. Mantén pulsado para cambiarlo de súper, de persona o de cantidad, o mantén pulsado y arrástralo a otro súper.</p>' : '<div class="empty">La lista está vacía.<br>Toca productos en el catálogo.</div>';
  return h;
}
function vLearn() {
  if (!SRV) return '';
  const n = learnLevel(), last = LEVELS.length - 1;
  if (n >= last) return '';
  return `<div class="frame" style="--c:#D4A20B"><span class="frame-t">Aprender Cesta</span>
    <p style="margin:0 0 8px">Día ${n + 1} de ${last + 1}. Cada día se abre una función nueva. Mañana: <b>${LEVELS[n + 1].t}</b>.</p>
    <div class="bricks"><button class="b" data-act="learnShow">Ver la de hoy</button><a class="b" href="${MANUAL}" target="_blank" rel="noopener">📖 Manual</a><button class="b" data-act="learnAll">${S.learnAllAsk ? '¿Seguro? Toca otra vez' : 'Ya sé usarla: abrir todo'}</button></div></div>`;
}
// Al abrir la app, si hoy se ha desbloqueado algo, se cuenta
function checkLearn() {
  if (!SRV || !S.fam || S.sheet || S.welcome || S.prop) return;
  const n = learnLevel();
  if (LS.get('visto', -1) < n && !LS.get('todo', false)) { S.sheet = { type: 'learn', n }; renderOverlay(); }
}
function vSettings() {
  const f = F();
  const sel = (k, id) => S.pop && S.pop.type === 'set' && S.pop.k === k && S.pop.id === id ? ' sel' : '';
  const ps = personas().map(p => `<button class="b on${sel('personas', p.id)}" style="--s:${p.color};--t:${ink(p.color)}" data-set="personas" data-id="${p.id}">${esc(p.nombre)}</button>`).join('');
  const ss = supers().map(s => `<button class="b on${sel('supers', s.id)}" style="--s:${s.color};--t:${ink(s.color)}" data-set="supers" data-id="${s.id}">${logoImg(s)}${esc(s.nombre)}</button>`).join('');
  const adder = (k, ph) => S.adding === k
    ? `<span class="b addb"><input id="new-${k}" type="text" placeholder="${ph}" enterkeyhint="done"><button class="okb" data-act="addOk" data-k="${k}">OK</button></span>`
    : `<button class="b dash" data-act="adding" data-k="${k}">+ Nuevo</button>`;
  let brandBricks = '';
  if (S.adding === 'supers') {
    const used = supers().map(s => s.logo);
    brandBricks = Object.keys(BRANDS).filter(k => !used.includes(k)).map(k => `<button class="b" data-act="addBrand" data-v="${k}"><img class="lg" src="${logoUrl(k)}" alt="">${BRANDS[k].n}</button>`).join('') +
      Object.keys(SHOPS).filter(k => !supers().some(s => V.key(s.nombre) === V.key(SHOPS[k].n))).map(k => `<button class="b" data-act="addShop" data-v="${k}"><span class="emo">${SHOPS[k].e}</span>${SHOPS[k].n}</button>`).join('');
  }
  return `<div class="top"><span class="fam-name">Ajustes</span><span class="count">${syncDot()}${DEMO ? 'modo prueba' : esc(S.user && S.user.nombre)}</span></div><div class="frames">
    ${vLearn()}
    ${can('tiendas') ? `<div class="frame" style="--c:#7A5BD6"><span class="frame-t">Personas</span><div class="bricks">${ps}${adder('personas', 'Nombre')}</div></div>
    <div class="frame" style="--c:#1E8E57"><span class="frame-t">Supermercados y tiendas</span><div class="bricks">${ss}${brandBricks}${adder('supers', 'Otro súper')}</div></div>` : ''}
    ${can('organizar') ? `<div class="frame" style="--c:#C94848"><span class="frame-t">Catálogo</span><div class="bricks"><button class="b" data-act="editCat">Organizar: mover, quitar y añadir categorías</button></div></div>` : ''}
    ${SRV ? `<div class="frame" style="--c:var(--hi)"><span class="frame-t">Desde Menús: nunca proponer</span><div class="bricks">${noMenus().map(w => `<button class="b" data-act="noMenusQuitar" data-v="${esc(w)}">${esc(w)}<span class="pl">✕</span></button>`).join('')}${adder('menusNo', 'Ej.: vinagre')}</div>${Object.keys(f.menusEq || {}).length ? `<div class="bricks" style="margin-top:6px"><button class="b" data-act="olvidarEq">Olvidar ${Object.keys(f.menusEq).length} equivalencia${Object.keys(f.menusEq).length === 1 ? '' : 's'} aprendida${Object.keys(f.menusEq).length === 1 ? '' : 's'}</button></div>` : ''}</div>` : ''}
    <div class="frame" style="--c:#3D6FC2"><span class="frame-t">Aspecto</span><div class="bricks">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([t, l]) => `<button class="b${LS.get('theme', 'auto') === t ? ' on' : ''}" style="--s:#3D6FC2" data-act="theme" data-v="${t}">${l}</button>`).join('')}</div><div class="bricks" style="margin-top:6px">${[[false, 'Colores sólidos'], [true, 'Colores suaves']].map(([v, l]) => `<button class="b${!!LS.get('soft', false) === v ? ' on' : ''}" style="--s:#3D6FC2" data-act="soft" data-v="${v ? 1 : ''}">${l}</button>`).join('')}</div></div>
    <div class="frame" style="--c:#C48A1C"><span class="frame-t">Tamaño</span><div class="bricks">${SIZES.map((k, i) => `<button class="b${Number(LS.get('k', 1.25)) === k ? ' on' : ''}" style="--s:#C48A1C;font-size:${Math.round(13 * k)}px;padding:${Math.round(6 * k)}px ${Math.round(10 * k)}px" data-act="size" data-v="${k}">${['A', 'A', 'A', 'A'][i]}</button>`).join('')}</div></div>
    <div class="frame" style="--c:var(--accent)"><span class="frame-t">Familia</span><div class="bricks">
      ${SRV ? `<button class="b on" style="--s:var(--accent)" data-act="invite">📨 Invitar a alguien</button><button class="b" data-act="whoami">Soy: ${esc(LS.get('yo', '') || '¿?')}</button><button class="b" data-act="famRename">✎ Nombre: ${esc(f.nombre)}</button><a class="b" href="https://antuanet71.github.io/cesta/manual/" target="_blank" rel="noopener">📖 Manual</a>${f.plantilla === 'mia' ? '<button class="b on" style="--s:var(--accent)" data-act="plantilla" data-v="">✓ Las familias nuevas empiezan con esta lista (toca para quitarlo)</button>' : ''}<button class="b" data-act="leave">${S.leaving ? '¿Seguro? Toca otra vez' : 'Salir de esta lista en este móvil'}</button>`
        : f.hojaUrl ? `<a class="b" href="${esc(f.hojaUrl)}" target="_blank" rel="noopener">Abrir la hoja de cálculo</a><button class="b" data-act="toWeb">🌐 Llevar esta lista a mi web</button>` : '<span class="b">En modo prueba no hay hoja</span>'}
      </div></div>
    ${SRV ? `<p class="hint" style="margin:4px 0 0">Cesta · hecha por <a href="${AUTOR.web}" target="_blank" rel="noopener" style="color:inherit;font-weight:700">${AUTOR.nombre}</a> · <a href="${AUTOR.web}" target="_blank" rel="noopener" style="color:inherit">${AUTOR.texto}</a></p>` : ''}
  </div><p class="hint">${can('tiendas') ? 'Toca una persona, un súper o una tienda para cambiar su color, renombrarlo o quitarlo (✕ Quitar). Con + Nuevo añades más. ' : ''}${SRV ? 'Para que alguien de tu familia entre, toca «Invitar a alguien» y mándale el enlace. Quien tenga el enlace puede ver y cambiar la lista, así que pásalo solo a los tuyos.' : 'Para que alguien más entre, añade su Gmail en la pestaña Config de la hoja.'}</p>`;
}
function vNav() {
  const n = listCount();
  return `<nav class="nav">${[['catalog', 'Catálogo', IC.cat], ['list', 'Lista', IC.cart], ['settings', 'Ajustes', IC.gear]]
    .map(([v, l, ic]) => `<button class="${S.view === v ? 'on' : ''}" data-act="view" data-v="${v}">${ic}${l}${v === 'list' && n ? `<span class="badge">${n}</span>` : ''}</button>`).join('')}</nav>`;
}
function vOverlay() {
  let h = '';
  const f = F();
  if (S.pop && S.pop.type === 'item' && f) {
    const r = inList(S.pop.id);
    if (r) h += `<div class="veil" data-act="closePop"></div><div class="pop" id="pop">
      <div class="pop-row">${personas().map(p => `<button class="pp ${r.personaId === p.id ? 'on' : ''}" style="--c:${p.color}" data-act="setP" data-v="${p.id}" title="${esc(p.nombre)}">${esc(initial(p.nombre))}</button>`).join('')}</div>
      <div class="pop-row">${supers().map(s => `<button class="ps ${(superById(r.superId) || {}).id === s.id ? 'on' : ''}" style="--c:${s.color}" data-act="setS" data-v="${s.id}" title="${esc(s.nombre)}">${logoUrl(s.logo) ? `<img src="${logoUrl(s.logo)}" alt="${esc(s.nombre)}">` : isEmoji(s.logo) ? `<span class="emo">${esc(s.logo)}</span>` : esc(initial(s.nombre))}</button>`).join('')}<button class="ps" style="--c:var(--muted);opacity:1;font-size:calc(18px*var(--k))" data-act="newSuper" title="Añadir súper o tienda">+</button></div>
      <div class="pop-row"><button class="pq" data-act="dec">−</button><span class="pn">${r.cantidad}</span><button class="pq" data-act="inc">+</button><button class="pq del" data-act="removeItem" title="Quitar de la lista">✕</button></div>
    </div>`;
  } else if (S.pop && S.pop.type === 'set' && f) {
    const x = f[S.pop.k].find(y => y.id === S.pop.id);
    if (x) {
      const isP = S.pop.k === 'personas';
      const uses = f.lista.filter(r => !r.comprado && (isP ? r.personaId === x.id : r.superId === x.id)).length;
      const other = isP ? null : supers().find(s => s.id !== x.id);
      h += `<div class="veil" data-act="closePop"></div><div class="pop" id="pop">
        <div class="pop-row">${PALETTE.map(c => `<button class="pp ${c === x.color ? 'on' : ''}" style="--c:${c};width:calc(26px*var(--k));height:calc(26px*var(--k))" data-act="pickColor" data-v="${c}" aria-label="Color"></button>`).join('')}</div>
        ${!isP && !BRANDS[x.logo] ? `<div class="pop-row">${EMOJIS.map(em => `<button class="pq${x.logo === em ? ' on' : ''}" style="padding:0 4px;font-size:calc(18px*var(--k))${x.logo === em ? ';border-color:var(--accent)' : ''}" data-act="pickEmoji" data-v="${em}">${em}</button>`).join('')}<button class="pq" style="font-size:12px" data-act="pickEmoji" data-v="">Sin</button></div>` : ''}
        <div class="pop-row">${S.pop.confirm
          ? `<span class="pmsg">¿Quitar ${esc(x.nombre)}?${uses ? `<br><span class="count">${uses} en la lista ${isP ? 'se quedan sin persona' : 'pasan a ' + esc(other ? other.nombre : '')}</span>` : ''}</span><button class="pq" data-act="closePop" style="font-size:13px">No</button><button class="pq red" data-act="delOk">Quitar</button>`
          : `<button class="pq" data-act="rename" style="font-size:13px">Renombrar</button><button class="pq del" data-act="del" style="margin-left:0">✕ Quitar</button>`}</div>
      </div>`;
    }
  }
  if (false) {  } else if (S.sheet && S.sheet.type === 'newProduct') {
    const c = f.categorias.find(x => x.id === S.sheet.cat) || {};
    h += `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>Nuevo en ${esc(c.nombre)}</h3>
      <div class="row"><input class="in" id="newName" placeholder="Por ejemplo, Champú" enterkeyhint="done" autocomplete="off"><button class="btn pri" data-act="saveProduct">Añadir</button></div><p class="dup" id="dupHint" hidden></p></div></div>`;
  } else if (S.sheet && S.sheet.type === 'newCategory') {
    h += `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>Nueva categoría</h3>
      <div class="row"><input class="in" id="newCatName" placeholder="Por ejemplo, Congelados" enterkeyhint="done"><button class="btn pri" data-act="saveCategory">Añadir</button></div></div></div>`;
  } else if (S.sheet && S.sheet.type === 'newSuper') {
    const used = supers().map(x => V.key(x.nombre));
    const opts = Object.keys(BRANDS).filter(k => !used.includes(V.key(BRANDS[k].n))).map(k => `<button class="b" data-act="nsPick" data-v="${k}"><img class="lg" src="${logoUrl(k)}" alt="">${BRANDS[k].n}</button>`)
      .concat(Object.keys(SHOPS).filter(k => !used.includes(V.key(SHOPS[k].n))).map(k => `<button class="b" data-act="nsPick" data-v="${k}"><span class="emo">${SHOPS[k].e}</span>${SHOPS[k].n}</button>`)).join('');
    h += `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>Nuevo súper o tienda</h3>
      <div class="bricks" style="margin-bottom:12px">${opts}</div>
      <div class="row"><input class="in" id="nsName" placeholder="Otro: nombre" enterkeyhint="done" autocomplete="off"><button class="btn pri" data-act="nsSave">Añadir</button></div></div></div>`;
  } else if (S.sheet && S.sheet.type === 'voz') {
    h += vVoz();
  } else if (S.sheet && S.sheet.type === 'propItem') {
    h += vPropItem();
  } else if (S.sheet && S.sheet.type === 'clas') {
    h += vClas();
  } else if (S.sheet && S.sheet.type === 'whoami') {
    h += `<div class="scrim"${LS.get('yo', '') ? ' data-act="closeSheet"' : ''}><div class="sheet" data-stop="1"><h3>¿Quién eres?</h3>
      <p class="hint" style="text-align:left;margin:0 0 10px">Así se sabe quién ha apuntado o comprado cada cosa.</p>
      <div class="bricks" style="margin-bottom:12px">${personas().map(p => `<button class="b${LS.get('yo', '') === p.nombre ? ' on' : ''}" style="--s:${p.color}" data-act="iam" data-v="${esc(p.nombre)}">${esc(p.nombre)}</button>`).join('')}</div>
      <div class="row"><input class="in" id="yoName" placeholder="Otra persona: tu nombre" enterkeyhint="done" autocomplete="off"><button class="btn pri" data-act="iamNew">Soy yo</button></div></div></div>`;
  } else if (S.sheet && S.sheet.type === 'importConfirm') {
    const d = S.importData || {};
    h += `<div class="scrim"><div class="sheet" data-stop="1"><h3>¿Traer tu lista de Google aquí?</h3>
      <p class="hint" style="text-align:left;margin:0 0 12px">La lista «${esc(f.nombre)}» pasará a tener tus ${(d.productos || []).filter(p => p.activo !== false).length} productos, ${(d.categorias || []).length} categorías, tus súpers, tus personas y lo que tenías apuntado. Lo que hay ahora en esta lista se sustituye.</p>
      <div class="row"><button class="btn ghost" data-act="importNo">No</button><span style="flex:1"></span><button class="btn pri" data-act="importYes">Sí, traerla</button></div></div></div>`;
  } else if (S.sheet && S.sheet.type === 'toWeb') {
    h += `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>Llevar esta lista a tu web</h3>
      <p class="hint" style="text-align:left;margin:0 0 10px">Escribe la dirección de la Cesta de tu web. Se abrirá allí con tu catálogo, tus categorías, súpers, personas y lo apuntado.</p>
      <div class="row"><input class="in" id="webIn" value="${esc(LS.get('web', ''))}" placeholder="tudominio.es/apps/cesta" autocomplete="off" inputmode="url"><button class="btn pri" data-act="toWebGo">Llevar</button></div></div></div>`;
  } else if (S.sheet && S.sheet.type === 'learn') {
    const L = LEVELS[S.sheet.n];
    h += `<div class="scrim" data-act="learnOk"><div class="sheet" data-stop="1"><h3>${S.sheet.n ? '🎁 Nuevo hoy: ' : ''}${esc(L.t)}</h3>
      <p style="margin:0 0 14px;line-height:1.45">${esc(L.d)}</p>
      <div class="row"><a class="btn ghost" href="${MANUAL}#${L.m}" target="_blank" rel="noopener" style="text-decoration:none">▶ Ver vídeo</a><span style="flex:1"></span><button class="btn pri" data-act="learnOk">Entendido</button></div></div></div>`;
  } else if (S.sheet && S.sheet.type === 'famRename') {
    h += `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>Nombre de la lista</h3>
      <div class="row"><input class="in" id="famIn" value="${esc(f.nombre)}" enterkeyhint="done"><button class="btn pri" data-act="famSave">Guardar</button></div></div></div>`;
  } else if (S.sheet && S.sheet.type === 'rename') {
    h += `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>Cambiar nombre</h3>
      <div class="row"><input class="in" id="renameIn" value="${esc(S.sheet.nombre)}" enterkeyhint="done"><button class="btn pri" data-act="saveRename">Guardar</button></div></div></div>`;
  }
  if (S.toast) h += `<div class="toast"><span>${esc(S.toast.t)}</span>${S.toast.undo ? `<button data-act="undo">${esc(S.toast.label || 'Deshacer')}</button>` : ''}</div>`;
  return h;
}

function render(keep) { keepInputs(() => renderNow(keep)); }
function renderNow(keep) {
  const app = document.getElementById('app');
  const sc = app.querySelector('.screen'); const y = sc ? sc.scrollTop : 0;
  if (S.noauth) { app.innerHTML = vNoAuth(); }
  else if (SRV && S.welcome) { app.innerHTML = vWelcome(); }
  else if (SRV && S.needKey) { app.innerHTML = `<div class="hero"><h1>Cesta</h1><p>Vuestra lista ahora va <b>cifrada</b>: solo se puede abrir con el enlace nuevo.</p><p>Pide a alguien de tu familia que te lo reenvíe desde <b>Ajustes › Invitar a alguien</b> y ábrelo en este móvil.</p><button class="btn ghost" data-act="leave2" style="align-self:flex-start">Salir de esta lista</button></div>`; }
  else if (!S.fam) { app.innerHTML = `<div class="hero"><h1>Cesta</h1><p>${S.offline ? 'Sin conexión. Lo intento de nuevo en unos segundos.' : 'Cargando la lista…'}</p>${S.err ? `<div class="err">${esc(S.err)}</div>` : ''}</div>`; }
  else {
    const body = S.view === 'list' ? vList() : S.view === 'settings' ? vSettings() : vCatalog();
    app.innerHTML = `<div class="screen">${body}</div>${vNav()}`;
    if (keep) app.querySelector('.screen').scrollTop = y;
  }
  renderOverlay();
}
// Al repintar (sincronización cada pocos segundos) no se pierde lo que se está escribiendo
function keepInputs(fn) {
  const a = document.activeElement, vals = {};
  document.querySelectorAll('input[id], textarea[id]').forEach(i => { vals[i.id] = i.value; });
  const focus = a && a.id && vals[a.id] !== undefined ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
  fn();
  Object.keys(vals).forEach(id => { const i = document.getElementById(id); if (i && i.value !== vals[id]) i.value = vals[id]; });
  if (focus) { const i = document.getElementById(focus.id); if (i) { i.focus(); try { i.setSelectionRange(focus.s, focus.e); } catch (_) {} } }
}
function renderOverlay() {
  keepInputs(() => { document.getElementById('overlay').innerHTML = S.fam || S.toast ? vOverlay() : ''; });
  placePop();
  if (S.adding) focusSoon('new-' + S.adding);
  if (S.sheet && S.sheet.type === 'newProduct') focusSoon('newName');
  if (S.sheet && S.sheet.type === 'rename') focusSoon('renameIn');
  if (S.sheet && S.sheet.type === 'newCategory') focusSoon('newCatName');
  if (S.sheet && S.sheet.type === 'voz' && S.sheet.step === 'input' && !S.sheet.listening) focusSoon('vozText');
}
function focusSoon(id) { setTimeout(() => { const i = document.getElementById(id); if (i && document.activeElement !== i) i.focus(); }, 40); }
function placePop() {
  const pop = document.getElementById('pop'); if (!pop || !S.pop) return;
  const b = S.pop.type === 'item' ? (document.querySelector(`.b[data-pid="${S.pop.id}"]`) || document.querySelector(`.b[data-buy="${S.pop.id}"]`)) : document.querySelector(`.b[data-set="${S.pop.k}"][data-id="${S.pop.id}"]`);
  if (!b) return;
  const br = b.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
  const x = Math.max(8, Math.min(br.left + br.width / 2 - pop.offsetWidth / 2, W - pop.offsetWidth - 8));
  let y = br.bottom + 6; if (y + pop.offsetHeight > H - 70) y = br.top - pop.offsetHeight - 6;
  pop.style.left = x + 'px'; pop.style.top = Math.max(8, y) + 'px';
}
let toastT = null;
function toast(t, undo, label) { S.toast = { t, undo, label }; clearTimeout(toastT); toastT = setTimeout(() => { S.toast = null; renderOverlay(); }, undo ? 4000 : 2600); renderOverlay(); }

/* ---------- dictar y clasificar ---------- */
const cats = () => act(F().categorias.map(c => Object.assign({ activo: true }, c)));
const catOf = id => F().categorias.find(c => c.id === id);
const catName = p => (catOf(p.categoriaId) || {}).nombre || 'el catálogo';
const prodOf = id => F().productos.find(p => p.id === id);
function showWhere(p) {
  S.flash = p.id; render(true);
  setTimeout(() => { const b = document.querySelector(`.b[data-pid="${p.id}"]`); if (b) b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30);
  setTimeout(() => { if (S.flash === p.id) { S.flash = null; render(true); } }, 2600);
}
function vozAnalyze(text, mode) {
  const f = F();
  return V.parse(text, f.productos, supers()).map(it => {
    const sup = it.en ? V.findByName(supers(), it.en) : null;
    const name = sup || !it.en ? it.name : it.full;
    const per = it.para ? V.findByName(personas(), it.para) : null;
    const m = V.match(name, f.productos);
    const o = { name: cap(name), qty: it.qty, personaId: per ? per.id : '', superId: sup ? sup.id : '', skip: false, pid: '', options: [], isNew: false, cat: '', guess: false, known: false };
    if (m.exact) { o.pid = m.exact.id; o.known = true; if (mode === 'productos') o.skip = true; }
    else if (m.options.length) { o.options = m.options.map(p => p.id); if (mode === 'productos') o.isNew = true; }
    else o.isNew = true;
    const c = V.classify(name, cats(), f.productos);
    if (c.cat) { o.cat = c.cat.id; o.guess = true; }
    return o;
  });
}
// Dentro de Google, «Dictar» va directo a la página de dictado (allí sí hay micrófono)
function vozBtn(mode, label, style) {
  if (SRV) return `<a class="mic" style="text-decoration:none;${style}" href="${esc(vozOutUrl(mode))}">${label}</a>`;
  if (GAS && F().appUrl) return `<a class="mic" target="_top" style="text-decoration:none;${style}" href="${esc(vozOutUrl(mode))}">${label}</a>`;
  return `<button class="mic" style="${style}" data-act="voz" data-v="${mode}">${label}</button>`;
}
function vozOutUrl(mode) {
  const sh = mode ? { mode } : (S.sheet || {});
  // El catálogo va tras «#» (no sale del móvil): la página de dictado lo enseña mientras hablas
  const snap = cats().map(c => [c.nombre, c.color, act(F().productos).filter(p => p.categoriaId === c.id).map(p => { const r = inList(p.id); return r ? [p.nombre, (superById(r.superId) || {}).color || '#666', Number(r.cantidad) || 1] : [p.nombre]; })]);
  return VOZ_URL + '?modo=' + (sh.mode || 'lista') + '&texto=' + encodeURIComponent(sh.text || '') + '&vuelta=' + encodeURIComponent(SRV ? location.origin + location.pathname : (F().appUrl || '')) + '&v=' + VOZ_V + '#d=' + encodeURIComponent(JSON.stringify(snap)) + '&s=' + encodeURIComponent(JSON.stringify(supers().map(x => x.nombre)));
}
// Al volver de la página de dictado, la URL trae ?dictado=…&modo=…
let vozBack = null;
if (GAS && google.script.url) google.script.url.getLocation(loc => {
  const p = (loc && loc.parameter) || {};
  if (p.modo == null && p.dictado == null) return;
  vozBack = { mode: p.modo === 'productos' ? 'productos' : 'lista', text: p.dictado || '' };
  try { google.script.history.replace(null, {}, ''); } catch (_) {}
  openVozBack();
});
if (SRV) {
  const q = new URLSearchParams(location.search);
  if (q.has('modo') || q.has('dictado')) {
    vozBack = { mode: q.get('modo') === 'productos' ? 'productos' : 'lista', text: q.get('dictado') || '' };
    ['modo', 'dictado'].forEach(k => q.delete(k));
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
  }
}
function openVozBack() {
  if (!vozBack || !S.fam) return;
  const b = vozBack; vozBack = null;
  if (b.mode === 'productos') { S.editCat = true; S.view = 'catalog'; }
  if (!b.text.trim()) { render(); return; }
  S.sheet = { type: 'voz', mode: b.mode, step: 'input', text: b.text, items: [] };
  const items = vozAnalyze(b.text, b.mode);
  if (!items.length) { S.sheet = null; render(); toast('No he entendido ningún producto'); return; }
  S.sheet.items = items; S.sheet.step = 'review';
  // Sin dudas: se apunta directamente, sin confirmar
  if (!items.some(vozNeeds)) { render(); vozApply(); return; }
  render();
}
const vozNeeds = o => !o.skip && !o.pid && (!o.isNew || !o.cat);
function vVoz() {
  const sh = S.sheet, lista = sh.mode === 'lista';
  const title = lista ? 'Dictar la lista de la compra' : 'Dictar productos nuevos';
  if (sh.step === 'input') {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    return `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>${title}</h3>
      <textarea class="in" id="vozText" placeholder="${lista ? 'Por ejemplo: dos leches, pan, plátanos para Lucía y lejía en Lidl' : 'Por ejemplo: champú, merluza, papel de aluminio'}">${esc(sh.text)}</textarea>
      <div class="row" style="margin-top:10px">${GAS ? (F().appUrl ? `<a class="mic" id="vozOut" target="_top" style="margin:0;padding:10px 14px;text-decoration:none" href="${esc(vozOutUrl())}">🎤 Hablar</a>` : '') : SR ? `<button class="mic${sh.listening ? ' live' : ''}" style="margin:0;padding:10px 14px" data-act="vozMic">${sh.listening ? '● Escuchando…' : '🎤 Hablar'}</button>` : ''}<span style="flex:1"></span><button class="btn ghost" data-act="closeSheet">Cancelar</button><button class="btn pri" data-act="vozGo">Seguir</button></div>
      <p class="hint" style="text-align:left">Separa con comas o con «y». Si el botón Hablar no funciona, usa el micrófono del teclado.${lista ? ' Puedes decir cantidades, «para» alguien y «en» un súper.' : ''}</p></div></div>`;
  }
  // Solo se enseñan las dudas; al resolver una (o quitarla con ✕) desaparece
  const rows = sh.items.map((o, i) => {
    if (!vozNeeds(o)) return '';
    const p = o.pid ? prodOf(o.pid) : null;
    let st = '', body = '';
    const extra = [o.qty > 1 ? '×' + o.qty : '', o.personaId ? (personaById(o.personaId) || {}).nombre : '', o.superId ? (superById(o.superId) || {}).nombre : ''].filter(Boolean).join(' · ');
    if (p && o.known && !lista) st = `Ya está en ${esc(catName(p))}`;
    else if (p) st = `${o.known ? '' : 'Elegido · '}${esc(catName(p))}${extra ? ' · ' + esc(extra) : ''}`;
    else if (o.options.length && !o.isNew) {
      st = '¿Cuál?';
      body = `<div class="chips">${o.options.map(id => { const q = prodOf(id); return `<button class="ch" data-act="vozPick" data-i="${i}" data-v="${id}">${esc(q.nombre)}</button>`; }).join('')}<button class="ch" style="--c:var(--muted)" data-act="vozNew" data-i="${i}">Otro nuevo</button>${o.options.length > 1 ? `<button class="ch on" style="--c:var(--accent)" data-act="vozAll" data-i="${i}">Apuntar ${o.options.length === 2 ? 'los dos' : 'todos'}</button>` : ''}</div>`;
    } else {
      st = o.cat ? (o.guess ? 'Nuevo · lo pondría en' : 'Nuevo en') : '¿En qué categoría lo pongo?';
      if (o.options.length) st = `Parecido a ${esc(o.options.map(id => prodOf(id).nombre).join(', '))}. ` + st;
      body = `<div class="chips">${o.name.trim().split(/\s+/).length > 1 ? `<button class="ch on" style="--c:var(--accent)" data-act="vozSplit" data-i="${i}">Separar en ${o.name.trim().split(/\s+/).filter(w => !/^(de|del|la|el|y|con)$/i.test(w)).length}</button>` : ''}${cats().map(c => `<button class="ch${o.cat === c.id ? ' on' : ''}" style="--c:${c.color}" data-act="vozCat" data-i="${i}" data-v="${c.id}">${esc(c.nombre)}</button>`).join('')}${o.options.length && lista ? `<button class="ch" style="--c:var(--muted)" data-act="vozPick" data-i="${i}" data-v="${o.options[0]}">Usar ${esc(prodOf(o.options[0]).nombre)}</button>` : ''}</div>`;
    }
    const nm = p ? p.nombre : o.name;
    return `<div class="vr ask"><div class="vh"><b>${esc(nm)}</b><span class="st">${st}</span><button class="x" data-act="vozSkip" data-v="${i}" aria-label="No apuntar">✕</button></div>${body}</div>`;
  }).join('');
  const ok = sh.items.filter(o => !o.skip && !vozNeeds(o));
  const n = ok.length, ask = sh.items.filter(vozNeeds).length;
  const sum = ok.map(o => { const p = o.pid ? prodOf(o.pid) : null; return esc(p ? p.nombre : o.name) + (o.qty > 1 ? ' ×' + o.qty : '') + (!p ? ` <span style="color:var(--muted)">(nuevo, ${esc((catOf(o.cat) || {}).nombre || '')})</span>` : ''); }).join(' · ');
  return `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>${ask ? (ask === 1 ? 'Tengo una duda' : `Tengo ${ask} dudas`) : (lista ? 'Listo para apuntar' : 'Listo para añadir')}</h3>
    ${ask ? `<div class="vrows">${rows}</div>` : ''}
    ${n ? `<p style="margin:0 0 12px;font-size:calc(13px*var(--k))"><b>${lista ? 'Apunto' : 'Añado'}:</b> ${sum}</p>` : ''}
    <div class="row"><button class="btn ghost" data-act="vozBack">Volver</button><span style="flex:1"></span><button class="btn pri" data-act="vozOk"${n ? '' : ' disabled'}>${lista ? 'Apuntar' : 'Añadir'} ${n}</button></div></div></div>`;
}
function vozApply() {
  const sh = S.sheet, lista = sh.mode === 'lista';
  const doubt = sh.items.find(vozNeeds);
  if (doubt) { toast(`Falta elegir: ${doubt.name}`); return; }
  let added = 0, created = 0;
  sh.items.forEach(o => {
    if (o.skip) return;
    let pid = o.pid;
    if (!pid) {
      pid = uid('p'); created++;
      if (o.src && o.src.length) setTimeout(() => propLearn(o.src.filter(n => V.key(n) !== V.key(o.name)), pid), 0);
      const s0 = o.superId || (supers()[0] || {}).id || '';
      doOp({ op: 'addProduct', id: pid, nombre: cap(o.name), categoriaId: o.cat, superId: s0 });
    }
    if (!lista) return;
    const p = prodOf(pid), r = inList(pid); if (!p) return;
    const s = o.superId || (r ? r.superId : (superById(p.superId) || {}).id || '');
    doOp({ op: 'setItem', productoId: pid, cantidad: r ? Math.max(Number(r.cantidad) || 1, o.qty) : o.qty, personaId: o.personaId || (r ? r.personaId : ''), superId: s });
    if (o.superId && o.superId !== p.superId) doOp({ op: 'setProductSuper', productoId: pid, superId: o.superId });
    if (o.personaId && o.personaId !== p.personaId) doOp({ op: 'setProductPersona', productoId: pid, personaId: o.personaId });
    added++;
  });
  S.sheet = null; renderOverlay();
  toast(lista ? `${added} apuntado${added === 1 ? '' : 's'} en la lista${created ? ` (${created} nuevo${created === 1 ? '' : 's'} en el catálogo)` : ''}` : `${created} producto${created === 1 ? '' : 's'} añadido${created === 1 ? '' : 's'} al catálogo`);
}
/* ---------- propuesta de compra que llega desde Menús ----------
   Menús abre Cesta con #menus=<json> (tras «#», no pasa por el servidor):
   { de: 'Menús', vuelta: url, items: [{ n: 'Pechuga de pollo', q: 1, p: ['Pollo al curry'] }] }.
   Los productos quedan en amarillo en el catálogo: tocar quita/pone, «Apuntar» los pasa a la lista. */
function readPropHash() {
  const hm = location.hash.match(/[#&]menus=([^&]*)/); if (!hm) return false;
  let d = null; try { d = JSON.parse(decodeURIComponent(hm[1])); } catch (_) {}
  history.replaceState(null, '', location.pathname + location.search);
  if (!d || !Array.isArray(d.items) || !d.items.length) return false;
  LS.set('prop', { de: String(d.de || 'Menús').slice(0, 30), vuelta: /^https?:\/\//.test(d.vuelta || '') ? d.vuelta : '', items: d.items.slice(0, 200).map(i => ({ n: String(i.n || '').slice(0, 60), q: Math.max(1, Math.min(20, Number(i.q) || 1)), p: (Array.isArray(i.p) ? i.p : []).map(String).slice(0, 8) })).filter(i => i.n.trim()) });
  return true;
}
function propBuild() {
  const raw = LS.get('prop', null), f = F(); if (!raw || !f) return;
  if (raw.state) { const st0 = raw.state; delete raw.state; S.prop = { de: raw.de, vuelta: raw.vuelta, by: st0.by || {}, nuevos: st0.nuevos || [], fuera: st0.fuera || 0, saved: raw }; Object.keys(S.prop.by).forEach(k => { if (!prodOf(k)) delete S.prop.by[k]; }); return; }
  const by = {}, nuevos = [], eq = f.menusEq || {}; let fuera = 0;
  raw.items.forEach(i => {
    i = Object.assign({}, i, { n: limpiaProp(i.n) || i.n });
    if (esNoMenus(i.n)) { fuera++; return; }
    const k0 = V.key(i.n), pe = eq[k0] && prodOf(eq[k0]) && prodOf(eq[k0]).activo !== false ? prodOf(eq[k0]) : null;
    let m = pe ? { exact: pe, options: [] } : V.match(i.n, f.productos);
    // «Tomate rojo», «Lechuga iceberg»: si no hay nada, se prueba quitando palabras del final
    if (!m.exact && !m.options.length) { const w = i.n.trim().split(/\s+/); for (let n = w.length - 1; n >= 1 && !m.options.length; n--) { const m2 = V.match(w.slice(0, n).join(' '), f.productos); if (m2.exact) m = { exact: null, options: [m2.exact] }; } }
    // solo se adivina si el producto del catálogo está dentro del ingrediente («Pimiento verde» → Pimiento), no al revés («Tomate» ≠ Tomate frito)
    const kwi = V.key(i.n).split(' '), dentro = q => V.key(q.nombre).split(' ').every(w => kwi.includes(w));
    const p = m.exact || m.options.find(dentro) || null;
    if (p) {
      const o = by[p.id] || (by[p.id] = { pid: p.id, qty: 0, on: !inList(p.id), platos: [], guess: false, names: [] });
      if (!m.exact) o.guess = true;
      o.qty += i.q; i.p.forEach(x => { if (!o.platos.includes(x)) o.platos.push(x); }); o.names.push(i.n);
    } else {
      const k = V.key ? V.key(i.n) : i.n.toLowerCase();
      let o = nuevos.find(x => (V.key ? V.key(x.name) : x.name.toLowerCase()) === k);
      if (!o) { const c = V.classify(i.n, cats(), f.productos), pc = c.cat ? null : propCandidatos(i.n)[0]; o = { name: cap(i.n), qty: 0, on: true, platos: [], cat: c.cat ? c.cat.id : pc ? pc.categoriaId : '', names: [] }; nuevos.push(o); }
      if (!o.names.includes(i.n)) o.names.push(i.n);
      o.qty += i.q; i.p.forEach(x => { if (!o.platos.includes(x)) o.platos.push(x); });
    }
  });
  // por defecto 1 unidad: la cantidad de una receta (gramos) no es la de la compra
  Object.values(by).forEach(o => { o.qty = 1; });
  nuevos.forEach(o => { o.qty = 1; });
  S.prop = { de: raw.de, vuelta: raw.vuelta, by, nuevos, fuera, saved: raw };
  propSave();
}
function propSave() { if (S.prop) LS.set('prop', Object.assign({}, S.prop.saved, { state: { by: S.prop.by, nuevos: S.prop.nuevos, fuera: S.prop.fuera } })); }
// «Tomate rojo» → Tomate: fuera colores y estados que no cambian lo que se compra
function limpiaProp(n) {
  return String(n).replace(/\(.*?\)/g, ' ').replace(/\b(roj[oa]s?|amarill[oa]s?|morad[oa]s?|blanc[oa]s?|fresc[oa]s?|natural|firme|maduro?s?|cocid[oa]s?|sec[oa]s?|en polvo|al natural|en lata|de bote|troceado?s?|picad[oa]s?|rallad[oa]s?)\b/gi, ' ').replace(/\s+/g, ' ').trim();
}
// Lo que nunca se propone desde Menús (lo hay siempre en casa). Cada familia puede cambiar la lista en Ajustes.
const noMenus = () => (F() && F().menusNo) || MENUS_NO;
function esNoMenus(n) {
  const kw = V.key(n).split(' ');
  return noMenus().some(w => { const nw = V.key(w).split(' ').filter(Boolean); return nw.length && nw.every(x => kw.includes(x)); });
}
// Productos del catálogo que se parecen a un ingrediente: comparten alguna palabra («pechuga de pollo» → Filete de pollo)
function propCandidatos(name, sin) {
  const kw = V.key(name).split(' ').filter(w => w.length > 2);
  return act(F().productos).filter(p => p.id !== sin && V.key(p.nombre).split(' ').some(w => kw.includes(w))).slice(0, 8);
}
function propBusca(q, sin) {
  const k = V.key(q || ''); if (!k) return '';
  const ps = act(F().productos).filter(p => p.id !== sin && (V.key(p.nombre).includes(k) || V.strip(p.nombre).includes(V.strip(q)))).slice(0, 12);
  return ps.length ? ps.map(p => `<button class="ch" style="--c:${(superById(p.superId) || {}).color || 'var(--accent)'}" data-act="propEs" data-v="${p.id}">${esc(p.nombre)}</button>`).join('') : '<span class="hint" style="margin:0">No hay nada con ese nombre</span>';
}
function propLearn(names, pid) { const eq = F().menusEq || {}; names.forEach(n => { const k = V.key(n); if (k && eq[k] !== pid) doOp({ op: 'menusEq', k, pid }); }); }
function vPropItem() {
  const sh = S.sheet, P = S.prop; if (!P) return '';
  const o = sh.pid ? P.by[sh.pid] : P.nuevos[sh.i]; if (!o) return '';
  const names = o.names || [], cur = sh.pid ? prodOf(sh.pid) : null;
  const cands = propCandidatos(names.join(' ') || o.name, sh.pid);
  return `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>${esc(names.join(', ') || o.name)}</h3>
    <p class="hint" style="text-align:left;margin:0 0 10px">${o.platos.length ? 'Para ' + esc(o.platos.join(', ')) + '. ' : ''}${cur ? `Lo he puesto como <b>${esc(cur.nombre)}</b>.` : 'No está en el catálogo.'} Lo que elijas aquí lo recordaré para la próxima vez.</p>
    ${cands.length ? `<p class="st" style="margin:0 0 6px;font-weight:800">${cur ? '¿Mejor otro?' : '¿Es alguno de estos?'}</p><div class="chips" style="margin-bottom:12px">${cands.map(p => `<button class="ch" style="--c:${(superById(p.superId) || {}).color || 'var(--accent)'}" data-act="propEs" data-v="${p.id}">${esc(p.nombre)}</button>`).join('')}</div>` : ''}
    <input class="in" id="propQ" type="search" placeholder="Buscar otro en el catálogo (p. ej. bonito)" autocomplete="off" value="${esc(sh.q || '')}" style="width:100%;margin-bottom:8px">
    <div class="chips" id="propRes" style="margin-bottom:12px">${propBusca(sh.q, sh.pid)}</div>
    ${cur ? '' : `<p class="st" style="margin:0 0 6px;font-weight:800">Si es nuevo, ¿cómo lo llamo y en qué categoría?</p><input class="in" id="propNom" autocomplete="off" value="${esc(o.name)}" style="width:100%;margin-bottom:8px">`}
    ${cur ? '' : `<div class="chips" style="margin-bottom:12px">${cats().map(c => `<button class="ch${o.cat === c.id ? ' on' : ''}" style="--c:${c.color}" data-act="propCat" data-v="${c.id}">${esc(c.nombre)}</button>`).join('')}</div>`}
    <div class="row" style="flex-wrap:wrap"><button class="btn ghost" data-act="propNunca">🚫 No proponerlo nunca</button><span style="flex:1"></span><button class="btn ghost" data-act="propVez">${o.on ? 'Quitar esta vez' : 'Ponerlo'}</button><button class="btn pri" data-act="closeSheet">Listo</button></div></div></div>`;
}
function propOf(pid) { return S.prop && S.prop.by[pid]; }
function propCount() { return S.prop ? Object.values(S.prop.by).filter(o => o.on).length + S.prop.nuevos.filter(o => o.on).length : 0; }
function vPropBar() {
  if (!S.prop) return '';
  const n = propCount(), ya = Object.values(S.prop.by).filter(o => inList(o.pid)).length;
  return `<div class="propbar"><div class="pt">🍽 <b>Compra propuesta desde ${esc(S.prop.de)}</b><span>Lo que está en amarillo es lo que hace falta. Toca un producto para quitarlo o volver a ponerlo; mantenlo pulsado para cambiarlo por otro o no proponerlo nunca.${S.prop.fuera ? ` ${S.prop.fuera} de despensa (aceite, especias…) no los propongo.` : ''}${ya ? ` ${ya} ya ${ya === 1 ? 'estaba' : 'estaban'} en la lista.` : ''}</span></div>
    <div class="row">${S.prop.vuelta ? `<a class="btn ghost" href="${esc(S.prop.vuelta)}">‹ ${esc(S.prop.de)}</a>` : ''}<span style="flex:1"></span><button class="btn ghost" data-act="propNo">Descartar</button><button class="btn pri" data-act="propOk"${n ? '' : ' disabled'}>✓ Apuntar ${n}</button></div></div>`;
}
function vPropNew() {
  if (!S.prop || !S.prop.nuevos.length) return '';
  return `<div class="frame" style="--c:var(--hi)"><span class="frame-t">No están en el catálogo · toca para decidir</span><div class="bricks">${S.prop.nuevos.map((o, i) => `<button class="b${o.on ? ' dic' : ' dicno'}" data-act="propItem" data-i="${i}" title="${esc(o.platos.join(', '))}">${esc(o.name)}<span class="pl">${o.on ? '✓' : '+'}</span></button>`).join('')}</div></div>`;
}
function propEnd() { S.prop = null; LS.del('prop'); render(true); }
function propApply() {
  if (!S.prop) return;
  const items = [];
  Object.values(S.prop.by).forEach(o => { if (o.on && o.guess && o.names) propLearn(o.names, o.pid); });
  Object.values(S.prop.by).forEach(o => { if (o.on && prodOf(o.pid)) items.push({ name: prodOf(o.pid).nombre, qty: o.qty, personaId: '', superId: '', skip: false, pid: o.pid, options: [], isNew: false, cat: '', guess: false, known: true }); });
  S.prop.nuevos.forEach(o => {
    const ex = o.on && V.match(o.name, F().productos).exact;
    if (ex) { propLearn(o.names || [], ex.id); items.push({ name: ex.nombre, qty: o.qty, personaId: '', superId: '', skip: false, pid: ex.id, options: [], isNew: false, cat: '', guess: false, known: true }); o.on = false; }
  });
  S.prop.nuevos.forEach(o => { if (o.on) items.push({ src: o.names || [], name: o.name, qty: o.qty, personaId: '', superId: '', skip: false, pid: '', options: [], isNew: true, cat: o.cat, guess: !!o.cat }); });
  S.prop = null; LS.del('prop');
  if (!items.length) { render(true); return; }
  S.sheet = { type: 'voz', mode: 'lista', step: 'review', text: '', items };
  render(true);
  if (!items.some(vozNeeds)) vozApply();
}
let rec = null;
function stopRec() { if (rec) { try { rec.stop(); } catch (_) {} rec = null; } if (S.sheet) S.sheet.listening = false; }
function startRec() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (S.sheet.listening) { stopRec(); renderOverlay(); return; }
  if (!SR) { toast('Usa el micrófono del teclado para dictar'); return; }
  try {
    rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = false; rec.continuous = false;
    rec.onresult = e => {
      const t = Array.from(e.results).map(r => r[0].transcript).join(' ').trim(); if (!t || !S.sheet) return;
      S.sheet.text = (S.sheet.text.trim() ? S.sheet.text.trim().replace(/,$/, '') + ', ' : '') + t;
      const ta = document.getElementById('vozText'); if (ta) ta.value = S.sheet.text;
    };
    rec.onerror = e => { if (S.sheet) S.sheet.listening = false; renderOverlay(); toast(/not-allowed|service-not-allowed/.test(e.error) ? 'Aquí no me dejan usar el micrófono: usa el 🎤 del teclado' : 'No te he oído. Prueba otra vez o usa el 🎤 del teclado'); };
    rec.onend = () => { rec = null; if (S.sheet && S.sheet.listening) { S.sheet.listening = false; renderOverlay(); } };
    rec.start(); S.sheet.listening = true; renderOverlay();
  } catch (e) { toast('Usa el micrófono del teclado para dictar'); }
}
function clasificar() {
  const f = F(), moves = [];
  const no = LS.get('clasNo', {});
  act(f.productos).forEach(p => {
    const c = V.classify(p.nombre, cats(), []);
    // lo que ya rechazaste o dejaste donde estaba no se vuelve a proponer
    if (c.cat && c.cat.id !== p.categoriaId && !no[p.id + '>' + c.cat.id] && !no[p.id + '@' + p.categoriaId]) moves.push({ pid: p.id, to: c.cat.id, on: true });
  });
  if (!moves.length) { toast('Todo parece estar en su sitio'); return; }
  S.sheet = { type: 'clas', moves }; S.pop = null; renderOverlay();
}
function vClas() {
  const ms = S.sheet.moves, n = ms.filter(m => m.on).length;
  return `<div class="scrim" data-act="closeSheet"><div class="sheet" data-stop="1"><h3>Cambiaría de categoría</h3>
    <p class="hint" style="text-align:left;margin:0 0 10px">Quita con ✕ lo que no quieras mover, o toca otra categoría. Toca ✎ para cambiar un nombre.</p>
    <div class="chips" style="margin:0 0 12px">${cats().map(c => `<button class="ch" style="--c:${c.color}" data-act="clasRename" data-k="categorias" data-id="${c.id}">✎ ${esc(c.nombre)}</button>`).join('')}</div>
    <div class="vrows">${ms.map((m, i) => { const p = prodOf(m.pid); return `<div class="vr${m.on ? '' : ' skip'}"><div class="vh"><b><button class="x" style="color:inherit;font-size:inherit;padding:0" data-act="clasRename" data-k="productos" data-id="${p.id}">${esc(p.nombre)} ✎</button></b><span class="st">${esc(catName(p))} → ${esc((catOf(m.to) || {}).nombre)}</span><button class="x" data-act="clasToggle" data-v="${i}">${m.on ? '✕' : '↺'}</button></div>${m.on ? `<div class="chips">${cats().filter(c => c.id !== p.categoriaId).map(c => `<button class="ch${m.to === c.id ? ' on' : ''}" style="--c:${c.color}" data-act="clasCat" data-i="${i}" data-v="${c.id}">${esc(c.nombre)}</button>`).join('')}</div>` : ''}</div>`; }).join('')}</div>
    <div class="row"><button class="btn ghost" data-act="closeSheet">Cancelar</button><span style="flex:1"></span><button class="btn pri" data-act="clasOk">Mover ${n}</button></div></div></div>`;
}

/* ---------- acciones ---------- */
function addOne(p) {
  const r = inList(p.id);
  if (r) doOp({ op: 'setItem', productoId: p.id, cantidad: Number(r.cantidad) + 1, personaId: r.personaId, superId: r.superId });
  else {
    const s = superById(p.superId);
    const pe = personaById(p.personaId);
    doOp({ op: 'setItem', productoId: p.id, cantidad: 1, personaId: pe ? pe.id : '', superId: s ? s.id : '' });
  }
}
function openItemPop(p) { if (!inList(p.id)) addOne(p); S.pop = { type: 'item', id: p.id }; render(true); }
function itemOp(changes) {
  const r = inList(S.pop.id); if (!r) return;
  doOp(Object.assign({ op: 'setItem', productoId: r.productoId, cantidad: Number(r.cantidad), personaId: r.personaId, superId: r.superId }, changes));
}

const app = document.getElementById('app');
let lp = null, lpFired = false, tapT = null, tapId = null;
document.addEventListener('pointerdown', e => {
  lpFired = false;
  // En el catálogo y también en la Lista (para cambiar de súper, persona o cantidad)
  const b = e.target.closest('.b[data-pid], .b[data-buy]'); if (!b || S.editCat) return;
  const bid = b.dataset.pid || b.dataset.buy;
  if (b.dataset.buy && !inList(bid)) return;
  b.classList.add('press');
  const pid0 = e.pointerId, x0 = e.clientX, y0 = e.clientY;
  lp = setTimeout(() => {
    lpFired = true; b.classList.remove('press');
    const p = F().productos.find(x => x.id === bid); if (!p) return;
    clearTimeout(tapT); tapT = null;
    // En la Lista: al mantener pulsado el producto se "levanta"; si lo sueltas sin moverlo
    // se abre persona/súper/cantidad, y si lo arrastras puedes llevarlo a otro súper
    if (propOf(bid) && !b.dataset.buy) { S.sheet = { type: 'propItem', pid: bid }; renderOverlay(); try { navigator.vibrate && navigator.vibrate(15); } catch (_) {} return; }
    if (!can('pop')) { lpFired = false; return; }
    if (b.dataset.buy && can('ordenar')) { b.classList.add('lift'); drag = { pid: bid, el: b, x0, y0, started: false, id: pid0, list: true }; }
    else openItemPop(p);
    try { navigator.vibrate && navigator.vibrate(15); } catch (_) {}
  }, 450);
});
const cancelLp = () => { clearTimeout(lp); document.querySelectorAll('.b.press').forEach(x => x.classList.remove('press')); };
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, cancelLp));
document.addEventListener('scroll', cancelLp, true);
document.addEventListener('contextmenu', e => { if (e.target.closest('.b')) e.preventDefault(); });

document.addEventListener('click', e => {
  const f = F();
  const kb = e.target.closest('[data-kill]');
  if (kb) {
    const p = f.productos.find(x => x.id === kb.dataset.kill); if (!p) return;
    doOp({ op: 'removeProduct', productoId: p.id }); toast(`${p.nombre} quitado del catálogo`, () => doOp({ op: 'restoreProduct', productoId: p.id }));
    return;
  }
  if (dragJustEnded) { dragJustEnded = false; return; }
  const pb = e.target.closest('.b[data-pid]');
  if (pb) {
    if (lpFired) { lpFired = false; return; }
    const p = f.productos.find(x => x.id === pb.dataset.pid); if (!p) return;
    // En Organizar, tocar un producto (sin arrastrarlo) permite cambiarle el nombre
    if (S.editCat) { S.sheet = { type: 'rename', k: 'productos', id: p.id, nombre: p.nombre }; renderOverlay(); return; }
    // Propuesta de Menús: tocar un producto en amarillo lo quita (o lo vuelve a poner)
    const pr = propOf(p.id); if (pr) { pr.on = !pr.on; propSave(); render(true); return; }
    // Doble toque: si ya estaba marcado, lo desmarca; si no, abre persona/súper/cantidad
    if (tapT && tapId === p.id && (inList(p.id) ? can('desmarcar') : can('pop'))) { clearTimeout(tapT); tapT = null; if (inList(p.id)) { doOp({ op: 'removeItem', productoId: p.id }); toast(`${p.nombre} desmarcado`); } else openItemPop(p); return; }
    if (tapT) { clearTimeout(tapT); tapT = null; const q = f.productos.find(x => x.id === tapId); if (q) addOne(q); }
    tapId = p.id;
    tapT = setTimeout(() => { tapT = null; addOne(p); }, 260);
    return;
  }
  const bb = e.target.closest('.b[data-buy]');
  if (bb) {
    if (lpFired) { lpFired = false; return; }
    const r = rowOf(bb.dataset.buy); if (!r) return;
    const p = f.productos.find(x => x.id === r.productoId);
    const v = !r.comprado;
    doOp({ op: 'buy', productoId: r.productoId, value: v });
    if (v) toast(`${p.nombre} comprado`, () => doOp({ op: 'buy', productoId: r.productoId, value: false }));
    return;
  }
  const sb = e.target.closest('.b[data-set]');
  if (sb) { S.pop = { type: 'set', k: sb.dataset.set, id: sb.dataset.id }; S.adding = null; render(true); return; }

  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.classList.contains('scrim') && e.target.closest('[data-stop]')) return;
  const a = el.dataset.act, v = el.dataset.v;
  switch (a) {
    case 'theme': LS.set('theme', v); applyTheme(v); render(true); break;
    case 'soft': LS.set('soft', !!v); applySoft(!!v); render(true); break;
    case 'catMove': doOp({ op: 'moveCategory', id: el.dataset.id, dir: Number(v) }); break;
    case 'newCategory': S.sheet = { type: 'newCategory' }; renderOverlay(); break;
    case 'saveCategory': {
      const nm = document.getElementById('newCatName').value.trim(); if (!nm) return;
      if (f.categorias.some(c => c.nombre.toLowerCase() === nm.toLowerCase())) { toast('Ya hay una categoría con ese nombre'); return; }
      const used = f.categorias.map(c => c.color), CC = ['#4E9A2A', '#C94848', '#C48A1C', '#3D6FC2', '#1A8C93', '#7A5BD6', '#D9467A', '#8A6B4E', '#E08A1E', '#0E9AA7'];
      doOp({ op: 'addCategory', id: uid('c'), nombre: nm[0].toUpperCase() + nm.slice(1), color: CC.find(c => !used.includes(c)) || CC[0] });
      S.sheet = null; renderOverlay(); toast(`Categoría ${nm} añadida. Arrastra productos o toca «Clasificar».`); break;
    }
    case 'editCat': S.editCat = true; S.view = 'catalog'; S.pop = null; render(); break;
    case 'editDone': S.editCat = false; render(true); break;
    case 'size': LS.set('k', Number(v)); applySize(Number(v)); render(true); break;
    case 'retry': S.noauth = ''; S.err = ''; render(); refresh(); break;
    case 'wCreate': {
      const fam = (document.getElementById('wFam').value || '').trim(), yo = cap((document.getElementById('wYo').value || '').trim());
      if (!yo) { document.getElementById('wYo').focus(); toast('Escribe tu nombre'); return; }
      S.creating = true; S.err = ''; render();
      srvCreate(cap(fam) || 'Casa', yo, S.importData).then(() => {
        S.importData = null; LS.set('yo', yo); S.welcome = false; S.creating = false; S.pending = []; LS.set('pending', []);
        srvAdopt(); S.view = 'catalog'; render(); toast('¡Lista creada! Invita a tu familia desde Ajustes.');
      }).catch(e => { S.creating = false; S.err = e.message; render(); });
      return;
    }
    case 'invite': shareInvite(); break;
    case 'learnOk': if (el.classList.contains('scrim') && e.target !== el) return; LS.set('visto', Math.max(LS.get('visto', -1), (S.sheet && S.sheet.n) || 0)); S.sheet = null; renderOverlay(); break;
    case 'learnShow': S.sheet = { type: 'learn', n: learnLevel() }; renderOverlay(); break;
    case 'learnAll':
      if (!S.learnAllAsk) { S.learnAllAsk = true; render(true); setTimeout(() => { S.learnAllAsk = false; render(true); }, 4000); return; }
      S.learnAllAsk = false; LS.set('todo', true); render(true); toast('Ya tienes todas las funciones'); break;
    case 'plantilla':
      srvApi('plantilla', v ? { value: 1, data: templateData() } : { value: 0 }).then(r => { S.plantilla = r.plantilla; S.tplPushed = !!v; S.fam.plantilla = r.plantilla; LS.set('fam', S.fam); render(true); toast(v ? 'Las familias nuevas empezarán con tu catálogo, categorías y súpers (sin lo apuntado)' : 'Las familias nuevas empezarán con la lista de ejemplo'); })
        .catch(e => toast(e.message));
      break;
    case 'importNo': S.importData = null; S.sheet = null; renderOverlay(); break;
    case 'importYes': doOp({ op: 'importAll', data: S.importData }); S.importData = null; S.sheet = null; render(); toast('Lista traída de Google'); break;
    case 'toWeb': S.sheet = { type: 'toWeb' }; renderOverlay(); break;
    case 'toWebGo': {
      let u = (document.getElementById('webIn').value || '').trim(); if (!u) return;
      LS.set('web', u);
      if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      u = u.replace(/#.*$/, '').replace(/\/?(index\.html)?$/, '/');
      const pick = (arr, keys) => (arr || []).map(x => { const o = {}; keys.forEach(k => { if (x[k] !== undefined && x[k] !== null) o[k] = x[k]; }); return o; });
      const data = {
        nombre: f.nombre,
        categorias: pick(f.categorias, ['id', 'nombre', 'color', 'orden']),
        productos: pick(f.productos, ['id', 'nombre', 'categoriaId', 'superId', 'personaId', 'orden', 'activo']),
        personas: pick(f.personas, ['id', 'nombre', 'color', 'orden', 'activo']),
        supers: pick(f.supers, ['id', 'nombre', 'color', 'logo', 'orden', 'activo']),
        lista: pick(f.lista.filter(r => !r.comprado), ['productoId', 'cantidad', 'personaId', 'superId'])
      };
      window.open(u + '#importar=' + encodeURIComponent(JSON.stringify(data)), '_top');
      break;
    }
    case 'whoami': S.sheet = { type: 'whoami' }; renderOverlay(); break;
    case 'iam': LS.set('yo', v); S.user = { email: '', nombre: v }; S.sheet = null; render(true); toast('Hola, ' + v); break;
    case 'iamNew': {
      const n = cap((document.getElementById('yoName').value || '').trim()); if (!n) return;
      const ex = personas().find(p => V.key(p.nombre) === V.key(n));
      if (!ex) doOp({ op: 'upsertPersona', id: uid('pe'), nombre: n, color: PALETTE[personas().length % PALETTE.length] });
      LS.set('yo', ex ? ex.nombre : n); S.user = { email: '', nombre: LS.get('yo', '') }; S.sheet = null; render(true); toast('Hola, ' + LS.get('yo', ''));
      break;
    }
    case 'famRename': S.sheet = { type: 'famRename' }; renderOverlay(); break;
    case 'famSave': { const n = (document.getElementById('famIn').value || '').trim(); if (n) doOp({ op: 'renameFamily', nombre: n }); S.sheet = null; render(true); break; }
    case 'leave2': forgetFamily(''); break;
    case 'leave':
      if (!S.leaving) { S.leaving = true; render(true); setTimeout(() => { S.leaving = false; render(true); }, 4000); return; }
      S.leaving = false; forgetFamily(''); break;
    case 'view': S.editCat = false; S.view = v; S.pop = null; S.adding = null; render(); break;
    case 'closeSheet': { if (el.classList.contains('scrim') && e.target !== el) return; stopRec(); const wasProp = S.sheet && S.sheet.type === 'propItem'; S.sheet = (S.sheet && S.sheet.back) || null; if (wasProp) render(true); else renderOverlay(); break; }
    case 'closePop': S.pop = null; render(true); break;
    case 'setP': { const r = inList(S.pop.id), nv = r && r.personaId === v ? '' : v; itemOp({ personaId: nv }); doOp({ op: 'setProductPersona', productoId: S.pop.id, personaId: nv }); break; }
    case 'setS': itemOp({ superId: v }); doOp({ op: 'setProductSuper', productoId: S.pop.id, superId: v }); break;
    case 'inc': { const r = inList(S.pop.id); itemOp({ cantidad: Number(r.cantidad) + 1 }); break; }
    case 'dec': { const r = inList(S.pop.id); if (Number(r.cantidad) > 1) itemOp({ cantidad: Number(r.cantidad) - 1 }); break; }
    case 'removeItem': doOp({ op: 'removeItem', productoId: S.pop.id }); S.pop = null; render(true); break;
    case 'newProduct': S.sheet = { type: 'newProduct', cat: el.dataset.cat }; S.pop = null; renderOverlay(); break;
    case 'saveProduct': {
      const nm = document.getElementById('newName').value.trim(); if (!nm) return;
      const exists = V.match(nm, f.productos).exact;
      if (exists) {
        S.sheet = null; showWhere(exists);
        if (!S.editCat && !inList(exists.id)) toast(`${exists.nombre} ya está en ${catName(exists)}`, () => addOne(exists), 'Apuntar');
        else toast(`${exists.nombre} ya está en ${catName(exists)}`);
        return;
      }
      const id = uid('p'), s = supers()[0];
      doOp({ op: 'addProduct', id, nombre: cap(nm), categoriaId: S.sheet.cat, superId: s ? s.id : '' });
      S.sheet = null;
      if (S.editCat) { renderOverlay(); toast(`${cap(nm)} añadido al catálogo`); }
      else { addOne(f.productos.find(p => p.id === id)); toast(`${cap(nm)} añadido al catálogo y a la lista`); }
      break;
    }
    case 'pickColor': { const x = f[S.pop.k].find(y => y.id === S.pop.id); doOp(Object.assign({ op: S.pop.k === 'personas' ? 'upsertPersona' : 'upsertSuper' }, x, { color: v })); break; }
    case 'rename': { const x = f[S.pop.k].find(y => y.id === S.pop.id); S.sheet = { type: 'rename', k: S.pop.k, id: x.id, nombre: x.nombre }; S.pop = null; render(true); break; }
    case 'clasRename': { const k = el.dataset.k, x = f[k].find(y => y.id === el.dataset.id); if (!x) return; S.sheet = { type: 'rename', k, id: x.id, nombre: x.nombre, back: S.sheet }; renderOverlay(); break; }
    case 'saveRename': {
      const nm = document.getElementById('renameIn').value.trim(); if (!nm) return;
      const k = S.sheet.k, x = f[k].find(y => y.id === S.sheet.id);
      if (k === 'productos') doOp({ op: 'renameProduct', productoId: x.id, nombre: cap(nm) });
      else if (k === 'categorias') doOp({ op: 'renameCategory', id: x.id, nombre: cap(nm) });
      else doOp(Object.assign({ op: k === 'personas' ? 'upsertPersona' : 'upsertSuper' }, x, { nombre: nm }));
      S.sheet = S.sheet.back || null; render(true); break;
    }
    case 'del': {
      if (S.pop.k === 'supers' && supers().length < 2) { toast('Tiene que quedar al menos un súper'); return; }
      S.pop.confirm = true; renderOverlay(); break;
    }
    case 'delOk': {
      const k = S.pop.k, x = f[k].find(y => y.id === S.pop.id);
      if (k === 'personas') doOp({ op: 'removePersona', id: x.id });
      else doOp({ op: 'removeSuper', id: x.id, moveTo: supers().find(s => s.id !== x.id).id });
      S.pop = null; render(true); toast(`${x.nombre} quitado`); break;
    }
    case 'adding': S.adding = el.dataset.k; S.pop = null; render(true); break;
    case 'addOk': {
      const k = el.dataset.k, inp = document.getElementById('new-' + k), nm = inp.value.trim();
      S.adding = null;
      if (k === 'menusNo') { if (nm) doOp({ op: 'menusNo', w: nm.toLowerCase(), on: true }); else render(true); break; }
      if (nm) {
        const used = act(f[k]).map(x => x.color), color = PALETTE.find(c => !used.includes(c)) || PALETTE[0];
        const shop = k === 'supers' ? Object.keys(SHOPS).find(x => V.key(SHOPS[x].n) === V.key(nm)) : null;
        const brand = k === 'supers' ? Object.keys(BRANDS).find(x => V.key(BRANDS[x].n) === V.key(nm)) : null;
        doOp(k === 'personas' ? { op: 'upsertPersona', id: uid('pe'), nombre: nm, color }
          : { op: 'upsertSuper', id: uid('s'), nombre: cap(nm), color: brand ? BRANDS[brand].c : shop ? SHOPS[shop].c : color, logo: brand || (shop ? SHOPS[shop].e : '') });
      } else render(true);
      break;
    }
    case 'addBrand': {
      const old = f.supers.find(s => s.logo === v && s.activo === false);
      doOp({ op: 'upsertSuper', id: old ? old.id : uid('s'), nombre: BRANDS[v].n, color: BRANDS[v].c, logo: v });
      S.adding = null; render(true); break;
    }
    case 'addShop': {
      const sh = SHOPS[v], old = f.supers.find(s => s.activo === false && V.key(s.nombre) === V.key(sh.n));
      doOp({ op: 'upsertSuper', id: old ? old.id : uid('s'), nombre: sh.n, color: sh.c, logo: sh.e });
      S.adding = null; render(true); break;
    }
    case 'voz': S.sheet = { type: 'voz', mode: v, step: 'input', text: '', items: [] }; S.pop = null; renderOverlay(); break;
    case 'vozMic': startRec(); break;
    case 'vozGo': {
      const ta = document.getElementById('vozText'); if (ta) S.sheet.text = ta.value;
      stopRec();
      const items = vozAnalyze(S.sheet.text, S.sheet.mode);
      if (!items.length) { toast('No he entendido ningún producto'); return; }
      S.sheet.items = items; S.sheet.step = 'review';
      if (!items.some(vozNeeds)) { vozApply(); break; }
      renderOverlay(); break;
    }
    case 'vozBack': S.sheet.step = 'input'; renderOverlay(); break;
    case 'vozSkip': { const o = S.sheet.items[Number(v)]; o.skip = !o.skip; renderOverlay(); break; }
    case 'vozPick': { const o = S.sheet.items[Number(el.dataset.i)]; o.pid = v; o.isNew = false; renderOverlay(); break; }
    case 'vozSplit': {
      const k = Number(el.dataset.i), o = S.sheet.items[k], f2 = F();
      const parts = o.name.trim().split(/\s+/).filter(w => !/^(de|del|la|el|y|con)$/i.test(w));
      S.sheet.items.splice(k, 1, ...parts.map(w => {
        const m = V.match(w, f2.productos), c = V.classify(w, cats(), f2.productos);
        return Object.assign({}, o, { name: cap(w), qty: 1, pid: m.exact ? m.exact.id : '', known: !!m.exact, options: [], isNew: !m.exact, cat: c.cat ? c.cat.id : '', guess: !!c.cat });
      }));
      if (!S.sheet.items.some(vozNeeds)) { vozApply(); break; }
      renderOverlay(); break;
    }
    case 'vozAll': {
      const k = Number(el.dataset.i), o = S.sheet.items[k];
      S.sheet.items.splice(k, 1, ...o.options.map(id => Object.assign({}, o, { pid: id, options: [], isNew: false, known: true, name: prodOf(id).nombre })));
      renderOverlay(); break;
    }
    case 'vozNew': { const o = S.sheet.items[Number(el.dataset.i)]; o.pid = ''; o.isNew = true; renderOverlay(); break; }
    case 'vozCat': { const o = S.sheet.items[Number(el.dataset.i)]; o.cat = v; o.guess = false; renderOverlay(); break; }
    case 'vozOk': vozApply(); break;
    case 'propItem': S.sheet = { type: 'propItem', i: Number(el.dataset.i) }; renderOverlay(); break;
    case 'propEs': {
      const sh = S.sheet, P = S.prop, o = sh.pid ? P.by[sh.pid] : P.nuevos[sh.i]; if (!o) break;
      const names = o.names && o.names.length ? o.names : [o.name];
      if (sh.pid) delete P.by[sh.pid]; else P.nuevos.splice(sh.i, 1);
      const t = P.by[v] || (P.by[v] = { pid: v, qty: 1, on: true, platos: [], guess: false, names: [] });
      t.on = true; o.platos.forEach(x => { if (!t.platos.includes(x)) t.platos.push(x); }); names.forEach(n => { if (!t.names.includes(n)) t.names.push(n); });
      propLearn(names, v); propSave(); S.sheet = null; render(true); toast(`Apuntado: ${names.join(', ')} = ${prodOf(v).nombre}`); break;
    }
    case 'propCat': { const o = S.prop.nuevos[S.sheet.i]; if (o) { o.cat = v; o.on = true; propSave(); S.sheet = null; render(true); } break; }
    case 'propVez': { const sh = S.sheet, o = sh.pid ? S.prop.by[sh.pid] : S.prop.nuevos[sh.i]; if (o) { o.on = !o.on; propSave(); } S.sheet = null; render(true); break; }
    case 'propNunca': {
      const sh = S.sheet, P = S.prop, o = sh.pid ? P.by[sh.pid] : P.nuevos[sh.i]; if (!o) break;
      const names = o.names && o.names.length ? o.names : [o.name];
      names.forEach(n => doOp({ op: 'menusNo', w: n.toLowerCase(), on: true }));
      if (sh.pid) delete P.by[sh.pid]; else P.nuevos.splice(sh.i, 1);
      P.fuera = (P.fuera || 0) + names.length; propSave(); S.sheet = null; render(true);
      toast(`${names.join(', ')}: no lo propondré más`, () => names.forEach(n => doOp({ op: 'menusNo', w: n.toLowerCase(), on: false }))); break;
    }
    case 'noMenusQuitar': doOp({ op: 'menusNo', w: v, on: false }); toast(`«${v}» se podrá proponer otra vez`); break;
    case 'olvidarEq': doOp({ op: 'menusEqAll' }); toast('Equivalencias olvidadas'); break;
    case 'propNo': propEnd(); toast('Propuesta descartada'); break;
    case 'propOk': propApply(); break;
    case 'clasificar': clasificar(); break;
    case 'superMove': doOp({ op: 'swapSupers', a: el.dataset.id, b: el.dataset.o }); break;
    case 'buyAll': {
      const sid = el.dataset.id;
      const rs = f.lista.filter(r => !r.comprado && f.productos.some(p => p.id === r.productoId && p.activo !== false) && (!sid || (superById(r.superId) || {}).id === sid));
      if (!rs.length) return;
      rs.forEach(r => doOp({ op: 'buy', productoId: r.productoId, value: true }));
      toast(`${rs.length} comprado${rs.length === 1 ? '' : 's'}`, () => rs.forEach(r => doOp({ op: 'buy', productoId: r.productoId, value: false })));
      break;
    }
    case 'emptyBought': {
      // Quita de la lista lo ya comprado (tachado); lo pendiente se queda
      const rs = f.lista.filter(r => r.comprado).map(r => Object.assign({}, r));
      if (!rs.length) return;
      rs.forEach(r => doOp({ op: 'removeItem', productoId: r.productoId }));
      toast(`Lista vaciada: ${rs.length} quitado${rs.length === 1 ? '' : 's'}`, () => rs.forEach(r => { doOp({ op: 'setItem', productoId: r.productoId, cantidad: Number(r.cantidad) || 1, personaId: r.personaId, superId: r.superId }); doOp({ op: 'buy', productoId: r.productoId, value: true }); }));
      break;
    }
    case 'pickEmoji': { const x = f.supers.find(y => y.id === S.pop.id); if (x) doOp(Object.assign({ op: 'upsertSuper' }, x, { logo: v || '' })); break; }
    case 'newSuper': S.sheet = { type: 'newSuper', item: S.pop && S.pop.id }; S.pop = null; render(true); break;
    case 'nsPick': case 'nsSave': {
      let spec;
      if (a === 'nsSave') { const nm = (document.getElementById('nsName') || {}).value; if (!nm || !nm.trim()) return; spec = { nombre: cap(nm.trim()) }; }
      else spec = BRANDS[v] ? { nombre: BRANDS[v].n, color: BRANDS[v].c, logo: v } : { nombre: SHOPS[v].n, color: SHOPS[v].c, logo: SHOPS[v].e };
      const old = f.supers.find(x => V.key(x.nombre) === V.key(spec.nombre));
      const used = supers().map(x => x.color);
      const id = old ? old.id : uid('s');
      doOp({ op: 'upsertSuper', id, nombre: spec.nombre, color: spec.color || (old && old.color) || PALETTE.find(c => !used.includes(c)) || PALETTE[0], logo: spec.logo || (old && old.logo) || '' });
      const it = S.sheet.item; S.sheet = null;
      if (it && inList(it)) { const r = inList(it); doOp({ op: 'setItem', productoId: it, cantidad: Number(r.cantidad), personaId: r.personaId, superId: id }); doOp({ op: 'setProductSuper', productoId: it, superId: id }); S.pop = { type: 'item', id: it }; }
      render(true); toast(`${spec.nombre} añadido`); break;
    }
    case 'clearMarks': {
      // Desmarca lo apuntado (todo o una categoría). Se puede deshacer.
      const cid = el.dataset.id;
      const rows = f.lista.filter(r => !r.comprado && f.productos.some(p => p.id === r.productoId && p.activo !== false && (!cid || p.categoriaId === cid))).map(r => clone(r));
      if (!rows.length) return;
      rows.forEach(r => doOp({ op: 'removeItem', productoId: r.productoId }));
      const c = cid ? catOf(cid) : null;
      toast(`${rows.length} desmarcado${rows.length === 1 ? '' : 's'}${c ? ' en ' + c.nombre : ''}`, () => rows.forEach(r => doOp({ op: 'setItem', productoId: r.productoId, cantidad: r.cantidad, personaId: r.personaId, superId: r.superId })));
      break;
    }
    case 'clasToggle': {
      const m = S.sheet.moves[Number(v)], no = LS.get('clasNo', {}), p = prodOf(m.pid);
      no[m.pid + '>' + m.to] = 1; if (p) no[m.pid + '@' + p.categoriaId] = 1; LS.set('clasNo', no);
      S.sheet.moves.splice(Number(v), 1);
      if (!S.sheet.moves.length) { S.sheet = null; toast('No queda nada por cambiar'); }
      renderOverlay(); break;
    }
    case 'clasCat': { const m = S.sheet.moves[Number(el.dataset.i)]; m.to = v; m.on = true; renderOverlay(); break; }
    case 'clasOk': {
      const ms = S.sheet.moves.filter(m => m.on && m.to);
      ms.forEach(m => doOp({ op: 'moveProduct', productoId: m.pid, categoriaId: m.to }));
      S.sheet = null; renderOverlay(); toast(ms.length ? `${ms.length} producto${ms.length > 1 ? 's' : ''} cambiado${ms.length > 1 ? 's' : ''} de categoría` : 'No he movido nada'); break;
    }
    case 'undo': if (S.toast && S.toast.undo) { const u = S.toast.undo; S.toast = null; u(); } break;
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.id) return;
  const id = e.target.id;
  const map = { newName: 'saveProduct', renameIn: 'saveRename', newCatName: 'saveCategory', nsName: 'nsSave' };
  if (id === 'vozText') return;
  const act = map[id] || (id.startsWith('new-') ? 'addOk' : null);
  if (act) { const b = document.querySelector(`[data-act="${act}"]`); b && b.click(); }
});
window.addEventListener('resize', placePop);
document.addEventListener('input', e => {
  if (e.target.id === 'propQ' && S.sheet) { S.sheet.q = e.target.value; const r = document.getElementById('propRes'); if (r) r.innerHTML = propBusca(S.sheet.q, S.sheet.pid); }
  if (e.target.id === 'propNom' && S.sheet && S.prop) { const o = S.prop.nuevos[S.sheet.i]; if (o && e.target.value.trim()) { o.name = cap(e.target.value.trim()); propSave(); } }
  if (e.target.id === 'vozText' && S.sheet) { S.sheet.text = e.target.value; const a = document.getElementById('vozOut'); if (a) a.href = vozOutUrl(); }
  if (e.target.id === 'newName') {
    const h = document.getElementById('dupHint'); if (!h) return;
    const nm = e.target.value.trim(), m = nm.length > 1 ? V.match(nm, F().productos) : { exact: null, options: [] };
    const p = m.exact || (m.options.length === 1 ? m.options[0] : null);
    h.hidden = !p; if (p) h.textContent = m.exact ? `${p.nombre} ya está en ${catName(p)}` : `Parecido: ${p.nombre} (en ${catName(p)})`;
  }
});

/* ---------- arrastrar productos entre categorías (modo Organizar) ---------- */
let drag = null, dragJustEnded = false, scrollT = null;
document.addEventListener('pointerdown', e => {
  if (!S.editCat || e.target.closest('[data-kill]')) return;
  const b = e.target.closest('.b.kill[data-pid]'); if (!b) return;
  drag = { pid: b.dataset.pid, el: b, x0: e.clientX, y0: e.clientY, started: false, id: e.pointerId };
});
document.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.started) {
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
    drag.started = true;
    const r = drag.el.getBoundingClientRect();
    drag.dx = drag.x0 - r.left; drag.dy = drag.y0 - r.top;
    drag.ghost = drag.el.cloneNode(true); drag.ghost.classList.add('drag-ghost');
    document.body.appendChild(drag.ghost); drag.el.classList.add('dragging');
  }
  e.preventDefault();
  drag.ghost.style.left = (e.clientX - drag.dx) + 'px'; drag.ghost.style.top = (e.clientY - drag.dy) + 'px';
  document.querySelectorAll('.frame.drop').forEach(x => x.classList.remove('drop'));
  const fr = document.elementFromPoint(e.clientX, e.clientY); const frame = fr && fr.closest(drag.list ? '.frame[data-super]' : '.frame[data-cat]');
  if (frame) frame.classList.add('drop');
  const sc = document.querySelector('.screen'); clearInterval(scrollT);
  if (sc) { const H = window.innerHeight; const v = e.clientY < 90 ? -12 : e.clientY > H - 110 ? 12 : 0; if (v) scrollT = setInterval(() => { sc.scrollTop += v; }, 16); }
}, { passive: false });
function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  clearInterval(scrollT);
  const d = drag; drag = null;
  if (d.list) d.el.classList.remove('lift');
  if (!d.started) {
    if (d.list && e && e.type === 'pointerup') { const p = F().productos.find(x => x.id === d.pid); if (p) openItemPop(p); }
    return;
  }
  dragJustEnded = true; setTimeout(() => { dragJustEnded = false; }, 300);
  d.ghost.remove(); d.el.classList.remove('dragging');
  document.querySelectorAll('.frame.drop').forEach(x => x.classList.remove('drop'));
  if (d.list) {
    const fr = e && document.elementFromPoint(e.clientX, e.clientY); const frame = fr && fr.closest('.frame[data-super]');
    const r = rowOf(d.pid), p = F().productos.find(x => x.id === d.pid);
    const sid = frame && frame.dataset.super;
    if (r && p && sid && (superById(r.superId) || {}).id !== sid) {
      doOp({ op: 'setItem', productoId: p.id, cantidad: Number(r.cantidad), personaId: r.personaId, superId: sid });
      doOp({ op: 'setProductSuper', productoId: p.id, superId: sid });
      toast(`${p.nombre} → ${(superById(sid) || {}).nombre || ''}`);
    }
    return;
  }
  const fr = e && document.elementFromPoint(e.clientX, e.clientY); const frame = fr && fr.closest('.frame[data-cat]');
  const p = F().productos.find(x => x.id === d.pid);
  if (frame && p && frame.dataset.cat !== p.categoriaId) {
    const c = F().categorias.find(x => x.id === frame.dataset.cat);
    doOp({ op: 'moveProduct', productoId: p.id, categoriaId: frame.dataset.cat });
    toast(`${p.nombre} → ${c ? c.nombre : ''}`);
  }
}
document.addEventListener('touchmove', e => { if (drag && drag.list) e.preventDefault(); }, { passive: false });
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);

if ((DEMO || SRV) && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
})();
