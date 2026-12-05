/* ============================================================
   InstrumenPoche Web — moteur de rendu
   Quadrillages, objets géométriques, instruments virtuels.
   ============================================================ */
"use strict";

const TAU = Math.PI * 2;
const MM = 3.8;                       // pixels par millimètre
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

/* ---------- coordonnées locales d'un instrument ---------- */
function toLocal(inst, wx, wy) {
  const c = Math.cos(-inst.angle), s = Math.sin(-inst.angle);
  const dx = wx - inst.x, dy = wy - inst.y;
  return { x: (c * dx - s * dy) * (inst.flip || 1), y: s * dx + c * dy };
}
function toWorld(inst, lx, ly) {
  lx *= (inst.flip || 1);
  const c = Math.cos(inst.angle), s = Math.sin(inst.angle);
  return { x: inst.x + c * lx - s * ly, y: inst.y + s * lx + c * ly };
}
function distToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - x1) * dx + (py - y1) * dy) / L2 : 0;
  t = clamp(t, 0, 1);
  return { d: dist(px, py, x1 + t * dx, y1 + t * dy), t };
}
function projOnSeg(px, py, x1, y1, x2, y2, extra = 0) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - x1) * dx + (py - y1) * dy) / L2 : 0;
  const L = Math.sqrt(L2) || 1;
  t = clamp(t, -extra / L, 1 + extra / L);
  return { x: x1 + t * dx, y: y1 + t * dy, t };
}
function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const neg = (d1 < 0) || (d2 < 0) || (d3 < 0);
  const pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
  return !(neg && pos);
}

/* ============================================================
   Quadrillages de la feuille
   ============================================================ */
function drawGrid(ctx, w, h, type) {
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  if (type === "carreaux") {
    gridLines(ctx, w, h, 5 * MM, "#bcd2e8", true);
    gridLines(ctx, w, h, 20 * MM, "#8fb4d8", false);
  } else if (type === "seyes") {
    // grands carreaux Seyès ~8 mm avec réglure horizontale
    const g = 8 * MM;
    ctx.strokeStyle = "#9fc2e0"; ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += g) line(ctx, x, 0, x, h);
    for (let y = 0; y <= h; y += g) line(ctx, 0, y, w, y);
    ctx.strokeStyle = "#d4e4f2"; ctx.lineWidth = 0.6;
    for (let y = g / 4; y <= h; y += g / 4) line(ctx, 0, y, w, y);
  } else if (type === "millimetre") {
    gridLines(ctx, w, h, 2 * MM, "#f0c9c9", true);
    gridLines(ctx, w, h, 10 * MM, "#dfa0a0", false);
    gridLines(ctx, w, h, 50 * MM, "#c87878", false);
  } else if (type === "repere") {
    gridLines(ctx, w, h, 10 * MM, "#e2e8ef", true);
    const cx = w / 2, cy = h / 2;
    ctx.strokeStyle = "#333"; ctx.lineWidth = 1.4; ctx.fillStyle = "#333";
    arrow(ctx, 12, cy, w - 8, cy); arrow(ctx, cx, h - 12, cx, 8);
    ctx.font = "11px Arial"; ctx.textAlign = "center";
    for (let x = cx + 10 * MM; x < w - 15; x += 10 * MM) tickX(ctx, x, cy);
    for (let x = cx - 10 * MM; x > 15; x -= 10 * MM) tickX(ctx, x, cy);
    for (let y = cy - 10 * MM; y > 15; y -= 10 * MM) tickY(ctx, cx, y);
    for (let y = cy + 10 * MM; y < h - 15; y += 10 * MM) tickY(ctx, cx, y);
    ctx.fillText("O", cx - 9, cy + 13);
    ctx.fillText("x", w - 14, cy - 6);
    ctx.fillText("y", cx + 10, 14);
  }
  ctx.restore();
}
function gridLines(ctx, w, h, step, color, thin) {
  ctx.strokeStyle = color; ctx.lineWidth = thin ? 0.5 : 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 0; y <= h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
}
function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function arrow(ctx, x1, y1, x2, y2) {
  line(ctx, x1, y1, x2, y2);
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 8 * Math.cos(a - .4), y2 - 8 * Math.sin(a - .4));
  ctx.lineTo(x2 - 8 * Math.cos(a + .4), y2 - 8 * Math.sin(a + .4));
  ctx.closePath(); ctx.fill();
}
function tickX(ctx, x, y) { line(ctx, x, y - 4, x, y + 4); }
function tickY(ctx, x, y) { line(ctx, x - 4, y, x + 4, y); }

/* ============================================================
   Objets géométriques tracés sur la feuille
   ============================================================ */
const INK = "#20355e";
function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
/* ----- Texte enrichi : mini-markup de type LaTeX dessiné sur le canvas -----
   \frac{n}{d}   fraction empilée (numérateur, barre, dénominateur)
   \sqrt{x}      racine carrée (surd)
   ^{..} ou ^x   exposant          _{..} ou _x  indice
   \boxed{x}     encadré
   \widehat{ABC} chapeau d'angle (aussi \hat{A})
   \color{#c00}{texte} texte coloré
   \( \) \[ \] $$ et \left \right : délimiteurs ignorés
   commandes symboles usuelles (\times \div \pi \pm \le \ge \approx \ne \cdot °…)
*/
var RT_SYMBOLS = {
  times: "×", div: "÷", cdot: "·", pm: "±", mp: "∓", approx: "≈", neq: "≠",
  ne: "≠", le: "≤", leq: "≤", ge: "≥", geq: "≥", lt: "<", gt: ">",
  infty: "∞", degree: "°", circ: "°", prime: "′", angle: "∠",
  pi: "π", alpha: "α", beta: "β", gamma: "γ", delta: "δ", theta: "θ",
  lambda: "λ", mu: "μ", rho: "ρ", sigma: "σ", phi: "φ", omega: "ω",
  Delta: "Δ", Omega: "Ω", Sigma: "Σ", Pi: "Π", perp: "⊥", parallel: "∥",
  cong: "≅", sim: "∼", in: "∈", subset: "⊂", rightarrow: "→",
  leftarrow: "←", to: "→", mid: "|", propto: "∝", emptyset: "∅"
};

// Lit un groupe {…} en suivant l'imbrication des accolades.
// s[i] doit être '{' ; retourne { inner, end } ou null.
function rtReadBrace(s, i) {
  if (s[i] !== "{") return null;
  var depth = 0;
  for (var j = i; j < s.length; j++) {
    if (s[j] === "{") depth++;
    else if (s[j] === "}" && --depth === 0) return { inner: s.slice(i + 1, j), end: j + 1 };
  }
  return { inner: s.slice(i + 1), end: s.length };
}

// Découpe la chaîne en jetons {k:'t'|'frac'|'sqrt'|'box'|'sup'|'sub', v/n/d}
function rtTokens(s) {
  var toks = [], buf = "", i = 0;
  function flush() { if (buf) { toks.push({ k: "t", v: buf }); buf = ""; } }
  function braceAfter(keyword) {          // lit {…} juste après \keyword
    var j = i + keyword.length;
    var g = rtReadBrace(s, j);
    if (g) { i = g.end; return g.inner; }
    return null;
  }
  while (i < s.length) {
    if (s.slice(i, i + 5) === "\\frac" || s.slice(i, i + 6) === "\\dfrac") {
      var n = braceAfter(s.slice(i, i + 6) === "\\dfrac" ? "\\dfrac" : "\\frac");
      var d = n !== null ? braceAfter("") : null;   // i pointe déjà après n
      // astuce : braceAfter("") doit lire depuis la position courante
      if (n !== null && d !== null) { flush(); toks.push({ k: "frac", n: n, d: d }); continue; }
      buf += "\\frac"; i += 5; continue;
    }
    if (s.slice(i, i + 5) === "\\sqrt") {
      var v = braceAfter("\\sqrt");
      if (v !== null) { flush(); toks.push({ k: "sqrt", v: v }); continue; }
      buf += "\\sqrt"; i += 5; continue;
    }
    if (s.slice(i, i + 6) === "\\color") {
      var cc = braceAfter("\\color");
      var cv = cc !== null ? braceAfter("") : null;
      if (cc !== null && cv !== null) { flush(); toks.push({ k: "col", c: cc, v: cv }); continue; }
      buf += "\\color"; i += 6; continue;
    }
    if (s.slice(i, i + 8) === "\\widehat" || s.slice(i, i + 4) === "\\hat") {
      var kw = s.slice(i, i + 8) === "\\widehat" ? "\\widehat" : "\\hat";
      var hv = braceAfter(kw);
      if (hv !== null) { flush(); toks.push({ k: "hat", v: hv }); continue; }
      buf += kw; i += kw.length; continue;
    }
    if (s.slice(i, i + 6) === "\\boxed") {
      var b = braceAfter("\\boxed");
      if (b !== null) { flush(); toks.push({ k: "box", v: b }); continue; }
      buf += "\\boxed"; i += 6; continue;
    }
    if (s[i] === "^" || s[i] === "_") {
      var kind = s[i] === "^" ? "sup" : "sub";
      var g2 = rtReadBrace(s, i + 1);
      flush();
      if (g2) { toks.push({ k: kind, v: g2.inner }); i = g2.end; }
      else { toks.push({ k: kind, v: s[i + 1] || "" }); i += 2; }
      continue;
    }
    if (s[i] === "\\") {
      var m = /^\\([a-zA-Z]+)/.exec(s.slice(i));
      if (m) {
        var name = m[1];
        if (name === "left" || name === "right") { i += m[0].length; continue; } // délimiteur
        if (RT_SYMBOLS[name] !== undefined) { flush(); toks.push({ k: "t", v: RT_SYMBOLS[name] }); }
        i += m[0].length; continue;                       // commande inconnue : on la masque
      }
      // \( \) \[ \]  : délimiteurs -> ignorés ; \; \, \! : espace fine
      if (/^\\[()\[\]{}|]/.test(s.slice(i))) {
        var c = s[i + 1];
        if (c === "|" || c === "{" || c === "}") { flush(); toks.push({ k: "t", v: c }); }
        i += 2; continue;
      }
      if (/^\\[,;!\s]/.test(s.slice(i))) { flush(); toks.push({ k: "t", v: " " }); i += 2; continue; }
      buf += "\\"; i++; continue;
    }
    if (s.slice(i, i + 2) === "$$") { i += 2; continue; }
    buf += s[i]; i++;
  }
  flush();
  return toks;
}

// Dessine ou mesure la suite de jetons à la baseline (x,y), taille fs.
// Retourne la largeur occupée. draw=false : mesure seule.
function rtExec(ctx, s, x, y, fs, draw) {
  var toks = rtTokens(s), cx = x;
  for (var i = 0; i < toks.length; i++) {
    var t = toks[i];
    if (t.k === "t") {
      ctx.font = fs + "px Georgia";
      if (draw) ctx.fillText(t.v, cx, y);
      cx += ctx.measureText(t.v).width;
    } else if (t.k === "frac") {
      var sub = fs * 0.78;
      var wn = rtExec(ctx, t.n, 0, 0, sub, false);
      var wd = rtExec(ctx, t.d, 0, 0, sub, false);
      var w = Math.max(wn, wd) + fs * 0.4;
      var barY = y - fs * 0.34;
      if (draw) {
        ctx.lineWidth = Math.max(1.2, fs * 0.07);
        ctx.beginPath(); ctx.moveTo(cx, barY); ctx.lineTo(cx + w, barY); ctx.stroke();
        rtExec(ctx, t.n, cx + (w - wn) / 2, barY - fs * 0.16, sub, true);
        rtExec(ctx, t.d, cx + (w - wd) / 2, barY + fs * 0.16 + sub * 1.05, sub, true);
      }
      cx += w;
    } else if (t.k === "sup" || t.k === "sub") {
      var fsub = fs * 0.72;
      var dy = t.k === "sup" ? -fs * 0.45 : fs * 0.3;
      cx += rtExec(ctx, t.v, cx, y + dy, fsub, draw);
    } else if (t.k === "sqrt") {
      var sub2 = fs * 0.9;
      var wi = rtExec(ctx, t.v, 0, 0, sub2, false);
      var hook = fs * 0.5;
      ctx.font = fs + "px Georgia";
      if (draw) {
        ctx.fillText("√", cx, y);
        var topY = y - fs * 0.95;
        ctx.lineWidth = Math.max(1.1, fs * 0.05);
        ctx.beginPath(); ctx.moveTo(cx + hook - 3, topY); ctx.lineTo(cx + hook + wi + 3, topY); ctx.stroke();
        rtExec(ctx, t.v, cx + hook, y, sub2, true);
      }
      cx += hook + wi + 4;
    } else if (t.k === "col") {
      var fs0 = ctx.fillStyle, ss0 = ctx.strokeStyle;
      if (draw) { ctx.fillStyle = t.c; ctx.strokeStyle = t.c; }
      cx += rtExec(ctx, t.v, cx, y, fs, draw);
      if (draw) { ctx.fillStyle = fs0; ctx.strokeStyle = ss0; }
    } else if (t.k === "hat") {
      var wh = rtExec(ctx, t.v, cx, y, fs, draw);
      if (draw) {
        var hy = y - fs * 0.8;
        ctx.lineWidth = Math.max(1, fs * 0.06);
        ctx.beginPath(); ctx.moveTo(cx + 1, hy); ctx.lineTo(cx + wh / 2, hy - fs * 0.24); ctx.lineTo(cx + wh - 1, hy); ctx.stroke();
      }
      cx += wh;
    } else if (t.k === "box") {
      var wi2 = rtExec(ctx, t.v, cx + fs * 0.15, y, fs, draw);
      var wb = wi2 + fs * 0.3;
      if (draw) { ctx.lineWidth = Math.max(1.1, fs * 0.06); ctx.strokeRect(cx, y - fs * 0.95, wb, fs * 1.35); }
      cx += wb;
    }
  }
  return cx - x;
}

// Interligne : plus grand si le texte contient une fraction.
function rtLineHeight(str, fs) {
  return fs * (/\\d?frac/.test(str) ? 2.1 : 1.35);
}
// Point d'entrée : dessine le texte enrichi (« \n » = retour à la ligne),
// retourne la largeur de la ligne la plus longue.
function drawRichText(ctx, str, x, y, fs) {
  ctx.textAlign = "left";
  var lines = String(str).split("\n"), lh = rtLineHeight(str, fs), w = 0;
  for (var i = 0; i < lines.length; i++) w = Math.max(w, rtExec(ctx, lines[i], x, y + i * lh, fs, true));
  return w;
}
// Mesure sans dessiner.
function measureRichText(ctx, str, fs) {
  var lines = String(str).split("\n"), w = 0;
  for (var i = 0; i < lines.length; i++) w = Math.max(w, rtExec(ctx, lines[i], 0, 0, fs, false));
  return w;
}
// Hauteur ajoutée par les lignes après la première.
function richTextExtraHeight(str, fs) {
  return (String(str).split("\n").length - 1) * rtLineHeight(str, fs);
}

function drawObjects(ctx, objects) {
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const o of objects) if (!o.hidden) drawObject(ctx, o);   // hidden : masqué par une étape hideObj
  ctx.restore();
}
function drawObject(ctx, o, frac = 1) {   // état du contexte isolé (pointillés, épaisseur)
  ctx.save();
  try { drawObjectBody(ctx, o, frac); } finally { ctx.restore(); }
}
function drawObjectBody(ctx, o, frac) {
  ctx.strokeStyle = o.c || INK; ctx.fillStyle = o.c || INK; ctx.lineWidth = o.lw || 1.6;
  ctx.setLineDash(o.dash ? [8, 6] : []);   // trait en pointillés (import InstrumenPoche)
  switch (o.type) {
    case "segment": {
      const x2 = lerp(o.x1, o.x2, frac), y2 = lerp(o.y1, o.y2, frac);
      line(ctx, o.x1, o.y1, x2, y2);
      break;
    }
    case "fleche": {
      const x2 = lerp(o.x1, o.x2, frac), y2 = lerp(o.y1, o.y2, frac);
      line(ctx, o.x1, o.y1, x2, y2);
      const a = Math.atan2(y2 - o.y1, x2 - o.x1);
      const L = Math.min(12, dist(o.x1, o.y1, x2, y2) * 0.45);
      if (L > 2) {
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - L * Math.cos(a - 0.42), y2 - L * Math.sin(a - 0.42));
        ctx.lineTo(x2 - L * Math.cos(a + 0.42), y2 - L * Math.sin(a + 0.42));
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case "line": {   // droite passant par (x1,y1) et (x2,y2)
      const dx = o.x2 - o.x1, dy = o.y2 - o.y1, L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L, ext = 1400 * frac;
      line(ctx, o.x1 - ux * ext, o.y1 - uy * ext, o.x2 + ux * ext, o.y2 + uy * ext);
      break;
    }
    case "arc": {
      const sweep = o.a2 - o.a1;
      ctx.beginPath();
      ctx.arc(o.cx, o.cy, o.r, o.a1, o.a1 + sweep * frac, sweep < 0);
      ctx.stroke();
      break;
    }
    case "circle": {
      ctx.beginPath();
      ctx.arc(o.cx, o.cy, o.r, 0, TAU * frac);
      ctx.stroke();
      break;
    }
    case "point": {
      ctx.globalAlpha = frac;
      ctx.beginPath(); ctx.arc(o.x, o.y, 2.6, 0, TAU); ctx.fill();
      ctx.font = "italic bold 14px Georgia"; ctx.textAlign = "left";
      ctx.fillText(o.label || "", o.x + 7, o.y - 7);
      ctx.globalAlpha = 1;
      break;
    }
    case "croix": {  // petit repère de construction (marque d'angle, intersection…)
      ctx.globalAlpha = frac; ctx.lineWidth = 1.2;
      line(ctx, o.x - 4, o.y - 4, o.x + 4, o.y + 4);
      line(ctx, o.x - 4, o.y + 4, o.x + 4, o.y - 4);
      ctx.globalAlpha = 1;
      break;
    }
    case "text": {
      ctx.globalAlpha = frac;
      o._w = drawRichText(ctx, o.str, o.x, o.y, o.fs || 15);   // _w : largeur réelle pour le hit-test
      ctx.globalAlpha = 1;
      break;
    }
    case "stroke": {
      const n = Math.max(2, Math.ceil(o.pts.length * frac));
      ctx.beginPath();
      ctx.moveTo(o.pts[0][0], o.pts[0][1]);
      for (let i = 1; i < n; i++) ctx.lineTo(o.pts[i][0], o.pts[i][1]);
      ctx.stroke();
      break;
    }
    case "cadre": {   // rectangle rempli (encadré de titre, énoncé…)
      const w = o.w * frac, h = o.h * frac;
      ctx.fillStyle = hexToRgba(o.fill || "#4a90d9", 0.4);
      ctx.fillRect(o.x, o.y, w, h);
      ctx.strokeStyle = o.c || INK; ctx.lineWidth = 1.4;
      ctx.strokeRect(o.x, o.y, w, h);
      break;
    }
    case "polygone": {
      const P = o.pts;
      let total = 0; const cum = [0];
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        total += dist(a[0], a[1], b[0], b[1]); cum.push(total);
      }
      let rem = total * frac;
      if (frac >= 1) {                       // remplissage quand terminé
        ctx.fillStyle = hexToRgba(o.fill || "#20355e", o.fo != null ? o.fo : 0.22);
        ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
        for (let i = 1; i < P.length; i++) ctx.lineTo(P[i][0], P[i][1]);
        ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
      for (let i = 0; i < P.length && rem > 0; i++) {
        const a = P[i], b = P[(i + 1) % P.length], L = cum[i + 1] - cum[i];
        const t = L ? Math.min(1, rem / L) : 0; rem -= L;
        ctx.lineTo(lerp(a[0], b[0], t), lerp(a[1], b[1], t));
      }
      ctx.stroke();
      break;
    }
    case "polyPreview": {                    // polygone en cours de saisie
      const P = o.pts;
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
      for (let i = 1; i < P.length; i++) ctx.lineTo(P[i][0], P[i][1]);
      ctx.stroke();
      ctx.setLineDash([5, 4]);               // côté flottant vers le curseur
      ctx.beginPath();
      ctx.moveTo(P[P.length - 1][0], P[P.length - 1][1]);
      ctx.lineTo(o.cur.x, o.cur.y);
      if (P.length >= 3) { ctx.moveTo(o.cur.x, o.cur.y); ctx.lineTo(P[0][0], P[0][1]); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(P[0][0], P[0][1], 6, 0, TAU); ctx.stroke();  // 1er sommet
      break;
    }
  }
}

/* ============================================================
   INSTRUMENTS — chaque instrument définit :
   draw(ctx, inst, sel)      : aspect + poignées si sel
   edges(inst)               : segments « bords » pour tracer (coords locales)
   bodyHit(inst, lx, ly)     : test d'appartenance du corps (coords locales)
   handles(inst)             : poignées en coords monde {id,x,y}
   ============================================================ */
const INSTRUMENTS = {

  /* ---------- CRAYON ---------- */
  crayon: {
    draw(ctx, p, sel) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      // corps du crayon
      ctx.fillStyle = "#f5b942"; ctx.strokeStyle = "#9a6b12"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(-4, -70, 8, 58); ctx.fill(); ctx.stroke();
      // mine
      ctx.fillStyle = "#4a4a4a";
      ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(0, 0); ctx.lineTo(4, -12); ctx.closePath();
      ctx.fill();
      // gomme
      ctx.fillStyle = "#e88"; ctx.fillRect(-4, -74, 8, 6);
      ctx.restore();
      if (sel) drawHandle(ctx, p.x, p.y - 84, "move");
    },
    edges() { return []; },
    bodyHit(p, lx, ly) {
      const q = toLocal(p, lx, ly);
      return Math.abs(q.x) < 10 && q.y > -80 && q.y < 6;
    },
    handles(p) { return [{ id: "move", x: p.x, y: p.y - 84 }]; },
  },

  /* ---------- RÈGLE ---------- */
  regle: {
    draw(ctx, p, sel) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      const L = p.L, W = p.W;
      ctx.fillStyle = "rgba(247,208,112,.55)";
      ctx.strokeStyle = "#a8741a"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.rect(-L / 2, -W / 2, L, W); ctx.fill(); ctx.stroke();
      // graduations (bord supérieur)
      ctx.strokeStyle = "#7a5410"; ctx.fillStyle = "#7a5410";
      ctx.font = "8px Arial"; ctx.textAlign = "center";
      for (let x = -L / 2 + 8, cm = 0; x <= L / 2 - 8; x += MM, cm += 0.1) {
        const is5 = Math.round(cm * 10) % 5 === 0, is10 = Math.round(cm * 10) % 10 === 0;
        const len = is10 ? 11 : is5 ? 8 : 5;
        line(ctx, x, -W / 2, x, -W / 2 + len);
        if (is10) ctx.fillText(String(Math.round(cm)), x, -W / 2 + 19);
      }
      ctx.restore();
      if (sel) drawHandle(ctx, toWorld(p, p.L / 2 + 24, 0).x, toWorld(p, p.L / 2 + 24, 0).y, "rotate");
    },
    edges(p) {
      const L = p.L, W = p.W;
      return [
        { x1: -L / 2, y1: -W / 2, x2: L / 2, y2: -W / 2 },
        { x1: -L / 2, y1: W / 2, x2: L / 2, y2: W / 2 },
      ];
    },
    bodyHit(p, wx, wy) {
      const q = toLocal(p, wx, wy);
      return Math.abs(q.x) <= p.L / 2 && Math.abs(q.y) <= p.W / 2;
    },
    handles(p) { return [{ id: "rotate", ...toWorld(p, p.L / 2 + 24, 0) }]; },
  },

  /* ---------- ÉQUERRE (45°) ---------- */
  equerre: {
    draw(ctx, p, sel) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle); ctx.scale(p.flip, 1);
      const a = p.a;
      ctx.fillStyle = "rgba(150,205,245,.5)";
      ctx.strokeStyle = "#2874a6"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(a, 0); ctx.lineTo(0, a); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // découpe intérieure
      const k = 0.42, m = a * 0.20;
      ctx.fillStyle = "rgba(255,253,246,.9)";
      ctx.beginPath(); ctx.moveTo(m + k * a, m); ctx.lineTo(m, m + k * a); ctx.lineTo(m, m); ctx.closePath();
      ctx.beginPath();
      ctx.moveTo(a * .22 + a * .40, a * .18); ctx.lineTo(a * .22, a * .18 + a * .40); ctx.lineTo(a * .22, a * .18);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // graduations sur les deux côtés de l'angle droit
      ctx.strokeStyle = "#1a5276"; ctx.font = "7px Arial"; ctx.textAlign = "center";
      for (let x = 8; x < a - 6; x += MM) {
        const is5 = Math.round(x / MM) % 5 === 0;
        line(ctx, x, 0, x, 3 + (is5 ? 4 : 0));
        line(ctx, 0, x, 3 + (is5 ? 4 : 0), x);
      }
      ctx.restore();
      if (sel) {
        const h = toWorld(p, p.a * .62, p.a * .62);
        drawHandle(ctx, h.x, h.y, "rotate");
      }
    },
    edges(p) {
      const a = p.a;
      return [
        { x1: 0, y1: 0, x2: a, y2: 0 },          // côté horizontal
        { x1: 0, y1: 0, x2: 0, y2: a },          // côté vertical
        { x1: a, y1: 0, x2: 0, y2: a },          // hypoténuse
      ];
    },
    bodyHit(p, wx, wy) {
      const q = toLocal(p, wx, wy), a = p.a;
      return pointInTriangle(q.x, q.y, 0, 0, a, 0, 0, a);
    },
    handles(p) { return [{ id: "rotate", ...toWorld(p, p.a * .62, p.a * .62) }]; },
  },

  /* ---------- COMPAS ---------- */
  compas: {
    tipWorld(p) { return { x: p.x + p.r * Math.cos(p.tip), y: p.y + p.r * Math.sin(p.tip) }; },
    knobWorld(p) {
      // charnière au-dessus du milieu branche/pointe
      const mx = p.x + (p.r / 2) * Math.cos(p.tip), my = p.y + (p.r / 2) * Math.sin(p.tip);
      const px = -Math.sin(p.tip), py = Math.cos(p.tip);
      return { x: mx + p.headH * px, y: my + p.headH * py };
    },
    draw(ctx, p, sel) {
      const tip = this.tipWorld(p), knob = this.knobWorld(p);
      ctx.save();
      ctx.lineCap = "round";
      // branches
      ctx.strokeStyle = "#5d6d7e"; ctx.lineWidth = 6;
      line(ctx, knob.x, knob.y, p.x, p.y);
      line(ctx, knob.x, knob.y, tip.x, tip.y);
      // pointe sèche
      ctx.strokeStyle = "#333"; ctx.lineWidth = 2;
      line(ctx, p.x, p.y, p.x + (knob.x - p.x) * .08, p.y + (knob.y - p.y) * .08);
      // crayon du compas
      const ux = Math.cos(p.tip), uy = Math.sin(p.tip);
      ctx.save(); ctx.translate(tip.x, tip.y); ctx.rotate(Math.atan2(uy, ux) + Math.PI / 2);
      ctx.fillStyle = "#f5b942"; ctx.strokeStyle = "#9a6b12"; ctx.lineWidth = 1;
      ctx.fillRect(-3.5, -30, 7, 30); ctx.strokeRect(-3.5, -30, 7, 30);
      ctx.fillStyle = "#333";
      ctx.beginPath(); ctx.moveTo(-3.5, 0); ctx.lineTo(0, 6); ctx.lineTo(3.5, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
      // charnière
      ctx.fillStyle = "#85929e"; ctx.strokeStyle = "#4d5656";
      ctx.beginPath(); ctx.arc(knob.x, knob.y, 9, 0, TAU); ctx.fill(); ctx.stroke();
      // pointe au centre
      ctx.fillStyle = "#c0392b";
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, TAU); ctx.fill();
      ctx.restore();
      if (sel) {
        drawHandle(ctx, tip.x, tip.y, "tip");
        drawHandle(ctx, knob.x, knob.y, "knob");
        drawHandle(ctx, p.x, p.y, "spike");
      }
    },
    edges() { return []; },
    bodyHit(p, wx, wy) {
      // pointe sèche, charnière ou branches
      if (dist(wx, wy, p.x, p.y) < 12) return true;
      const tip = this.tipWorld(p), knob = this.knobWorld(p);
      return dist(wx, wy, knob.x, knob.y) < 12 ||
             distToSeg(wx, wy, knob.x, knob.y, p.x, p.y).d < 10 ||
             distToSeg(wx, wy, knob.x, knob.y, tip.x, tip.y).d < 10;
    },
    handles(p) {
      const tip = this.tipWorld(p), knob = this.knobWorld(p);
      return [
        { id: "tip", x: tip.x, y: tip.y },
        { id: "knob", x: knob.x, y: knob.y },
        { id: "spike", x: p.x, y: p.y },
      ];
    },
  },

  /* ---------- RAPPORTEUR ---------- */
  rapporteur: {
    draw(ctx, p, sel) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      // Rapporteur à double graduation : couronne extérieure 0° à droite, couronne intérieure 0° à gauche,
      // centre évidé, bande sous la base. k : facteur de taille (rayon 110 = 1) — traits et nombres suivent.
      const R = p.R, k = Math.max(1, R / 110), w = Math.min(k, 2.2);
      const fs = Math.round(7 * k);                         // taille des nombres
      const ro = R - 13 * k - fs * 0.55;                      // nombres extérieurs (0° à droite)
      const ri = ro - fs * 1.3;                               // nombres intérieurs (0° à gauche)
      const rin = ri - fs * 0.6 - 1.5 * k;                    // cercle intérieur gradué
      const rh = rin - 9 * k;                                 // bord de l'évidement
      const sh = 9 * k;                                       // bande sous la base
      const ink = "#1b1f3b";
      // corps : demi-couronne + bande
      ctx.fillStyle = "rgba(222,227,246,.9)"; ctx.strokeStyle = "#4a5080"; ctx.lineWidth = 1.2 * w;
      ctx.beginPath(); ctx.arc(0, 0, R, Math.PI, 0); ctx.lineTo(rh, 0); ctx.arc(0, 0, rh, 0, Math.PI, true); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.rect(-R, 0, 2 * R, sh); ctx.fill(); ctx.stroke();
      // graduations extérieures (tous les degrés) et cercle intérieur (tous les 5°)
      ctx.strokeStyle = ink; ctx.lineCap = "butt";
      for (let deg = 0; deg <= 180; deg += 1) {
        const a = -deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        const is10 = deg % 10 === 0, is5 = deg % 5 === 0;
        const r1 = R - (is10 ? 12 : is5 ? 8 : 4.5) * k;
        ctx.lineWidth = (is10 ? 1.4 : is5 ? 1.1 : 0.7) * w;
        line(ctx, r1 * c, r1 * s, R * c, R * s);
        if (is5) {
          const r2 = rin - (is10 ? 7 : 4) * k;
          line(ctx, r2 * c, r2 * s, rin * c, rin * s);
        }
      }
      ctx.lineWidth = 0.9 * w;
      ctx.beginPath(); ctx.arc(0, 0, rin, Math.PI, 0); ctx.stroke();
      // nombres, orientés le long de l'arc (lisibles depuis le centre)
      ctx.fillStyle = ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const label = (txt, r, deg, size) => {
        const a = -deg * Math.PI / 180;
        ctx.font = `bold ${size}px Arial`;
        ctx.save();
        if (deg === 0 || deg === 180) {                     // extrémités : texte droit, juste au-dessus de la base
          ctx.translate(r * Math.cos(a), -(size * 0.55 + 2 * k));
        } else {
          ctx.translate(r * Math.cos(a), r * Math.sin(a)); ctx.rotate(a + Math.PI / 2);
        }
        ctx.fillText(txt, 0, 0); ctx.restore();
      };
      for (let deg = 0; deg <= 180; deg += 10) {
        label(String(deg), ro, deg, fs);                        // extérieur : 0° à droite
        label(String(180 - deg), ri, deg, Math.round(fs * 0.88));  // intérieur : 0° à gauche
      }
      // base (ligne de foi) et repère du centre
      ctx.strokeStyle = ink; ctx.lineWidth = 1.1 * w;
      line(ctx, -R, 0, R, 0);
      ctx.lineWidth = 1 * w;
      ctx.beginPath(); ctx.arc(0, 0, 4.5 * w, Math.PI, 0); ctx.stroke();
      line(ctx, 0, -6 * w, 0, sh);
      ctx.fillStyle = "#c0392b";
      ctx.beginPath(); ctx.arc(0, 0, 2.2 * w, 0, TAU); ctx.fill();
      ctx.restore();
      if (sel) {
        const h = toWorld(p, 0, -p.R - 22);
        drawHandle(ctx, h.x, h.y, "rotate");
      }
    },
    edges() { return []; },
    bodyHit(p, wx, wy) {
      const q = toLocal(p, wx, wy);
      if (q.y > 0) return q.y <= 9 * Math.max(1, p.R / 110) && Math.abs(q.x) <= p.R;   // bande sous la base
      return Math.hypot(q.x, q.y) <= p.R;
    },
    handles(p) { return [{ id: "rotate", ...toWorld(p, 0, -p.R - 22) }]; },
    // angle (0..180) sous lequel on voit le point monde depuis le centre, ou null
    angleOf(p, wx, wy) {
      const q = toLocal(p, wx, wy);
      if (Math.hypot(q.x, q.y) < 12) return null;
      let deg = -Math.atan2(q.y, q.x) * 180 / Math.PI;
      deg = ((deg % 360) + 360) % 360;
      return deg <= 180 ? deg : null;
    },
  },

  /* ---------- RÈGLE-ÉQUERRE ---------- */
  regleEquerre: {
    eqVertices(p) {
      // sommets de l'équerre coulissante en coords locales de la règle
      const s = p.s, e = p.side * p.W / 2, f = p.eqFlip, L2 = 130;
      return { O: { x: s, y: e }, P: { x: s + f * L2, y: e }, Q: { x: s, y: e + p.side * L2 } };
    },
    draw(ctx, p, sel) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      const L = p.L, W = p.W;
      // la règle non graduée
      ctx.fillStyle = "rgba(220,220,230,.65)";
      ctx.strokeStyle = "#5d6d7e"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.rect(-L / 2, -W / 2, L, W); ctx.fill(); ctx.stroke();
      // l'équerre coulissante
      const { O, P, Q } = this.eqVertices(p);
      ctx.fillStyle = "rgba(150,205,245,.55)";
      ctx.strokeStyle = "#2874a6";
      ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(P.x, P.y); ctx.lineTo(Q.x, Q.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      if (sel) {
        drawHandle(ctx, toWorld(p, p.L / 2 + 24, 0).x, toWorld(p, p.L / 2 + 24, 0).y, "rotate");
        const mid = toWorld(p, p.s + p.eqFlip * 40, p.side * (p.W / 2 + 60));
        drawHandle(ctx, mid.x, mid.y, "slide");
      }
    },
    edges(p) {
      const L = p.L, W = p.W, { O, P, Q } = this.eqVertices(p);
      return [
        { x1: -L / 2, y1: -W / 2, x2: L / 2, y2: -W / 2 },
        { x1: -L / 2, y1: W / 2, x2: L / 2, y2: W / 2 },
        { x1: O.x, y1: O.y, x2: Q.x, y2: Q.y },   // côté ⊥ à la règle
        { x1: P.x, y1: P.y, x2: Q.x, y2: Q.y },   // hypoténuse
      ];
    },
    bodyHit(p, wx, wy) {
      const q = toLocal(p, wx, wy);
      if (Math.abs(q.x) <= p.L / 2 && Math.abs(q.y) <= p.W / 2) return true;
      const { O, P, Q } = this.eqVertices(p);
      return pointInTriangle(q.x, q.y, O.x, O.y, P.x, P.y, Q.x, Q.y);
    },
    handles(p) {
      return [
        { id: "rotate", ...toWorld(p, p.L / 2 + 24, 0) },
        { id: "slide", ...toWorld(p, p.s + p.eqFlip * 40, p.side * (p.W / 2 + 60)) },
      ];
    },
  },
};

function drawHandle(ctx, x, y, kind) {
  const colors = { rotate: "#3498db", tip: "#27ae60", knob: "#95a5a6", spike: "#c0392b", move: "#3498db", slide: "#8e44ad" };
  ctx.save();
  ctx.fillStyle = colors[kind] || "#3498db";
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, kind === "spike" ? 6 : 7, 0, TAU);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}
