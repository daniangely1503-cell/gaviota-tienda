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

  /* ---------- swatch de tono (colores aproximados) ---------- */
  const RAMP = ['#f6dcc6', '#ecc8a6', '#dcae86', '#c48f64', '#a06c45', '#74482b']; // base/polvo #1 → #6
  const BLUSH = ['#f6b8c8', '#f7a27f', '#f27c6b', '#e5485f', '#c42e5e', '#8a3354']; // rubor: rosa suave, durazno, coral, fresa, frambuesa, ciruela
  const SPECIAL = [[/juicy peach/, '#f79a78'], [/rose pout/, '#d9718c']];
  const isBlush = p => !!p && /blush|rubor/.test(norm(p.nombre + ' ' + p.categoria));
  const NAMED = [
    [/porcel|ivory|marfil/, '#f7e3cf'], [/vainill|vanill|light|claro/, '#f1d6bb'], [/beige|nude|natural|sand|arena/, '#e2bf98'],
    [/honey|miel|golden|medium|medio/, '#d3a36e'], [/caramel|tan|toffee/, '#b97f4c'], [/bronz|bronce|almond|almendra/, '#9c6a3f'],
    [/moch|moca|cocoa|cacao|chocolat|espresso|dark|oscuro|marron|brown|cafe/, '#6b4129'],
    [/fucsi|fuchs|magent/, '#e6177a'], [/rosa|pink|rose/, '#f08cb4'], [/coral|durazno|peach/, '#f28a72'], [/rojo|red|cereza|cherry/, '#c8102e'],
    [/vino|wine|burgund|berry|ciruela|plum/, '#7a1f3d'], [/morado|purple|lila|lilac|violet/, '#8e5ba8'],
    [/negro|black/, '#141012'], [/blanc|white/, '#fbfbfb'], [/dorad|gold/, '#d4a63a'], [/platead|silver|plata/, '#c9c9cf'],
    [/transparent|clear|cristal|gloss/, 'linear-gradient(135deg,#fff,#f4e6ee)']
  ];
  const swatch = (t, p) => {
    const n = norm(t), ramp = isBlush(p) ? BLUSH : RAMP;
    const sp = SPECIAL.find(([re]) => re.test(n));
    if (sp) return { c: sp[1], k: 'Color aproximado' };
    if (!n || /^(unico|uno|universal|n\/?a|-)$/.test(n)) return { c: 'conic-gradient(var(--fucsia),var(--dorado-2),var(--rosa),var(--fucsia))', k: 'Tono único' };
    const hit = NAMED.find(([re]) => re.test(n));
    if (hit) return { c: hit[1], k: 'Color aproximado' };
    const d = n.match(/\d+/), i = d ? parseInt(d[0], 10) : 0;
    if (i >= 1 && i <= ramp.length) return { c: ramp[i - 1], k: 'Color aproximado' };
    return { c: '', k: 'Color aproximado (tono sin vista previa)' };
  };
  const swHTML = (t, p) => { const s = swatch(t, p); return '<span class="sw' + (s.c ? '' : ' sw-x') + '" title="' + s.k + '" aria-hidden="true"' + (s.c ? ' style="--sw:' + s.c + '"' : '') + '></span>'; };
  const setSw = (el, t, p) => { const s = swatch(t, p); el.className = 'sw' + (s.c ? '' : ' sw-x'); el.title = s.k; el.style.setProperty('--sw', s.c || ''); };

  /* ---------- render ---------- */
  const ph = p => '<div class="ph"><b>' + esc(p.marca || 'Gaviota') + '</b><span>' + esc(p.categoria || 'Maquillaje') + '</span></div>';

  function card(p, i) {
    const media = p.imagen
      ? '<img src="' + esc(p.imagen) + '" alt="' + esc(p.nombre) + '" loading="lazy" decoding="async" width="400" height="400">'
      : ph(p);
    const tone = p.tonos.length > 1
      ? '<label class="tone">' + swHTML(p.tonos[0], p) + '<span class="sr-only">Tono</span><select>' + p.tonos.map(t => '<option>' + esc(t) + '</option>').join('') + '</select></label>'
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
    const term = norm(q.value), marca = marcaSel.value;
    const browsing = term || cat || marca;
    const res = browsing
      ? products.filter(p => (!cat || p.categoria === cat) && (!marca || p.marca === marca) &&
          (!term || norm([p.nombre, p.marca, p.categoria, p.tonos.join(' ')].join(' ')).includes(term)))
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
    setSw(sel.parentNode.querySelector('.sw'), sel.value, products.find(x => x.id === sel.closest('.prod').dataset.id));
  });
  grid.addEventListener('click', e => {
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
