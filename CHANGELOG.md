# Historial de versiones

## v3.1.0 — 20/12/2026
- **Agente de IA con herramientas (function calling):** Gemini decide qué herramientas de la app usar —`revisar_mensaje` (K-NN + reglas), `analizar_enlace`, `buscar_casos_parecidos`, `sitio_oficial` y `plan_si_ya_caiste`—, la app las ejecuta en el navegador y muestra la traza paso a paso. Si el modelo no admite herramientas, vuelve al análisis directo.
- **Audios de WhatsApp (multimodal):** subir una nota de voz; Gemini la transcribe y el texto pasa por el motor clásico y el agente. Incluye un audio de ejemplo y aviso de privacidad.
- **Quechua y aimara:** el chat explica el mensaje en ambas lenguas, con aviso de traducción automática.
- 9 pruebas nuevas (88 en total).

## v3.0.1 — 20/12/2026
- **Tolerancia a fallos del modelo de lenguaje:** si Gemini responde 503 (servidores saturados), la app reintenta y luego cambia sola a otro modelo disponible con la misma clave. Muestra qué modelo respondió.
- Mensajes de error de Gemini en español (500/502/503/504/404).
- 2 pruebas nuevas (79 en total).

## v3.0.0 — IA híbrida con modelo de lenguaje y respuesta a víctimas
- 🤖 **Modelo de lenguaje (Gemini)** como segunda opinión: recibe el análisis del motor clásico (*grounding*), identifica la táctica, explica en lenguaje simple, sugiere pasos y conversa con la persona. Elige automáticamente el mejor modelo disponible para la clave.
- 🔒 **Privacidad**: antes de enviar se ocultan teléfonos, DNI, tarjetas, correos y códigos; se muestra exactamente qué se envió.
- 🆘 **Pestaña «¿Ya caíste?»**: plan de acción por urgencia para 5 casos y textos listos (denuncia, banco, familia); el LLM puede mejorar la redacción.
- 📊 **Evaluación externa**: 30 mensajes nuevos; comparación en vivo entre el clásico, el LLM y dos esquemas híbridos.
- ✅ 11 pruebas nuevas (77 en total).

## v2.5.0 — Acabado profesional
- 🖍️ **Tu mensaje, revisado:** las frases que activaron cada alerta se resaltan dentro del mensaje (rojo = alerta fuerte, ámbar = alerta, verde = señal de confianza), con el nombre de la regla al pasar el cursor.
- 🖥️ **Dos columnas en computadora:** el mensaje a la izquierda y el resultado a la derecha, ideal para proyectar.
- 🌙 **Modo oscuro automático** según la configuración del dispositivo.
- ⏳ Barra de progreso mientras se lee una captura con OCR.
- ✅ 6 pruebas nuevas del resaltado (66 en total).

## v2.4.0 — Modo prueba con personas
- 🧪 **Modo prueba**: evaluación antes/después con personas reales. Cada participante clasifica 6 mensajes sin ayuda y 6 con la app; luego califica la facilidad de uso y si la usaría.
- Contrabalanceo: los dos conjuntos de mensajes se alternan entre participantes para que su dificultad no sesgue el resultado.
- Sin nombres: solo grupo de edad y respuestas, guardados en el navegador. Botón «Copiar resultados» para el informe.
- 12 pruebas automáticas nuevas (60 en total).

## v2.3.1 — Actualizaciones automáticas
- 🔄 El service worker ahora busca primero la versión nueva (con internet) y la página se recarga sola cuando hay una actualización. Antes, los celulares seguían mostrando la versión guardada.

## v2.3.0 — Corrección encontrada en una prueba real
- 🐞 **Falso positivo corregido:** al subir capturas de comprobantes reales de Yape, la app decía «Probable ESTAFA», porque «CÓDIGO de seguridad» y «¡Yapeaste!» activaban las reglas de «pide código» y «pide dinero».
- 🧾 Ahora el agente **reconoce los comprobantes de pago** y responde que una foto no prueba si un pago es real o falso, con los pasos para verificarlo en la app.
- ✅ 5 pruebas nuevas con el texto OCR de comprobantes reales (48 en total).

## v2.2.0 — Nuevo diseño
- 🎨 Interfaz rediseñada estilo app móvil: portada con indicadores, pestañas con íconos, anillo de riesgo animado y tarjetas de señales.
- 🔤 Tipografía Plus Jakarta Sans incluida en el proyecto (funciona sin internet).
- Sección «¿Cómo funciona?» con el flujo del agente y las métricas calculadas en vivo.

## v2.1.0 — App de nivel profesional
- 🔬 **Modo técnico** para el jurado: tokens, pesos TF-IDF, vecinos K-NN, reglas activadas, fórmula del riesgo con números y matriz de confusión calculada en vivo.
- 📲 **App instalable (PWA)** en iPhone y Android, con ícono propio y funcionamiento **sin internet** (service worker).
- 🧱 Código separado en módulos: `motor.js` (IA) y `app.js` (interfaz); datos en `datos/`.
- ✅ **43 pruebas automáticas** y GitHub Actions que las ejecuta en cada cambio.

## v2.0.0 — Escudo anti-estafas
- 📷 Lectura de **capturas de pantalla** con OCR (Tesseract.js) dentro del navegador.
- 🔗 **Analizador de enlaces** con 9 reglas (imitación de marcas con distancia de Levenshtein, acortadores, terminaciones raras, http, IP, punycode, «@»).
- 🔳 **Escáner de QR** (jsQR): enlaces peligrosos y QR de pago (EMVCo) con el nombre del destinatario.
- 🧾 Guía «¿Me pagaron?»: se descartó a propósito el análisis forense de comprobantes por no ser fiable.
- Botones «Avisar por WhatsApp» y «Copiar alerta».
- Corrección: fallo de Tesseract.js 5.1.1 al cargar el idioma desde memoria (`data` → `code`).

## v1.0.0 — Primer prototipo
- Detector de mensajes con TF-IDF + K-NN (k = 5) y 13 reglas SI-ENTONCES.
- 230 mensajes etiquetados; validación cruzada; semáforo, explicación, consejos y voz.
- Cuaderno de Google Colab con scikit-learn.
