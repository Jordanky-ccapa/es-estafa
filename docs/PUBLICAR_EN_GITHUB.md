# Cómo publicar la app en GitHub Pages (10 minutos, desde tu Mac)

1. Entra a **github.com** → botón **New** (nuevo repositorio).
   - Nombre: `es-estafa` · **Public** · sin README (ya viene incluido) → **Create repository**.
2. En tu Mac, descomprime `es-estafa-repo.zip` y abre la **Terminal** en esa carpeta:
   ```bash
   cd ~/Downloads/es-estafa
   git init
   git add .
   git commit -m "¿Es estafa? v2.1.0"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/es-estafa.git
   git push -u origin main
   ```
   (Si te pide contraseña, usa un *token* de GitHub o la app **GitHub Desktop**: *Add → Add existing repository* → *Publish*.)
3. En GitHub: **Settings → Pages → Branch: `main` / `(root)` → Save**.
4. Espera 1–2 minutos. Tu app queda en: `https://TU-USUARIO.github.io/es-estafa/`
5. Pruébala en **modo incógnito** y en tu iPhone: Safari → **Compartir → Añadir a pantalla de inicio**.
6. Pestaña **Actions**: verás las 43 pruebas en verde ✅. Copia ese enlace al informe.
7. Reemplaza `<tu-usuario>` en el README por tu usuario real.
