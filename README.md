# Cesta: puesta en marcha

Cesta es la lista de la compra de la familia. **Todo vive en una hoja de cálculo de Google**: los datos en sus pestañas y la app en su script. Cada familia tiene su propia copia y nadie más ve sus datos.

- **Config**: los correos de Gmail que pueden entrar (columna `correo`) y cómo se llaman (`nombre`).
- **Categorias, Productos, Personas, Supers**: el catálogo. Se puede editar a mano.
- **Lista**: lo que hay que comprar ahora.
- **Historial**: cada compra con su fecha (para estimar más adelante cuándo hará falta).

> Usa una cuenta de **Gmail personal**. Las cuentas de colegio o empresa suelen bloquear compartir con Gmail de fuera.

## 1. Crear la hoja (una vez, unos 10 minutos, desde el ordenador)

1. Crea una hoja de cálculo nueva en <https://sheets.new> y llámala, por ejemplo, `Cesta · Casa Toño`.
2. **Extensiones › Apps Script**. Se abre el editor.
3. En `Código.gs` borra lo que haya y pega todo [`backend/Code.gs`](backend/Code.gs).
4. Pulsa **+** junto a «Archivos» › **HTML**, llámalo `Index` (sin `.html`) y pega todo [`backend/Index.html`](backend/Index.html).
5. Guarda (icono del disquete). Arriba elige la función **preparar** y pulsa **Ejecutar**. Acepta los permisos: si sale «Google no ha verificado esta aplicación», pulsa «Configuración avanzada» › «Ir a …». Es tu propio script.
6. Vuelve a la hoja: ya tiene todas las pestañas y el catálogo de ejemplo. En **Config** escribe los Gmail de tu familia, uno por fila.
7. En la hoja aparece el menú **Cesta › Dar acceso a los correos de Config**. Úsalo: comparte la hoja con esos correos.
8. En el editor del script: **Implementar › Nueva implementación** › tipo **Aplicación web**:
   - Ejecutar como: **Usuario que accede a la aplicación web**
   - Quién tiene acceso: **Cualquier usuario con cuenta de Google**
   - Pulsa Implementar y copia la **URL** (termina en `/exec`). Esa es la dirección de la app.

## 2. En los móviles

- Abre la URL con la cuenta de Gmail que está en Config. La primera vez Google pide permiso (mismo aviso de antes, «Configuración avanzada» › «Ir a …»).
- Para tenerla como app: Android, menú de Chrome › «Añadir a pantalla de inicio». iPhone, Safari › Compartir › «Añadir a pantalla de inicio».
- Si en el móvil tienes varias cuentas de Google y sale un error de acceso, ábrela en una ventana donde solo esté la cuenta de Config.

Quien no esté en Config ve un aviso y no puede entrar.

## Otra familia

**Archivo › Hacer una copia** de la hoja (el script se copia con ella). En la copia: borra los datos de Lista e Historial si quieres, cambia los correos de Config, usa **Cesta › Dar acceso** y haz el paso 8 (su propia implementación, con su propia URL). Tú no ves nada de esa familia.

## Uso

Un toque añade, cada toque más suma uno, y con doble toque (o manteniendo pulsado) eliges persona, súper y cantidad. En la Lista, al tocar se tacha y vuelve al catálogo. Lo tachado desaparece de la lista al día siguiente y queda guardado en Historial.

- **🎤 Dictar** (arriba en el catálogo): dices o escribes «dos leches, pan, plátanos para Lucía y lejía en Lidl» y la app lo apunta. Lo que no está en el catálogo lo añade en la categoría que le parece; si duda, te pregunta antes de apuntar.
- En **Organizar** también puedes añadir productos («Nuevo»), dictar productos nuevos y tocar **Clasificar** para que proponga cambios de categoría (útil al crear una categoría nueva, por ejemplo Carnicería).
- Si añades algo que ya existe, te dice en qué categoría está y lo resalta.
- Tiendas que no son supermercados (Frutería 🍎, Pescadería 🐟, Carnicería 🥩, Panadería 🥖, Farmacia 💊, Droguería 🧴): Ajustes › Supermercados y tiendas › + Nuevo. Para quitar un súper o tienda, tócalo › ✕ Quitar.
- **Hablar**: Google no deja usar el micrófono dentro de su marco, así que «Hablar» abre la página `voz.html` (en GitHub Pages: `https://antuanet71.github.io/cesta/voz.html`), donde sí funciona, y al tocar «Listo» vuelve a la app con lo dictado. Sirve para todas las familias. La primera vez el navegador pide permiso para el micrófono. Si no funcionase, el micrófono del teclado del móvil también vale.

## Editar a mano en la hoja

- En **Productos** basta con escribir el nombre, la categoría y el súper **por su nombre** (por ejemplo `Champú`, `Higiene`, `Mercadona`). La app completa el resto al abrirse.
- Para quitar o mover productos y añadir categorías: en la app, Ajustes › Catálogo › «Organizar» (arrastra los ladrillos entre categorías, ✕ para quitar). En la hoja, poner `FALSE` en `activo`.
- Los logos disponibles para la columna `logo` de Supers: `mercadona`, `lidl`, `aldi`, `alimerka`, `froiz`, `gadis`, `elcorte`, o un emoji (por ejemplo 🍎).

## Actualizar a una versión nueva

Pega los nuevos `Code.gs` e `Index.html` y luego **Implementar › Gestionar implementaciones** › lápiz › Versión: **Nueva versión** › Implementar. La URL no cambia.

## Para quien programe

`app.js`, `voz.js` (entender lo dictado y adivinar categorías) y `style.css` son la app. `python3 build.py` genera `backend/Index.html` con todo dentro. Abriendo `index.html` fuera de Google (por ejemplo en GitHub Pages) la app funciona en modo prueba, guardando solo en el móvil.

## Pensado para más adelante

- **Menús**: otra pestaña en la misma hoja.
- **Google Chat**: un webhook del espacio de la familia en Config para recibir avisos.
- **Cuándo hará falta**: con la pestaña Historial.

## Versión para tu propia web (Dondominio u otro alojamiento con PHP)

`python3 build_web.py` genera `dist/cesta.zip` y `dist/mis-apps/index.html`:

- `mis-apps/index.html`: portada «Mis apps» (Cesta, Étymos, Ritmo CACO). Va suelta en `apps/index.html` del servidor, porque es común a todas las apps.
- `cesta.zip` → `apps/cesta/`: la app instalable. `api.php` guarda cada familia en `apps/cesta/datos/` (un archivo por familia, con nombre secreto). No necesita base de datos.
- **Cifrado de extremo a extremo**: cada móvil cifra los cambios (AES-GCM, WebCrypto) con una llave que va en el enlace de invitación detrás de `#k=` y nunca llega al servidor. El servidor solo guarda trozos cifrados numerados y, cada 25 cambios, una copia completa cifrada que manda un móvil. Las listas de la versión anterior se cifran solas la primera vez que un móvil las abre con la versión nueva (después hay que reenviar el enlace). La lista de inicio para familias nuevas (`datos/plantilla.json`) no va cifrada: solo lleva catálogo, categorías y súpers.

Para subirla: en el WebFTP de Dondominio entra en `public`, sube `cesta.zip` y descomprímelo ahí (crea o actualiza `apps/cesta/`; no trae listas, así que `datos` no se toca). La web de acercate.pro: las apps están en `https://acercate.pro/apps/` (sin www; www es un Google Site). Activa el certificado SSL gratuito del dominio (hace falta https para instalar la app y para el micrófono). La app queda en `https://tudominio/apps/cesta/`.

Cada familia pulsa «Crear nuestra lista» y comparte el enlace de Ajustes › Invitar a alguien. Quien tiene el enlace entra en esa lista. Las familias no se ven entre sí.
