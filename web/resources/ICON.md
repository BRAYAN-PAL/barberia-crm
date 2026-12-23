# Icono de Barbería CRM

Fuente: `barberia-icon-source.png`, creada con la herramienta integrada de generación de imágenes.

Concepto: tijeras doradas y calendario sobre fondo negro carbón, siguiendo la estética Atelier Noir & Amber. Sin letras, para conservar legibilidad en el lanzador del teléfono.

Prompt de generación: icono cuadrado premium para Android, tijeras de barbería combinadas con calendario de citas, emblema centrado, negro carbón #171513 y oro ámbar #D7AD65, alto contraste, sin texto ni marco y con margen para recortes circulares.

Los PNG del lanzador están en `android/app/src/main/res/mipmap-*`. El manifiesto de Android ya utiliza `ic_launcher` e `ic_launcher_round`. Los iconos adaptativos utilizan el primer plano y el fondo oscuro. Los iconos web están en `public/`.

Para regenerar tamaños después de sustituir la imagen fuente, ejecuta `python scripts/generate_app_icons.py` con Pillow instalado. La compilación normal no requiere Python: los PNG finales ya están guardados en el proyecto.

Compila desde `web` con `npm run android:apk`. Al instalar el APK resultante, Android utilizará estos recursos.
