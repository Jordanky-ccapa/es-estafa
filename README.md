# 🛡️ ¿Es estafa? — Escudo anti-estafas con IA

[![Pruebas del motor de IA](../../actions/workflows/pruebas.yml/badge.svg)](../../actions/workflows/pruebas.yml)
![Versión](https://img.shields.io/badge/versi%C3%B3n-2.5.0-14213d)
![Licencia](https://img.shields.io/badge/licencia-MIT-2f7d4f)
![Privacidad](https://img.shields.io/badge/datos-100%25%20en%20el%20navegador-c0392b)

**Agente inteligente que revisa mensajes, capturas de pantalla, enlaces y códigos QR para detectar estafas digitales**, como el «falso familiar», el banco o Yape falso, los premios falsos y los QR pegados encima del QR de los comerciantes. Responde con un semáforo 🔴🟡🟢, explica **por qué** y dice **qué hacer**.

> Proyecto final del curso **Introducción a la Inteligencia Artificial (IACD202)**, Universidad Nacional del Altiplano, Puno, Perú, 2026-II.
> Autor: **Jordanky Rodrigo Ccapa Pacumbia**. Modalidad *Bytecoding*: construido con asistentes de IA.

🔗 **App en línea:** `https://<tu-usuario>.github.io/es-estafa/`
📲 **Instalable** en iPhone y Android (*Compartir → Añadir a pantalla de inicio*). Funciona **sin internet**.

---

## ¿Por qué?

- En 2024 se registraron **42 161 denuncias por delitos informáticos** en el Perú (RPP Data, con datos del Sidpol de la PNP).
- WhatsApp aparece en el **43 %** de las estafas virtuales analizadas por Kaspersky (El Peruano, 2026).
- En **Juliaca**, en enero de 2025, la Policía detuvo a una pareja que pagaba con **comprobantes falsos de Yape** (Pachamama Radio, 2025).

Los más afectados son los adultos mayores, los padres de familia y los comerciantes que cobran con Yape o Plin.

## ¿Qué hace?

| Entrada (sensor) | Cómo la procesa | Salida (actuador) |
|---|---|---|
| 💬 Texto pegado | TF-IDF + **K-NN** (k = 5) + 13 reglas SI-ENTONCES | Semáforo, % de riesgo, señales, consejos y voz |
| 📷 Captura de pantalla | **OCR** con Tesseract.js (visión artificial) → mismo modelo | Texto leído + veredicto |
| 🔗 Enlace | 9 reglas: imitación de 23 marcas, distancia de Levenshtein, acortadores, `.xyz`, `http`, IP, punycode, `@` | Peligroso / sospechoso / sin señales, **sin abrirlo** |
| 🔳 Foto de un QR | **jsQR** → si es enlace, se analiza; si es QR de pago (EMVCo), muestra **a nombre de quién está** | Alerta contra los stickers falsos |
| 🧾 «¿Me pagaron?» | Guía | Verificar en **tu** app, no en la captura |
| 🖍️ Mensaje revisado | Resalta dentro del texto las frases que activaron cada regla | Explicabilidad visual: rojo, ámbar y verde |
| 🧪 Modo prueba | Evaluación antes/después con personas: 6 mensajes sin ayuda y 6 con la app, más una encuesta | % de aciertos sin y con la app, facilidad de uso y comentarios |
| 🔬 Modo técnico | Muestra tokens, pesos TF-IDF, vecinos, reglas, fórmula y matriz de confusión **en vivo** | Explicabilidad para el jurado |

## Arquitectura del agente

```mermaid
flowchart LR
    subgraph S[Sensores]
        T[Texto] 
        C[Captura] -->|OCR Tesseract.js| T
        Q[Foto de QR] -->|jsQR| D{¿Qué contiene?}
        D -->|enlace| E[Enlace]
        D -->|pago EMVCo| P[Nombre del comercio]
        D -->|texto| T
        L[Enlace pegado] --> E
    end
    subgraph M[Razonamiento]
        T --> K[TF-IDF + K-NN<br/>P de estafa]
        T --> R[13 reglas SI-ENTONCES]
        T -->|enlaces dentro| A[Analizador de enlaces<br/>9 reglas]
        E --> A
        K --> F["riesgo = 0,5·P + 0,5·min(1, puntos/4)"]
        R --> F
        A --> F
    end
    subgraph X[Actuadores]
        F --> V[🔴🟡🟢 Semáforo]
        V --> W[¿Por qué? + ¿Qué hago?]
        V --> Z[🔊 Voz · 📲 Avisar por WhatsApp]
        P --> W
    end
```

**PEAS del agente**

| | |
|---|---|
| **P**: medida de desempeño | Sensibilidad (estafas detectadas), exactitud y precisión |
| **E**: entorno | Mensajes de WhatsApp/SMS, enlaces y QR que recibe una persona en el Perú |
| **A**: actuadores | Semáforo, explicación, consejos, voz, botón para avisar a la familia |
| **S**: sensores | Texto, captura (OCR), enlace, foto de QR |

Tipo: **agente reactivo basado en modelo**, con reglas condición-acción.

## Resultados

Validación cruzada de 5 partes con 230 mensajes (112 estafas y 118 normales). Se calcula en vivo en la app (modo técnico) y en las pruebas automáticas.

| Modelo | Exactitud | Sensibilidad | Precisión |
|---|---|---|---|
| Solo K-NN | 84,8 % | 83,0 % | 85,3 % |
| **Agente (K-NN + reglas)** | **89,6 %** | **89,3 %** | **89,3 %** |

Las reglas del agente rescatan **7 estafas** que el K-NN dejaba pasar. El cuaderno de Colab (scikit-learn, otra partición) confirma la misma mejora: de 78,7 % a 88,3 %.

> ⚠️ Los mensajes son **ejemplos redactados con ayuda de IA** a partir de modalidades reales. Con mensajes reales la exactitud puede ser menor (ver *Limitaciones*).

## Estructura del proyecto

```
es-estafa/
├── index.html              # Interfaz (HTML + CSS)
├── js/
│   ├── motor.js            # 🧠 Motor de IA: TF-IDF, K-NN, reglas, enlaces, EMV, validación cruzada
│   ├── app.js              # Interfaz: entradas, resultados, modo técnico, OCR, QR, PWA
│   └── prueba.js           # Modo prueba con personas (antes / después)
├── datos/
│   ├── mensajes.json       # 230 mensajes etiquetados (1 = estafa)
│   ├── mensajes_estafa.csv # Los mismos datos en CSV
│   └── reglas.json         # 13 reglas SI-ENTONCES con peso
├── lib/                    # Tesseract.js (OCR) y jsQR (QR), copias locales
├── lang/                   # Modelo de español para el OCR
├── icons/ · manifest.webmanifest · sw.js   # App instalable y offline (PWA)
├── tests/motor.test.js     # 66 pruebas automáticas
├── notebook/Es_estafa_KNN.ipynb            # Respaldo en Google Colab con scikit-learn
└── .github/workflows/pruebas.yml           # Ejecuta las pruebas en cada cambio
```

## Ejecutar y probar

```bash
npm test                    # 66 pruebas del motor (Node.js 18 o más)
python3 -m http.server 8000 # luego abrir http://localhost:8000
```

No necesita instalar dependencias: todo está incluido.

## Ética y privacidad

- 🔒 **Nada sale del celular:** mensajes, capturas, enlaces y QR se analizan en el navegador. No hay servidor, cuentas ni base de datos.
- Los enlaces y QR se revisan **sin abrirlos**.
- **A propósito, no intenta detectar si un comprobante de Yape es falso:** WhatsApp recomprime las imágenes y ninguna foto puede probar un pago. La app enseña a verificar en la propia app.
- Siempre recuerda que es una ayuda y no reemplaza el criterio de la persona ni a la Policía (105).

## Limitaciones y trabajo futuro

- Datos de ejemplo, en castellano y sin quechua ni aimara → **siguiente paso:** evaluar con mensajes reales anonimizados y con consentimiento.
- El analizador de enlaces conoce 23 marcas peruanas.
- El OCR puede fallar con capturas borrosas; la app muestra el texto leído para corregirlo.
- Futuro: bot de WhatsApp, versión nativa para iOS (SwiftUI) con extensión «Compartir», y respuestas en quechua/aimara validadas por hablantes.

## Créditos y licencias

- Código del proyecto: licencia MIT.
- [Tesseract.js](https://github.com/naptha/tesseract.js) y [jsQR](https://github.com/cozmo/jsQR): Apache-2.0.
- Modelo de idioma de Tesseract (`spa`): Apache-2.0.
- Fuentes de las cifras: RPP Data (Sidpol/PNP), El Peruano (2026), Pachamama Radio (2025), La República (2026).
