/*
 * app.js — Interfaz de «¿Es estafa?» (percepción y actuadores del agente).
 * La inteligencia vive en motor.js; aquí solo se leen entradas y se muestran resultados.
 */
(async () => {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = x => (x * 100).toFixed(1).replace(".", ",") + " %";
  const n3 = x => x.toFixed(3).replace(".", ",");

  // ---------- Cargar datos y entrenar ----------
  const [BASE, REGLAS] = await Promise.all([
    fetch("datos/mensajes.json").then(r => r.json()),
    fetch("datos/reglas.json").then(r => r.json())
  ]);
  const MODELO = Motor.entrenar(BASE);
  $("nBase").textContent = $("nBase2").textContent = BASE.length;
  $("ver").textContent = "v" + Motor.version;
  let CV = null;
  const metricas = () => CV || (CV = Motor.validacionCruzada(BASE, REGLAS, 5));
  setTimeout(() => {
    const m = metricas();
    $("mK1").textContent = pct(m.knn.exactitud); $("mK2").textContent = pct(m.knn.sensibilidad);
    $("mA1").textContent = pct(m.agente.exactitud); $("mA2").textContent = pct(m.agente.sensibilidad);
    $("statExact").textContent = pct(m.agente.exactitud);
  }, 50);

  const EJEMPLOS = [
    "Hola ma, este es mi nuevo número, el otro se malogró. No me llames que no puedo contestar, yapéame 300 soles urgente porfa",
    "BCP: Su cuenta fue bloqueada por seguridad. Ingrese a www.bcp-valida.com y confirme su clave en las próximas 24 horas",
    "Chicos, el profe dijo que la exposición del proyecto es el lunes a las 8 en el aula 102",
    "Tu código de WhatsApp es 552-871. No compartas este código con nadie"
  ];
  const TXT = {
    ROJO: ["Probable ESTAFA", "No respondas, no abras enlaces y no envíes dinero ni códigos.", "!"],
    AMARILLO: ["Sospechoso: ten cuidado", "Tiene señales de alerta. Verifica por otro medio antes de hacer algo.", "?"],
    VERDE: ["No encontré señales de estafa", "Parece normal. Igual, nunca compartas claves ni códigos.", "✓"],
    INFO: ["Esto es un comprobante de pago", "Una foto no prueba si el pago es real o falso. Verifica en TU app de Yape, Plin o tu banco.", "i"]
  };
  const TXT_ENL = {
    ROJO: ["Enlace PELIGROSO", "No lo abras ni escribas datos en esa página."],
    AMARILLO: ["Enlace sospechoso", "Mejor no lo abras. Entra a la empresa desde su app oficial."],
    VERDE: ["No encontré señales de peligro", "Aun así, no escribas claves si llegaste por un mensaje."]
  };
  let textoAlerta = "", ultimo = null;

  // ---------- Mostrar resultado (actuadores) ----------
  function mostrar(r, extra = {}) {
    ultimo = { r, extra };
    const base = r.tipo === "enlace" ? TXT_ENL[r.nivel] : TXT[r.nivel];
    const tit = extra.titulo || base[0], frase = extra.frase || base[1];
    $("veredicto").className = "veredicto " + r.nivel;
    $("veredicto").style.setProperty("--p", r.nivel === "INFO" ? "1" : Math.max(0.02, r.riesgo).toFixed(3));
    $("anilloP").textContent = r.nivel === "INFO" ? "?" : Math.round(r.riesgo * 100) + "%";
    $("nivelTxt").textContent = { ROJO: "RIESGO ALTO", AMARILLO: "RIESGO MEDIO", VERDE: "RIESGO BAJO", INFO: "COMPROBANTE" }[r.nivel];
    $("icono").textContent = TXT[r.nivel][2];
    $("vTitulo").textContent = tit; $("vFrase").textContent = frase;
    $("barra").style.width = Math.max(4, Math.round(r.riesgo * 100)) + "%";
    const nS = r.s.filter(x => x.peso > 0).length;
    $("vNumeros").textContent = r.tipo === "comprobante" ? "No se calcula riesgo: un comprobante no es un mensaje y una foto no permite verificar un pago."
      : r.tipo === "texto"
      ? `Riesgo: ${Math.round(r.riesgo * 100)} % · Parecido a estafas conocidas (K-NN): ${Math.round(r.p * 100)} % · Señales de alerta: ${nS}`
      : `Riesgo: ${Math.round(r.riesgo * 100)} % · Señales de alerta: ${nS}`;

    if (extra.leido) { $("cartaLeido").style.display = ""; $("tLeido").textContent = extra.tLeido || "Lo que leyó la app"; $("leido").textContent = extra.leido; }
    else $("cartaLeido").style.display = "none";

    // Mensaje con las partes sospechosas resaltadas
    const original = extra.leido || (r.tipo === "texto" ? $("msg").value.trim() : "");
    if (r.tipo === "texto" && original) {
      const tr = Motor.tramosSospechosos(REGLAS, original);
      let html = "", k = 0;
      for (const [i, f, cls, nom] of tr) { html += esc(original.slice(k, i)) + `<mark class="${cls}" title="${esc(nom)}">${esc(original.slice(i, f))}</mark>`; k = f; }
      html += esc(original.slice(k));
      $("marcado").innerHTML = html;
      $("cartaMarcado").hidden = false;
      $("cartaMarcado").querySelector("h2").textContent = extra.leido ? "Texto de la captura, revisado" : "Tu mensaje, revisado";
      if (extra.leido) $("cartaLeido").style.display = "none";
    } else $("cartaMarcado").hidden = true;

    const pos = r.s.filter(x => x.peso > 0), neg = r.s.filter(x => x.peso < 0 || x.id === "comprobante");
    $("senales").innerHTML = (pos.length || neg.length)
      ? pos.map(x => `<li class="mal"><b>${esc(x.nombre)}.</b> ${esc(x.explica)}</li>`).join("") + neg.map(x => `<li class="bien"><b>${esc(x.nombre)}.</b> ${esc(x.explica)}</li>`).join("")
      : `<li class="bien">No encontré señales típicas de estafa.</li>`;

    const cons = [...new Set([...(extra.consejos || []), ...pos.map(x => x.consejo).filter(Boolean)])];
    if (r.nivel === "ROJO") cons.push("Bloquea el número y repórtalo como spam en WhatsApp.", "Avisa a tu familia, sobre todo a los adultos mayores, de esta modalidad.");
    if (r.nivel === "AMARILLO") cons.push("Confirma con la persona o entidad usando un número que tú ya conocías.");
    if (r.nivel === "VERDE") cons.push("Si algo te parece raro, consulta con alguien de confianza antes de actuar.");
    if (r.nivel === "INFO") cons.push("¿Te pagaron? Abre TU app y busca el movimiento: si no aparece ahí, no te pagaron.",
      "No entregues el producto solo por ver una captura o la pantalla del cliente.",
      "Si el cliente se apura o se molesta porque verificas, es una señal de alerta.",
      "¿Lo enviaste tú? Ese comprobante es tuyo: no compartas el código de seguridad ni tus datos con desconocidos.");
    $("consejos").innerHTML = cons.map(c => `<li>${esc(c)}</li>`).join("");

    if (r.sims) {
      $("cartaVecinos").style.display = "";
      $("vecinos").innerHTML = r.sims.slice(0, 3).map(([s, i]) =>
        `<li><span class="tag ${BASE[i][1] ? "e" : "n"}">${BASE[i][1] ? "ESTAFA" : "NORMAL"}</span>${esc(BASE[i][0])} <span class="mini">(parecido ${Math.round(s * 100)} %)</span></li>`).join("");
    } else $("cartaVecinos").style.display = "none";

    textoAlerta = `${tit}. ${frase}` + (pos.length ? " Señales: " + pos.map(x => x.nombre).join("; ") + "." : "");
    const compartir = r.nivel === "INFO" ? "Consejo: un comprobante de Yape en foto no prueba nada. Verifica siempre el pago en tu propia app." : r.nivel === "VERDE" ? "Revisé un mensaje con «¿Es estafa?» y no encontró señales de estafa."
      : `⚠️ Cuidado con esta estafa. ${pos.slice(0, 3).map(x => x.nombre).join("; ")}. Nunca envíes dinero ni códigos sin verificar por otro medio.`;
    $("btnWsp").href = "https://wa.me/?text=" + encodeURIComponent(compartir);
    pintarTecnico();
    $("resultado").style.display = "block";
    const textoIA = extra.leido || (r.tipo === "texto" ? $("msg").value.trim() : r.url || "");
    $("cartaIA").hidden = true;
    if (textoIA) window.dispatchEvent(new CustomEvent("es:analisis", { detail: { r, extra, texto: textoIA } }));
    if (!matchMedia("(min-width:1024px)").matches) $("resultado").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- Modo técnico: muestra cómo decidió el agente ----------
  function barras(filas, max) {
    return filas.map(([nombre, valor, clase, etiqueta]) =>
      `<div class="fila-bar ${clase || ""}"><b>${esc(nombre)}</b><i style="width:${Math.max(2, valor / (max || 1) * 100)}%"></i><span>${etiqueta}</span></div>`).join("");
  }
  function pintarTecnico() {
    const c = $("cartaTec");
    if (!$("modoTec").checked || !ultimo || ultimo.r.tipo === "comprobante") { c.hidden = true; return; }
    const { r } = ultimo; let h = `<h2>Cómo decidió el agente</h2>`;
    if (r.tipo === "texto") {
      const pal = Object.entries(r.knn.vector).sort((a, b) => b[1] - a[1]).slice(0, 8);
      h += `<h3>1. Percepción → texto limpio (tokens)</h3><div class="dato">${esc(Motor.limpiar(ultimo.extra.leido || $("msg").value).join(" "))}</div>`;
      h += `<h3>2. TF-IDF: palabras con más peso en este mensaje</h3>` + barras(pal.map(([w, v]) => [w, v, "", v.toFixed(3)]), pal[0] ? pal[0][1] : 1);
      h += `<h3>3. K-NN (k = 5): vecinos más parecidos (similitud coseno)</h3>` +
        barras(r.sims.map(([s, i]) => [BASE[i][0].slice(0, 38) + "…", s, BASE[i][1] ? "e" : "n", s.toFixed(3)]), r.sims[0][0] || 1);
      h += `<div class="formula">P(estafa) = Σ sim(estafas) / Σ sim(todos)
          = ${n3(r.knn.votoEstafa)} / ${n3(r.knn.total)}
          = ${n3(r.p)}</div>`;
      h += `<h3>4. Reglas SI-ENTONCES activadas</h3>` + (r.s.length
        ? barras(r.s.map(x => [x.nombre, Math.abs(x.peso), x.peso > 0 ? "e" : "n", (x.peso > 0 ? "+" : "") + x.peso]), 3)
        : `<p class="mini">Ninguna regla se activó.</p>`);
      h += `<div class="formula">puntos  = ${r.puntos}
señales = min(1, ${r.puntos}/4) = ${n3(r.parteSenales)}
riesgo  = 0,5 × ${n3(r.p)} + 0,5 × ${n3(r.parteSenales)}
        = ${n3(r.riesgo)}
SI riesgo ≥ 0,60 → ROJO
SI riesgo ≥ 0,35 → AMARILLO
SI NO → VERDE        ⇒  ${r.nivel}</div>`;
    } else {
      h += `<h3>Reglas del analizador de enlaces</h3>` + (r.s.length
        ? barras(r.s.map(x => [x.nombre, Math.abs(x.peso), x.peso > 0 ? "e" : "n", (x.peso > 0 ? "+" : "") + x.peso]), 3)
        : `<p class="mini">Ninguna regla se activó.</p>`);
      h += `<div class="formula">puntos = ${r.puntos}
SI puntos ≥ 2 → ROJO
SI puntos = 1 → AMARILLO
SI NO → VERDE        ⇒  ${r.nivel}</div>`;
    }
    const m = metricas(), a = m.agente;
    h += `<h3>5. Evaluación del modelo (validación cruzada, 5 partes, ${BASE.length} mensajes)</h3>
      <div class="matriz"><div class="h"></div><div class="h">Predijo estafa</div><div class="h">Predijo normal</div>
      <div class="h">Era estafa</div><div class="ok">${a.tp}</div><div class="mal">${a.fn}</div>
      <div class="h">Era normal</div><div class="mal">${a.fp}</div><div class="ok">${a.tn}</div></div>
      <div class="kpis"><div><b>${pct(a.exactitud)}</b>Exactitud</div><div><b>${pct(a.sensibilidad)}</b>Sensibilidad</div><div><b>${pct(a.precision)}</b>Precisión</div></div>
      <p class="mini">Solo K-NN: exactitud ${pct(m.knn.exactitud)}, sensibilidad ${pct(m.knn.sensibilidad)}. Las reglas del agente corrigen ${m.knn.fn - a.fn} estafas que K-NN dejaba pasar.</p>`;
    c.innerHTML = h; c.hidden = false;
  }

  // ---------- Acciones ----------
  function analizarMensaje() {
    const texto = $("msg").value.trim();
    if (texto.length < 8) { $("msg").focus(); return; }
    mostrar(Motor.agenteTexto(MODELO, REGLAS, texto));
  }
  function revisarEnlace() {
    const u = $("url").value.trim();
    if (!u) { $("url").focus(); return; }
    const r = Motor.agenteEnlace(u);
    mostrar(r, { leido: r.url, tLeido: "Destino del enlace (no se abrió)" });
  }

  // OCR de capturas (Tesseract.js, todo en el navegador)
  let ocrWorker = null;
  async function prepararOCR() {
    if (ocrWorker) return ocrWorker;
    const raiz = new URL(".", location.href).href;
    $("estadoOCR").textContent = "Descargando el modelo de lectura en español (solo la primera vez)…";
    const b64 = await (await fetch(raiz + "lang/spa-traineddata-gz.b64.txt")).text();
    const bin = atob(b64.trim()), datos = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) datos[i] = bin.charCodeAt(i);
    ocrWorker = await Tesseract.createWorker([{ code: "spa", data: datos }], 1, {
      workerPath: raiz + "lib/worker.min.js", corePath: raiz + "lib/core",
      gzip: true, cacheMethod: "none", workerBlobURL: false,
      logger: m => { if (m.status === "recognizing text") { $("estadoOCR").textContent = `Leyendo el texto de la imagen… ${Math.round(m.progress * 100)} %`; $("progOCR").firstElementChild.style.width = Math.round(15 + m.progress * 85) + "%"; } }
    });
    return ocrWorker;
  }
  $("fileCap").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    $("estadoOCR").textContent = "Preparando el lector de texto (la primera vez tarda unos segundos)…";
    $("progOCR").hidden = false; $("progOCR").firstElementChild.style.width = "8%";
    try {
      const w = await prepararOCR();
      const { data } = await w.recognize(f);
      const texto = data.text.replace(/\n{2,}/g, "\n").trim();
      if (texto.length < 8) { $("estadoOCR").textContent = "No pude leer texto en la imagen. Prueba con una captura más nítida."; return; }
      $("msg").value = texto;
      $("estadoOCR").textContent = "✓ Texto leído de la captura. Revísalo y corrígelo si hace falta.";
      mostrar(Motor.agenteTexto(MODELO, REGLAS, texto), { leido: texto, tLeido: "Texto leído de la captura (OCR)" });
    } catch (err) {
      console.error(err);
      $("estadoOCR").textContent = "No se pudo leer la imagen en este navegador. Copia y pega el texto del mensaje.";
    }
    $("progOCR").hidden = true;
    e.target.value = "";
  });

  // Lector de QR (jsQR)
  function leerQR(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        for (const k of [1, 0.5, 0.25, 1.5]) {
          const lado = Math.max(img.width, img.height) * k, f = lado > 1600 ? 1600 / lado : 1;
          const w = Math.round(img.width * k * f), h = Math.round(img.height * k * f);
          const c = document.createElement("canvas"); c.width = w; c.height = h;
          const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, w, h);
          const q = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "attemptBoth" });
          if (q) { URL.revokeObjectURL(img.src); return res(q.data); }
        }
        URL.revokeObjectURL(img.src); res(null);
      };
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  }
  function revisarQR(dato) {
    const emv = Motor.leerEMV(dato);
    if (emv) {
      mostrar({ tipo: "enlace", nivel: "AMARILLO", riesgo: 0.4, s: [], puntos: 0 }, {
        titulo: `QR de pago a nombre de: ${emv.nombre}`,
        frase: "Antes de pagar, confirma que ese nombre es el del negocio o persona a quien quieres pagar.",
        leido: `Pago a: ${emv.nombre}${emv.ciudad ? " · " + emv.ciudad : ""}${emv.monto ? " · Monto fijo: S/ " + emv.monto : ""}`, tLeido: "Datos que contiene el QR",
        consejos: ["Si el nombre no coincide con el del negocio, NO pagues: alguien pudo pegar un sticker falso encima del QR.",
          "Revisa con la mano si hay un sticker pegado sobre el QR original.",
          "Después de pagar, pide al vendedor que confirme en SU app que le llegó."]
      });
      return;
    }
    if (Motor.extraerEnlaces(dato).length || /^https?:/i.test(dato)) {
      const r = Motor.agenteEnlace(dato);
      mostrar(r, { leido: dato, tLeido: "El QR lleva a esta dirección (no se abrió)", consejos: r.nivel !== "VERDE" ? ["No escanees este QR con la cámara ni lo abras."] : [] });
      return;
    }
    mostrar(Motor.agenteTexto(MODELO, REGLAS, dato), { leido: dato, tLeido: "Texto que contiene el QR" });
  }
  $("fileQR").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    $("estadoQR").textContent = "Buscando el código QR en la foto…";
    try {
      const dato = await leerQR(f);
      if (!dato) { $("estadoQR").textContent = "No encontré un código QR. Toma la foto más cerca, de frente y con buena luz."; return; }
      $("estadoQR").textContent = "✓ Código QR leído.";
      revisarQR(dato);
    } catch (err) { $("estadoQR").textContent = "No pude abrir la imagen."; }
    e.target.value = "";
  });

  // ---------- Eventos ----------
  document.querySelectorAll(".pestanas button").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll(".pestanas button").forEach(x => x.setAttribute("aria-selected", x === b));
    document.querySelectorAll(".panel").forEach(p => p.classList.toggle("activo", p.id === b.dataset.p));
    $("resultado").style.display = "none";
  }));
  $("btnAnalizar").addEventListener("click", analizarMensaje);
  $("btnLink").addEventListener("click", revisarEnlace);
  $("url").addEventListener("keydown", e => { if (e.key === "Enter") revisarEnlace(); });
  $("msg").addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) analizarMensaje(); });
  $("btnLimpiar").addEventListener("click", () => { $("msg").value = ""; $("estadoOCR").textContent = ""; $("resultado").style.display = "none"; $("msg").focus(); });
  document.querySelectorAll("[data-ej]").forEach(b => b.addEventListener("click", () => { $("msg").value = EJEMPLOS[+b.dataset.ej]; analizarMensaje(); }));
  document.querySelectorAll("[data-url]").forEach(b => b.addEventListener("click", () => { $("url").value = b.dataset.url; revisarEnlace(); }));
  $("btnVoz").addEventListener("click", () => {
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(textoAlerta); u.lang = "es-PE"; u.rate = .95; speechSynthesis.speak(u); } catch (e) { }
  });
  $("btnCopiar").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(textoAlerta); const b = $("btnCopiar"), antes = b.innerHTML; b.textContent = "✓ Copiado"; setTimeout(() => b.innerHTML = antes, 1500); } catch (e) { }
  });
  try { $("modoTec").checked = localStorage.getItem("modoTec") === "1"; } catch (e) { }
  $("modoTec").addEventListener("change", () => { try { localStorage.setItem("modoTec", $("modoTec").checked ? "1" : "0"); } catch (e) { } pintarTecnico(); });

  // ---------- App instalable (PWA) ----------
  let avisoInstalar = null;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); avisoInstalar = e; $("btnInstalar").style.display = "inline-flex"; });
  $("btnInstalar").addEventListener("click", async () => { if (avisoInstalar) { avisoInstalar.prompt(); avisoInstalar = null; $("btnInstalar").style.display = "none"; } });
  const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (esIOS && !instalada && window.top === window) $("ayudaIOS").style.display = "block";
  if ("serviceWorker" in navigator && window.top === window) {
    try {
      // Si había una versión anterior instalada, al activarse la nueva la página se recarga una vez sola.
      const habiaControl = !!navigator.serviceWorker.controller;
      let recargado = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (habiaControl && !recargado) { recargado = true; location.reload(); } });
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => r.update()).catch(() => { });
    } catch (e) { }
  }

  window.__app = { Motor, MODELO, REGLAS, BASE, revisarQR, mostrar };
})();
