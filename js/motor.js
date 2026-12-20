/*
 * motor.js — Motor de IA de «¿Es estafa?»
 * Funciona igual en el navegador y en Node.js (para las pruebas automáticas).
 *
 *  Percepción  →  TF-IDF + K-NN (aprendizaje supervisado)  →  Reglas SI-ENTONCES  →  Decisión
 */
(function (raiz) {
  "use strict";

  const STOP = new Set("de la el en y a los las un una que por para con se su sus al lo del es te me mi tu ya o no si le les mas pero como esta este eso esa hoy porfa por favor hola".split(" "));
  const PESO_KNN = 0.5;            // riesgo = 0,5 × K-NN + 0,5 × señales
  const UMBRAL_ROJO = 0.6, UMBRAL_AMARILLO = 0.35;

  // ---------- 1. Preprocesamiento ----------
  const sinTildes = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function limpiar(t) {
    t = sinTildes(t);
    t = t.replace(/(https?:\/\/\S+|www\.\S+|\b[\w-]+\.(com|net|xyz|click|pe|ly|info|online)\S*)/g, " urlx ");
    t = t.replace(/s\/\s?\d[\d,.]*/g, " dinerox ");
    t = t.replace(/\d+/g, " numx ");
    return (t.match(/[a-zñ]+/g) || []).filter(w => w.length > 2 && !STOP.has(w));
  }
  function contar(toks) { const c = {}; for (const w of toks) c[w] = (c[w] || 0) + 1; return c; }

  // ---------- 2. Modelo: TF-IDF + K-NN ----------
  function entrenar(base) {               // base = [[texto, etiqueta], ...]  1 = estafa
    const docs = base.map(([t]) => contar(limpiar(t)));
    const df = {};
    for (const d of docs) for (const w in d) df[w] = (df[w] || 0) + 1;
    const N = docs.length, idf = {};
    for (const w in df) idf[w] = Math.log((1 + N) / (1 + df[w])) + 1;
    const vecs = docs.map(d => vectorizar(d, idf));
    return { base, idf, vecs };
  }
  function vectorizar(cuenta, idf) {
    const v = {}; let n = 0;
    for (const w in cuenta) if (idf[w]) { v[w] = (1 + Math.log(cuenta[w])) * idf[w]; n += v[w] * v[w]; }
    n = Math.sqrt(n) || 1; for (const w in v) v[w] /= n;
    return v;
  }
  function coseno(a, b) { let s = 0; for (const w in a) if (b[w]) s += a[w] * b[w]; return s; }
  function knn(modelo, texto, k = 5) {
    const q = vectorizar(contar(limpiar(texto)), modelo.idf);
    const vecinos = modelo.vecs.map((v, i) => [coseno(q, v), i]).sort((x, y) => y[0] - x[0]).slice(0, k);
    const tot = vecinos.reduce((a, s) => a + s[0], 0) || 1e-9;
    const votoEstafa = vecinos.reduce((a, s) => a + (modelo.base[s[1]][1] === 1 ? s[0] : 0), 0);
    return { p: votoEstafa / tot, vecinos, vector: q, votoEstafa, total: tot };
  }

  // ---------- 3. Reglas SI-ENTONCES sobre el texto ----------
  function senalesTexto(reglas, texto) {
    const a = sinTildes(texto), b = a.replace(/\d+/g, "numx");
    return reglas.filter(r => { const re = new RegExp(r.patron); return re.test(a) || re.test(b); });
  }

  // ---------- 4. Analizador de enlaces ----------
  const OFICIALES = {
    yape: ["yape.com.pe"], bcp: ["viabcp.com", "bcp.com.pe"], interbank: ["interbank.pe"], bbva: ["bbva.pe", "bbva.com"],
    scotiabank: ["scotiabank.com.pe"], plin: ["plin.pe"], sunat: ["sunat.gob.pe", "gob.pe"], reniec: ["reniec.gob.pe", "gob.pe"],
    serpost: ["serpost.com.pe"], olva: ["olvacourier.com"], bitel: ["bitel.com.pe"], movistar: ["movistar.com.pe"], claro: ["claro.com.pe"],
    entel: ["entel.pe"], netflix: ["netflix.com"], whatsapp: ["whatsapp.com", "wa.me"], facebook: ["facebook.com", "fb.com"],
    mercadolibre: ["mercadolibre.com.pe", "mercadolibre.com"], falabella: ["falabella.com.pe", "falabella.com"], pichincha: ["pichincha.pe"],
    caja: ["cajaarequipa.pe", "cajahuancayo.com.pe", "cajapiura.pe", "cajacusco.com.pe"], nacion: ["bn.com.pe"], google: ["google.com", "google.com.pe"]
  };
  const ACORTADORES = ["bit.ly", "tinyurl.com", "cutt.ly", "t.co", "is.gd", "rb.gy", "shorturl.at", "acortar.link", "goo.su", "ow.ly", "s.id", "tiny.cc", "short.gy", "t.ly", "v.gd"];
  const TLD_RAROS = ["xyz", "click", "top", "online", "site", "info", "live", "icu", "buzz", "shop", "cfd", "sbs", "cyou", "monster", "rest", "lat", "fun", "vip", "work", "link", "club", "tk", "ml", "ga", "cf", "gq"];
  const GANCHO = ["login", "verific", "valida", "actualiz", "segur", "bloque", "desbloque", "premio", "bono", "reembolso", "sorteo", "regalo", "cuenta", "pago", "token", "clave"];

  function levenshtein(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  const esDe = (host, dom) => host === dom || host.endsWith("." + dom);

  function extraerEnlaces(texto) {
    const re = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|pe|xyz|click|top|online|site|info|live|icu|buzz|shop|ly|me|co|io|link|lat|app|club|vip|gd|at|id|gy|cc)(?:\/[^\s<>"']*)?)/gi;
    return [...new Set((texto.match(re) || []).map(u => u.replace(/[).,;:!?»]+$/, "")))];
  }

  function analizarEnlace(crudo) {
    const u = crudo.trim(), s = [];
    const conEsquema = /^[a-z]+:\/\//i.test(u);
    let url;
    try { url = new URL(conEsquema ? u : "http://" + u); }
    catch (e) { return { host: u, url: u, oficial: false, senales: [{ id: "malformado", peso: 1, nombre: "Enlace mal formado", explica: "No parece un enlace normal.", consejo: "No lo abras." }] }; }
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const partes = host.split(".");
    const add = (id, peso, nombre, explica, consejo) => s.push({ id, peso, nombre, explica, consejo });

    if (u.includes("@")) add("arroba", 2, "El enlace esconde su destino con «@»", "Todo lo que va antes de la @ se ignora; el destino real es otro.", "No lo abras.");
    if (host.startsWith("xn--") || host.includes(".xn--")) add("punycode", 2, "Usa letras disfrazadas (punycode)", "Letras de otros alfabetos imitan a las nuestras, por ejemplo «уape» con «у» rusa.", "No lo abras.");
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) add("ip", 2, "Usa números en vez de un nombre", "Las empresas reales no usan direcciones IP en sus enlaces.", "No lo abras.");
    if (ACORTADORES.some(a => esDe(host, a))) add("acortador", 1, "Enlace acortado", `«${host}» oculta la página real a la que te lleva.`, "No abras enlaces acortados que llegan por mensajes.");

    let oficial = false, imita = null;
    for (const [marca, doms] of Object.entries(OFICIALES)) if (doms.some(d => esDe(host, d))) { oficial = marca; break; }
    if (!oficial) {
      const etiquetas = partes.slice(0, -1).join("-").split(/[-.]/);
      for (const marca of Object.keys(OFICIALES)) {
        if (marca.length < 4 && marca !== "bcp") continue;
        if (host.includes(marca)) { imita = marca; break; }
        if (etiquetas.some(e => e.length >= 4 && Math.abs(e.length - marca.length) <= 2 && levenshtein(e, marca) === 1)) { imita = marca; break; }
        const base = OFICIALES[marca][0].split(".")[0];
        if (etiquetas.some(e => e.length >= 5 && e !== base && levenshtein(e, base) <= 1)) { imita = marca; break; }
      }
      if (imita) add("imita", 3, `Imita a ${imita.toUpperCase()}`, `Usa el nombre de ${imita.toUpperCase()}, pero su dominio oficial es ${OFICIALES[imita][0]}.`, `Entra a ${imita.toUpperCase()} solo desde su app oficial.`);
    }
    const tld = partes[partes.length - 1];
    if (TLD_RAROS.includes(tld)) add("tld", 1, `Terminación poco común «.${tld}»`, "Es barata y muy usada en páginas falsas; bancos y entidades peruanas usan .pe, .com.pe o .gob.pe.", "Desconfía de terminaciones raras.");
    if (url.protocol === "http:" && conEsquema) add("http", 1, "Sin candado (http, no https)", "Lo que escribas viaja sin protección.", "Nunca escribas claves en páginas sin https.");
    if ((host.match(/-/g) || []).length >= 2 || partes.length >= 5) add("largo", 1, "Dominio largo o con muchos guiones", "Las páginas falsas arman nombres largos para parecer oficiales.", "");
    const ruta = sinTildes(host + url.pathname + url.search);
    const g = GANCHO.filter(w => ruta.includes(w));
    if (g.length && !oficial) add("gancho", 1, "Palabras gancho en el enlace", `Contiene «${g.slice(0, 3).join("», «")}», típicas de páginas para robar datos.`, "");
    if (oficial) s.push({ id: "oficial", peso: -2, nombre: `Dominio oficial de ${oficial.toUpperCase()}`, explica: `${host} pertenece a ${oficial.toUpperCase()}.`, consejo: "" });
    return { host, url: url.href, senales: s, oficial };
  }

  // ---------- 5. QR de pago (formato EMVCo) ----------
  function leerEMV(t) {
    if (!/^000201/.test(t)) return null;
    const out = {}; let i = 0;
    while (i + 4 <= t.length) {
      const id = t.substr(i, 2), len = parseInt(t.substr(i + 2, 2), 10);
      if (isNaN(len)) break;
      out[id] = t.substr(i + 4, len); i += 4 + len;
    }
    return { nombre: out["59"] || "(sin nombre)", ciudad: out["60"] || "", monto: out["54"] || "" };
  }

  // ---------- 5b. ¿Es un comprobante de pago (Yape, Plin, banco)? ----------
  // Una captura de comprobante no es un mensaje: sus palabras («código de seguridad», «yapeaste»)
  // activarían reglas de estafa por error. Ninguna foto prueba si un pago es real, así que se deriva a verificar en la app.
  const MARCAS_COMPROBANTE = ["yapeaste", "te yapearon", "plineaste", "te plinearon", "codigo de seguridad", "nro. de operacion", "numero de operacion",
    "n° de operacion", "datos de la transaccion", "constancia de", "operacion exitosa", "transferencia exitosa", "pago exitoso", "destino yape"];
  function esComprobante(texto) {
    const t = sinTildes(texto).replace(/\s+/g, " ");
    return MARCAS_COMPROBANTE.filter(m => t.includes(m)).length >= 2;
  }

  // ---------- 6. Agente: combina percepción, modelo y reglas ----------
  function nivelDe(riesgo) { return riesgo >= UMBRAL_ROJO ? "ROJO" : riesgo >= UMBRAL_AMARILLO ? "AMARILLO" : "VERDE"; }

  function agenteTexto(modelo, reglas, texto) {
    if (esComprobante(texto)) {
      return { tipo: "comprobante", nivel: "INFO", riesgo: 0, p: 0, puntos: 0, parteSenales: 0, sims: null, knn: null,
        s: [{ id: "comprobante", peso: 0, nombre: "Es un comprobante de pago, no un mensaje", explica: "Tiene «código de seguridad», «número de operación» o «¡Yapeaste!». Una foto no puede probar si el pago es real o falso: existen apps que fabrican comprobantes idénticos.", consejo: "" }] };
    }
    const r = knn(modelo, texto);
    const s = senalesTexto(reglas, texto);
    const enl = extraerEnlaces(texto).map(analizarEnlace);
    const sEnl = enl.flatMap(e => e.senales.filter(x => x.peso >= 2 || x.peso < 0).map(x => ({ ...x, nombre: x.nombre + " (" + e.host + ")" })));
    const todas = [...s, ...sEnl];
    const puntos = Math.max(0, todas.reduce((a, x) => a + x.peso, 0));
    const parteSenales = Math.min(1, puntos / 4);
    const riesgo = PESO_KNN * r.p + (1 - PESO_KNN) * parteSenales;
    return { tipo: "texto", nivel: nivelDe(riesgo), riesgo, p: r.p, s: todas, sims: r.vecinos, puntos, parteSenales, knn: r };
  }
  function agenteEnlace(crudo) {
    const e = analizarEnlace(crudo);
    const puntos = Math.max(0, e.senales.reduce((a, x) => a + x.peso, 0));
    return { tipo: "enlace", nivel: puntos >= 2 ? "ROJO" : puntos >= 1 ? "AMARILLO" : "VERDE", riesgo: Math.min(1, puntos / 3), s: e.senales, host: e.host, url: e.url, puntos };
  }

  // ---------- 6b. Marcar en el texto original qué partes activaron cada regla (explicabilidad) ----------
  // Devuelve tramos [inicio, fin, clase, nombreRegla] sobre el texto original, sin solaparse.
  function tramosSospechosos(reglas, texto) {
    // Mapa de posiciones: el texto se normaliza letra por letra para poder volver a las posiciones originales.
    let norm = "", mapa = [];
    for (let i = 0; i < texto.length; i++) {
      const c = sinTildes(texto[i]);
      for (const _ of c) { norm += _; mapa.push(i); }
    }
    mapa.push(texto.length);
    const tramos = [];
    for (const r of reglas) {
      if (!r.peso) continue;
      const re = new RegExp(r.patron, "g");
      for (const m of norm.matchAll(re)) {
        if (!m[0]) continue;
        const ini = mapa[m.index], fin = mapa[m.index + m[0].length - 1] + 1;
        tramos.push([ini, fin, r.peso < 0 ? "m-bien" : r.peso >= 2 ? "m-alta" : "m-media", r.nombre]);
      }
    }
    for (const u of extraerEnlaces(texto)) {
      const e = analizarEnlace(u), pts = e.senales.reduce((a, x) => a + x.peso, 0);
      const ini = texto.indexOf(u);
      if (ini >= 0 && pts !== 0) tramos.push([ini, ini + u.length, pts < 0 ? "m-bien" : pts >= 2 ? "m-alta" : "m-media", e.senales.map(x => x.nombre).join(" · ")]);
    }
    // Ordenar por prioridad (alta > media > bien) y quitar solapamientos.
    const prio = { "m-alta": 0, "m-media": 1, "m-bien": 2 };
    tramos.sort((a, b) => prio[a[2]] - prio[b[2]] || (b[1] - b[0]) - (a[1] - a[0]));
    const usados = [];
    for (const t of tramos) if (!usados.some(u => t[0] < u[1] && u[0] < t[1])) usados.push(t);
    return usados.sort((a, b) => a[0] - b[0]);
  }

  // ---------- 7. Evaluación: validación cruzada de k partes ----------
  function validacionCruzada(base, reglas, k = 5) {
    const m = { knn: { tp: 0, fn: 0, fp: 0, tn: 0 }, agente: { tp: 0, fn: 0, fp: 0, tn: 0 } };
    const errores = [];
    for (let f = 0; f < k; f++) {
      const entreno = base.filter((_, i) => i % k !== f), prueba = base.filter((_, i) => i % k === f);
      const mod = entrenar(entreno);
      for (const [t, y] of prueba) {
        const r = agenteTexto(mod, reglas, t);
        for (const [nom, pred] of [["knn", r.p >= 0.5], ["agente", r.nivel === "ROJO" || r.nivel === "AMARILLO"]]) {
          const c = m[nom];
          if (y === 1) pred ? c.tp++ : c.fn++; else pred ? c.fp++ : c.tn++;
        }
        if ((r.nivel === "ROJO" || r.nivel === "AMARILLO") !== (y === 1)) errores.push({ texto: t, real: y, nivel: r.nivel });
      }
    }
    const metricas = c => ({ ...c, exactitud: (c.tp + c.tn) / (c.tp + c.tn + c.fp + c.fn), sensibilidad: c.tp / (c.tp + c.fn), precision: c.tp / ((c.tp + c.fp) || 1) });
    return { knn: metricas(m.knn), agente: metricas(m.agente), errores };
  }

  const Motor = { version: "3.0.0", limpiar, esComprobante, tramosSospechosos, entrenar, knn, senalesTexto, extraerEnlaces, analizarEnlace, leerEMV, agenteTexto, agenteEnlace, validacionCruzada, levenshtein, nivelDe, OFICIALES, PESO_KNN, UMBRAL_ROJO, UMBRAL_AMARILLO };
  if (typeof module !== "undefined" && module.exports) module.exports = Motor;
  else raiz.Motor = Motor;
})(typeof globalThis !== "undefined" ? globalThis : this);
