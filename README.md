# Trufamania

Web divulgativa sobre trufas y hongos hipogeos, con contenidos en español e inglés.

## Buscador interno de Trufamania

La integración piloto está en `Picoas.htm`. La lupa abre un formulario que
carga `Scripts/indice-busqueda.json` desde el mismo sitio con JavaScript.
El selector muestra las fichas en castellano o en inglés. Las coincidencias
por nombre científico aparecen primero. Los enlaces usan el ancla de la ficha
cuando existe, como `Picoas.htm#fajardoi`.

### Actualizar el índice

Tras editar o añadir una página HTML, ejecuta desde la raíz con Python 3.9 o posterior:

```sh
python3 herramientas/generar_indice_busqueda.py
```

Incluye el JSON generado en el mismo commit que los cambios de contenido.
El generador lee las páginas `.htm` y `.html` de la raíz, toma el idioma de
`<html lang>` y extrae el texto del área de contenido. Los encabezados con
`id` marcan fichas o secciones enlazables. En páginas de una sola especie,
el nombre científico en cursiva del primer encabezado se usa para la
priorización. El texto de las fichas permite encontrar sinónimos,
localidades, hospedantes, descripciones, bibliografía y accesiones GenBank.
El índice también recoge accesiones de enlaces a NCBI Nucleotide.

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
