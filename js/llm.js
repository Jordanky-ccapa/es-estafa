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
    "6) Los datos personales llegan ocultos como [TELÉFONO], [DNI_O_NÚMERO], [TARJETA], [CORREO] o [CÓDIGO]; no intentes adivinarlos."
  ].join("\n");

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
  async function generar(clave, modelo, contenidos, { json = false, temperatura = 0.3 } = {}) {
    const cuerpo = {
      systemInstruction: { parts: [{ text: SISTEMA }] },
      contents: contenidos,
      generationConfig: { temperature: temperatura, maxOutputTokens: 1024, ...(json ? { responseMimeType: "application/json" } : {}) }
    };
    const r = await fetch(`${API}/models/${modelo}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": clave }, body: JSON.stringify(cuerpo)
    });
    if (!r.ok) throw await errorAPI(r);
    const d = await r.json();
    const partes = d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts;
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

  const LLM = { redactar, elegirModelo, ordenarModelos, generarConRespaldo, SISTEMA, contextoAnalisis, promptAnalisis, promptEvaluacion, extraerJSON, normalizarAnalisis, coinciden, listarModelos, generar };
  if (typeof module !== "undefined" && module.exports) module.exports = LLM;
  else raiz.LLM = LLM;
})(typeof globalThis !== "undefined" ? globalThis : this);
