# Herramientas de Trufamanía

## Menús laterales de especies

Las listas maestras se editan **solo en Pruebas**. Python escribe los menús en las fichas HTML. Alcaraz y la web oficial reciben el HTML resultante; no necesitan los programas ni las listas para mostrar los menús.

- [`aplicar_menus_laterales.py`](aplicar_menus_laterales.py) es el programa de uso habitual: lee las listas y actualiza los menús de *Tuber* y *Terfezia*.
- [`crear_listas_maestras_menus.py`](crear_listas_maestras_menus.py) se usó al principio para extraer las listas del HTML existente. El programa anterior no lo ejecuta. **No lo uses para añadir especies**: puede sobrescribir las listas. Si alguna vez necesitas reconstruirlas, hazlo en una copia aparte.

### Añadir una especie

1. Prepara las dos fichas, en español e inglés. Al copiar una ficha del mismo género, conserva la lista `<ul>` con los comentarios `INICIO MENU` y `FIN MENU` de ese género.
2. Añade la especie donde deba aparecer en [`menu-tuber.txt`](../fragmentos/menu-tuber.txt) o [`menu-terfezia.txt`](../fragmentos/menu-terfezia.txt). Cada línea tiene el formato `nombre visible|archivo en español.htm|archivo en inglés.htm`. Comprueba los dos nombres de archivo: el programa valida el formato de la línea, pero no comprueba que las fichas existan. [`exclusiones-menu-especies.txt`](../fragmentos/exclusiones-menu-especies.txt) indica qué fichas debe saltarse el programa; no hace falta tocarlo para un alta normal.
3. En Git Bash, desde la raíz de Pruebas, simula primero. El programa revisa los dos géneros, aunque solo hayas editado una lista:

   ```bash
   python herramientas/aplicar_menus_laterales.py
   ```

4. Si menciona solo las fichas que esperabas y no muestra errores, aplica en local y revisa el resultado:

   ```bash
   python herramientas/aplicar_menus_laterales.py --apply && git diff --check && git status --short
   git diff
   ```

   `--apply` modifica los HTML locales, pero no publica nada. `git diff --check` detecta problemas de espacios; `git diff` permite comprobar los cambios de contenido.

### Trasladar el menú a Alcaraz y a la web oficial

En las fichas que ya existen, traslada **solo los cambios del menú**. Desde la raíz de Pruebas, antes de `git add` y sin otros cambios pendientes en esas fichas, puedes crear un parche que no incluya las listas maestras:

```bash
git diff --no-color --output=/tmp/menus-trufamania.patch -- ':(top,glob)Tuber *.htm' ':(top,glob)Terfezia *.htm'
```

Revisa que el parche solo cambie lo que hay entre los marcadores. En cada repositorio de destino, desde `main` y con `git status` limpio:

```bash
git apply --stat /tmp/menus-trufamania.patch
git apply --check /tmp/menus-trufamania.patch && git apply /tmp/menus-trufamania.patch
git diff
```

Si falla `--check`, detente: no fuerces el parche. Los cambios siguen siendo locales. Las fichas nuevas se trasladan aparte: conserva `noindex` en Pruebas y Alcaraz y no lo añadas en la web oficial.

## Pie de página

El año, el correo y los textos en español e inglés se mantienen en
[`fragmentos/pie-pagina.json`](../fragmentos/pie-pagina.json). El pie se escribe
en el HTML, así que sigue visible sin JavaScript. No se toca el pie especial
del aviso legal ni las dos páginas sin pie (la redirección y la verificación de Google).

Después de editar el fichero, ejecuta desde la raíz de Pruebas:

```bash
python herramientas/aplicar_pie_pagina.py
```

Si la lista es la que esperabas, aplica y revisa los cambios:

```bash
python herramientas/aplicar_pie_pagina.py --apply && git diff --check
git diff
```

Esto modifica solo el texto dentro del pie de los HTML locales. No publica
nada. Al trasladar un cambio a Alcaraz o a la oficial, lleva solo el pie,
no la página completa, para respetar el `noindex` de cada copia.

## Buscador interno

[`generar_indice_busqueda.py`](generar_indice_busqueda.py) actualiza el índice de la lupa; no interviene en los menús. Su funcionamiento se explica en el [README general](../README.md).
