/* ============================================================
   Import InstrumenPoche (.xml) -> script Maths en Poche (étapes JSON)
   iepToSteps(xmlText) -> { steps, ignored: {action: nombre}, total }
   Échelle : InstrumenPoche compte 30 px par cm, Maths en Poche 38 px par cm
   (règle graduée) : toutes les coordonnées sont multipliées par K.
   Fichier partagé : copié tel quel dans Classes Numériques (static/mp-lecteur/iep.js).
   ============================================================ */
(function (root) {
  "use strict";
  const K = 38 / 30;
  const IEP_RAPP_R = 153;                            // rayon du rapporteur InstrumenPoche (px IEP, zoom 100 %)
  const RULER = { L: 500, W: 40 };                 // règle par défaut de Maths en Poche
  const D2R = Math.PI / 180;
  const r2 = v => Math.round(v * 100) / 100;

  /* ---------- couleurs ---------- */
  const NAMED = {
    noir: "#000000", black: "#000000", blanc: "#ffffff", white: "#ffffff",
    rouge: "#dc2626", red: "#ff0000", bleu: "#1d4ed8", blue: "#0000ff", vert: "#15803d", green: "#008000",
    jaune: "#eab308", yellow: "#ffff00", orange: "#f97316", gris: "#6b7280", gray: "#808080", grey: "#808080",
    violet: "#7c3aed", purple: "#800080", rose: "#ec4899", pink: "#ffc0cb", marron: "#92400e", brown: "#a52a2a",
    magenta: "#d946ef", cyan: "#06b6d4", darkgreen: "#006400", darkblue: "#00008b", darkred: "#8b0000",
    gold: "#ffd700", navy: "#000080", turquoise: "#40e0d0", indigo: "#4b0082", bleuclair: "#38bdf8", vertclair: "#4ade80"
  };
  let probe = null;
  function color(c) {
    if (c == null || c === "") return null;
    c = String(c).trim();
    const low = c.toLowerCase().replace(/\s+/g, "");
    if (NAMED[low]) return NAMED[low];
    let m = /^(?:0x|#)([0-9a-f]{1,6})$/i.exec(c);
    if (m) return "#" + m[1].padStart(6, "0").toLowerCase();
    if (/^\d+$/.test(c)) return "#" + (+c).toString(16).padStart(6, "0").slice(-6);
    try {                                            // autre nom CSS : le navigateur le résout
      if (!probe && typeof document !== "undefined") probe = document.createElement("canvas").getContext("2d");
      if (probe) { probe.fillStyle = "#000001"; probe.fillStyle = low; if (probe.fillStyle !== "#000001") return probe.fillStyle; }
    } catch (e) { /* pas de navigateur */ }
    return null;
  }
  const isWhite = c => c === "#ffffff";
  const isDash = v => !!v && !/^(plein|non|false|0|aucun)$/i.test(String(v).trim());   // pointille="tiret", "pointille"…

  /* ---------- texte : balises HTML codées £lt£…£gt£, notation d'angle £a(ABC) ---------- */
  function decodeXml(s) {
    return s.replace(/&(#x?[0-9a-f]+|apos|quot|lt|gt|amp|nbsp);/gi, (m, e) => {
      const l = e.toLowerCase();
      if (l === "apos") return "'"; if (l === "quot") return '"'; if (l === "lt") return "<";
      if (l === "gt") return ">"; if (l === "amp") return "&"; if (l === "nbsp") return " ";
      return String.fromCodePoint(l[1] === "x" ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10));
    });
  }
  const hat = x => "\\widehat{" + x.trim() + "}";   // angle ABC -> chapeau (texte enrichi de render.js)
  // Symboles codés £nom£ des textes InstrumenPoche
  const SYMB = { lt: "<", gt: ">", amp: "&", quot: '"', guillemet: '"', apostrophe: "'", divise: "÷", fois: "×",
                 egal: "=", plus: "+", moins: "−", pi: "π", degre: "°", racine: "√", infegal: "≤", supegal: "≥",
                 different: "≠", environ: "≈", euro: "€", espace: " ", br: "<br>" };
  function cleanText(s) {
    s = String(s || "").replace(/£([a-z]+)£/gi, (m, k) => SYMB[k.toLowerCase()] != null ? SYMB[k.toLowerCase()] : m);
    // <font color="#c00">…</font> -> \color{#c00}{…} (texte enrichi de render.js)
    for (let k = 0; k < 4; k++)
      s = s.replace(/<font\b[^>]*?color\s*=\s*["']?([^"'\s>]+)["']?[^>]*>((?:(?!<\/?font)[\s\S])*)<\/font>/gi,
        (m, c, inner) => { const h = color(c); return h ? "\\color{" + h + "}{" + inner + "}" : inner; });
    s = s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "");
    s = decodeXml(s).replace(/£a\(([^)]*)\)/g, (m, x) => hat(x)).replace(/£[a-z]+£/gi, "");
    s = s.replace(/\*/g, "×");                       // signe de multiplication des scripts : 37 * 5 -> 37 × 5
    return s.split("\n").map(l => l.replace(/\s+/g, " ").trim()).join("\n").trim();
  }

  /* ---------- lecture du XML (balises plates <action …/>) ---------- */
  function parseActions(xml) {
    const out = [], re = /<(action|commentaire)\b([^>]*?)\/?>/g, at = /([\w:-]+)\s*=\s*"([^"]*)"/g;
    let m;
    while ((m = re.exec(xml))) {
      if (m[1] !== "action") continue;
      const a = {}; let k;
      at.lastIndex = 0;
      while ((k = at.exec(m[2]))) a[k[1]] = decodeXml(k[2]);
      out.push(a);
    }
    return out;
  }
  const num = (v, d = 0) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
  const has = (a, k) => a[k] != null && a[k] !== "";

  function iepToSteps(xml) {
    if (!/<INSTRUMENPOCHE/i.test(xml)) throw new Error("ce n'est pas un script InstrumenPoche");
    const acts = parseActions(xml);
    const steps = [{ t: "paper", grid: "blanc" }];
    const ignored = {};
    const ign = a => { const k = `${a.objet || "?"}:${a.mouvement || "?"}`; ignored[k] = (ignored[k] || 0) + 1; };
    const add = st => { steps.push(st); return steps.length - 1; };

    const objs = {};                                 // "objet:id" -> { steps: [...], x, y, hidden, … }
    const reg = (key, idx, extra) => {
      const o = objs[key] || (objs[key] = { steps: [] });
      o.steps.push(idx); Object.assign(o, extra || {}); return o;
    };
    const setHidden = (o, h) => {
      if (!o || !!o.hidden === h) return;
      o.hidden = h;
      for (const i of o.steps) add({ t: h ? "hideObj" : "showObj", ref: i });
    };
    const pointPos = id => { const p = objs["point:" + id]; return p ? { x: p.x, y: p.y } : null; };
    const target = a => {                            // coordonnées IEP (non mises à l'échelle) ou point cible
      if (has(a, "cible")) { const p = pointPos(a.cible); if (p) return p; }
      if (has(a, "abscisse") || has(a, "ordonnee")) return { x: num(a.abscisse), y: num(a.ordonnee) };
      return null;
    };

    /* instruments (coordonnées IEP) */
    const pen = { x: 0, y: 0 };
    const inst = {
      regle: { x: 0, y: 0, a: 0, vis: false }, rapporteur: { x: 0, y: 0, a: 0, z: 1, vis: false },
      equerre: { x: 0, y: 0, a: 0, vis: false }, compas: { x: 0, y: 0, r: 60, a: 0, flip: false, vis: false }
    };
    function poseInst(name) {
      const s = inst[name];
      s.placed = true;                               // sans position connue, « montrer » ne pose pas
      if (name === "regle") {                        // IEP : origine = graduation 0 du bord ; MeP : centre
        const dx = RULER.L / 2 - 8, dy = RULER.W / 2, c = Math.cos(s.a), si = Math.sin(s.a);
        add({ t: "pose", i: "regle", props: { x: r2(s.x * K + c * dx - si * dy), y: r2(s.y * K + si * dx + c * dy), angle: r2(s.a) } });
      } else if (name === "compas") {
        add({ t: "pose", i: "compas", props: { x: r2(s.x * K), y: r2(s.y * K), r: r2(s.r * K), tip: r2(s.a + (s.flip ? Math.PI : 0)) } });
      } else if (name === "rapporteur") {               // rayon du rapporteur IEP : 153 px à 100 % (zoom echelle="150" -> 150 %)
        add({ t: "pose", i: name, props: { x: r2(s.x * K), y: r2(s.y * K), angle: r2(s.a), R: r2(IEP_RAPP_R * s.z * K) } });
      } else {
        add({ t: "pose", i: name, props: { x: r2(s.x * K), y: r2(s.y * K), angle: r2(s.a) } });
      }
    }

    /* traits du crayon : les petits traits consécutifs sont fusionnés en un seul tracé */
    let chain = null;
    function flush() {
      if (!chain) return;
      const P = chain.pts, c = chain.c, idx = [], ex = Object.assign({}, c ? { c } : {}, chain.d ? { dash: 1 } : {});
      if (P.length === 2) {
        idx.push(add(Object.assign({ t: chain.vect ? "fleche" : "segment", x1: P[0][0], y1: P[0][1], x2: P[1][0], y2: P[1][1] }, ex)));
      } else {
        idx.push(add(Object.assign({ t: "stroke", pts: P }, ex)));
        if (chain.vect) {
          const a = P[P.length - 2], b = P[P.length - 1];
          idx.push(add(Object.assign({ t: "fleche", x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, ex)));
        }
      }
      for (const id of chain.ids) for (const i of idx) reg("trait:" + id, i);
      chain = null;
    }

    for (let n = 0; n < acts.length; n++) {
      const a = acts[n], obj = a.objet, mv = a.mouvement, id = a.id;
      const isPenTrace = obj === "crayon" && mv === "tracer" && !has(a, "forme");
      if (!isPenTrace) flush();

      if (obj === "rapporteur" && mv === "zoom") {      // agrandissement du rapporteur (echelle en %)
        const z = num(a.echelle, 100) / 100;
        if (z > 0) { inst.rapporteur.z = z; if (inst.rapporteur.placed) poseInst("rapporteur"); } else ign(a);
        continue;
      }
      if (mv === "pause" || mv === "graduations" || mv === "lever" || mv === "coucher" || mv === "zoom") { ign(a); continue; }

      /* ----- crayon ----- */
      if (obj === "crayon") {
        if (mv === "translation") { const p = target(a); if (p) { pen.x = p.x; pen.y = p.y; } continue; }
        if (mv === "montrer" || mv === "masquer") {   // le lecteur montre déjà un crayon pendant les tracés
          const p = mv === "montrer" && target(a); if (p) { pen.x = p.x; pen.y = p.y; }
          continue;
        }
        if (mv !== "tracer") { ign(a); continue; }
        const c = color(a.couleur);
        const fd = String(a.forme || "").toLowerCase().replace(/[-_ ]/g, "");
        if ((fd === "droite" || fd === "demidroite") && !has(a, "abscisses")) {   // droite (ou demi-droite) passant par le crayon et le point visé
          const p = target(a); if (!p || (Math.abs(p.x - pen.x) < 1e-6 && Math.abs(p.y - pen.y) < 1e-6)) { ign(a); continue; }
          let x2 = p.x, y2 = p.y;
          if (fd === "demidroite") { const L = Math.hypot(p.x - pen.x, p.y - pen.y), k = 2000 / L; x2 = pen.x + (p.x - pen.x) * k; y2 = pen.y + (p.y - pen.y) * k; }
          const i = add(Object.assign({ t: fd === "droite" ? "line" : "segment", x1: r2(pen.x * K), y1: r2(pen.y * K), x2: r2(x2 * K), y2: r2(y2 * K) }, c ? { c } : {}));
          if (id != null) reg("trait:" + id, i);
          continue;
        }
        if (a.forme === "polygone" && has(a, "cibles") && !has(a, "abscisses")) {   // polygone défini par ses sommets (points)
          let pts = String(a.cibles).split(",").map(t => pointPos(t.trim())).filter(Boolean).map(p => [p.x, p.y]);
          if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.5) pts.pop();
          if (pts.length < 2) { ign(a); continue; }
          const bg = color(a.couleur_fond), op = has(a, "opacite") ? Math.max(0, Math.min(1, num(a.opacite, 100) / 100)) : 1;
          const old = objs["trait:" + id]; if (old) setHidden(old, true);   // même id retracé : l'ancien disparaît
          const P = pts.map(p => [r2(p[0] * K), r2(p[1] * K)]);
          const i = pts.length === 2
            ? add(Object.assign({ t: "segment", x1: P[0][0], y1: P[0][1], x2: P[1][0], y2: P[1][1] }, c ? { c } : {}))
            : add(Object.assign({ t: "polygone", pts: P }, c ? { c } : {}, bg ? { fill: bg, fo: op } : { fo: 0 }));
          objs["trait:" + id] = { steps: [i] };
          continue;
        }
        if (has(a, "forme")) {                       // forme libre ou polygone : liste de points
          const xs = String(a.abscisses || "").split(",").map(Number), ys = String(a.ordonnees || "").split(",").map(Number);
          let pts = xs.map((x, i) => [x, ys[i]]).filter(p => isFinite(p[0]) && isFinite(p[1]));
          if (a.forme === "polygone") {
            pts = pts.map(p => [Math.max(-10, Math.min(830, p[0])), Math.max(-10, Math.min(630, p[1]))]);   // fond « plein écran »
            if (pts.length < 3) { ign(a); continue; }
            const i = add(Object.assign({ t: "polygone", pts: pts.map(p => [r2(p[0] * K), r2(p[1] * K)]) }, c ? { c, fill: c } : {}));
            reg("trait:" + id, i);
          } else {
            if (pts.length && Math.hypot(pts[0][0] - pen.x, pts[0][1] - pen.y) < 15) pts.unshift([pen.x, pen.y]);
            if (pts.length < 2) { ign(a); continue; }
            const i = add(Object.assign({ t: "stroke", pts: pts.map(p => [r2(p[0] * K), r2(p[1] * K)]) }, c ? { c } : {}));
            reg("trait:" + id, i);
            const last = pts[pts.length - 1]; pen.x = last[0]; pen.y = last[1];
          }
          continue;
        }
        const p = target(a); if (!p) { ign(a); continue; }
        const from = [r2(pen.x * K), r2(pen.y * K)], to = [r2(p.x * K), r2(p.y * K)];
        const d = isDash(a.pointille);
        if (chain && chain.c === c && !chain.vect && chain.d === d) {
          const l = chain.pts[chain.pts.length - 1];
          if (Math.abs(l[0] - from[0]) < 0.5 && Math.abs(l[1] - from[1]) < 0.5) { chain.pts.push(to); chain.ids.push(id); }
          else { flush(); chain = { pts: [from, to], c, d, ids: [id] }; }
        } else { flush(); chain = { pts: [from, to], c, d, ids: [id] }; }
        if (a.style === "vecteur") chain.vect = true;
        pen.x = p.x; pen.y = p.y;
        continue;
      }

      /* ----- instruments ----- */
      if (inst[obj]) {
        const s = inst[obj];
        if (mv === "montrer") {
          const p = target(a); if (p) { s.x = p.x; s.y = p.y; }
          s.vis = true; add({ t: "show", i: obj }); if (p || s.placed) poseInst(obj); continue;
        }
        if (mv === "masquer") { s.vis = false; add({ t: "hide", i: obj }); continue; }
        if (mv === "translation") { const p = target(a); if (!p) { ign(a); continue; } s.x = p.x; s.y = p.y; poseInst(obj); continue; }
        if (mv === "rotation") {
          if (has(a, "angle")) s.a = num(a.angle) * D2R;
          else if (has(a, "cible")) { const p = pointPos(a.cible); if (!p) { ign(a); continue; } s.a = Math.atan2(p.y - s.y, p.x - s.x); }
          else { ign(a); continue; }
          poseInst(obj); continue;
        }
        if (obj === "compas" && mv === "ecarter") {
          // ecart="210" ou cible="10" : écarter le compas jusqu'à un point (distance pointe – point)
          const p = has(a, "cible") ? pointPos(a.cible) : null;
          if (p) s.r = Math.hypot(p.x - s.x, p.y - s.y);
          else s.r = num(a.ecart || a.ecartement || a.longueur || a.rayon, s.r);
          poseInst(obj); continue;
        }
        if (obj === "compas" && mv === "retourner") {   // compas retourné : la mine passe de l'autre côté (+180°)
          s.flip = !s.flip; if (s.placed) poseInst(obj); continue;
        }
        if (obj === "compas" && mv === "tracer") {
          const a1 = has(a, "debut") ? num(a.debut) * D2R : s.a;
          const a2 = has(a, "fin") ? num(a.fin) * D2R : has(a, "angle") ? num(a.angle) * D2R : a1 + 2 * Math.PI;
          const c = color(a.couleur), f = s.flip ? Math.PI : 0;
          const i = add(Object.assign({ t: "arc", cx: r2(s.x * K), cy: r2(s.y * K), r: r2(s.r * K), a1: r2(a1 + f), a2: r2(a2 + f) }, c ? { c } : {}));
          if (id != null) reg("trait:" + id, i);
          s.a = a2; continue;
        }
        ign(a); continue;
      }

      /* ----- repère : quadrillage gradué (gauche/haut/largeur/hauteur en cm, Xmin..Xmax, Ymin..Ymax) ----- */
      if (obj === "repere") {
        const key = "repere:" + (id || "");
        if (mv === "creer") {
          const xmin = num(a.Xmin, 0), xmax = num(a.Xmax, 10), ymin = num(a.Ymin, 0), ymax = num(a.Ymax, 10);
          const gx = Math.abs(num(a.Xgrad, 1)) || 1, gy = Math.abs(num(a.Ygrad, 1)) || 1;
          if (!(xmax > xmin && ymax > ymin) || (xmax - xmin) / gx > 200 || (ymax - ymin) / gy > 200) { ign(a); continue; }
          const L = num(a.gauche, 0) * 30, T = num(a.haut, 0) * 30;
          const ux = num(a.largeur, 10) * 30 / (xmax - xmin), uy = num(a.hauteur, 10) * 30 / (ymax - ymin);
          const X = x => L + (x - xmin) * ux, Y = y => T + (ymax - y) * uy;
          const xs = [], ys = [];
          for (let k = 0; xmin + k * gx <= xmax + 1e-9; k++) xs.push(+(xmin + k * gx).toFixed(6));
          for (let k = 0; ymin + k * gy <= ymax + 1e-9; k++) ys.push(+(ymin + k * gy).toFixed(6));
          // tout le quadrillage en un seul tracé (aller-retour sur les lignes, liaisons sur le bord)
          const pts = [];
          xs.forEach((x, k) => { const a1 = k % 2 ? ymax : ymin, a2 = k % 2 ? ymin : ymax; pts.push([X(x), Y(a1)], [X(x), Y(a2)]); });
          const endTop = xs.length % 2 === 1, hs = endTop ? ys.slice().reverse() : ys;
          hs.forEach((y, k) => { const b1 = k % 2 ? xmin : xmax, b2 = k % 2 ? xmax : xmin; pts.push([X(b1), Y(y)], [X(b2), Y(y)]); });
          const steps = [add({ t: "stroke", pts: pts.map(p => [r2(p[0] * K), r2(p[1] * K)]), c: color(a.couleur) || "#000000", lw: 0.7, dur: 1200 })];
          const fs = Math.round(10 * K), fmt = v => String(v).replace(".", ","), lab = (x, y, str) =>
            steps.push(add({ t: "text", x: r2(x * K), y: r2(y * K), str, fs, c: "#000000", dur: 40 }));
          const rowY = ymin <= 0 && 0 <= ymax ? 0 : ymin, colX = xmin <= 0 && 0 <= xmax ? 0 : xmin;
          for (const x of xs) if (x < xmax - 1e-9) lab(X(x) + 2, Y(rowY) + 11, fmt(x));
          for (const y of ys) if (y > ymin + 1e-9 && !(y === rowY && rowY !== ymax)) lab(X(colX) + 2, Y(y) + 11, fmt(y));
          objs[key] = { steps };
          continue;
        }
        const o = objs[key];
        if (o && mv === "masquer") { setHidden(o, true); continue; }
        if (o && mv === "montrer") { setHidden(o, false); continue; }
        ign(a); continue;
      }

      /* ----- points ----- */
      if (obj === "point") {
        const key = "point:" + id, o = objs[key];
        if (mv === "creer") {
          const x = num(a.abscisse), y = num(a.ordonnee);
          if (isWhite(color(a.couleur))) {           // point blanc : invisible, sert seulement de repère
            if (o) { setHidden(o, true); o.x = x; o.y = y; } else objs[key] = { steps: [], x, y, label: "", named: false, hidden: true };
            continue;
          }
          if (o && Math.abs(o.x - x) < 1.5 && Math.abs(o.y - y) < 1.5) { setHidden(o, false); continue; }
          let label = "", c = null;                  // le nom vient de l'action « nommer » qui suit
          for (let j = n + 1; j < acts.length; j++) {
            const b = acts[j];
            if (b.objet === "point" && b.id === id && b.mouvement === "creer") break;
            if (b.objet === "point" && b.id === id && b.mouvement === "nommer") {
              const bc = color(b.couleur);
              if (!isWhite(bc)) { label = cleanText(b.nom); c = bc; }
              break;
            }
          }
          const i = add(Object.assign({ t: "point", x: r2(x * K), y: r2(y * K), label }, c && c !== "#000000" ? { c } : {}));
          objs[key] = { steps: [i], x, y, label, named: !!label, c };
          continue;
        }
        if (!o) { ign(a); continue; }
        if (mv === "nommer") {
          const c = color(a.couleur);
          if (isWhite(c)) { setHidden(o, true); continue; }
          if (o.hidden) setHidden(o, false);
          if (!o.named) { o.named = true; continue; }   // nom déjà posé à la création
          if (c && c !== o.c) { add({ t: "editText", ref: o.steps[0], str: "", c }); o.c = c; }
          continue;
        }
        if (mv === "translation") {
          const p = target(a); if (!p) { ign(a); continue; }
          if (o.label) add({ t: "movePoint", label: o.label, x: r2(p.x * K), y: r2(p.y * K) });
          o.x = p.x; o.y = p.y; continue;
        }
        if (mv === "masquer") { setHidden(o, true); continue; }
        if (mv === "montrer") { setHidden(o, false); continue; }
        ign(a); continue;
      }

      /* ----- textes ----- */
      if (obj === "texte") {
        const key = "texte:" + id;
        let o = objs[key];
        if (mv === "creer") {
          const x = num(a.abscisse), y = num(a.ordonnee);
          if (!o) { objs[key] = { steps: [], x, y, pending: true }; continue; }
          if (o.steps.length && (Math.abs(o.x - x) > 0.5 || Math.abs(o.y - y) > 0.5))
            for (const i of o.steps) add({ t: "moveObj", ref: i, dx: r2((x - o.x) * K), dy: r2((y - o.y) * K) });
          o.x = x; o.y = y; setHidden(o, false); continue;
        }
        if (mv === "ecrire") {
          if (!o) o = objs[key] = { steps: [], x: num(a.abscisse), y: num(a.ordonnee) };
          const str = cleanText(a.texte), c = color(a.couleur) || "#000000";
          if (o.textStep == null) {
            o.hidden = false;
            const fs = Math.round(num(a.taille, 16) * K);
            const bg = color(a.couleur_fond);
            if (bg) {                                  // texte encadré
              const lines = str.split("\n"), w = Math.max(...lines.map(l => l.length)) * fs * 0.5 + 16;
              o.steps.push(add({ t: "cadre", x: r2(o.x * K - 4), y: r2(o.y * K - 2), w: r2(w), h: r2(lines.length * fs * 1.35 + 10),
                                 c: color(a.couleur_cadre) || bg, fill: bg }));
            }
            o.textStep = add({ t: "text", x: r2(o.x * K), y: r2(o.y * K + fs), str, fs, c });
            o.steps.push(o.textStep);
          } else {
            add({ t: "editText", ref: o.textStep, str, c });
            setHidden(o, false);
          }
          continue;
        }
        if (!o) { ign(a); continue; }
        if (mv === "translation") {
          const p = target(a); if (!p) { ign(a); continue; }
          for (const i of o.steps) add({ t: "moveObj", ref: i, dx: r2((p.x - o.x) * K), dy: r2((p.y - o.y) * K) });
          o.x = p.x; o.y = p.y; continue;
        }
        if (mv === "masquer") { setHidden(o, true); continue; }
        if (mv === "montrer") { setHidden(o, false); continue; }
        ign(a); continue;
      }

      /* ----- traits (segment, vecteur, droite, demi-droite) ----- */
      if (obj === "trait") {
        if (mv === "tracer") {
          let p1 = { x: num(a.abscisse1), y: num(a.ordonnee1) }, p2 = { x: num(a.abscisse2), y: num(a.ordonnee2) };
          if (has(a, "cible1")) p1 = pointPos(a.cible1) || p1;
          if (has(a, "cible2")) p2 = pointPos(a.cible2) || p2;
          const style = (a.style || "segment").toLowerCase(), c = color(a.couleur);
          if (style.startsWith("demi")) {             // demi-droite : on prolonge au-delà du 2e point
            const L = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
            p2 = { x: p2.x + (p2.x - p1.x) / L * 600, y: p2.y + (p2.y - p1.y) / L * 600 };
          }
          const t = style === "vecteur" ? "fleche" : style === "droite" ? "line" : "segment";
          const old = objs["trait:" + id];
          if (old) setHidden(old, true);             // même id retracé : l'ancien trait disparaît
          const i = add(Object.assign({ t, x1: r2(p1.x * K), y1: r2(p1.y * K), x2: r2(p2.x * K), y2: r2(p2.y * K) }, c ? { c } : {}));
          objs["trait:" + id] = { steps: [i] };
          continue;
        }
        const o = objs["trait:" + id];
        if (mv === "masquer") { setHidden(o, true); continue; }
        if (mv === "montrer") { setHidden(o, false); continue; }
        ign(a); continue;
      }

      /* ----- marques d'angle ----- */
      if (obj === "angle") {
        const key = "angle:" + id;
        if (mv === "creer") {
          const cx = num(a.abscisse) * K, cy = num(a.ordonnee) * K, r = num(a.rayon, 25) * K;
          let a1 = num(a.angle1) * D2R, a2 = num(a.angle2) * D2R;
          let sw = ((a2 - a1) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;   // plus petit arc
          const c = color(a.couleur), cc = c ? { c } : {}, idx = [];
          if (a.forme === "droit") {
            const s = r * 0.5, u = [Math.cos(a1), Math.sin(a1)], v = [Math.cos(a1 + sw), Math.sin(a1 + sw)];
            idx.push(add(Object.assign({ t: "stroke", pts: [[r2(cx + u[0] * s), r2(cy + u[1] * s)], [r2(cx + (u[0] + v[0]) * s), r2(cy + (u[1] + v[1]) * s)], [r2(cx + v[0] * s), r2(cy + v[1] * s)]] }, cc)));
          } else {
            idx.push(add(Object.assign({ t: "arc", cx: r2(cx), cy: r2(cy), r: r2(r), a1: r2(a1), a2: r2(a1 + sw) }, cc)));
            if (a.forme === "double") idx.push(add(Object.assign({ t: "arc", cx: r2(cx), cy: r2(cy), r: r2(r + 4), a1: r2(a1), a2: r2(a1 + sw) }, cc)));
          }
          const old = objs[key]; if (old) setHidden(old, true);
          objs[key] = { steps: idx };
          continue;
        }
        const o = objs[key];
        if (mv === "masquer") { setHidden(o, true); continue; }
        if (mv === "montrer") { setHidden(o, false); continue; }
        ign(a); continue;
      }

      ign(a);
    }
    flush();
    return { steps, ignored, total: acts.length };
  }

  root.iepToSteps = iepToSteps;
  if (typeof module !== "undefined" && module.exports) module.exports = { iepToSteps, cleanText };
})(typeof globalThis !== "undefined" ? globalThis : window);
