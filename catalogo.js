/* Gaviota · Catálogo en vivo (Google Sheets CSV) + carrito WhatsApp */
(() => {
  const CSV = 'https://docs.google.com/spreadsheets/d/1WYttyzYlvqNu8cxO2kSajXXcV5P3tvAk_NWk7Cpfars/gviz/tq?tqx=out:csv&sheet=Hoja%201';
  const WA = '584243661496';
  const KEY = 'gaviota-cart';
  const $ = s => document.querySelector(s);
  const grid = $('#cat-grid'), info = $('#cat-info'), q = $('#cat-q'), chips = $('#cat-chips'), marcaSel = $('#cat-marca');
  const cartDlg = $('#cart'), list = $('#cart-list'), count = $('#cart-count'), totalEl = $('#cart-total'), units = $('#cart-units'), send = $('#cart-send');

  let products = [], cat = '', cart = load();

  /* ---------- utilidades ---------- */
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const yes = v => ['si', 's', 'yes', 'y', 'true', 'verdadero', '1', 'x', 'disponible', 'ok'].includes(norm(v));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);
  const money = n => '$' + n.toFixed(2);
  const price = v => { const n = parseFloat(String(v).replace(/[^\d.,]/g, '').replace(',', '.')); return isFinite(n) ? n : null; };
  const tones = v => String(v || '').split(/[,;|/]/).map(t => t.trim()).filter(Boolean);
  const img = u => {
    u = (u || '').trim();
    const m = u.match(/drive\.google\.com\/.*(?:\/d\/|id=)([\w-]{20,})/);
    return m ? 'https://lh3.googleusercontent.com/d/' + m[1] : u;
  };

  function parseCSV(txt) {
    txt = txt.replace(/^﻿/, '');
    const first = txt.split('\n')[0];
    const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : (first.includes('\t') && !first.includes(',') ? '\t' : ',');
    const rows = []; let row = [], f = '', inQ = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (inQ) {
        if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else inQ = false; }
        else f += c;
      } else if (c === '"') inQ = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
      else if (c !== '\r') f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    const head = (rows.shift() || []).map(h => norm(h).replace(/\(.*?\)|[^a-z0-9]/g, ''))
      .map(h => ({ producto: 'nombre', tonos: 'tono', categorias: 'categoria', marcas: 'marca', precios: 'precio', imagenes: 'imagen', foto: 'imagen', stock: 'disponible', disponibilidad: 'disponible', destacados: 'destacado' }[h] || h));
    return rows.filter(r => r.some(x => x.trim())).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  }

  /* ---------- carga ---------- */
  async function init() {
    info.textContent = 'Cargando catálogo…';
    // 1) Google Sheets en vivo · 2) proxy CORS · 3) copia local catalogo.csv (opcional)
    const sources = [CSV.trim(), 'https://corsproxy.io/?url=' + encodeURIComponent(CSV.trim()), './catalogo.csv'];
    let txt = null;
    for (const url of sources) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) { console.error('[Catálogo] HTTP ' + res.status + ' ' + res.statusText + ' →', url); continue; }
        const body = await res.text();
        if (/^\s*</.test(body)) { console.error('[Catálogo] La respuesta es HTML, no CSV (¿hoja no publicada?) →', url); continue; }
        txt = body; console.info('[Catálogo] Cargado desde', url); break;
      } catch (e) { console.error('[Catálogo] Error de red/CORS →', url, e); }
    }
    try {
      if (txt == null) throw new Error('Ninguna fuente devolvió CSV válido');
      const rows = parseCSV(txt);
      const miss = ['id', 'nombre', 'categoria', 'marca', 'tono', 'precio', 'disponible', 'destacado', 'imagen'].filter(k => rows.length && !(k in rows[0]));
      if (miss.length) console.error('[Catálogo] Faltan columnas:', miss.join(', '));
      const hasDisp = rows.length && 'disponible' in rows[0];
      products = rows.filter(p => p.nombre && (!hasDisp || yes(p.disponible))).map(p => ({
        id: p.id || p.nombre, nombre: p.nombre, categoria: p.categoria, marca: p.marca,
        tonos: tones(p.tono), precio: price(p.precio), destacado: yes(p.destacado), imagen: img(p.imagen)
      }));
      // Asignación automática de color a cada tono (producto → marca → general → neutro)
      const sinColor = [];
      products.forEach(p => {
        p.sw = Object.fromEntries(p.tonos.map(t => [t, swatch(t, p)]));
        p.tonos.forEach(t => { if (!p.sw[t].c) sinColor.push(p.nombre + ' → ' + t); });
      });
      if (sinColor.length) console.info('[Catálogo] Tonos sin color registrado (se muestran neutros):', sinColor);
      console.info('[Catálogo] Filas:', rows.length, '· disponibles:', products.length, '· destacados:', products.filter(p => p.destacado).length);
      buildFilters();
      render();
    } catch (e) {
      console.error('[Catálogo]', e);
      info.innerHTML = 'No pudimos cargar el catálogo ahora mismo. <a href="https://wa.me/' + WA + '?text=' + encodeURIComponent('Hola Gaviota, quiero ver el catálogo') + '" target="_blank" rel="noopener">Pídelo por WhatsApp</a>.';
    }
  }

  function buildFilters() {
    const uniq = k => [...new Set(products.map(p => p[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    chips.innerHTML = '<button type="button" class="fchip on" data-cat="">Destacados</button>' +
      uniq('categoria').map(c => '<button type="button" class="fchip" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('');
    marcaSel.innerHTML = '<option value="">Todas las marcas</option>' + uniq('marca').map(m => '<option>' + esc(m) + '</option>').join('');
  }

  /* ---------- colores de tonos (diccionario editable) ----------
     Gaby solo escribe los tonos en la columna "tono" del Sheet, separados por comas.
     Aquí se guardan los HEX de los tonos YA conocidos. Para añadir uno nuevo:
       'Nombre del producto (tal cual en el Sheet)': { 'Tono': '#HEX', ... }
     · Mayúsculas, tildes, "#", "Tono" y ceros a la izquierda dan igual ("#2" = "2" = "Tono 02").
     · La clave puede ser el nombre del producto, "Marca Producto" o solo la Marca (vale para toda la marca).
     · Orden automático: 1) TONOS del producto/marca · 2) TONOS_GENERALES · 3) respaldo neutro.
     · Un tono que no esté en ninguno se muestra solo con su nombre, sin círculo de color (nunca se inventa). */
  const TONOS = {
    'Polvo Suelto Premium': { '#1': '#f6dcc6', '#2': '#ecc8a6', '#3': '#dcae86', '#4': '#c48f64', '#5': '#a06c45' },
    'Compacto Sport':       { '#2': '#ecc8a6', '#3': '#dcae86', '#4': '#c48f64' },
    'Cream Blush':          { '#1': '#f6b8c8', '#2': '#f7a27f', '#3': '#f27c6b', '#4': '#e5485f', '#5': '#c42e5e', '#6': '#8a3354' },
    'Jelly Glaze':          { 'Juicy Peach': '#f79a78', 'Rose Pout': '#d9718c' },
    /* ↓ Colores tomados de las cartas de tonos de la carpeta tonos-gaviota/ (muestreo de píxeles) */
    'Corrector Liquido':    { 'Honey': '#e1c9b1', 'Beige': '#d9b792', 'Ivory': '#c29f83', 'Carmel': '#c3966d' },        // Correctores en el orden honey, beige, ivory, carmel.jpeg
    'Base Matte':           { '#1': '#dfc4b1', '#2': '#e1cdb2', '#3': '#dbb797', '#4': '#e8caa4', '#5': '#d2b597', '#6': '#cfa380', '#7': '#80593c' }, // based matte tonos.jpeg
    'Base Velvet Touch':    { '#1': '#f5bc99', '#2': '#e3a67a', '#3': '#e4a57c', '#4': '#b27644', '#5': '#d8ab81', '#6': '#bb884f', '#7': '#dda06a', '#8': '#7b5733' }, // base velvet dolce tonos.jpeg
    'Blush Mamol':          { 'Picante': '#dd8d98', 'Toffe': '#e39d84' },                                             // Blush marmol dolce ….jpeg
    'Compacto Doble Funcion Salome': { '#1': '#cf9f6e', '#2': '#ba8f5e', '#3': '#c79455', '#4': '#c7915d', '#5': '#cf9f6c', '#6': '#b98152', '#7': '#a17550' }, // compacto doble salome tonos.jpeg
    'Drops Tint Max Gloe':  { '#1': '#d2323c', '#2': '#da324c', '#3': '#c81324', '#4': '#b42d45', '#5': '#a12b2d', '#6': '#9f1626' }, // drops tint max glow.jpeg
    'Labial Liquido Glos Hidratante': { '#11': '#ca4f2a', '#12': '#b20b18' },                                      // glos anyeluz 11 y 12.jpeg
    'Lip Glos Con Color':   { 'D3': '#f4b9a7' },                                                                      // TONO D3 lip glos con color dolce bella.jpeg
    'Labial Kissing':       { '#1': '#994332', '#2': '#b05445', '#3': '#87473d', '#4': '#d75054', '#5': '#bc453d', '#6': '#5e2129' }, // tonos labial kissing aria.jpeg
    'Lip Oil Glos Salome':  { '#1': '#f7f5f0', '#2': '#c39682', '#3': '#e89694', '#4': '#9d5961', '#5': '#7a495f', '#6': '#753336' }  // Tonos lip oil glos salome.jpeg
  };
  // Alias por si se corrige la ortografía del nombre en el Sheet
  TONOS['Blush Marmol'] = TONOS['Blush Mamol'];
  TONOS['Drops Tint Max Glow'] = TONOS['Drops Tint Max Gloe'];
  /* Tonos con NOMBRE ya conocidos del catálogo, válidos para cualquier producto que use ese nombre.
     Los números (#1, #2…) NO van aquí: cada producto tiene su propia escala. */
  const TONOS_GENERALES = {
    'Honey': '#e1c9b1', 'Beige': '#d9b792', 'Ivory': '#c29f83', 'Carmel': '#c3966d',
    'Juicy Peach': '#f79a78', 'Rose Pout': '#d9718c',
    // Colores básicos (respaldo cuando el producto no tiene carta en tonos-gaviota/). Tildes y mayúsculas dan igual: "Marrón" = "marron"
    'Rojo': '#c8102e', 'Marron': '#6b4226', 'Negro': '#1a1a1a',
    'Blanco': '#f7f5f0', 'Rosado': '#f4a7c0'
  };
  const txtKey = s => norm(s).replace(/\s+/g, ' ');
  const toneKey = t => txtKey(t).replace(/^(?:tonos?|tone|n[°º.]?|no\.)\s*(?=#?\s*\d)/, '').replace(/#/g, '').trim().replace(/^0+(?=\d)/, '');
  const mapTonos = m => Object.fromEntries(Object.entries(m).map(([t, c]) => [toneKey(t), c]));
  const DICT = Object.fromEntries(Object.entries(TONOS).map(([k, m]) => [txtKey(k), mapTonos(m)]));
  const GENERAL = mapTonos(TONOS_GENERALES);
  const swatch = (t, p) => {
    const k = toneKey(t);
    if (!k || /^(unico|uno|universal|n\/?a|-)$/.test(k)) return { c: 'conic-gradient(var(--fucsia),var(--dorado-2),var(--rosa),var(--fucsia))', k: 'Tono único' };
    // 1) producto / marca exactos
    const claves = p ? [p.marca + ' ' + p.nombre, p.nombre, p.id, p.marca].filter(Boolean).map(txtKey) : [];
    let c = null;
    for (const ck of claves) if (DICT[ck] && DICT[ck][k]) { c = DICT[ck][k]; break; }
    // 2) diccionario general · 3) respaldo neutro (sin color)
    c = c || GENERAL[k];
    return c ? { c, k: 'Tono ' + t } : { c: '', k: '' };
  };
  const swOf = (t, p) => (p && p.sw && p.sw[t]) || swatch(t, p);
  const swHTML = (t, p) => { const s = swOf(t, p); return '<span class="sw' + (s.c ? '' : ' sw-x') + '"' + (s.k ? ' title="' + esc(s.k) + '"' : '') + ' aria-hidden="true"' + (s.c ? ' style="--sw:' + s.c + '"' : '') + '></span>'; };
  const setSw = (el, t, p) => { const s = swOf(t, p); el.className = 'sw' + (s.c ? '' : ' sw-x'); el.title = s.k; el.style.setProperty('--sw', s.c || ''); };
  // Fila de bolitas: solo los tonos con color conocido (los demás siguen disponibles en el desplegable)
  const swRow = p => {
    const dots = p.tonos.filter(t => swOf(t, p).c).map(t =>
      '<button type="button" class="sw-dot' + (t === p.tonos[0] ? ' on' : '') + '" data-t="' + esc(t) + '" title="' + esc(t) + '" aria-label="Tono ' + esc(t) + '" aria-pressed="' + (t === p.tonos[0]) + '" style="--sw:' + swOf(t, p).c + '"></button>');
    return dots.length ? '<div class="sw-row" role="group" aria-label="Tonos disponibles">' + dots.join('') + '</div>' : '';
  };
  function pickTone(el, t) {
    const p = products.find(x => x.id === el.dataset.id), sel = el.querySelector('.tone select');
    if (sel) { sel.value = t; setSw(sel.parentNode.querySelector('.sw'), t, p); }
    el.querySelectorAll('.sw-dot').forEach(d => { const on = d.dataset.t === t; d.classList.toggle('on', on); d.setAttribute('aria-pressed', on); });
  }

  /* ---------- render ---------- */
  const ph = p => '<div class="ph"><b>' + esc(p.marca || 'Gaviota') + '</b><span>' + esc(p.categoria || 'Maquillaje') + '</span></div>';

  function card(p, i) {
    const media = p.imagen
      ? '<img src="' + esc(p.imagen) + '" alt="' + esc(p.nombre) + '" loading="lazy" decoding="async" width="400" height="400">'
      : ph(p);
    const tone = p.tonos.length > 1
      ? '<label class="tone">' + swHTML(p.tonos[0], p) + '<span class="sr-only">Tono</span><select>' + p.tonos.map(t => '<option>' + esc(t) + '</option>').join('') + '</select></label>' + swRow(p)
      : p.tonos.length ? '<span class="tone-one">' + swHTML(p.tonos[0], p) + 'Tono: ' + esc(p.tonos[0]) + '</span>' : '';
    return '<article class="prod" data-id="' + esc(p.id) + '" style="--i:' + (i % 8) + '">' +
      '<div class="prod-media">' + media + (p.destacado ? '<span class="star">✦ Top</span>' : '') + '</div>' +
      '<div class="prod-body">' +
        '<small>' + esc([p.marca, p.categoria].filter(Boolean).join(' · ')) + '</small>' +
        '<h3>' + esc(p.nombre) + '</h3>' + tone +
        '<div class="prod-foot"><b>' + (p.precio != null ? money(p.precio) : 'Consultar') + '</b>' +
        '<button type="button" class="add" aria-label="Añadir ' + esc(p.nombre) + ' al carrito">+ Añadir</button></div>' +
      '</div></article>';
  }

  function render() {
    // Búsqueda: texto plano, máx. 80 caracteres, espacios colapsados; nunca se inserta como HTML
    const term = norm(String(q.value || '').slice(0, 80)).replace(/\s+/g, ' '), marca = marcaSel.value;
    const browsing = term || cat || marca;
    // Solo campos públicos del catálogo: nombre, marca, categoría y tonos
    const res = browsing
      ? products.filter(p => (!cat || p.categoria === cat) && (!marca || p.marca === marca) &&
          (!term || norm([p.nombre, p.marca, p.categoria, p.tonos.join(' ')].join(' ')).replace(/\s+/g, ' ').includes(term)))
      : products.filter(p => p.destacado);
    grid.innerHTML = res.map(card).join('');
    grid.querySelectorAll('.prod img').forEach(im => im.addEventListener('error', () => {
      const p = products.find(x => x.id === im.closest('.prod').dataset.id);
      im.outerHTML = ph(p);
    }, { once: true }));
    info.textContent = res.length
      ? (browsing ? res.length + (res.length === 1 ? ' producto encontrado' : ' productos encontrados') : 'Nuestros destacados de temporada ✨')
      : (browsing ? 'Sin resultados. Prueba con otra palabra o categoría.' : 'Pronto tendremos destacados. Usa el buscador para ver todo el catálogo.');
    requestAnimationFrame(() => grid.classList.add('show'));
  }

  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 180); });
  marcaSel.addEventListener('change', render);
  chips.addEventListener('click', e => {
    const b = e.target.closest('.fchip'); if (!b) return;
    cat = b.dataset.cat;
    chips.querySelectorAll('.fchip').forEach(x => x.classList.toggle('on', x === b));
    render();
  });
  $('#cat-reset').addEventListener('click', () => {
    q.value = ''; marcaSel.value = ''; cat = '';
    chips.querySelectorAll('.fchip').forEach((x, i) => x.classList.toggle('on', i === 0));
    render();
  });
  grid.addEventListener('change', e => {
    const sel = e.target.closest('.tone select'); if (!sel) return;
    pickTone(sel.closest('.prod'), sel.value);
  });
  grid.addEventListener('click', e => {
    const d = e.target.closest('.sw-dot'); if (d) { pickTone(d.closest('.prod'), d.dataset.t); return; }
    const b = e.target.closest('.add'); if (!b) return;
    const el = b.closest('.prod'), p = products.find(x => x.id === el.dataset.id);
    const sel = el.querySelector('select');
    add(p, sel ? sel.value : (p.tonos[0] || ''));
    b.textContent = '✓ Añadido'; b.classList.add('ok');
    setTimeout(() => { b.textContent = '+ Añadir'; b.classList.remove('ok'); }, 1200);
  });

  /* ---------- carrito ---------- */
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} }

  function add(p, tono) {
    const key = p.id + '|' + tono, it = cart.find(x => x.key === key);
    if (it) it.qty++;
    else cart.push({ key, id: p.id, nombre: p.nombre, marca: p.marca, tono, precio: p.precio, qty: 1 });
    update(true);
  }

  function update(bump) {
    save();
    const n = cart.reduce((s, x) => s + x.qty, 0);
    const total = cart.reduce((s, x) => s + (x.precio || 0) * x.qty, 0);
    count.textContent = n; count.hidden = !n;
    if (bump) { count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump'); }
    units.textContent = n + (n === 1 ? ' producto' : ' productos');
    totalEl.textContent = money(total);
    list.innerHTML = cart.length ? cart.map((x, i) =>
      '<li class="cart-item" data-i="' + i + '"><div><b>' + esc(x.nombre) + '</b><small>' +
      esc([x.marca, x.tono && 'Tono: ' + x.tono].filter(Boolean).join(' · ')) + '</small></div>' +
      '<button type="button" class="cart-del" data-a="del">Eliminar</button>' +
      '<div class="qty"><button type="button" data-a="-" aria-label="Restar">−</button><span>' + x.qty +
      '</span><button type="button" data-a="+" aria-label="Sumar">+</button></div>' +
      '<span class="cart-sub">' + (x.precio != null ? money(x.precio * x.qty) : 'Consultar') + '</span></li>').join('')
      : '<li class="cart-empty">Tu carrito está vacío 🎁<a href="#catalogo" class="btn btn-fucsia btn-sm" data-a="close">Ver catálogo</a></li>';
    const msg = ['Hola Gaviota 💖, quiero hacer este pedido:', '']
      .concat(cart.map(x => '• ' + x.qty + ' x ' + x.nombre + (x.marca ? ' (' + x.marca + ')' : '') + (x.tono ? ' – Tono: ' + x.tono : '') +
        (x.precio != null ? ' = ' + money(x.precio * x.qty) : '')))
      .concat(['', 'Subtotal: ' + money(total), '¿Me confirman disponibilidad y envío?']).join('\n');
    send.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(msg);
    send.setAttribute('aria-disabled', String(!cart.length));
  }

  list.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'close') { cartDlg.close(); return; }
    const i = +b.closest('.cart-item').dataset.i;
    if (b.dataset.a === '+') cart[i].qty++;
    if (b.dataset.a === '-') cart[i].qty--;
    if (b.dataset.a === 'del' || cart[i].qty < 1) cart.splice(i, 1);
    update();
  });
  $('#cart-open').addEventListener('click', () => { cartDlg.showModal(); document.body.classList.add('cart-open'); });
  $('#cart-close').addEventListener('click', () => cartDlg.close());
  $('#cart-clear').addEventListener('click', () => { cart = []; update(); });
  cartDlg.addEventListener('close', () => document.body.classList.remove('cart-open'));
  cartDlg.addEventListener('click', e => { if (e.target === cartDlg) cartDlg.close(); });

  update();
  init();
})();
