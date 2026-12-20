/*
 * asistente.js — «Centinela»: segunda opinión, conversación y evaluación con un modelo de lenguaje (Gemini).
 * Usa la clave gratuita del propio usuario (Google AI Studio). Sin clave, la app funciona igual con el motor clásico.
 */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/^\s*[-*•]\s+/gm, "• ").replace(/\n/g, "<br>");
  const CLAVE_LS = "esEstafa.gemini.v1";

  // ---------- Configuración (clave y modelo) ----------
  let conf = null;
  try { conf = JSON.parse(localStorage.getItem(CLAVE_LS)); } catch (e) { }
  const conectado = () => !!(conf && conf.clave && conf.modelo);
  const guardarConf = (c, persistir) => { conf = c; try { persistir ? localStorage.setItem(CLAVE_LS, JSON.stringify(c)) : localStorage.removeItem(CLAVE_LS); } catch (e) { } };

  function formConexion(cont, alConectar) {
    cont.innerHTML = `
      <div class="iaConex">
        <p>Conecta un <b>modelo de lenguaje</b> (Gemini de Google) para tener una segunda opinión, conversar sobre el mensaje y redactar documentos. Es gratis: crea tu clave en
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> (botón «Crear clave de API») y pégala aquí.</p>
        <label class="etiqueta" for="iaClave" style="font-size:15px">Clave de API de Gemini</label>
        <input type="password" id="iaClave" autocomplete="off" spellcheck="false" placeholder="Pega aquí tu clave (empieza con AQ. o AIza)">
        <label class="pCheck" style="font-size:14px"><input type="checkbox" id="iaGuardar" checked> Recordarla en este dispositivo</label>
        <div class="fila" style="margin-top:6px"><button class="btn primario" id="iaConectar">Conectar</button></div>
        <p class="mini" id="iaEstadoCon"></p>
        <p class="mini">🔒 Tu clave se guarda solo en este navegador y viaja directo a Google. Antes de enviar un mensaje, la app oculta teléfonos, DNI, tarjetas, correos y códigos.</p>
      </div>`;
    $("iaConectar").onclick = async () => {
      const clave = $("iaClave").value.trim();
      if (clave.length < 20) { $("iaEstadoCon").textContent = "Pega una clave válida (copia la clave completa desde Google AI Studio)."; return; }
      $("iaConectar").disabled = true; $("iaEstadoCon").textContent = "Conectando y eligiendo el mejor modelo disponible…";
      try {
        const candidatos = LLM.ordenarModelos(await LLM.listarModelos(clave));
        if (!candidatos.length) throw new Error("No encontré un modelo Gemini disponible para esta clave.");
        guardarConf({ clave, modelo: candidatos[0], candidatos: candidatos.slice(0, 6) }, $("iaGuardar").checked);
        pintarEstadoGlobal();
        alConectar();
      } catch (e) {
        $("iaEstadoCon").textContent = "❌ " + e.message; $("iaConectar").disabled = false;
      }
    };
  }

  function desconectar() { guardarConf(null, false); pintarEstadoGlobal(); if (ultimo) iniciar(ultimo); pintarEval(); }

  function pintarEstadoGlobal() {
    const b = $("iaChip");
    if (!b) return;
    b.textContent = conectado() ? "IA: " + conf.modelo : "IA sin conectar";
    b.classList.toggle("on", conectado());
  }

  // ---------- Llamada con reintentos y modelo de respaldo ----------
  async function llamar(contenidos, opciones, aviso) {
    let lista = (conf.candidatos && conf.candidatos.length) ? conf.candidatos : [conf.modelo];
    try {
      const r = await LLM.generarConRespaldo(conf.clave, lista, contenidos, opciones, (m, tipo) => aviso && aviso(tipo === "reintento" ? "Gemini está saturado; reintentando…" : `Probando con otro modelo: ${m}…`));
      if (conf.candidatos && r.modelo !== conf.candidatos[0]) conf.candidatos = [r.modelo, ...conf.candidatos.filter(m => m !== r.modelo)];
      return r;
    } catch (e) {
      // Configuraciones antiguas sin lista de respaldo: pedir la lista una vez y reintentar.
      if (lista.length === 1 && [429, 500, 502, 503, 504, 404].includes(e.status)) {
        conf.candidatos = LLM.ordenarModelos(await LLM.listarModelos(conf.clave)).slice(0, 6);
        try { if (localStorage.getItem(CLAVE_LS)) localStorage.setItem(CLAVE_LS, JSON.stringify(conf)); } catch (x) { }
        const resto = conf.candidatos.filter(m => m !== lista[0]);
        return LLM.generarConRespaldo(conf.clave, resto.length ? resto : conf.candidatos, contenidos, opciones, (m) => aviso && aviso(`Probando con otro modelo: ${m}…`));
      }
      throw e;
    }
  }

  // ---------- Herramientas del agente ----------
  const HERR = {
    revisar_mensaje: ["🧠", "Modelo clásico (K-NN + reglas)"], analizar_enlace: ["🔗", "Analizar enlace"],
    buscar_casos_parecidos: ["📚", "Casos parecidos"], sitio_oficial: ["🏛️", "Sitio oficial"], plan_si_ya_caiste: ["🆘", "Plan de respuesta"]
  };
  const ctxHerr = texto => { const a = window.__app; return { Motor: a.Motor, MODELO: a.MODELO, REGLAS: a.REGLAS, texto, planes: (window.__respuesta || {}).PLANES }; };
  const argCorto = a => { const v = a.url || a.entidad || a.situacion || (a.texto ? "«" + String(a.texto).slice(0, 40) + (String(a.texto).length > 40 ? "…" : "") + "»" : ""); return v ? " " + esc(v) : ""; };
  const liPaso = p => `<li><span class="hIc">${(HERR[p.nombre] || ["🔧"])[0]}</span><span><b>${esc((HERR[p.nombre] || ["", p.nombre])[1])}</b>${argCorto(p.args)} → ${esc(p.resumen)}</span></li>`;
  const esDeClave = e => e && (e.status === 401 || e.status === 403 || (e.status === 400 && /clave/i.test(e.message)) || e.status === 429);

  // El modelo de lenguaje trabaja como agente: decide qué herramientas de la app usar.
  async function agente(contenidos, ctx, aviso, alPaso) {
    let usado = conf.modelo;
    const out = await LLM.ejecutarAgente({
      contenidos, alPaso,
      llamarModelo: async (cs, { sinHerramientas }) => {
        const r = await llamar(cs, { crudo: true, herramientas: LLM.HERRAMIENTAS, sinHerramientas, temperatura: 0.1 }, aviso);
        usado = r.modelo; return r.texto;
      },
      ejecutar: (n, a) => LLM.ejecutarHerramienta(n, a, ctx)
    });
    return { ...out, modelo: usado };
  }

  // ---------- Segunda opinión + conversación ----------
  let ultimo = null, hAgente = [], hSimple = [], ctxActual = null, cache = new Map(), turno = 0;

  function iniciar(det) {
    ultimo = det; hAgente = []; hSimple = [];
    const carta = $("cartaIA"), cuerpo = $("iaCuerpo");
    carta.hidden = false;
    if (!conectado()) { formConexion(cuerpo, () => iniciar(ultimo)); return; }
    analizar(det);
  }

  async function analizar(det) {
    const mio = ++turno;
    const cuerpo = $("iaCuerpo");
    const { texto: red, cambios } = LLM.redactar(det.texto);
    const tipo = det.r.tipo === "enlace" ? "enlace" : "texto";
    ctxActual = ctxHerr(det.texto);
    cuerpo.innerHTML = `<div class="iaCargando"><span class="giro"></span><span>El agente de IA está investigando el mensaje…</span></div><ol class="iaTraza vivo" id="iaVivo"></ol>`;
    const aviso = t => { const c = document.querySelector("#iaCuerpo .iaCargando"); if (c && mio === turno) c.lastChild.textContent = t; };
    try {
      const clave = tipo + "|" + red;
      let res = cache.get(clave);
      if (!res) {
        const pAg = LLM.promptAgente(red, tipo);
        try {
          const out = await agente([{ role: "user", parts: [{ text: pAg }] }], ctxActual, aviso, p => {
            if (mio !== turno) return;
            const v = $("iaVivo"); if (v) v.insertAdjacentHTML("beforeend", liPaso(p));
            aviso(`Usando: ${(HERR[p.nombre] || ["", p.nombre])[1]}…`);
          });
          const a = LLM.normalizarAnalisis(LLM.extraerJSON(out.texto));
          if (!a) throw new Error("No pude entender la conclusión del agente.");
          res = { a, crudo: out.texto, pasos: out.pasos, hAgente: out.contenidos, prompt: pAg, modelo: out.modelo, modo: "agente" };
        } catch (e) {
          if (esDeClave(e) || mio !== turno) throw e;
          console.warn("Agente con herramientas no disponible; análisis directo:", e);
          aviso("Analizando de forma directa…");
          const prompt = LLM.promptAnalisis(red, det.r, tipo);
          const r = await llamar([{ role: "user", parts: [{ text: prompt }] }], { json: true, temperatura: 0.1 }, aviso);
          const a = LLM.normalizarAnalisis(LLM.extraerJSON(r.texto));
          if (!a) throw new Error("No pude entender la respuesta del modelo.");
          res = { a, crudo: r.texto, pasos: [], hAgente: null, prompt, modelo: r.modelo, modo: "directo" };
        }
        cache.set(clave, res);
      }
      if (mio !== turno) return;
      const { a, pasos, modelo: usado } = res;
      hSimple = [{ role: "user", parts: [{ text: res.prompt + "\n\n" + LLM.contextoAnalisis(det.r) }] }, { role: "model", parts: [{ text: res.crudo }] }];
      hAgente = res.hAgente ? res.hAgente.slice() : null;
      const ok = LLM.coinciden(det.r.nivel, a.veredicto);
      const clase = { ESTAFA: "ROJO", SOSPECHOSO: "AMARILLO", NORMAL: "VERDE", COMPROBANTE: "INFO" }[a.veredicto];
      const resumenCambios = cambios.length ? [...new Set(cambios)].map(c => `${c} ×${cambios.filter(x => x === c).length}`).join(", ") : "ninguno";
      cuerpo.innerHTML = `
        <div class="iaVer ${clase}">
          <span class="iaTag">${esc(a.veredicto)}</span>
          <b>${esc(a.tactica.charAt(0).toUpperCase() + a.tactica.slice(1))}</b>
          <span class="iaConf">Confianza ${a.confianza} %</span>
        </div>
        <p class="iaExp">${fmt(a.explicacion)}</p>
        ${a.pasos.length ? `<ol class="iaPasos">${a.pasos.map(p => `<li>${fmt(p)}</li>`).join("")}</ol>` : ""}
        <div class="iaAcuerdo ${ok ? "si" : "no"}">${ok ? "✓ Coincide con el modelo de aprendizaje automático (K-NN + reglas)." : "⚠ No coincide con el modelo de aprendizaje automático. Cuando dos modelos no coinciden, lo más seguro es verificar por otro medio."}</div>
        ${pasos.length ? `<div class="iaTrazaCaja"><div class="iaTrazaT">🤖 Cómo investigó el agente · ${pasos.length} ${pasos.length === 1 ? "herramienta" : "herramientas"}</div><ol class="iaTraza">${pasos.map(liPaso).join("")}</ol><p class="mini">El modelo de lenguaje eligió estas herramientas por su cuenta; la app las ejecutó en tu navegador.</p></div>` : `<p class="mini">Análisis directo (sin herramientas).</p>`}
        <details class="iaDet"><summary>Lo que se envió al modelo (datos ocultos: ${esc(resumenCambios)})</summary><div class="dato">${esc(red)}</div><p class="mini">Modelo: ${esc(usado)} · <a href="#" id="iaDesc">Desconectar IA</a></p></details>
        <div class="iaChat" id="iaChat"></div>
        <div class="chips" id="iaRapidas">${rapidas(det.r).map(q => `<button class="chip">${esc(q)}</button>`).join("")}</div>
        <div class="iaEntrada"><input type="text" id="iaPregunta" placeholder="Pregúntale algo sobre este mensaje…" autocomplete="off"><button class="btn primario" id="iaEnviar" aria-label="Enviar">Enviar</button></div>`;
      $("iaDesc").onclick = e => { e.preventDefault(); desconectar(); };
      document.querySelectorAll("#iaRapidas .chip").forEach(b => b.onclick = () => preguntar(b.textContent));
      $("iaEnviar").onclick = () => preguntar($("iaPregunta").value);
      $("iaPregunta").onkeydown = e => { if (e.key === "Enter") preguntar($("iaPregunta").value); };
      window.dispatchEvent(new CustomEvent("es:ia", { detail: { analisis: a, coincide: ok, pasos } }));
    } catch (e) {
      if (mio !== turno) return;
      cuerpo.innerHTML = `<p class="iaError">❌ ${esc(e.message)}</p><div class="fila"><button class="btn sec" id="iaReint">Reintentar</button><button class="btn sec" id="iaDesc2">Cambiar clave</button></div>`;
      $("iaReint").onclick = () => analizar(det);
      $("iaDesc2").onclick = desconectar;
    }
  }

  function rapidas(r) {
    if (r.nivel === "INFO") return ["¿Cómo verifico que me pagaron?", "¿Qué hago si el pago no aparece?", "Explícaselo a mi abuelita", "Explícalo en quechua"];
    if (r.nivel === "VERDE") return ["¿Por qué parece normal?", "¿Qué señales debería vigilar?", "Explícaselo a mi abuelita", "Explícalo en quechua"];
    return ["¿Qué hago si ya pagué o respondí?", "Explícaselo a mi abuelita", "Explícalo en quechua", "Explícalo en aimara", "Escribe un aviso para mi familia", "¿Por qué es estafa?"];
  }

  async function preguntar(q) {
    q = (q || "").trim();
    if (!q || !conectado()) return;
    const chat = $("iaChat"), { texto: qRed } = LLM.redactar(q);
    $("iaPregunta").value = "";
    chat.insertAdjacentHTML("beforeend", `<div class="burb yo">${esc(qRed)}</div><div class="burb ia" id="iaPend"><span class="giro"></span></div>`);
    $("iaEnviar").disabled = true;
    const lengua = /quechua|aimara|aymara/i.test(q);
    const pide = { role: "user", parts: [{ text: qRed + "\n\n(Responde en texto simple, sin JSON, en máximo " + (lengua ? 160 : 120) + " palabras. Usa herramientas solo si te ayudan a comprobar algo.)" }] };
    let resp = null, pasos = [];
    try {
      if (hAgente) {
        try {
          const out = await agente([...hAgente, pide], ctxActual, null, () => { });
          resp = out.texto; pasos = out.pasos; hAgente = out.contenidos;
        } catch (e) { if (esDeClave(e)) throw e; console.warn("Chat sin herramientas:", e); hAgente = null; }
      }
      if (resp === null) resp = (await llamar([...hSimple, pide], { temperatura: 0.4 })).texto;
      hSimple.push(pide, { role: "model", parts: [{ text: resp }] });
      const usadas = pasos.length ? `<div class="burbHerr">🔧 Usó: ${pasos.map(p => esc((HERR[p.nombre] || ["", p.nombre])[1]) + argCorto(p.args) + " → " + esc(p.resumen)).join(" · ")}</div>` : "";
      const nota = lengua ? `<div class="burbHerr">⚠ Traducción automática: puede tener errores. Pide a un hablante que la revise.</div>` : "";
      $("iaPend").outerHTML = `<div class="burb ia">${fmt(resp)}${usadas}${nota}</div>`;
    } catch (e) {
      $("iaPend").outerHTML = `<div class="burb ia err">❌ ${esc(e.message)}</div>`;
    }
    $("iaEnviar").disabled = false;
  }

  // ---------- Audios de WhatsApp (multimodal): el modelo de lenguaje transcribe la nota de voz ----------
  let audioPendiente = null;
  function prepararAudio() {
    const inp = $("fileAud"); if (!inp) return;
    inp.addEventListener("change", e => {
      const f = e.target.files[0]; e.target.value = "";
      if (!f) return;
      const mime = LLM.mimeAudio(f.name, f.type);
      if (!mime) { $("estadoOCR").textContent = "Ese archivo no parece un audio. Usa una nota de voz (.opus, .ogg, .m4a, .mp3 o .wav)."; return; }
      if (f.size > 14 * 1024 * 1024) { $("estadoOCR").textContent = "El audio es muy largo (máximo 14 MB)."; return; }
      audioPendiente = { f, mime };
      pedirPermisoAudio();
    });
    const ej = $("ejAudio");
    if (ej) ej.onclick = async () => {
      try {
        const b = await (await fetch("datos/audio_ejemplo.mp3")).blob();
        audioPendiente = { f: new File([b], "audio_ejemplo_llamada_banco.mp3", { type: "audio/mpeg" }), mime: "audio/mp3" };
        pedirPermisoAudio();
        $("audCon").scrollIntoView({ behavior: "smooth", block: "nearest" });
      } catch (e) { $("estadoOCR").textContent = "No se pudo cargar el audio de ejemplo."; }
    };
  }
  function pedirPermisoAudio() {
    const caja = $("audCon");
    if (!conectado()) {
      formConexion(caja, () => pedirPermisoAudio());
      caja.insertAdjacentHTML("afterbegin", `<p class="mini"><b>Para revisar audios</b> la app usa el modelo de lenguaje (Gemini), que entiende voz.</p>`);
      return;
    }
    if (audioPendiente.url) URL.revokeObjectURL(audioPendiente.url);
    audioPendiente.url = URL.createObjectURL(audioPendiente.f);
    caja.innerHTML = `<div class="audAviso"><p>🎙️ <b>${esc(audioPendiente.f.name)}</b></p><audio controls preload="metadata" src="${audioPendiente.url}"></audio>
      <p class="mini">El audio se enviará a Google para transcribirlo. En un audio no se pueden ocultar los datos personales: no envíes audios donde se digan claves o números de tarjeta.</p>
      <div class="fila"><button class="btn primario" id="audSi">Transcribir y analizar</button><button class="btn sec" id="audNo">Cancelar</button></div></div>`;
    $("audNo").onclick = () => { caja.innerHTML = ""; audioPendiente = null; };
    $("audSi").onclick = transcribir;
  }
  const aBase64 = f => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = mal; r.readAsDataURL(f); });
  async function transcribir() {
    const caja = $("audCon"), { f, mime } = audioPendiente;
    caja.innerHTML = `<div class="iaCargando"><span class="giro"></span><span>El modelo de lenguaje está escuchando el audio…</span></div>`;
    try {
      const datos = await aBase64(f);
      const r = await llamar([{ role: "user", parts: [{ inlineData: { mimeType: mime, data: datos } }, { text: LLM.PROMPT_AUDIO }] }], { json: true, temperatura: 0, maxTokens: 2048 },
        t => { const c = caja.querySelector(".iaCargando"); if (c) c.lastChild.textContent = t; });
      const o = LLM.extraerJSON(r.texto) || {};
      const texto = String(o.transcripcion || "").trim();
      if (!texto || o.audible === false) throw new Error("No se entendió lo que dice el audio. Prueba con otro audio o escribe el mensaje.");
      caja.innerHTML = "";
      $("msg").value = texto;
      $("estadoOCR").textContent = "✓ Audio transcrito por el modelo de lenguaje" + (o.idioma && !/espa/i.test(o.idioma) ? ` (idioma: ${o.idioma})` : "") + ". Revísalo y corrígelo si hace falta.";
      const a = window.__app;
      a.mostrar(a.Motor.agenteTexto(a.MODELO, a.REGLAS, texto), { leido: texto, tLeido: "Transcripción del audio (modelo de lenguaje)" });
    } catch (e) {
      caja.innerHTML = `<p class="iaError">❌ ${esc(e.message)}</p><div class="fila"><button class="btn sec" id="audRe">Reintentar</button></div>`;
      $("audRe").onclick = transcribir;
    }
    audioPendiente = audioPendiente && { ...audioPendiente };
  }

  // ---------- Evaluación: modelo clásico vs modelo de lenguaje (mismos 30 mensajes nuevos) ----------
  let EVAL = null;
  async function pintarEval() {
    const caja = $("evalIA");
    if (!caja) return;
    if (!EVAL) { try { EVAL = await (await fetch("datos/evaluacion.json")).json(); } catch (e) { caja.innerHTML = ""; return; } }
    caja.innerHTML = `
      <h3 class="pH" style="margin-top:4px">Clásico vs. modelo de lenguaje</h3>
      <p class="mini" style="margin-top:-4px">${EVAL.length} mensajes nuevos que el K-NN nunca vio (${EVAL.filter(x => x[1]).length} estafas). El modelo de lenguaje los clasifica en una sola consulta.</p>
      <div id="evalRes"></div>
      <button class="btn sec" id="evalBtn" style="width:100%;margin-top:10px">${conectado() ? "Evaluar el modelo de lenguaje" : "Conectar Gemini para comparar"}</button>
      <div id="evalCon"></div>`;
    pintarTablaEval(null);
    $("evalBtn").onclick = () => conectado() ? evaluar() : formConexion($("evalCon"), () => { $("evalCon").innerHTML = ""; pintarEval(); });
  }
  function metricas(pred) {
    let tp = 0, fn = 0, fp = 0, tn = 0;
    EVAL.forEach(([, y], i) => { const p = pred[i] === 1; if (y) p ? tp++ : fn++; else p ? fp++ : tn++; });
    return { exactitud: (tp + tn) / EVAL.length, sensibilidad: tp / ((tp + fn) || 1), falsas: fp };
  }
  function predClasico() {
    const a = window.__app;
    return EVAL.map(([t]) => { const n = a.Motor.agenteTexto(a.MODELO, a.REGLAS, t).nivel; return n === "ROJO" || n === "AMARILLO" ? 1 : 0; });
  }
  function pintarTablaEval(llm) {
    const pc = (x) => Math.round(x * 100) + " %";
    const filas = [["Clásico (K-NN + reglas)", metricas(predClasico())]];
    if (llm) {
      filas.push(["Modelo de lenguaje", metricas(llm)]);
      const cl = predClasico();
      filas.push(["Híbrido: alerta si alguno alerta", metricas(cl.map((v, i) => v || llm[i] ? 1 : 0))]);
      filas.push(["Híbrido: alerta si ambos alertan", metricas(cl.map((v, i) => v && llm[i] ? 1 : 0))]);
    }
    $("evalRes").innerHTML = `<div class="scroll"><table class="tEval"><tr><th>Modelo</th><th>Exactitud</th><th>Estafas detectadas</th><th>Falsas alarmas</th></tr>
      ${filas.map(([n, m]) => `<tr><td>${n}</td><td><b>${pc(m.exactitud)}</b></td><td>${pc(m.sensibilidad)}</td><td>${m.falsas}</td></tr>`).join("")}</table></div>
      ${llm ? `<p class="mini">«Alguno alerta» prioriza no dejar pasar estafas; «ambos alertan» prioriza no asustar con falsas alarmas.</p>` : ""}`;
  }
  async function evaluar() {
    $("evalBtn").disabled = true; $("evalBtn").textContent = "Consultando al modelo de lenguaje…";
    try {
      const msgs = EVAL.map(([t]) => LLM.redactar(t).texto);
      const crudo = (await llamar([{ role: "user", parts: [{ text: LLM.promptEvaluacion(msgs) }] }], { json: true, temperatura: 0 }, t => { $("evalBtn").textContent = t; })).texto;
      const arr = LLM.extraerJSON(crudo);
      if (!Array.isArray(arr) || arr.length !== EVAL.length) throw new Error("La respuesta no tuvo " + EVAL.length + " resultados.");
      pintarTablaEval(arr.map(x => +x === 1 ? 1 : 0));
      $("evalBtn").textContent = "Evaluar de nuevo";
    } catch (e) {
      $("evalRes").insertAdjacentHTML("beforeend", `<p class="iaError">❌ ${esc(e.message)}</p>`);
      $("evalBtn").textContent = "Reintentar";
    }
    $("evalBtn").disabled = false;
  }

  // ---------- Enlaces con la app ----------
  window.addEventListener("es:analisis", e => iniciar(e.detail));
  document.addEventListener("DOMContentLoaded", () => {
    pintarEstadoGlobal();
    prepararAudio();
    $("iaChip").onclick = () => { $("como").scrollIntoView({ behavior: "smooth" }); };
    pintarEval();
  });
  window.__ia = { conectado: () => conectado(), conf: () => conf, generar: async (contenidos, op) => (await llamar(contenidos, op)).texto, formConexion };
})();
