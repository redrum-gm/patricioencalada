# Deploy, entorno y metadata

Cómo se publica el sitio, qué variables necesita y qué se indexa.

## Vercel (zero-config)

- Deploy **zero-config**: preset Other, **sin build**. El proyecto vive en la cuenta de
  Pato.
- Vercel detecta `api/contact.js` y lo compila como función Node (`package.json` declara
  `engines.node: 22.x` y la única dependencia es `nodemailer` 10.6.1).
- `vercel.json` define:
  - `cleanUrls: true` (sirve `/piano-lab/` sin `.html`); no afecta a `robots.txt` ni a
    `sitemap.xml`.
  - `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` para `/img/(.*)`
    y `/vendor/(.*)`.
  - Headers de seguridad en `/(.*)`: `X-Content-Type-Options: nosniff`,
    `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`
    (`geolocation`, `microphone` y `camera` en `()`) y `X-Frame-Options: SAMEORIGIN`.
  - Redirects `permanent: false` de `/refs/piano3d/toon.html` y `/refs/piano3d/toon` a
    `/piano-lab/` (la URL histórica del prototipo).
- `piano-lab/` se publica en `/piano-lab/` con **noindex**.

## Qué excluye `.vercelignore`

```
refs/
specs/
docs/
tools/
.DS_Store
.env
.env.*
AGENTS.md
```

- `refs/` (material de archivo), `specs/` y `docs/` no se sirven públicamente.
- `tools/` (el dev server) tampoco.
- `AGENTS.md` y los `.env*` no se publican.
- `.gitignore` ignora `.env`, `.env.*` (con `!.env.example`), `node_modules/`,
  `.vercel/`, `.DS_Store` y `refs/` (que queda fuera del versionado aunque viva en
  disco).

## Variables de entorno del formulario

- `GMAIL_USER` — la cuenta que autentica el SMTP. La App Password debe haberse creado
  **en esa misma cuenta**; si no coincide, Gmail responde
  `535-5.7.8 Username and Password not accepted`.
- `GMAIL_APP_PASSWORD` — App Password de 16 caracteres, **no** la contraseña normal.
  Google la muestra en grupos de cuatro con espacios; la función los quita sola.
- `CONTACT_TO` — el buzón que recibe los mensajes. Obligatorio cuando `GMAIL_USER` no es
  el buzón del sitio; por defecto, `GMAIL_USER`.
- `TURNSTILE_SECRET_KEY` — secret del widget de Turnstile; el sitekey es público y vive
  en `index.html`.
- Se cargan en Vercel → Settings → Environment Variables y **requieren redeploy**; nunca
  se commitean.
- El App Password se genera en https://myaccount.google.com/apppasswords y requiere 2FA
  activa en la cuenta. Si se filtra, se revoca en la misma página.
- Sin `GMAIL_APP_PASSWORD`, la función responde 500 y el formulario solo muestra el
  error; no hay fallback a `mailto`.
- Para probar el formulario en local hace falta `vercel dev` con `.env.local` (ignorado
  por git) o las variables exportadas en la shell. El dev server propio no sirve
  `/api/contact`.

## Turnstile

- Widget `patricioencalada` (cuenta Cloudflare de JP), modo **managed** y
  `appearance: interaction-only`: invisible salvo que Cloudflare pida una comprobación,
  así el formulario no cambia de aspecto.
- Dominios: `patricioencalada.cl`, `www.patricioencalada.cl`, `localhost` y
  `127.0.0.1` (para probar en local). Sitekey público:
  `0x4AAAAAAGolH02o8VA2c3ba`, en `#q-turnstile` de `index.html`.
- `script.js` lo renderiza a mano (`?render=explicit&onload=onTurnstileLoad`) para poder
  leer el token con `turnstile.getResponse` y resetearlo: **el token es de un solo uso**.
  Si el script no carga (adblocker, red), el envío sigue y decide el servidor.
- `api/contact.js` verifica contra siteverify con timeout de 5 s y **falla cerrado**: sin
  `TURNSTILE_SECRET_KEY` responde 500, y sin token, con token inválido o con Cloudflare
  caído responde 400. En todos esos casos el formulario muestra
  "Couldn't send. Please try again." y el visitante puede reintentar.
- Orden del handler: rate limit → tamaño → parseo → honeypot → validación → Turnstile →
  envío.
- Los deploys de preview (`*.vercel.app`) no se pueden allowlistear en el widget, así que
  ahí el envío falla la verificación y el formulario muestra el error. La producción
  (`patricioencalada.cl` y `www`) sí está autorizada.

## `api/contact.js`

- Solo `POST` (si no, 405 con `Allow: POST`).
- Rate limit best-effort por IP (`x-forwarded-for` o el socket): **5 envíos por 10
  minutos**, con 429 y `Retry-After`. Es por instancia: no se comparte entre instancias
  serverless y se reinicia en cada cold start.
- Cuerpo máximo **8 KB** (413 si se pasa) y JSON inválido → 400.
- Valida nombre (≤100), email (≤200, con regex) y mensaje (≤2000, truncado); descarta el
  honeypot `company` con un 200 silencioso.
- Verifica el token de Turnstile (ver arriba) antes de tocar el correo.
- Envía por Gmail SMTP (`smtp.gmail.com:465`, TLS) a `CONTACT_TO` o `GMAIL_USER`, con
  `replyTo` del visitante, asunto `Message from – <nombre>` y texto + HTML escapado.
- Si el envío falla, responde 502 y el formulario muestra el error.

## SEO y metadata

- La página se sirve **en español** (`<html lang="es">`); el inglés se aplica con el
  toggle y no cambia la URL. Los metadatos (title, description, OG, Twitter y JSON-LD)
  quedan en español; solo `<title>` cambia con el toggle, vía `i18n/en.js`.
- `index.html` `<head>`: title
  (`Patricio Encalada | Clases de piano en Concepción y online`), description con
  piano/guitarra/canto/online/Concepción, canonical
  (`https://www.patricioencalada.cl/`), robots, Open Graph y Twitter Card
  (`summary_large_image`, `og:locale` `es_CL` y alterno `en_US`).
- Imagen social `img/og.jpg` (1200×630): foto B&N de `img/big-band.jpg` (cover-crop sobre
  Patricio al piano) + panel crimson con el wordmark grande en dos líneas, el kicker
  mono de roles y la franja de teclas al pie; sin tagline ni ubicación, para que se lea
  en la tarjeta.
- Favicons: `img/favicon.svg`, `img/favicon-32.png` y `img/apple-touch-icon.png`.
- JSON-LD (`WebSite`, `Person`, `Service`, más la `EducationalOrganization` del
  `alumniOf`) embebido en `index.html`, en español; validar con el Rich Results Test
  después de cada deploy.
- `robots.txt` y `sitemap.xml` en la raíz; `robots.txt` incluye `Disallow: /piano-lab/`
  (además del noindex del lab). Actualizar el `lastmod` del sitemap cuando cambie el
  contenido.
- Para "clases de piano Concepción" la ficha de **Google Business Profile** pesa más
  que la web y se administra fuera del repo; sin ficha es muy difícil entrar al mapa
  local.

## Google Search Console

- Dar de alta el dominio como propiedad de **dominio** (`patricioencalada.cl`), que
  cubre apex y `www`; la verificación es un TXT en el DNS de Vercel. La alternativa es
  una propiedad de **prefijo de URL** (`https://www.patricioencalada.cl/`) con el meta
  tag `google-site-verification` en el `<head>` de `index.html`.
- Después de verificar: enviar `sitemap.xml` y usar "Inspección de URL" → "Solicitar
  indexación" para la home. Sin ese paso, un dominio nuevo y sin backlinks puede tardar
  semanas en aparecer en los resultados.
- Bing Webmaster Tools puede importar la propiedad desde Search Console.

## Dominio propio

El sitio vive en `https://www.patricioencalada.cl/` (Vercel redirige el apex al `www`
con un 308). Todas las URLs absolutas —`canonical`, `og:url`, `og:image`,
`twitter:image`, los `@id` del JSON-LD, `sitemap.xml` y el `Sitemap:` de
`robots.txt`— usan ese host, así que un cambio de dominio obliga a actualizarlas todas:

- `canonical`
- `og:url` y `og:image`
- `twitter:image`
- los `@id`/`url`/`image` del JSON-LD
- `sitemap.xml`
- el `Sitemap:` de `robots.txt`
- el redirect por host de `patricioencalada.vercel.app` en `vercel.json`
