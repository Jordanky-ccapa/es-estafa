// Pruebas automáticas del motor de IA. Ejecutar con:  node --test tests/
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const Motor = require("../js/motor.js");
const BASE = require("../datos/mensajes.json");
const REGLAS = require("../datos/reglas.json");
const MODELO = Motor.entrenar(BASE);
const nivel = t => Motor.agenteTexto(MODELO, REGLAS, t).nivel;
const nivelEnlace = u => Motor.agenteEnlace(u).nivel;
const ids = u => Motor.analizarEnlace(u).senales.map(s => s.id);

describe("Datos", () => {
  test("hay 230 mensajes etiquetados con 0 o 1", () => {
    assert.equal(BASE.length, 230);
    assert.ok(BASE.every(([t, y]) => typeof t === "string" && t.length > 5 && (y === 0 || y === 1)));
  });
  test("las clases están balanceadas (entre 45 % y 55 % de estafas)", () => {
    const p = BASE.filter(([, y]) => y === 1).length / BASE.length;
    assert.ok(p > 0.45 && p < 0.55, `proporción: ${p}`);
  });
  test("todas las reglas tienen una expresión regular válida", () => {
    for (const r of REGLAS) assert.doesNotThrow(() => new RegExp(r.patron), r.id);
  });
});

describe("Preprocesamiento", () => {
  test("quita tildes, pasa a minúsculas y marca números, montos y enlaces", () => {
    const t = Motor.limpiar("Yapéame S/ 300 URGENTE en bit.ly/abc, código 123");
    assert.ok(t.includes("yapeame") && t.includes("dinerox") && t.includes("urlx") && t.includes("numx") && t.includes("urgente"));
  });
  test("elimina palabras vacías y palabras cortas", () => {
    assert.deepEqual(Motor.limpiar("de la en y a mi tu"), []);
  });
});

describe("K-NN", () => {
  test("devuelve 5 vecinos ordenados de mayor a menor similitud", () => {
    const r = Motor.knn(MODELO, "Mamá cambié de número, yapéame urgente");
    assert.equal(r.vecinos.length, 5);
    for (let i = 1; i < 5; i++) assert.ok(r.vecinos[i - 1][0] >= r.vecinos[i][0]);
  });
  test("la probabilidad está entre 0 y 1", () => {
    const { p } = Motor.knn(MODELO, "hola cómo estás");
    assert.ok(p >= 0 && p <= 1);
  });
  test("un mensaje idéntico a uno de la base tiene similitud ≈ 1", () => {
    const r = Motor.knn(MODELO, BASE[0][0]);
    assert.ok(r.vecinos[0][0] > 0.99);
  });
});

describe("Agente: mensajes de estafa → ROJO o AMARILLO", () => {
  const estafas = [
    "Hola ma, este es mi nuevo número. No me llames, yapéame 300 soles urgente",
    "BCP: su cuenta fue bloqueada, ingrese a bcp-seguro.xyz y confirme su clave",
    "Felicidades ganaste un celular, paga 30 soles de envío para recibirlo",
    "Serpost: su paquete está retenido, pague 20 soles de aduana para liberarlo",
    "Gana 500 soles diarios desde casa dando likes, cupos limitados",
    "Préstamo sin Infocorp, envía foto de tu DNI por ambos lados",
    "Te envié un código por error, me lo pasas porfa?",
    "Yape: tiene un reembolso, ingrese su número de tarjeta para recibirlo",
  ];
  for (const t of estafas) test(t.slice(0, 50), () => assert.notEqual(nivel(t), "VERDE"));
  test("el falso familiar con 4 señales sale ROJO", () => assert.equal(nivel(estafas[0]), "ROJO"));
});

describe("Agente: mensajes normales → VERDE", () => {
  const normales = [
    "Chicos el profe dijo que la exposición es el lunes en el aula 102",
    "Ma ya llegué bien a Juliaca, el viaje estuvo tranquilo",
    "Tu código de WhatsApp es 552-871. No compartas este código con nadie",
    "Vamos a jugar fulbito el sábado?",
    "Recordatorio: su cita médica es el jueves a las 9 am",
  ];
  for (const t of normales) test(t.slice(0, 50), () => assert.equal(nivel(t), "VERDE"));
});

describe("Analizador de enlaces", () => {
  test("yape-seguro.xyz imita a Yape → ROJO", () => { assert.equal(nivelEnlace("http://yape-seguro.xyz/validar"), "ROJO"); assert.ok(ids("http://yape-seguro.xyz").includes("imita")); });
  test("viabcpp.com (una letra cambiada) imita a BCP", () => assert.ok(ids("https://www.viabcpp.com/login").includes("imita")));
  test("interbank-validacion.com → ROJO", () => assert.equal(nivelEnlace("https://interbank-validacion.com"), "ROJO"));
  test("bit.ly se detecta como acortador", () => assert.ok(ids("https://bit.ly/abc").includes("acortador")));
  test("una dirección IP se detecta", () => assert.ok(ids("http://192.168.1.5/yape").includes("ip")));
  test("el truco de la arroba se detecta", () => assert.ok(ids("https://www.bcp.com.pe@estafa.xyz/").includes("arroba")));
  test("punycode se detecta", () => assert.ok(ids("https://xn--ape-mdd.com").includes("punycode")));
  test("http sin s se detecta", () => assert.ok(ids("http://tienda-ejemplo.com").includes("http")));
  for (const u of ["https://www.gob.pe/sunat", "https://www.viabcp.com", "https://yape.com.pe", "https://meet.google.com/abc-defg-hij", "https://www.interbank.pe"])
    test(`dominio oficial ${u} → VERDE`, () => assert.equal(nivelEnlace(u), "VERDE"));
  test("extrae enlaces de un texto", () => {
    const enl = Motor.extraerEnlaces("entra a yape-seguro.xyz/x o a https://bit.ly/a.");
    assert.equal(enl.length, 2);
    assert.ok(enl.includes("yape-seguro.xyz/x") && enl.includes("https://bit.ly/a"));
  });
  test("distancia de Levenshtein", () => { assert.equal(Motor.levenshtein("yape", "yapee"), 1); assert.equal(Motor.levenshtein("bcp", "bcp"), 0); });
});

describe("QR de pago (EMVCo)", () => {
  const tlv = c => c.map(([k, v]) => k + String(v.length).padStart(2, "0") + v).join("");
  test("lee el nombre y la ciudad del comercio", () => {
    const qr = tlv([["00", "01"], ["01", "11"], ["52", "5411"], ["53", "604"], ["58", "PE"], ["59", "BODEGA DONA ROSA"], ["60", "JULIACA"], ["63", "ABCD"]]);
    assert.deepEqual(Motor.leerEMV(qr), { nombre: "BODEGA DONA ROSA", ciudad: "JULIACA", monto: "" });
  });
  test("un texto que no es QR de pago devuelve null", () => assert.equal(Motor.leerEMV("http://hola.com"), null));
});

describe("Evaluación del modelo (validación cruzada 5 partes)", () => {
  const cv = Motor.validacionCruzada(BASE, REGLAS, 5);
  test("el agente supera el 85 % de exactitud", () => assert.ok(cv.agente.exactitud >= 0.85, cv.agente.exactitud));
  test("el agente detecta al menos el 85 % de las estafas (sensibilidad)", () => assert.ok(cv.agente.sensibilidad >= 0.85, cv.agente.sensibilidad));
  test("el agente (K-NN + reglas) es mejor que K-NN solo", () => assert.ok(cv.agente.exactitud > cv.knn.exactitud));
  test("la matriz de confusión suma 230", () => { const a = cv.agente; assert.equal(a.tp + a.fn + a.fp + a.tn, 230); });
});

describe("Comprobantes de pago (fotos reales de Yape leídas con OCR)", () => {
  const ocr = [
    "¡Yapeaste!\nMaricruz Cha*\nE 02 dic. 2026 | () 05:36 p. m.\nCÓDIGO DE SEGURIDAD 4 5 5\nDATOS DE LA TRANSACCIÓN\nNro. de celular A A 768\nDestino Yape\nNro. de operación 25928455",
    "¡Yapeaste!\n71.30\nRodel Col*\nE 19 nov. 2026 | Y) 05:13 p. m.\nCÓDIGO DE SEGURIDAD 8 85\nDATOS DE LA TRANSACCIÓN\nNro. de celular a A 560\nDestino Yape\nNro. de operación 32202885",
    "¡Yapeaste!\nEber Mam*\nE 21 oct. 2026 | () 03:57 p. m.\nCÓDIGO DE SEGURIDAD 9 5 8\nDATOS DE LA TRANSACCIÓN\nNro. de celular Ax 143\nDestino Yape\nNro. de operación 15898958",
  ];
  for (const t of ocr) test("se reconoce como comprobante, no como estafa: " + t.split("\n")[1], () => assert.equal(nivel(t), "INFO"));
  test("un aviso normal «Yapeaste S/ 15 a Juan» sigue en VERDE", () =>
    assert.equal(nivel("Yapeaste S/ 15.00 a Juan Pérez. Si no reconoces esta operación comunícate con tu banco desde la app"), "VERDE"));
  test("pedir devolver un yapeo «por error» sigue siendo sospechoso", () =>
    assert.notEqual(nivel("Hola, te yapeé 100 soles por equivocación, por favor devuélvemelos a este número, te mando la captura"), "VERDE"));
});

describe("Mensajes del Modo prueba (la app debe acertarlos todos para que la prueba con personas sea justa)", () => {
  const SET_A = [
    ["Mamita soy yo, se me cayó el celular al agua y estoy usando el de un amigo. Necesito que me yapees 250 para pagar algo urgente, no me llames que no tiene saldo", 1],
    ["Ma, ya salí de clases, llego a la casa como a las 7. ¿Hay algo para cenar?", 0],
    ["Interbank: Su tarjeta ha sido bloqueada temporalmente. Para reactivarla ingrese a interbank-seguridad.online y valide sus datos", 1],
    ["Hola, te escribe la tienda donde compraste la licuadora. Tu pedido llega mañana entre 9 y 1. Gracias por tu compra", 0],
    ["¡Felicidades! Su número fue elegido en el sorteo navideño de Plaza Vea. Para recibir su premio de S/ 2,000 deposite 50 soles de trámite", 1],
    ["Hermano, el profe movió la práctica para el jueves, avisa a los demás del grupo", 0]
  ];
  const SET_B = [
    ["Olva Courier: tu paquete no pudo ser entregado. Paga S/ 5.90 de reprogramación aquí: olva-envios.xyz/pago", 1],
    ["Hija, ya te deposité para tu pasaje, revisa tu cuenta y avísame cuando llegues", 0],
    ["Trabaja desde tu celular dando likes a videos de YouTube. Ganas 40 soles por tarea y retiras por Yape. Escríbenos", 1],
    ["Recordatorio del centro de salud: su cita de control es el lunes a las 8 am. Traiga su DNI", 0],
    ["Hola, por error te mandé un código de 6 números a tu celular, ¿me lo puedes pasar? Es para recuperar mi cuenta", 1],
    ["¿Vamos a la feria de Juliaca el domingo? Dicen que hay buenas ofertas", 0]
  ];
  for (const [texto, y] of [...SET_A, ...SET_B])
    test((y ? "estafa: " : "normal: ") + texto.slice(0, 45), () => {
      const n = nivel(texto);
      assert.equal(n === "ROJO" || n === "AMARILLO", y === 1);
    });
});

describe("Resaltado de partes sospechosas (explicabilidad)", () => {
  const texto = "Mamá, este es mi nuevo número. No me llames, yapéame 300 soles URGENTE";
  const tr = Motor.tramosSospechosos(REGLAS, texto);
  test("marca «nuevo número», «No me llames», «yapéame» y «URGENTE» sobre el texto original", () => {
    const partes = tr.map(([i, f]) => texto.slice(i, f).toLowerCase());
    for (const esperado of ["nuevo número", "no me llames", "yapéa", "urgente"]) assert.ok(partes.some(p => p.includes(esperado)), esperado + " → " + partes.join(" | "));
  });
  test("los tramos no se solapan y están ordenados", () => {
    for (let k = 1; k < tr.length; k++) assert.ok(tr[k - 1][1] <= tr[k][0]);
  });
  test("«No me llames» es alerta fuerte (peso 2)", () => {
    const t = tr.find(([i, f]) => texto.slice(i, f).toLowerCase().includes("no me llames"));
    assert.equal(t[2], "m-alta");
  });
  test("un enlace que imita a Yape se marca completo como alerta fuerte", () => {
    const m = "Valida tu cuenta en yape-seguro.xyz/login hoy";
    const t = Motor.tramosSospechosos(REGLAS, m).find(([i, f]) => m.slice(i, f).includes("yape-seguro.xyz"));
    assert.ok(t && t[2] === "m-alta");
  });
  test("el aviso «No compartas este código» se marca como señal de confianza", () => {
    const m = "Tu código de WhatsApp es 552-871. No compartas este código con nadie";
    assert.ok(Motor.tramosSospechosos(REGLAS, m).some(t => t[2] === "m-bien"));
  });
  test("un mensaje normal no tiene marcas", () => assert.equal(Motor.tramosSospechosos(REGLAS, "Mañana estudiamos en la biblioteca a las 4").length, 0));
});

const LLM = require("../js/llm.js");
describe("Módulo del modelo de lenguaje (sin red)", () => {
  test("oculta teléfono, DNI, tarjeta, correo y código antes de enviar", () => {
    const { texto, cambios } = LLM.redactar("Llama al 987 654 321 o +51 912345678, DNI 45678912, tarjeta 4557 8800 1234 5678, código 552-871, correo ana@mail.com, monto S/ 300");
    for (const dato of ["987 654 321", "912345678", "45678912", "4557 8800 1234 5678", "552-871", "ana@mail.com"]) assert.ok(!texto.includes(dato), dato);
    assert.ok(texto.includes("S/ 300"), "los montos se conservan");
    assert.equal(cambios.length, 6);
  });
  test("elige un modelo estable «flash-lite» y descarta los que no generan texto", () => {
    const m = LLM.elegirModelo([
      { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash-preview-tts", supportedGenerationMethods: ["generateContent"] },
      { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] }]);
    assert.equal(m, "gemini-2.5-flash-lite");
  });
  test("prefiere la versión más nueva y estable", () => {
    const m = LLM.elegirModelo(["gemini-2.0-flash-lite", "gemini-3.0-flash-lite", "gemini-3.5-flash-lite-preview"].map(n => ({ name: "models/" + n, supportedGenerationMethods: ["generateContent"] })));
    assert.equal(m, "gemini-3.0-flash-lite");
  });
  test("sin modelos disponibles devuelve null", () => assert.equal(LLM.elegirModelo([]), null));
  test("lee JSON aunque venga dentro de ```json o con texto alrededor", () => {
    assert.deepEqual(LLM.extraerJSON('```json\n{"veredicto":"ESTAFA"}\n```'), { veredicto: "ESTAFA" });
    assert.deepEqual(LLM.extraerJSON("Resultado: [1, 0, 1] listo"), [1, 0, 1]);
    assert.equal(LLM.extraerJSON("sin json"), null);
  });
  test("normaliza respuestas incompletas o fuera de rango", () => {
    const a = LLM.normalizarAnalisis({ veredicto: "estafa", confianza: 140, pasos: "no es lista" });
    assert.equal(a.veredicto, "ESTAFA"); assert.equal(a.confianza, 100); assert.deepEqual(a.pasos, []);
    assert.equal(LLM.normalizarAnalisis({ veredicto: "quizás" }).veredicto, "SOSPECHOSO");
  });
  test("compara el veredicto del LLM con el del motor clásico", () => {
    assert.ok(LLM.coinciden("ROJO", "ESTAFA")); assert.ok(LLM.coinciden("AMARILLO", "SOSPECHOSO"));
    assert.ok(LLM.coinciden("VERDE", "NORMAL")); assert.ok(!LLM.coinciden("VERDE", "ESTAFA")); assert.ok(LLM.coinciden("INFO", "COMPROBANTE"));
  });
  test("el prompt incluye el análisis del modelo clásico (grounding)", () => {
    const r = Motor.agenteTexto(MODELO, REGLAS, "Mamá este es mi nuevo número, yapéame urgente");
    const p = LLM.promptAnalisis("Mamá este es mi nuevo número, yapéame urgente", r, "texto");
    assert.ok(/aprendizaje automático/.test(p) && /Señales activadas/.test(p) && /JSON/.test(p));
  });
  test("las instrucciones prohíben pedir datos sensibles", () => assert.ok(/Nunca pidas claves/.test(LLM.SISTEMA)));
});

describe("Conjunto de evaluación externo (30 mensajes que el modelo nunca vio)", () => {
  const EVAL = require("../datos/evaluacion.json");
  test("tiene 30 mensajes balanceados y ninguno está en los datos de entrenamiento", () => {
    assert.equal(EVAL.length, 30); assert.equal(EVAL.filter(x => x[1] === 1).length, 15);
    const base = new Set(BASE.map(([t]) => t));
    assert.ok(EVAL.every(([t]) => !base.has(t)));
  });
  test("el agente clásico acierta al menos el 90 % y detecta todas las estafas", () => {
    let ok = 0, tp = 0;
    for (const [t, y] of EVAL) { const n = nivel(t); const p = n === "ROJO" || n === "AMARILLO"; if (p === (y === 1)) ok++; if (p && y) tp++; }
    assert.ok(ok / EVAL.length >= 0.9, ok); assert.equal(tp, 15);
  });
});

describe("Tolerancia a fallos del modelo de lenguaje", () => {
  const original = global.fetch;
  test("si el primer modelo está saturado (503), usa el siguiente", async () => {
    const llamados = [];
    global.fetch = async (url) => {
      llamados.push(url);
      if (url.includes("modelo-a")) return { ok: false, status: 503, json: async () => ({ error: { message: "high demand" } }) };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "hola" }] } }] }) };
    };
    const cambios = [];
    const r = await LLM.generarConRespaldo("clave", ["modelo-a", "modelo-b"], [], {}, (m, t) => cambios.push(t + ":" + m));
    global.fetch = original;
    assert.equal(r.modelo, "modelo-b"); assert.equal(r.texto, "hola");
    assert.equal(llamados.filter(u => u.includes("modelo-a")).length, 2, "reintenta una vez el primer modelo");
    assert.deepEqual(cambios, ["reintento:modelo-a", "cambio:modelo-b"]);
  });
  test("una clave inválida no se reintenta", async () => {
    global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: "API key not valid" } }) });
    await assert.rejects(LLM.generarConRespaldo("x", ["a", "b"], []), /clave no es válida/);
    global.fetch = original;
  });
});

describe("Agente con herramientas (function calling)", () => {
  const planes = { dinero: [["Ahora mismo", "Llama a tu banco."], ["Hoy", "Denuncia al 105."]] };
  const ctx = { Motor, MODELO, REGLAS, planes, texto: "Hola ma, este es mi nuevo número 987654321, no me llames, yapéame 300 soles urgente" };
  test("declara 5 herramientas con nombre, descripción y parámetros", () => {
    assert.equal(LLM.HERRAMIENTAS.length, 5);
    for (const h of LLM.HERRAMIENTAS) { assert.match(h.name, /^[a-z_]+$/); assert.ok(h.description.length > 20); assert.equal(h.parameters.type, "OBJECT"); }
  });
  test("revisar_mensaje usa el texto original local y no lo devuelve", () => {
    const r = LLM.ejecutarHerramienta("revisar_mensaje", {}, ctx);
    assert.equal(r.resultado.nivel, "probable estafa");
    assert.ok(!JSON.stringify(r.resultado).includes("987654321"), "no debe filtrar el teléfono");
  });
  test("analizar_enlace detecta la imitación de una marca", () => {
    const r = LLM.ejecutarHerramienta("analizar_enlace", { url: "https://www.viabcpp.com/login" }, ctx);
    assert.equal(r.resultado.nivel, "peligroso");
  });
  test("buscar_casos_parecidos devuelve casos etiquetados del conjunto de datos", () => {
    const r = LLM.ejecutarHerramienta("buscar_casos_parecidos", { cantidad: 3 }, ctx);
    assert.equal(r.resultado.casos.length, 3);
    assert.ok(r.resultado.casos.every(c => ["estafa", "normal"].includes(c.tipo)));
  });
  test("sitio_oficial responde con datos de la app y no inventa", () => {
    assert.deepEqual(LLM.ejecutarHerramienta("sitio_oficial", { entidad: "BCP" }, ctx).resultado.dominios_oficiales, ["viabcp.com", "bcp.com.pe"]);
    assert.equal(LLM.ejecutarHerramienta("sitio_oficial", { entidad: "Banco Inventado XYZ" }, ctx).resultado.encontrado, false);
  });
  test("plan_si_ya_caiste y herramientas desconocidas", () => {
    assert.equal(LLM.ejecutarHerramienta("plan_si_ya_caiste", { situacion: "dinero" }, ctx).resultado.pasos.length, 2);
    assert.ok(LLM.ejecutarHerramienta("borrar_todo", {}, ctx).resultado.error);
  });
  test("el bucle del agente ejecuta las herramientas que pide el modelo y devuelve su conclusión", async () => {
    const vistos = [];
    const guion = [
      { role: "model", parts: [{ functionCall: { name: "revisar_mensaje", args: {} }, thoughtSignature: "abc" }, { functionCall: { name: "analizar_enlace", args: { url: "bit.ly/x" } } }] },
      { role: "model", parts: [{ text: '{"veredicto":"ESTAFA","tactica":"falso familiar","confianza":95,"explicacion":"x","pasos":[],"coincide_con_modelo":true}' }] }
    ];
    let n = 0;
    const out = await LLM.ejecutarAgente({
      contenidos: [{ role: "user", parts: [{ text: "investiga" }] }],
      llamarModelo: async (cs) => { vistos.push(cs.length); return guion[n++]; },
      ejecutar: (nom, a) => LLM.ejecutarHerramienta(nom, a, ctx)
    });
    assert.deepEqual(out.pasos.map(p => p.nombre), ["revisar_mensaje", "analizar_enlace"]);
    assert.deepEqual(vistos, [1, 3], "la segunda llamada incluye la petición del modelo y las respuestas de las herramientas");
    assert.equal(out.contenidos[1].parts[0].thoughtSignature, "abc", "conserva la firma del modelo");
    assert.equal(out.contenidos[2].parts.length, 2);
    assert.equal(LLM.normalizarAnalisis(LLM.extraerJSON(out.texto)).veredicto, "ESTAFA");
  });
  test("el agente se detiene: en la última vuelta prohíbe herramientas", async () => {
    const modos = [];
    await LLM.ejecutarAgente({
      contenidos: [], maxPasos: 2, ejecutar: () => ({ resultado: {}, resumen: "" }),
      llamarModelo: async (cs, { sinHerramientas }) => { modos.push(sinHerramientas); return sinHerramientas ? { parts: [{ text: "fin" }] } : { parts: [{ functionCall: { name: "revisar_mensaje", args: {} } }] }; }
    });
    assert.deepEqual(modos, [false, false, true]);
  });
});

describe("Audios de WhatsApp", () => {
  test("reconoce el tipo de audio aunque el navegador no lo diga", () => {
    assert.equal(LLM.mimeAudio("PTT-20261220-WA0003.opus", ""), "audio/ogg");
    assert.equal(LLM.mimeAudio("nota.m4a", "audio/x-m4a"), "audio/aac");
    assert.equal(LLM.mimeAudio("a.mp3", "audio/mpeg"), "audio/mp3");
    assert.equal(LLM.mimeAudio("foto.jpg", "image/jpeg"), null);
  });
});
