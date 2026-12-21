# LMU Telemetry

Plataforma **gratuita** para analizar la telemetría de **Le Mans Ultimate**: trazada, frenadas, aceleración, volante, RPM, marchas, neumáticos, frenos, suspensión, energía… punto a punto, y comparación de vueltas propias o de otros pilotos.

> Proyecto de la comunidad, no afiliado a Motorsport Games, Studio 397, ACO ni FIA WEC.

## App de Windows (recomendada)

1. Ve a **Releases** en este repositorio y descarga el último `LMU-Telemetry-Setup-x.y.z.exe` (instalador) o `LMU-Telemetry-x.y.z-portable.exe` (sin instalar).
2. Ábrelo. Lo primero que pide son las carpetas del juego; si Le Mans Ultimate está en la ruta de Steam habitual las detecta solo:
   - `…\Le Mans Ultimate\UserData\Telemetry`
   - `…\Le Mans Ultimate\UserData\Log`
3. Listo. La app vigila esas carpetas y **cada sesión nueva aparece sola** en cuanto el juego termina de escribirla. No hay que subir nada.

Todo se lee de tu PC: no hay servidor ni base de datos en la nube. Solo se guarda una caché local (IndexedDB) para abrir las sesiones al instante. Las carpetas se pueden cambiar en *Carpetas*.

Idiomas: español, English, português (Portugal), português (Brasil) e italiano.

## Qué ficheros usa

| Carpeta del juego | Fichero | Qué aporta |
|---|---|---|
| `UserData\Telemetry` | `<Circuito>_<Sesión>_<fecha>.duckdb` | Toda la telemetría (≈66 canales de 1 a 100 Hz + ≈40 eventos: vuelta, sector, marcha, ABS, boxes…), metadatos y setup del coche |
| `UserData\Log` | `trace_YYYY_MM_DD_HH_MM_SS-xx.txt` | Opcional: versión del juego, contactos, penalizaciones, daños, mejores sectores y cambios de sesión. Se asocia automáticamente a la sesión por fecha/hora |

Formato `.duckdb` de LMU: cada canal es una tabla `value` (o `value1..4` para las 4 ruedas DI/DD/TI/TD) muestreada a la frecuencia de `channelsList`, empezando en el primer valor de `GPS Time`. Los eventos son tablas `(ts, value)`.

## Funciones

- **Subida por arrastre** de uno o varios `.duckdb` / `.txt` / `.lmulap`. Se procesan **en el navegador** con DuckDB-WASM: los ficheros nunca salen del equipo y se guardan en IndexedDB.
- **Vueltas**: detección automática de vueltas, sectores, entrada/salida de boxes, vuelta ideal, media, consistencia, velocidad máxima, combustible y desgaste por vuelta, salidas de pista (≥3 ruedas en hierba/tierra/grava).
- **Análisis por vuelta** (eje = distancia): mapa con la trazada coloreada por pedales / velocidad / marcha / delta, gráficas sincronizadas (velocidad, acelerador, freno, volante, marcha, RPM y cualquier otro canal), zoom compartido, marcas de sector.
- **Sesión completa** (eje = tiempo): línea de tiempo con todas las vueltas, boxes, salidas de pista y eventos del log; reproducción a 0,25×–30× (barra espaciadora).
- **Panel de datos en el punto**: HUD (velocidad, marcha, RPM, pedales, volante, G-G) y el valor de **todos** los canales en el instante del cursor, con las 4 ruedas en rejilla y búsqueda.
- **Comparación**: con otras vueltas de la sesión, de otras sesiones tuyas del mismo trazado, de ficheros `.lmulap` que te pasen otros pilotos o de la comunidad. Delta de tiempo por distancia.
- **Setup** del coche y **eventos del log**.

## Desarrollo

```bash
npm install
npm run dev
```

En desarrollo, si copias tus ficheros a `public/__samples/` (ignorado por git), aparece un botón para cargarlos de golpe.

## App de escritorio (Electron)

```bash
npm run desktop       # compila y abre la app
npm run desktop:dev   # usa el servidor de desarrollo (npm run dev en otra terminal)
npm run dist:win      # genera release/*.exe (instalador y portable)
```

Al crear una etiqueta `v*` (`git tag v0.1.0 && git push --tags`), el workflow `.github/workflows/release.yml` compila el `.exe` en Windows y lo adjunta a una Release de GitHub.

## Versión web (opcional)

```bash
npm run build   # genera dist/
```

`dist/` es un sitio estático (rutas con `#`, base relativa). Sirve en GitHub Pages, Netlify o Vercel (planes gratuitos).
Nota: el motor DuckDB-WASM pesa ~36 MB por fichero; Cloudflare Pages limita a 25 MB por fichero, así que ahí no cabe tal cual.

## Comunidad (opcional, desactivada por defecto)

Sin configurar nada, la app funciona 100 % en local y las vueltas se comparten con ficheros `.lmulap` (botón *Exportar vuelta*).
Para activar el ranking/comparación online:

1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. En *Authentication → Sign In / Providers* activa **Anonymous sign-ins**.
3. Ejecuta [`supabase/schema.sql`](supabase/schema.sql) en el *SQL Editor* (tabla `laps`, bucket `laps` y políticas RLS: lectura pública, cada usuario solo publica/borra lo suyo).
4. Copia `.env.example` a `.env` con la URL y la *anon key* del proyecto y vuelve a compilar.

Solo se publica la vuelta elegida, remuestreada cada 2 m (~0,5 MB), con el nombre público que elija el piloto. Los logs y ficheros completos nunca se suben.
