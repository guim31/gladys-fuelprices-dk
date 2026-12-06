# Fuelprices.dk

Precios de carburantes y de recarga en las gasolineras de **Dinamarca**, con
la API de [Fuelprices.dk](https://fuelprices.dk), que reúne los precios de las
compañías petroleras danesas (Circle K, F24, Go'on, Ingo, OIL!, OK, Q8, Shell,
Uno-X…). Sin relación con Fuelprices.dk ni con las compañías.

Desarrollada sin clave de API: sus comentarios son bienvenidos. La integración
se escribió a partir de la documentación pública de la API y se probó contra
una imitación fiel de la API: indique en el foro si falta un producto de su
gasolinera.

## Qué obtiene

- Las gasolineras alrededor de su casa, listadas en la pestaña
  **Descubrimiento**: añada las que utiliza, cada una se convierte en un
  dispositivo con sus precios.
- Un dispositivo **Carburante más barato – gasolineras seguidas**: para cada
  carburante seguido, el precio más bajo entre las gasolineras añadidas en
  Gladys, y la gasolinera.
- Dos disparadores de escena, **Bajada del precio de un carburante** y
  **Precio de un carburante bajo un valor**, y un widget **Precios de
  carburantes** para el panel.

## Requisitos

- Gladys Assistant 5.3.0 o posterior.
- Acceso a Internet desde Gladys.
- Una cuenta gratuita de Fuelprices.dk: regístrese en
  [https://fuelprices.dk/registrer](https://fuelprices.dk/registrer), la clave
  de API llega por correo.
- Su casa ubicada en Gladys (**Ajustes → Casas**). Al instalar, Gladys le pide
  permiso para compartir la ubicación de la casa con la integración: solo sirve
  para buscar las gasolineras cercanas.

## Instalación

En Gladys, **Integraciones → Instalar desde GitHub**, dirección
`https://github.com/guim31/gladys-fuelprices-dk`.

## Configuración

- **Clave de API**: la clave recibida por correo (guardada como secreto).
- **Carburantes a seguir**: gasolina 92, gasolina 95, gasolina 98-100,
  gasóleo, gasóleo premium, gasóleo HVO, carga AC y carga rápida DC. Cada
  compañía nombra sus productos a su manera («Blyfri 95», «95 E10», «GoEasy
  Diesel Extra», «BIO100 DIESEL»…): se agrupan como en el mapa de
  fuelprices.dk, y un carburante vale el precio más bajo de los productos de
  ese grupo en la gasolinera. Los carburantes de carga listan también los
  puntos de recarga (kr/kWh).
- **Compañías**: las gasolineras listadas en Descubrimiento; ninguna marcada
  significa todas. Los operadores de recarga no se filtran.
- **Radio de búsqueda**: de 1 a 30 km alrededor de la primera casa ubicada en
  Gladys (5 km por defecto).
- **Intervalo de actualización**: de 30 a 1440 minutos (60 por defecto).
- **Idioma de los nombres**: nombres de dispositivos y funciones (fijados al
  añadir un dispositivo), y textos de los disparadores y de la acción.

## Dispositivos

### Gasolinera

Un dispositivo por gasolinera añadida desde Descubrimiento (se listan las 50
más cercanas), con el nombre de la compañía, la gasolinera y su dirección:

- un precio por carburante seguido que vende la gasolinera, en coronas por
  litro (por kWh para la carga);
- **Última actualización de precios**, en la zona horaria de Gladys.

### Carburante más barato

Para cada carburante seguido: el precio más bajo entre las gasolineras
añadidas en Gladys, y el nombre de esa gasolinera. Necesita al menos una
gasolinera añadida.

## Escenas

### Bajada del precio de un carburante

Se dispara cuando un precio baja en una gasolinera añadida en Gladys, o en el
dispositivo del más barato. Filtros: el dispositivo, los carburantes y la
**magnitud de la bajada** (1 a 9 øre, 10 a 24, 25 a 49, 50 a 99, 1 corona o
más: marque cada magnitud deseada, por ejemplo las tres últimas para bajadas
de 25 øre o más). Las acciones disponen de la gasolinera, el carburante, el
precio nuevo y el anterior y la bajada en øre. El primer precio visto solo se
recuerda, y una gasolinera que pasa a ser la más barata porque usted la añadió
no es una bajada.

### Precio de un carburante bajo un valor

Se dispara una vez cuando un precio pasa del valor elegido o más a menos
(valores de 1,00 a 20,00 kr, cada 0,50 kr), en una gasolinera o en el
dispositivo del más barato. Para cualquier otro umbral, una escena normal de
Gladys sobre la función de precio también sirve.

## Panel

### Widget Precios de carburantes

Los precios de una gasolinera o, por defecto, los más baratos de las
gasolineras seguidas, una tarjeta por carburante (seis como máximo), con la
gasolinera de cada precio más bajo (un ajuste las oculta) y la última
actualización.

## Acciones

**Probar la clave de API** lee Fuelprices.dk de inmediato e indica cuántas
gasolineras hay alrededor de la casa, cuántas se siguen y el precio más bajo.
Se pone en rojo con el motivo si la clave es rechazada, si la API limita las
peticiones o no responde.

## Datos y límites

- Fuente: la [API de Fuelprices.dk](https://fuelprices.dk/api/docs), gratuita
  bajo una política de uso razonable: el acceso puede limitarse o desactivarse
  en caso de uso anormal. Los precios son los que publican las compañías,
  recogidos varias veces al día; el cartel de la gasolinera muestra el precio
  vigente.
- Peticiones: una por actualización para todas las gasolineras seguidas, y una
  al día (dos con la carga) para las gasolineras alrededor de la casa, más una
  cuando cambia la configuración o abre Descubrimiento.
- Tras un fallo: nuevo intento después de 30 minutos, de una hora si la API
  responde 429, de 6 horas si la clave es rechazada (de inmediato al guardar la
  configuración).
- Tras cambiar los carburantes seguidos, use **Actualizar** en las
  gasolineras de Descubrimiento: un dispositivo solo recibe los precios de las
  funciones que tiene. Una gasolinera sin precios conserva su último valor (el
  widget lo indica).
- Gladys no tiene unidad corona danesa: la unidad de los precios está en su
  nombre.
- A Fuelprices.dk solo se envía la clave, la zona buscada y los identificadores
  de las gasolineras seguidas. Los últimos precios vistos se guardan en el
  volumen de datos del contenedor, para los disparadores.

## Solución de problemas

- **«Fuelprices.dk rechaza la clave de API»**: verifique la clave en la
  configuración; se renueva en fuelprices.dk (inicio de sesión).
- **Ninguna gasolinera en Descubrimiento**: ubique su casa en Gladys, amplíe
  el radio o no marque ninguna compañía.
- **Una gasolinera no muestra precio para un carburante**: sus productos de
  ese grupo no tienen precio en fuelprices.dk en este momento, o un nombre de
  producto no se reconoce: indíquenos ese nombre.
- Más detalles en los registros con `LOG_LEVEL=debug`.

## Créditos

- Precios: [Fuelprices.dk](https://fuelprices.dk).
- La integración de Home Assistant
  [fuelprices_dk](https://www.home-assistant.io/integrations/fuelprices_dk/)
  y la biblioteca
  [pybraendstofpriser](https://github.com/MTrab/pybraendstofpriser), de MTrab,
  mostraron el camino hacia la API.

Sin relación con Fuelprices.dk.
