# Trufamania

Web divulgativa sobre trufas y hongos hipogeos, con contenidos en español e inglés.

## Buscador interno de Trufamania

La lupa de las páginas en castellano e inglés abre un formulario interno
con el idioma inicial de cada página. El selector permite buscar fichas en el
otro idioma. Todas las páginas con lupa usan el mismo JavaScript, CSS e índice.
Las consultas binomiales reconocidas por el índice exigen género y epíteto
consecutivos. Las búsquedas generales exigen todas las palabras. Los enlaces
usan el ancla de la ficha cuando existe, como `Picoas.htm#fajardoi`.

### Actualizar el índice

GitHub Actions regenera el índice al añadir, editar o eliminar archivos
HTML en `main`. El flujo guarda el JSON solo si cambia. Un commit que
solo actualiza el JSON queda fuera de los filtros de ejecución. El flujo
también admite ejecución manual desde Actions.

Para regenerarlo en local, ejecuta desde la raíz con Python 3.9 o posterior:

```sh
python3 herramientas/generar_indice_busqueda.py
```

El generador recorre los archivos `.htm` y `.html` de la web. Lee las
páginas con `lang="es"` o `lang="en"` y extrae el texto del área editorial,
los textos alternativos de imágenes y los pies de foto de Shadowbox.
Los encabezados con `id` marcan las fichas enlazables. El texto y los enlaces
a NCBI Nucleotide permiten buscar descripciones, localidades, bibliografía
y accesiones de GenBank.

En esta copia de pruebas, la etiqueta `noindex` pide a Google y a otros
buscadores externos que no indexen las páginas. No afecta a la lupa: el
generador excluye expresamente `404.html` y `edisclaimer.htm`, no las páginas
por llevar `noindex`.

El buscador actual usa el índice local `Scripts/indice-busqueda.json`. Para
actualizarlo, usa el generador indicado arriba; no hace falta insertar un
formulario de Google.

### Probar en local

```sh
python3 -m http.server 8000
```

Abre `http://localhost:8000/Picoas.htm` para que JavaScript pueda cargar el
JSON por HTTP. Con el idioma en castellano, prueba `Picoa fajardoi`,
`fajardoi`, `Chinchilla`, `Murcia`, `Lanzarote` y `PZ670092`. Las dos
búsquedas por nombre y la accesión deben mostrar primero `#fajardoi`.
`Chinchilla` debe incluir `#fajardoi` y `#truncata`, `Murcia` debe incluir
`#pontica` y `Lanzarote` debe incluir `#microspora`. Al elegir English,
`PZ670092` debe enlazar a `Picoas English.htm#fajardoi`.
