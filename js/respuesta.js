/*
 * respuesta.js — Pestaña «¿Ya caíste?»: plan de acción por urgencia y documentos listos para copiar.
 * Funciona sin internet con plantillas; si hay modelo de lenguaje conectado, puede mejorar la redacción.
 * No es asesoría legal: los procedimientos los confirma el banco o la Policía.
 */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const CASOS = {
    dinero: "Envié dinero (Yape, Plin o transferencia)",
    datos: "Di mi clave, un código o los datos de mi tarjeta",
    compra: "Pagué una compra que nunca llegó",
    whatsapp: "Me robaron la cuenta de WhatsApp",
    enlace: "Abrí un enlace o instalé una app sospechosa"
  };
  const PLANES = {
    dinero: [
      ["Ahora mismo", "Llama a la línea oficial de tu banco o billetera (está en su app o en tu tarjeta) y reporta la operación como fraude. Pide que intenten retener el dinero y anota el número de atención."],
      ["Ahora mismo", "No borres nada: guarda capturas del chat, del número del estafador y del comprobante de tu pago."],
      ["Hoy", "Denuncia en la comisaría más cercana o llama al 105. También puedes escribir a la División de Estafas de la PNP por WhatsApp: 980 122 390."],
      ["Hoy", "Bloquea y reporta el número en WhatsApp, y avisa a tu familia para que no caiga en lo mismo."],
      ["Después", "Si el estafador vuelve a escribir prometiendo devolver el dinero a cambio de un «pago», es otro intento de estafa: no respondas."]
    ],
    datos: [
      ["Ahora mismo", "Llama a la línea oficial de tu banco y pide bloquear tus tarjetas y el acceso a tu banca por internet."],
      ["Ahora mismo", "Cambia tus claves desde la app oficial (no desde enlaces) y revisa si hay movimientos que no reconoces."],
      ["Hoy", "Si hubo cargos, repórtalos al banco y pide el número de reclamo. Guarda capturas de todo."],
      ["Hoy", "Denuncia en la comisaría o llama al 105. División de Estafas de la PNP por WhatsApp: 980 122 390."],
      ["Después", "Activa las notificaciones de cada movimiento en tu app para enterarte al instante."]
    ],
    compra: [
      ["Hoy", "Guarda capturas del anuncio, del perfil del vendedor, del chat y del pago."],
      ["Hoy", "Reporta el perfil o la publicación en la plataforma (Facebook, Marketplace, etc.)."],
      ["Hoy", "Comunícate con tu banco o billetera para reportar el pago como fraude."],
      ["Esta semana", "Denuncia en la comisaría o llama al 105. División de Estafas de la PNP por WhatsApp: 980 122 390."],
      ["Después", "Para próximas compras: paga contra entrega o por plataformas con protección al comprador."]
    ],
    whatsapp: [
      ["Ahora mismo", "Avisa a tus contactos por otro medio (llamada, otra red social) que no respondan pedidos de dinero desde tu número."],
      ["Ahora mismo", "Abre WhatsApp en tu celular y vuelve a verificar tu número con el código que te llega por SMS: así recuperas la cuenta."],
      ["Hoy", "Activa la verificación en dos pasos: WhatsApp → Ajustes → Cuenta → Verificación en dos pasos."],
      ["Hoy", "Si no puedes recuperarla, escribe a soporte desde la app: Ajustes → Ayuda → Contáctanos."],
      ["Hoy", "Si alguien de tu familia ya envió dinero, que siga los pasos de «Envié dinero» y haga la denuncia."]
    ],
    enlace: [
      ["Ahora mismo", "No escribas ningún dato en esa página. Si instalaste una app desconocida, desinstálala."],
      ["Ahora mismo", "Cambia las claves de tu banco y de tu correo desde las apps oficiales."],
      ["Hoy", "Revisa los movimientos de tus cuentas y llama a tu banco si ves algo raro."],
      ["Hoy", "Si diste datos o te quitaron dinero, denuncia en la comisaría o llama al 105."],
      ["Después", "Actualiza tu celular y no abras enlaces que llegan por mensajes: entra a las apps escribiéndolas tú."]
    ]
  };

  function datos() {
    return {
      caso: $("rCaso").value, monto: $("rMonto").value.trim(), fecha: $("rFecha").value, medio: $("rMedio").value,
      canal: $("rCanal").value, contacto: $("rContacto").value.trim(), relato: $("rRelato").value.trim()
    };
  }
  const fechaTxt = f => { if (!f) return "[fecha]"; const [a, m, d] = f.split("-"); return `${+d} de ${["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"][+m - 1]} de ${a}`; };

  function documentos(d) {
    const monto = d.monto ? `S/ ${d.monto}` : "[monto]";
    const que = { dinero: `realicé una transferencia de ${monto} mediante ${d.medio}`, datos: `entregué datos de acceso o de mi tarjeta de ${d.medio}`, compra: `pagué ${monto} mediante ${d.medio} por una compra que nunca recibí`, whatsapp: "perdí el control de mi cuenta de WhatsApp", enlace: "ingresé a un enlace o instalé una aplicación sospechosa" }[d.caso];
    return {
      denuncia: `Yo, [nombres y apellidos], identificado(a) con DNI [número], con domicilio en [dirección], denuncio que el día ${fechaTxt(d.fecha)} fui contactado(a) por ${d.canal}${d.contacto ? ` desde el número o cuenta ${d.contacto}` : ""} por una persona que me engañó, y como consecuencia ${que}.\n\n${d.relato ? `Hechos: ${d.relato}\n\n` : ""}Adjunto como evidencia capturas de la conversación${d.caso === "dinero" || d.caso === "compra" ? ", el comprobante de la operación" : ""} y los datos del número o cuenta del responsable. Solicito que se investigue el hecho y se identifique a los responsables.`,
      banco: `Buenos días. Soy cliente de ${d.medio} y quiero reportar un fraude. El ${fechaTxt(d.fecha)} ${que} como resultado de un engaño${d.contacto ? `; el número o cuenta involucrada es ${d.contacto}` : ""}. Solicito: 1) bloquear preventivamente mis tarjetas y accesos si corresponde, 2) intentar retener o revertir la operación, y 3) registrar un reclamo y darme su número de atención. Gracias.`,
      familia: `⚠️ Aviso: me intentaron estafar${d.caso === "whatsapp" ? " y robaron mi cuenta de WhatsApp" : ""}. Si reciben mensajes míos o de un número nuevo pidiendo dinero o códigos, NO respondan y llámenme a mi número de siempre. Nunca compartan códigos que les lleguen por SMS.`
    };
  }

  function armar() {
    const d = datos(), docs = documentos(d), plan = PLANES[d.caso];
    $("rSalida").innerHTML = `
      <h3 class="pH">Tu plan de acción</h3>
      <ol class="rPlan">${plan.map(([cuando, txt]) => `<li><span class="rCuando">${esc(cuando)}</span>${esc(txt)}</li>`).join("")}</ol>
      <h3 class="pH">Textos listos para copiar</h3>
      ${[["denuncia", "Relato para tu denuncia"], ["banco", "Mensaje para tu banco"], ["familia", "Aviso para tu familia"]].map(([k, t]) => `
        <div class="rDoc"><div class="rDocTop"><b>${t}</b><button class="chip" data-copiar="${k}">Copiar</button></div><div class="dato" id="rDoc_${k}">${esc(docs[k])}</div></div>`).join("")}
      <div id="rIA"></div>
      <p class="mini">Completa lo que está entre corchetes antes de enviar. Esta guía no es asesoría legal: los plazos y procedimientos los confirma tu banco o la Policía.</p>`;
    document.querySelectorAll("[data-copiar]").forEach(b => b.onclick = async () => {
      try { await navigator.clipboard.writeText($("rDoc_" + b.dataset.copiar).textContent); b.textContent = "✓ Copiado"; setTimeout(() => b.textContent = "Copiar", 1500); } catch (e) { }
    });
    const ia = window.__ia;
    if (ia && ia.conectado()) {
      $("rIA").innerHTML = `<button class="btn sec" id="rMejorar" style="width:100%">Mejorar la redacción con el modelo de lenguaje</button>`;
      $("rMejorar").onclick = () => mejorar(d, docs);
    }
    $("rSalida").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function mejorar(d, docs) {
    const b = $("rMejorar"); b.disabled = true; b.textContent = "Redactando…";
    const { texto: relato } = LLM.redactar(docs.denuncia);
    const prompt = `Mejora la redacción de este relato para una denuncia policial en el Perú: claro, formal, en primera persona, ordenado cronológicamente y sin inventar hechos ni datos. Conserva los textos entre corchetes tal cual. Devuelve solo el relato.\n\n"""${relato}"""`;
    try {
      const r = await window.__ia.generar([{ role: "user", parts: [{ text: prompt }] }], { temperatura: 0.3 });
      $("rDoc_denuncia").textContent = r.trim();
      b.textContent = "✓ Relato mejorado por la IA (revísalo antes de usarlo)";
    } catch (e) { b.textContent = "❌ " + e.message; b.disabled = false; }
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("rCaso").innerHTML = Object.entries(CASOS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
    const hoy = new Date(); $("rFecha").value = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
    $("rArmar").onclick = armar;
  });
  window.__respuesta = { documentos, PLANES };
})();
