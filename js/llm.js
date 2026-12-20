/*
 * llm.js — Núcleo del modelo de lenguaje (Gemini de Google) para «¿Es estafa?».
 * Funciona en el navegador y en Node.js (las partes sin red se prueban con node --test).
 *
 * Diseño de IA híbrida:
 *   1) El motor clásico (TF-IDF + K-NN + reglas) analiza primero: rápido, explicable y sin internet.
 *   2) El modelo de lenguaje recibe ese análisis como contexto (grounding) y aporta táctica, explicación
 *      en lenguaje simple, conversación y redacción de documentos.
 *   3) Privacidad: antes de enviar nada se ocultan teléfonos, DNI, tarjetas, correos y códigos.
 */
(function (raiz) {
  "use strict";
  const API = "https://generativelanguage.googleapis.com/v1beta";

  // ---------- 1. Privacidad: ocultar datos personales antes de enviar ----------
  function redactar(texto) {
    const cambios = [];
    const poner = (re, etiqueta) => {
      texto = texto.replace(re, m => { cambios.push(etiqueta); return `[${etiqueta}]`; });
    };
    poner(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "CORREO");
    poner(/\b(?:\d[ -]?){13,19}\b/g, "TARJETA");
    poner(/(?:\+?51[ -]?)?\b9\d{2}[ -]?\d{3}[ -]?\d{3}\b/g, "TELÉFONO");
    poner(/\bDNI\s*:?\s*\d{8}\b|\b\d{8}\b/gi, "DNI_O_NÚMERO");
    poner(/\b\d{3}[ -]\d{3}\b|\b\d{4,6}\b(?=[^\d]|$)/g, "CÓDIGO");
    return { texto, cambios };
  }

  // ---------- 2. Elegir automáticamente un modelo disponible ----------
  // Preferimos modelos estables y económicos («flash-lite», luego «flash»), en su versión más nueva.
  function ordenarModelos(modelos) {
    const ok = modelos.filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => m.name.replace(/^models\//, ""))
      .filter(n => /gemini/.test(n) && !/(tts|image|embed|live|audio|vision|aqa|learnlm|robotics|computer|native)/.test(n));
    const version = n => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
    const puntaje = n => (/flash-lite/.test(n) ? 3 : /flash/.test(n) ? 2 : /pro/.test(n) ? 1 : 0) * 100
      + version(n) * 10 - (/(preview|exp|experimental)/.test(n) ? 50 : 0) - (/-\d{3,}$/.test(n) ? 1 : 0) + (/latest/.test(n) ? 0.5 : 0);
    return ok.sort((a, b) => puntaje(b) - puntaje(a));
  }
  const elegirModelo = modelos => ordenarModelos(modelos)[0] || null;

  // ---------- 3. Instrucciones del sistema (prompt engineering) ----------
  const SISTEMA = [
    "Eres «Centinela», el asistente anti-estafas de la app «¿Es estafa?», para personas en el Perú (incluye Juliaca y Puno).",
    "Hablas en español peruano sencillo, con frases cortas, pensando también en adultos mayores.",
    "Reglas: 1) Nunca pidas claves, códigos, números de tarjeta, DNI ni datos personales. 2) Recomienda solo canales oficiales: la app o la línea oficial del banco, la Policía Nacional (105) y la División de Estafas de la PNP por WhatsApp (980 122 390).",
    "3) No inventes datos, leyes ni números de teléfono que no estén en estas instrucciones. Si no sabes algo, dilo. 4) Una foto o captura de un comprobante nunca prueba un pago: hay que verificarlo en la propia app.",
    "5) Recibirás el análisis previo de un modelo de aprendizaje automático (K-NN + reglas). Úsalo como evidencia, pero razona por tu cuenta; si no estás de acuerdo, explica por qué.",
    "6) Los datos personales llegan ocultos como [TELÉFONO], [DNI_O_NÚMERO], [TARJETA], [CORREO] o [CÓDIGO]; no intentes adivinarlos.",
    "7) Tienes herramientas de la app (modelo clásico, analizador de enlaces, casos parecidos, sitios oficiales y planes de respuesta). Úsalas para comprobar antes de afirmar; no inventes sus resultados.",
    "8) Si te piden explicar en quechua o aimara, responde en esa lengua con frases muy simples (variedad del sur del Perú / Puno) y después da la versión en español."
  ].join("\n");

  // ---------- 3b. Herramientas del agente (function calling) ----------
  // El modelo de lenguaje decide cuáles usar; la app las ejecuta en el navegador y le devuelve el resultado.
  const HERRAMIENTAS = [
    { name: "revisar_mensaje", description: "Ejecuta el modelo de aprendizaje automático de la app (TF-IDF + K-NN con 230 mensajes etiquetados + 13 reglas SI-ENTONCES). Sin 'texto', revisa el mensaje ORIGINAL completo del usuario (incluye los datos que tú ves ocultos). Devuelve nivel, riesgo, probabilidad K-NN y señales activadas.",
      parameters: { type: "OBJECT", properties: { texto: { type: "STRING", description: "Otro texto a revisar. Omítelo para revisar el mensaje del usuario." } } } },
    { name: "analizar_enlace", description: "Revisa un enlace SIN abrirlo: imitación de marcas peruanas (Levenshtein), acortadores, terminaciones raras, http sin s, IP, punycode, '@' y palabras gancho.",
      parameters: { type: "OBJECT", properties: { url: { type: "STRING", description: "El enlace o dominio a revisar." } }, required: ["url"] } },
    { name: "buscar_casos_parecidos", description: "Busca en el conjunto de datos los mensajes más parecidos (similitud coseno TF-IDF) y dice si cada uno era estafa o normal.",
      parameters: { type: "OBJECT", properties: { texto: { type: "STRING", description: "Texto a comparar. Omítelo para usar el mensaje del usuario." }, cantidad: { type: "INTEGER", description: "Cuántos casos (1 a 5)." } } } },
    { name: "sitio_oficial", description: "Devuelve los dominios web oficiales de una entidad peruana (bancos, Yape, Plin, SUNAT, RENIEC, operadoras, couriers). Úsalo en lugar de adivinar.",
      parameters: { type: "OBJECT", properties: { entidad: { type: "STRING", description: "Nombre de la entidad, por ejemplo BCP, Yape o SUNAT." } }, required: ["entidad"] } },
    { name: "plan_si_ya_caiste", description: "Devuelve el plan de acción oficial de la app, ordenado por urgencia, para alguien que ya cayó en una estafa.",
      parameters: { type: "OBJECT", properties: { situacion: { type: "STRING", enum: ["dinero", "datos", "compra", "whatsapp", "enlace"], description: "dinero: envió dinero; datos: dio clave, código o tarjeta; compra: pagó una compra que no llegó; whatsapp: le robaron la cuenta; enlace: abrió un enlace o instaló una app." } }, required: ["situacion"] } }
  ];
  const NIVEL_TXT = { ROJO: "probable estafa", AMARILLO: "sospechoso", VERDE: "sin señales de estafa", INFO: "comprobante de pago" };
  const pc = x => Math.round((x || 0) * 100) + " %";

  // ctx = { Motor, MODELO, REGLAS, texto (original, solo local), planes }
  function ejecutarHerramienta(nombre, args, ctx) {
    args = args || {};
    const { Motor, MODELO, REGLAS } = ctx;
    try {
      if (nombre === "revisar_mensaje") {
        const r = Motor.agenteTexto(MODELO, REGLAS, args.texto || ctx.texto || "");
        const senales = (r.s || []).filter(x => x.peso).map(x => x.nombre);
        return { resultado: { nivel: NIVEL_TXT[r.nivel], riesgo: pc(r.riesgo), probabilidad_knn: pc(r.p), senales },
          resumen: `${NIVEL_TXT[r.nivel]} · riesgo ${pc(r.riesgo)} · ${senales.length} señales` };
      }
      if (nombre === "analizar_enlace") {
        const url = String(args.url || "").trim();
        if (!url) return { resultado: { error: "Falta el enlace." }, resumen: "sin enlace" };
        const r = Motor.agenteEnlace(url);
        const senales = (r.s || []).filter(x => x.peso).map(x => x.nombre);
        const nivel = r.nivel === "ROJO" ? "peligroso" : r.nivel === "AMARILLO" ? "sospechoso" : "sin señales de peligro";
        return { resultado: { dominio: r.host, nivel, senales }, resumen: `${r.host}: ${nivel}` };
      }
      if (nombre === "buscar_casos_parecidos") {
        const k = Math.max(1, Math.min(5, parseInt(args.cantidad, 10) || 3));
        const q = Motor.knn(MODELO, args.texto || ctx.texto || "", k);
        const casos = q.vecinos.map(([sim, i]) => ({ mensaje: MODELO.base[i][0], tipo: MODELO.base[i][1] ? "estafa" : "normal", parecido: pc(sim) }));
        const est = casos.filter(c => c.tipo === "estafa").length;
        return { resultado: { casos }, resumen: `${est} de ${casos.length} casos parecidos eran estafa` };
      }
      if (nombre === "sitio_oficial") {
        const e = String(args.entidad || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/g, "");
        const alias = { banco: "nacion", bancodelanacion: "nacion", bn: "nacion", mercado: "mercadolibre", cajaarequipa: "caja", cajahuancayo: "caja", cajapiura: "caja", cajacusco: "caja" };
        const clave = Object.keys(Motor.OFICIALES).find(m => e === m || e.includes(m)) || alias[e];
        if (!clave) return { resultado: { entidad: args.entidad, encontrado: false, consejo: "No está en la lista de la app. Busca la web oficial escribiendo tú mismo la dirección o usa la app oficial; no uses enlaces recibidos." }, resumen: `${args.entidad}: no está en la lista` };
        return { resultado: { entidad: clave, dominios_oficiales: Motor.OFICIALES[clave], consejo: "Cualquier otro dominio que use el nombre de esta entidad es sospechoso. Para llamar, usa el número de la app oficial o el de tu tarjeta." },
          resumen: `${clave}: ${Motor.OFICIALES[clave].join(", ")}` };
      }
      if (nombre === "plan_si_ya_caiste") {
        const plan = (ctx.planes || {})[args.situacion];
        if (!plan) return { resultado: { error: "Situación no reconocida." }, resumen: "situación no reconocida" };
        return { resultado: { situacion: args.situacion, pasos: plan.map(([cuando, que]) => `${cuando}: ${que}`) }, resumen: `plan «${args.situacion}» de ${plan.length} pasos` };
      }
      return { resultado: { error: "Herramienta desconocida: " + nombre }, resumen: "herramienta desconocida" };
    } catch (e) {
      return { resultado: { error: String(e.message || e) }, resumen: "error al ejecutar" };
    }
  }

  // Bucle del agente: el modelo pide herramientas, la app las ejecuta, y se repite hasta que responde con texto.
  // llamarModelo(contenidos, { sinHerramientas }) -> contenido del modelo { role:"model", parts:[...] }
  async function ejecutarAgente({ llamarModelo, contenidos, ejecutar, alPaso = () => { }, maxPasos = 5 }) {
    contenidos = contenidos.slice();
    const pasos = [];
    for (let vuelta = 0; vuelta <= maxPasos; vuelta++) {
      const c = await llamarModelo(contenidos, { sinHerramientas: vuelta === maxPasos });
      const partes = (c && c.parts) || [];
      const llamadas = partes.filter(p => p.functionCall);
      if (!llamadas.length) {
        const texto = partes.filter(p => p.text && !p.thought).map(p => p.text).join("").trim();
        if (!texto) throw new Error("El modelo no devolvió texto.");
        contenidos.push({ role: "model", parts: partes });
        return { texto, pasos, contenidos };
      }
      contenidos.push({ role: "model", parts: partes });
      const respuestas = [];
      for (const { functionCall: fc } of llamadas) {
        const r = ejecutar(fc.name, fc.args || {});
        const paso = { nombre: fc.name, args: fc.args || {}, resumen: r.resumen };
        pasos.push(paso); alPaso(paso, pasos);
        respuestas.push({ functionResponse: { name: fc.name, ...(fc.id ? { id: fc.id } : {}), response: { resultado: r.resultado } } });
      }
      contenidos.push({ role: "user", parts: respuestas });
    }
    throw new Error("El agente no terminó a tiempo.");
  }

  function promptAgente(textoRedactado, tipo) {
    return `Investiga si este ${tipo === "enlace" ? "enlace" : "mensaje"} es una estafa. Trabaja como un agente: primero usa la herramienta revisar_mensaje` +
      (tipo === "enlace" ? " o analizar_enlace" : "") + "; si hay enlaces, analízalos; si nombra a una entidad, comprueba su sitio oficial; si dudas, busca casos parecidos. No llames dos veces a la misma herramienta con lo mismo.\n\n" +
      `${tipo === "enlace" ? "Enlace" : "Mensaje"} (con datos personales ocultos):\n"""${textoRedactado}"""\n\n` +
      "Cuando termines, responde SOLO con un objeto JSON con estas claves:\n" +
      '{"veredicto": "ESTAFA" | "SOSPECHOSO" | "NORMAL" | "COMPROBANTE", "tactica": "nombre corto de la modalidad (falso familiar, suplantación bancaria, premio falso, cobro por adelantado, robo de cuenta de WhatsApp, oferta laboral falsa, ninguna…)", ' +
      '"confianza": número de 0 a 100, "explicacion": "2 o 3 frases en lenguaje muy simple que mencionen lo que encontraron las herramientas", "pasos": ["3 acciones concretas y seguras"], "coincide_con_modelo": true o false}';
  }

  // ---------- 3c. Audio (multimodal): tipo MIME que acepta Gemini ----------
  function mimeAudio(nombre, tipo) {
    const ext = String(nombre || "").toLowerCase().split(".").pop();
    const porExt = { opus: "audio/ogg", ogg: "audio/ogg", oga: "audio/ogg", mp3: "audio/mp3", mpeg: "audio/mp3", m4a: "audio/aac", aac: "audio/aac", wav: "audio/wav", flac: "audio/flac", aiff: "audio/aiff", aif: "audio/aiff", webm: "audio/webm", mp4: "audio/aac" };
    if (porExt[ext]) return porExt[ext];
    if (/ogg|opus/.test(tipo)) return "audio/ogg";
    if (/mpeg|mp3/.test(tipo)) return "audio/mp3";
    if (/mp4|m4a|aac/.test(tipo)) return "audio/aac";
    if (/wav/.test(tipo)) return "audio/wav";
    return tipo && tipo.startsWith("audio/") ? tipo : null;
  }
  const PROMPT_AUDIO = "Transcribe este audio de WhatsApp en español, tal como se dice (sin resumir ni corregir). Si hay más de una voz, separa las intervenciones con saltos de línea. " +
    'Responde SOLO con JSON: {"transcripcion": "…", "idioma": "español | quechua | aimara | otro", "audible": true o false}';

  function contextoAnalisis(r) {
    if (!r) return "Sin análisis previo.";
    const n = { ROJO: "probable estafa", AMARILLO: "sospechoso", VERDE: "sin señales de estafa", INFO: "comprobante de pago" }[r.nivel];
    const s = (r.s || []).filter(x => x.peso).map(x => `${x.nombre} (${x.peso > 0 ? "+" : ""}${x.peso})`).join("; ") || "ninguna";
    return `Análisis del modelo de aprendizaje automático: ${n}; riesgo ${Math.round((r.riesgo || 0) * 100)} %` +
      (r.tipo === "texto" ? `; parecido a estafas conocidas (K-NN) ${Math.round((r.p || 0) * 100)} %` : "") + `. Señales activadas: ${s}.`;
  }

  function promptAnalisis(textoRedactado, r, tipo) {
    return `${contextoAnalisis(r)}\n\n${tipo === "enlace" ? "Enlace" : "Mensaje"} a evaluar (con datos ocultos):\n"""${textoRedactado}"""\n\n` +
      "Responde SOLO con un objeto JSON con estas claves:\n" +
      '{"veredicto": "ESTAFA" | "SOSPECHOSO" | "NORMAL" | "COMPROBANTE", "tactica": "nombre corto de la modalidad (por ejemplo: falso familiar, suplantación bancaria, premio falso, cobro por adelantado, robo de cuenta de WhatsApp, oferta laboral falsa, ninguna)", ' +
      '"confianza": número de 0 a 100, "explicacion": "2 o 3 frases en lenguaje muy simple", "pasos": ["3 acciones concretas y seguras"], "coincide_con_modelo": true o false}';
  }

  function promptEvaluacion(mensajes) {
    return "Clasifica cada mensaje como estafa (1) o normal (0). Los datos personales están ocultos.\n" +
      mensajes.map((m, i) => `${i + 1}. """${m}"""`).join("\n") +
      `\n\nResponde SOLO con un arreglo JSON de ${mensajes.length} números (1 o 0), en el mismo orden. Ejemplo: [1,0,1]`;
  }

  // ---------- 4. Leer JSON aunque venga con texto alrededor ----------
  function extraerJSON(texto) {
    if (typeof texto !== "string") return null;
    const limpio = texto.replace(/```(?:json)?/gi, "").trim();
    try { return JSON.parse(limpio); } catch (e) { }
    const ini = Math.min(...["{", "["].map(c => { const i = limpio.indexOf(c); return i < 0 ? Infinity : i; }));
    if (ini === Infinity) return null;
    const cierre = limpio[ini] === "{" ? "}" : "]";
    const fin = limpio.lastIndexOf(cierre);
    try { return JSON.parse(limpio.slice(ini, fin + 1)); } catch (e) { return null; }
  }

  function normalizarAnalisis(o) {
    if (!o || typeof o !== "object") return null;
    const v = String(o.veredicto || "").toUpperCase();
    return {
      veredicto: ["ESTAFA", "SOSPECHOSO", "NORMAL", "COMPROBANTE"].includes(v) ? v : "SOSPECHOSO",
      tactica: String(o.tactica || "no identificada").slice(0, 80),
      confianza: Math.max(0, Math.min(100, Math.round(+o.confianza || 0))),
      explicacion: String(o.explicacion || "").slice(0, 600),
      pasos: (Array.isArray(o.pasos) ? o.pasos : []).map(x => String(x).slice(0, 200)).slice(0, 4),
      coincide: o.coincide_con_modelo !== false
    };
  }

  // ¿El modelo de lenguaje coincide con el motor clásico?
  function coinciden(nivelMotor, veredictoLLM) {
    const alerta = n => n === "ROJO" || n === "AMARILLO";
    if (nivelMotor === "INFO") return veredictoLLM === "COMPROBANTE";
    return alerta(nivelMotor) === (veredictoLLM === "ESTAFA" || veredictoLLM === "SOSPECHOSO");
  }

  // ---------- 5. Llamadas a la API (solo navegador) ----------
  async function listarModelos(clave) {
    const r = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": clave } });
    if (!r.ok) throw await errorAPI(r);
    return (await r.json()).models || [];
  }
  async function generar(clave, modelo, contenidos, { json = false, temperatura = 0.3, herramientas = null, sinHerramientas = false, crudo = false, maxTokens = 1024 } = {}) {
    const cuerpo = {
      systemInstruction: { parts: [{ text: SISTEMA }] },
      contents: contenidos,
      generationConfig: { temperature: temperatura, maxOutputTokens: maxTokens, ...(json ? { responseMimeType: "application/json" } : {}) }
    };
    if (herramientas) {
      cuerpo.tools = [{ functionDeclarations: herramientas }];
      cuerpo.toolConfig = { functionCallingConfig: { mode: sinHerramientas ? "NONE" : "AUTO" } };
    }
    const r = await fetch(`${API}/models/${modelo}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": clave }, body: JSON.stringify(cuerpo)
    });
    if (!r.ok) throw await errorAPI(r);
    const d = await r.json();
    const partes = d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts;
    if (crudo) {
      if (!partes || !partes.length) throw new Error("El modelo no devolvió respuesta (puede haberla bloqueado su filtro de seguridad).");
      return { role: "model", parts: partes };
    }
    const texto = (partes || []).map(p => p.text || "").join("").trim();
    if (!texto) throw new Error("El modelo no devolvió texto (puede haberlo bloqueado su filtro de seguridad).");
    return texto;
  }
  async function errorAPI(r) {
    let msg = "";
    try { msg = ((await r.json()).error || {}).message || ""; } catch (e) { }
    const e = (texto) => Object.assign(new Error(texto), { status: r.status });
    if (r.status === 400 && /key/i.test(msg)) return e("La clave no es válida. Revísala en Google AI Studio.");
    if (r.status === 401 || r.status === 403) return e("La clave no tiene permiso para usar Gemini.");
    if (r.status === 429) return e("Se alcanzó el límite gratuito de consultas. Espera un momento o inténtalo mañana.");
    if (r.status === 503 || r.status === 500 || r.status === 502 || r.status === 504) return e("Los servidores de Gemini están saturados en este momento. Inténtalo en unos minutos.");
    if (r.status === 404) return e("Ese modelo ya no está disponible.");
    return e(`Error ${r.status} del servicio de Gemini${msg ? ": " + msg.slice(0, 120) : ""}.`);
  }

  // Reintenta ante saturación y, si sigue fallando, prueba con el siguiente modelo disponible (tolerancia a fallos).
  const TEMPORALES = [429, 500, 502, 503, 504, 404];
  const espera = ms => new Promise(r => setTimeout(r, ms));
  async function generarConRespaldo(clave, modelos, contenidos, opciones = {}, alCambiar = () => { }) {
    let ultimoError = null;
    for (let i = 0; i < Math.min(modelos.length, 4); i++) {
      for (let intento = 0; intento < (i === 0 ? 2 : 1); intento++) {
        try {
          const texto = await generar(clave, modelos[i], contenidos, opciones);
          return { texto, modelo: modelos[i] };
        } catch (err) {
          ultimoError = err;
          if (!TEMPORALES.includes(err.status)) throw err;
          if (intento === 0 && i === 0 && err.status !== 404) { alCambiar(modelos[i], "reintento"); await espera(1500); }
        }
      }
      if (i + 1 < modelos.length) alCambiar(modelos[i + 1], "cambio");
    }
    throw ultimoError;
  }

  const LLM = { redactar, elegirModelo, ordenarModelos, generarConRespaldo, SISTEMA, HERRAMIENTAS, ejecutarHerramienta, ejecutarAgente, promptAgente, mimeAudio, PROMPT_AUDIO, contextoAnalisis, promptAnalisis, promptEvaluacion, extraerJSON, normalizarAnalisis, coinciden, listarModelos, generar };
  if (typeof module !== "undefined" && module.exports) module.exports = LLM;
  else raiz.LLM = LLM;
})(typeof globalThis !== "undefined" ? globalThis : this);
