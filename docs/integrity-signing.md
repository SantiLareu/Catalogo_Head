# Firma e integridad de publicaciones

## Alcance

La firma Ed25519 aporta evidencia verificable de que una publicación fue
emitida con la clave privada bajo custodia de Santiago Lareu y que sus archivos
protegidos no cambiaron después de firmarse. El manifiesto relaciona la
publicación con:

- el motor `santiago-lareu-catalog-engine`;
- el proyecto `realstep-head-catalog`;
- la licencia permanente `SLCE-LIC-2026-0001`;
- Santiago Lareu como titular y desarrollador;
- RealStep como licenciatario de esta instalación;
- la versión, fecha UTC y commit cuando está disponible.

La firma no impide copiar o eliminar código frontend. Tampoco implementa DRM,
bloqueo por dominio, validación remota, telemetría ni desactivación.

La autenticidad requiere conocer el fingerprint legítimo por un canal
independiente de la propia publicación. Antes de producción debe decidirse
dónde publicar ese ancla de confianza (por ejemplo, documentación contractual
o un registro controlado por el titular). Una copia que reemplace código,
manifiesto, firma y clave pública puede simular su propia identidad, pero no
puede reproducir el fingerprint legítimo sin la clave privada original.

## Custodia de la clave privada

La clave privada nunca debe entrar en `src`, `public`, `dist`, Git, variables
`VITE_*`, gestores de frontend ni archivos JSON públicos. El valor por defecto
es `.signing/ed25519-private.pem`, ruta ignorada por Git. Para producción es
preferible conservarla fuera del repositorio, con backup cifrado y acceso
restringido.

Los scripts aceptan:

- `SIGNING_PRIVATE_KEY_PATH`: ruta a una clave privada PKCS#8;
- `SIGNING_PRIVATE_KEY_PEM`: contenido PEM entregado por un entorno seguro;
- `SIGNING_PUBLIC_KEY_PATH`: ruta alternativa para importar o exportar la
  clave pública;
- `BUILD_COMMIT`: identificador opcional cuando Git no está disponible.

No guardar `SIGNING_PRIVATE_KEY_PEM` en archivos versionados ni imprimir su
contenido.

## Generación inicial

La generación nunca ocurre durante un build común y requiere confirmación:

```powershell
npm run generate-signing-keys -- --confirm
```

Esto guarda la privada en `.signing/` y exporta únicamente la pública a
`public/signing-public-key.pem`. Si ya existe cualquiera de las
claves, el comando se detiene.

Para rotar deliberadamente:

```powershell
npm run generate-signing-keys -- --confirm --force
```

Antes de rotar, archivar de forma segura la clave pública anterior y registrar
qué publicaciones fueron emitidas con ella.

## Build firmado

Con la ruta por defecto:

```powershell
npm run react:build:signed
```

Con una clave privada externa:

```powershell
$env:SIGNING_PRIVATE_KEY_PATH='D:\seguro\realstep-signing-private.pem'
npm run react:build:signed
Remove-Item Env:SIGNING_PRIVATE_KEY_PATH
```

El comando valida e importa primero la clave privada Ed25519. Si la clave falta
o es inválida, el build ni siquiera comienza. Luego genera el build en un
directorio temporal del mismo filesystem, prepara allí la publicación, deriva
y escribe la clave pública, genera el manifiesto, firma su representación
canónica y verifica íntegramente la copia. Solo después de esa verificación
reemplaza `dist`; si cualquier etapa falla, elimina el staging y conserva el
`dist` anterior sin artefactos parciales. Nunca genera claves.
Puede ejecutarse tanto mediante `npm run react:build:signed` como invocando
`node scripts/build-signed.mjs`; en Windows, esta segunda forma resuelve
explícitamente el shim `npm.cmd`.

El reemplazo intenta primero renombrar directorios dentro del mismo filesystem.
En Windows con carpetas sincronizadas que bloquean temporalmente esos renames,
usa una copia de reemplazo con backup y restauración ante error. Esa ruta es
recuperable, pero no ofrece la misma atomicidad estricta de un rename exitoso.
El mensaje final informa `Publicación: atomic-rename` cuando el staging se
promovió mediante rename, o `Publicación: copy-fallback` si fue necesario
activar la compatibilidad por copia. En un filesystem local sin bloqueos, el
resultado esperado y principal es `atomic-rename`; el fallback se conserva
únicamente para entornos Windows que rechacen la promoción con `EPERM`,
`EBUSY` o `EACCES`.

También pueden ejecutarse las etapas por separado:

```powershell
npm run react:build
npm run integrity:manifest
npm run integrity:sign
npm run integrity:verify
```

## Verificación

```powershell
npm run integrity:verify
```

Un resultado inválido termina con código distinto de cero y distingue:

- manifiesto inválido;
- firma inválida;
- clave pública inválida;
- archivo inexistente;
- hash incorrecto.

La firma pública usa Base64 estándar como codificación de transporte. El
firmador escribe `integrity-manifest.sig` con exactamente esos 88 caracteres,
sin salto de línea final. El verificador exige sintaxis y padding canónicos,
prohíbe espacios internos y confirma que el resultado tenga exactamente 64
bytes, longitud de una firma Ed25519. La CLI tolera espacios en los extremos
de firmas legacy; el navegador no los admite.

El navegador realiza la misma comprobación de manera silenciosa y no
bloqueante. Expone uno de estos estados en `data-integrity-status` del nodo
raíz: `verified`, `pending`, `invalid`, `unavailable` o `error`. Nunca bloquea
el catálogo.

### Videos verificados a pedido

La CLI sigue verificando todos los archivos, incluidos los MP4. El manifiesto
firmado, sus hashes y tamaños no cambian. En el navegador, el arranque
autentica una sola vez manifiesto, firma, clave pública y fingerprint, y
verifica todos los archivos salvo los `.mp4`, que no se descargan en la carga
inicial (incluidos los MP4 que la portada no usa). Por eso, con MP4 en el
manifiesto, el resultado del arranque es `pending`: todo lo demás coincide y
los videos quedan pendientes. `verified` sólo aparece cuando el manifiesto no
tiene archivos diferidos.

Ningún video se monta, se descarga ni se verifica en la carga inicial. Un
video se pide sólo cuando su escena de la portada se vuelve activa a la vista
(arranque automático silenciado, con un plazo absoluto de 6 s sobre el reloj
monótono que incluye descarga y verificación; vencido, aunque el navegador
demore el temporizador, el Blob verificado no se asigna ni se reproduce: se
suelta y queda la portada con su botón)
o cuando el usuario toca «Ver campaña», «Ver video» o «Reproducir video».
Con movimiento reducido o ahorro de datos sólo lo pide ese toque. Entonces `src/security/verifiedMedia.js`, con el mismo manifiesto ya
autenticado:

- acepta sólo un MP4 presente en el manifiesto firmado cuyo URL protegido
  (mismo origen, dentro de la publicación) coincide exactamente con el pedido;
- descarga el archivo completo con `cache: 'no-store'`, corta si excede el
  tamaño firmado y compara tamaño y SHA-256 de los bytes recibidos;
- entrega al `<video>` sólo un Blob URL creado con esos bytes exactos; nunca
  asigna la URL del MP4 ni hay un modo permisivo de desarrollo;
- falla cerrado si el manifiesto falta o es inválido, si la entrada no existe,
  si la descarga falla, si el navegador no permite verificar o si los bytes no
  coinciden: el video se desmonta y queda la portada estática con su botón de
  reproducción.

Pedidos simultáneos del mismo video comparten una descarga y un Blob URL.
Cuando el último uso lo suelta (cambio de escena, fuera de vista, pestaña
oculta, plazo del arranque automático vencido, fin, error o desmontaje) la descarga en curso se aborta o el URL se
revoca; bytes que lleguen tarde se descartan. No hay cache en memoria: una
reproducción posterior vuelve a descargar y verificar. Un video pausado sigue
montado para retomarse y se libera al dejar la escena.

El nodo raíz expone además `data-media-integrity-status` con la última
verificación a pedido: `verifying`, `verified`, `invalid`, `error` o
`unavailable`. Un MP4 alterado (`invalid`: bytes de más o, con el tamaño
firmado completo, un SHA-256 distinto) cambia también `data-integrity-status`
a `invalid` de forma permanente. Una falla de transferencia (`error`: red
cortada, HTTP 404 u otro HTTP fallido, o un cuerpo que termina antes del
tamaño firmado) no lo cambia, porque no prueba una alteración: no crea Blob
URL ni asigna `src`, y un pedido posterior vuelve a descargar y sólo reproduce
si recibe el tamaño firmado exacto con su hash. La CLI y la verificación de
arranque siguen tratando un archivo protegido ausente o corto como `invalid`.

## Archivos protegidos

El build firmado recorre recursivamente `publicationRoot` y protege todos los
archivos regulares: HTML, JavaScript, CSS, JSON, imágenes, fuentes, `_headers`,
`NOTICE`, catálogo, ownership, chunks presentes y cualquier asset futuro. No
depende del contenido de `index.html` ni de nombres propios de Vite.

Se excluyen únicamente `integrity-manifest.json` e
`integrity-manifest.sig`, porque incluirlos produciría una dependencia
circular. `signing-public-key.pem` sí forma parte de los archivos protegidos,
además de estar relacionada con el fingerprint firmado.

## Contrato de canonicalización v1

`formatVersion: 1` firma una canonicalización interna y determinista del
manifiesto:

- las claves de objetos se ordenan lexicográficamente;
- los arrays conservan su orden;
- no se agregan espacios;
- los bytes firmados usan UTF-8;
- solo se admiten valores JSON válidos, números finitos, arrays completos y
  objetos planos.

Esta canonicalización forma parte del contrato del formato v1. Cualquier
cambio futuro requiere una nueva versión del formato o compatibilidad
explícita con publicaciones anteriores.

La canonicalización del formato v1 es una convención interna del proyecto y no
debe presentarse como una implementación de RFC 8785/JCS. No se implementa
formalmente el estándar JSON Canonicalization Scheme.

El campo `commit` debe ser `null` o un identificador de entre 7 y 128
caracteres compuesto únicamente por letras ASCII, números, punto, guion y
guion bajo. No se restringe a SHA-1. `BUILD_COMMIT` tiene prioridad; en su
ausencia se intenta obtener el commit desde la raíz Git real y la falta de Git
no impide firmar.

`publicKeyFingerprint` usa exactamente `SHA256:<Base64URL sin padding>` y debe
representar los 32 bytes de un SHA-256.

## Seguridad de rutas

Cada ruta protegida se valida en formato relativo con separadores `/`, se
resuelve contra `publicationRoot` y se comprueba mediante `path.relative` que
permanezca dentro de esa raíz. También se comparan las rutas obtenidas mediante
`realpath`, por lo que un enlace simbólico o junction existente que apunte
fuera de la publicación es rechazado. Esta comprobación ocurre tanto al
calcular hashes como al verificarlos.

## Pérdida o compromiso

Si la clave privada se pierde, no puede recuperarse: conservar las
publicaciones existentes y su clave pública como evidencia histórica, generar
una identidad nueva y documentar formalmente la rotación.

Si la clave se compromete, dejar de firmar inmediatamente, retirar su acceso,
registrar el incidente, generar un nuevo par en un entorno seguro, volver a
emitir las publicaciones válidas y comunicar qué fingerprint queda revocado.
Sin un servicio remoto, la revocación no puede aplicarse automáticamente a
copias ya distribuidas.

## Nuevos licenciatarios

El motor criptográfico no contiene reglas específicas de RealStep.
`companyConfig.license` es la fuente única de verdad para el identificador
permanente y el licenciatario. `scripts/integrity/publicationConfig.mjs`
consume esos valores. `companyConfig.software` es la fuente única de verdad
para `softwareId`, separado de ownership y licencia. Para otra
instalación deben definirse una licencia nueva, su licenciatario, branding y
firma correspondiente, manteniendo el mismo `softwareId` y motor. El
identificador `SLCE-LIC-2026-0001` nunca debe reutilizarse ni cambiarse para
esta licencia.
