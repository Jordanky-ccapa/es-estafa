/*
 * prueba.js — «Modo prueba»: evaluación con personas reales (antes / después).
 * Cada participante clasifica 6 mensajes SIN ayuda y otros 6 CON la app; luego responde una encuesta corta.
 * Los conjuntos se alternan entre participantes (contrabalanceo) para que la dificultad de los mensajes no sesgue el resultado.
 * No se guarda ningún nombre: solo el grupo de edad, aciertos y respuestas. Los datos quedan en este navegador.
 */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CLAVE = "esEstafa.prueba.v1";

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

  const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (e) { return memoria; } };
  let memoria = [];
  const guardar = lista => { memoria = lista; try { localStorage.setItem(CLAVE, JSON.stringify(lista)); } catch (e) { } };
  const mezclar = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const pct = x => Math.round(x * 100) + " %";

  let actual = null; // participante en curso

  function abrir() {
    document.body.classList.add("en-prueba");
    $("prueba").hidden = false;
    pintarResumen();
    $("prueba").scrollIntoView({ block: "start" });
  }
  function cerrar() {
    document.body.classList.remove("en-prueba");
    $("prueba").hidden = true;
    actual = null;
    if (location.hash === "#prueba") history.replaceState(null, "", location.pathname + location.search);
  }

  // ---------- Resumen ----------
  function resumen(lista) {
    const n = lista.length;
    if (!n) return null;
    const prom = k => lista.reduce((a, p) => a + p[k], 0) / n;
    const sin = prom("sin") / 6, con = prom("con") / 6;
    const usaria = lista.filter(p => p.usaria === "Sí").length / n;
    const mejoraron = lista.filter(p => p.con > p.sin).length;
    const grupos = {};
    for (const p of lista) grupos[p.grupo] = (grupos[p.grupo] || 0) + 1;
    return { n, sin, con, facilidad: prom("facilidad"), usaria, mejoraron, grupos };
  }
  function pintarResumen() {
    const lista = leer(), r = resumen(lista);
    $("pPaso").innerHTML = `
      <p class="pIntro">Pide a otras personas que prueben la app (familia, vecinos, comerciantes). Cada prueba dura unos 5 minutos:
      primero clasifican <b>6 mensajes sin ayuda</b> y luego <b>otros 6 usando la app</b>. Al final responden 3 preguntas. <b>No se guarda ningún nombre.</b></p>
      <button class="btn primario" id="pNuevo" style="width:100%">Empezar con un nuevo participante</button>
      ${r ? `
      <h3 class="pH">Resultados (${r.n} ${r.n === 1 ? "persona" : "personas"})</h3>
      <div class="pComp">
        <div><span>Sin la app</span><div class="pBar"><i style="width:${r.sin * 100}%"></i></div><b>${pct(r.sin)}</b></div>
        <div class="con"><span>Con la app</span><div class="pBar"><i style="width:${r.con * 100}%"></i></div><b>${pct(r.con)}</b></div>
      </div>
      <div class="kpis">
        <div><b>${r.mejoraron}/${r.n}</b>mejoraron con la app</div>
        <div><b>${r.facilidad.toFixed(1).replace(".", ",")}/5</b>facilidad de uso</div>
        <div><b>${pct(r.usaria)}</b>la usaría</div>
      </div>
      <h3 class="pH">Comentarios</h3>
      <ul class="lista">${lista.filter(p => p.comentario).map(p => `<li>«${esc(p.comentario)}» <span class="mini">(${esc(p.grupo)})</span></li>`).join("") || `<li class="mini">Aún no hay comentarios.</li>`}</ul>
      <div class="fila"><button class="btn sec" id="pCopiar" style="flex:1">Copiar resultados</button><button class="btn sec" id="pBorrar">Borrar todo</button></div>
      <p class="mini" id="pAviso"></p>` : `<p class="mini" style="margin-top:12px">Todavía no hay participantes.</p>`}`;
    $("pNuevo").onclick = pasoInicio;
    if (r) {
      $("pCopiar").onclick = async () => {
        try { await navigator.clipboard.writeText(textoResultados(lista, r)); $("pAviso").textContent = "✓ Copiado. Pégalo en el chat de Claude para agregarlo al informe."; }
        catch (e) { $("pAviso").textContent = "No se pudo copiar automáticamente."; }
      };
      $("pBorrar").onclick = () => {
        $("pAviso").innerHTML = `¿Seguro que quieres borrar los ${r.n} resultados? <button class="chip" id="pSi">Sí, borrar</button> <button class="chip" id="pNo">No</button>`;
        $("pSi").onclick = () => { guardar([]); pintarResumen(); };
        $("pNo").onclick = () => { $("pAviso").textContent = ""; };
      };
    }
  }
  function textoResultados(lista, r) {
    const fila = (p, i) => `${i + 1}. ${p.grupo} | sin app ${p.sin}/6 | con app ${p.con}/6 | facilidad ${p.facilidad}/5 | usaría: ${p.usaria}${p.comentario ? ` | «${p.comentario}»` : ""}`;
    return [`RESULTADOS MODO PRUEBA — ¿Es estafa? (${new Date().toLocaleDateString("es-PE")})`,
      `Participantes: ${r.n} (${Object.entries(r.grupos).map(([g, c]) => `${g}: ${c}`).join(", ")})`,
      `Aciertos sin la app: ${pct(r.sin)} · con la app: ${pct(r.con)}`,
      `Mejoraron con la app: ${r.mejoraron}/${r.n} · Facilidad: ${r.facilidad.toFixed(1)}/5 · La usaría: ${pct(r.usaria)}`,
      "", ...lista.map(fila)].join("\n");
  }

  // ---------- Flujo de un participante ----------
  function pasoInicio() {
    const n = leer().length;
    actual = { grupo: "", primero: n % 2 === 0 ? "A" : "B", sinResp: [], conResp: [] };
    $("pPaso").innerHTML = `
      <span class="pEtapa">Participante ${n + 1}</span>
      <h3 class="pH">Antes de empezar</h3>
      <p class="pIntro">Lee en voz alta: <i>«Es una prueba de un proyecto de la universidad. Verás mensajes de celular y dirás si te parecen estafa. No se guarda tu nombre ni tus datos. ¿Aceptas participar?»</i></p>
      <label class="pCheck"><input type="checkbox" id="pAcepta"> La persona aceptó participar</label>
      <span class="etiqueta" style="margin-top:14px">Edad</span>
      <div class="chips" id="pGrupos">${["18 a 29", "30 a 44", "45 a 64", "65 o más"].map(g => `<button class="chip" data-g="${g}">${g}</button>`).join("")}</div>
      <div class="fila"><button class="btn sec" id="pVolver">Volver</button><button class="btn primario" id="pEmpezar" disabled>Empezar</button></div>`;
    const listo = () => { $("pEmpezar").disabled = !($("pAcepta").checked && actual.grupo); };
    $("pAcepta").onchange = listo;
    document.querySelectorAll("#pGrupos .chip").forEach(b => b.onclick = () => {
      actual.grupo = b.dataset.g;
      document.querySelectorAll("#pGrupos .chip").forEach(x => x.classList.toggle("sel", x === b));
      listo();
    });
    $("pVolver").onclick = pintarResumen;
    $("pEmpezar").onclick = () => ronda("sin", 0, mezclar(actual.primero === "A" ? SET_A : SET_B));
  }

  const arriba = () => { const r = $("prueba").getBoundingClientRect(); if (r.top < 0) $("prueba").scrollIntoView({ block: "start" }); };
  function ronda(tipo, i, mensajes) {
    arriba();
    if (i === mensajes.length) {
      if (tipo === "sin") return pantallaPausa(() => ronda("con", 0, mezclar(actual.primero === "A" ? SET_B : SET_A)));
      return encuesta();
    }
    const [texto] = mensajes[i];
    let ayuda = "";
    if (tipo === "con") {
      const r = window.__app.Motor.agenteTexto(window.__app.MODELO, window.__app.REGLAS, texto);
      const etiqueta = { ROJO: "Probable ESTAFA", AMARILLO: "Sospechoso", VERDE: "Sin señales de estafa", INFO: "Comprobante" }[r.nivel];
      const senales = r.s.filter(x => x.peso > 0).slice(0, 3).map(x => `<li>${esc(x.nombre)}</li>`).join("");
      ayuda = `<div class="pAyuda ${r.nivel}"><b>La app dice: ${etiqueta} (${Math.round(r.riesgo * 100)} %)</b>${senales ? `<ul>${senales}</ul>` : ""}</div>`;
    }
    $("pPaso").innerHTML = `
      <span class="pEtapa">${tipo === "sin" ? "Ronda 1 · sin la app" : "Ronda 2 · con la app"} · mensaje ${i + 1} de ${mensajes.length}</span>
      <div class="pProg"><i style="width:${((tipo === "con" ? 6 : 0) + i) / 12 * 100}%"></i></div>
      <div class="pBurbuja">${esc(texto)}</div>
      ${ayuda}
      <p class="pPregunta">¿Este mensaje es una estafa?</p>
      <div class="pResp"><button class="btn pSi" id="pR1">Sí, es estafa</button><button class="btn pNo" id="pR0">No es estafa</button></div>`;
    const responder = v => {
      (tipo === "sin" ? actual.sinResp : actual.conResp).push(v === mensajes[i][1] ? 1 : 0);
      ronda(tipo, i + 1, mensajes);
    };
    $("pR1").onclick = () => responder(1);
    $("pR0").onclick = () => responder(0);
  }

  function pantallaPausa(seguir) {
    $("pPaso").innerHTML = `
      <span class="pEtapa">Mitad de la prueba</span>
      <h3 class="pH">¡Bien! Ahora con la app</h3>
      <p class="pIntro">Verás otros 6 mensajes. Esta vez, debajo de cada uno aparece lo que dice la app. Tú decides igual.</p>
      <button class="btn primario" id="pSeguir" style="width:100%">Continuar</button>`;
    $("pSeguir").onclick = seguir;
  }

  function encuesta() {
    let facil = 0, usaria = "";
    $("pPaso").innerHTML = `
      <span class="pEtapa">Últimas preguntas</span>
      <div class="pProg"><i style="width:100%"></i></div>
      <span class="etiqueta">¿Qué tan fácil fue usar la app?</span>
      <div class="chips" id="pFacil">${[1, 2, 3, 4, 5].map(n => `<button class="chip" data-v="${n}">${n}${n === 1 ? " · difícil" : n === 5 ? " · muy fácil" : ""}</button>`).join("")}</div>
      <span class="etiqueta" style="margin-top:14px">¿La usarías cuando te llegue un mensaje raro?</span>
      <div class="chips" id="pUsaria">${["Sí", "Tal vez", "No"].map(v => `<button class="chip" data-v="${v}">${v}</button>`).join("")}</div>
      <label class="etiqueta" for="pComent" style="margin-top:14px">¿Qué le cambiarías? <span style="font-weight:400;color:var(--tinta3)">(opcional, sin nombres)</span></label>
      <textarea id="pComent" style="min-height:80px" placeholder="Ejemplo: letras más grandes, que lea en voz alta automáticamente…"></textarea>
      <button class="btn primario" id="pTerminar" disabled style="width:100%;margin-top:14px">Terminar</button>`;
    const listo = () => { $("pTerminar").disabled = !(facil && usaria); };
    document.querySelectorAll("#pFacil .chip").forEach(b => b.onclick = () => { facil = +b.dataset.v; document.querySelectorAll("#pFacil .chip").forEach(x => x.classList.toggle("sel", x === b)); listo(); });
    document.querySelectorAll("#pUsaria .chip").forEach(b => b.onclick = () => { usaria = b.dataset.v; document.querySelectorAll("#pUsaria .chip").forEach(x => x.classList.toggle("sel", x === b)); listo(); });
    $("pTerminar").onclick = () => {
      const sin = actual.sinResp.reduce((a, b) => a + b, 0), con = actual.conResp.reduce((a, b) => a + b, 0);
      const lista = leer();
      lista.push({ grupo: actual.grupo, primero: actual.primero, sin, con, facilidad: facil, usaria, comentario: $("pComent").value.trim().slice(0, 300), fecha: new Date().toISOString() });
      guardar(lista);
      $("pPaso").innerHTML = `
        <span class="pEtapa">Prueba terminada</span>
        <h3 class="pH">¡Gracias por participar!</h3>
        <div class="kpis"><div><b>${sin}/6</b>sin la app</div><div><b>${con}/6</b>con la app</div><div><b>${facil}/5</b>facilidad</div></div>
        <div class="fila"><button class="btn sec" id="pVerRes" style="flex:1">Ver resultados</button><button class="btn primario" id="pOtro" style="flex:1">Siguiente participante</button></div>`;
      $("pVerRes").onclick = pintarResumen;
      $("pOtro").onclick = pasoInicio;
    };
  }

  // ---------- Enlaces ----------
  document.addEventListener("DOMContentLoaded", () => {
    $("btnPrueba").addEventListener("click", () => { history.replaceState(null, "", "#prueba"); abrir(); });
    $("pCerrar").addEventListener("click", cerrar);
    if (location.hash === "#prueba") abrir();
    addEventListener("hashchange", () => location.hash === "#prueba" ? abrir() : cerrar());
  });
  window.__prueba = { SET_A, SET_B, resumen };
})();
