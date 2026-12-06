# Fuelprices.dk

Kraftstoff- und Ladepreise der Tankstellen in **Dänemark**, über die API von
[Fuelprices.dk](https://fuelprices.dk), die die Preise der dänischen
Mineralölgesellschaften sammelt (Circle K, F24, Go'on, Ingo, OIL!, OK, Q8,
Shell, Uno-X …). Nicht mit Fuelprices.dk verbunden, auch nicht mit den
Gesellschaften.

Ohne API-Schlüssel entwickelt: Rückmeldungen sind willkommen. Die Integration
wurde nach der öffentlichen API-Dokumentation geschrieben und gegen eine
getreue Nachbildung der API getestet: melde im Forum, wenn ein Produkt deiner
Tankstelle fehlt.

## Was du bekommst

- Die Tankstellen um dein Haus, im Tab **Erkennung** gelistet: füge die hinzu,
  die du nutzt; jede wird ein Gerät mit ihren Preisen.
- Ein Gerät **Günstigster Kraftstoff – verfolgte Tankstellen**: für jeden
  verfolgten Kraftstoff der niedrigste Preis unter den in Gladys hinzugefügten
  Tankstellen, und die Tankstelle.
- Zwei Szenen-Auslöser, **Kraftstoffpreis gesunken** und **Kraftstoffpreis
  unter einem Wert**, und ein Dashboard-Widget **Kraftstoffpreise**.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Internetzugang für Gladys.
- Ein kostenloses Fuelprices.dk-Konto: melde dich auf
  [https://fuelprices.dk/registrer](https://fuelprices.dk/registrer) an, der
  API-Schlüssel kommt per E-Mail.
- Der Standort deines Hauses in Gladys (**Einstellungen → Häuser**). Bei der
  Installation fragt Gladys, ob der Standort des Hauses mit der Integration
  geteilt werden darf: er dient nur der Suche nach Tankstellen in der Nähe.

## Installation

In Gladys **Integrationen → Von GitHub installieren**, Adresse
`https://github.com/guim31/gladys-fuelprices-dk`.

## Konfiguration

- **API-Schlüssel**: der per E-Mail erhaltene Schlüssel (als Geheimnis
  gespeichert).
- **Verfolgte Kraftstoffe**: Benzin 92, Super 95, Super Plus 98-100, Diesel,
  Premium-Diesel, HVO-Diesel, AC-Laden und DC-Schnellladen. Jede Gesellschaft
  benennt ihre Produkte anders („Blyfri 95“, „95 E10“, „GoEasy Diesel Extra“,
  „BIO100 DIESEL“ …): sie werden wie auf der Karte von fuelprices.dk
  gruppiert, und ein Kraftstoff hat den niedrigsten Preis der Produkte dieser
  Gruppe an der Tankstelle. Die Lade-Kraftstoffe listen auch die Ladestationen
  (kr/kWh).
- **Gesellschaften**: die in der Erkennung gelisteten Tankstellen; keine
  gewählt bedeutet alle. Die Ladebetreiber werden nicht gefiltert.
- **Suchradius**: 1 bis 30 km um das erste verortete Haus in Gladys
  (standardmäßig 5 km).
- **Aktualisierungsintervall**: 30 bis 1440 Minuten (standardmäßig 60).
- **Sprache der Namen**: Namen der Geräte und Funktionen (beim Hinzufügen
  festgelegt) sowie die Texte der Auslöser und der Aktion.

## Geräte

### Tankstelle

Ein Gerät pro aus der Erkennung hinzugefügter Tankstelle (die 50 nächsten
werden gelistet), benannt nach Gesellschaft, Tankstelle und Adresse:

- ein Preis pro verfolgtem Kraftstoff, den die Tankstelle verkauft, in Kronen
  pro Liter (pro kWh beim Laden);
- **Letzte Preisänderung**, in der Zeitzone von Gladys.

### Günstigster Kraftstoff

Für jeden verfolgten Kraftstoff: der niedrigste Preis unter den in Gladys
hinzugefügten Tankstellen und der Name dieser Tankstelle. Dafür braucht es
mindestens eine hinzugefügte Tankstelle.

## Szenen

### Kraftstoffpreis gesunken

Löst aus, wenn ein Preis bei einer in Gladys hinzugefügten Tankstelle oder
beim Gerät des günstigsten Preises sinkt. Filter: das Gerät, die Kraftstoffe
und die **Höhe der Senkung** (1 bis 9 Øre, 10 bis 24, 25 bis 49, 50 bis 99,
1 Krone oder mehr: hake jede gewünschte Höhe an, zum Beispiel die letzten drei
für Senkungen ab 25 Øre). Die Aktionen können Tankstelle, Kraftstoff, neuen
und vorherigen Preis sowie die Senkung in Øre nutzen. Der erste gesehene Preis
wird nur gemerkt, und eine Tankstelle, die durch dein Hinzufügen zur
günstigsten wird, ist keine Senkung.

### Kraftstoffpreis unter einem Wert

Löst einmal aus, wenn ein Preis von dem gewählten Wert oder mehr darunter
fällt (Werte von 1,00 bis 20,00 kr, alle 0,50 kr), bei einer Tankstelle oder
beim Gerät des günstigsten Preises. Für jede andere Schwelle geht auch eine
normale Gladys-Szene auf der Preisfunktion.

## Dashboard

### Widget Kraftstoffpreise

Die Preise einer Tankstelle oder standardmäßig die günstigsten der verfolgten
Tankstellen, eine Kachel pro Kraftstoff (höchstens sechs), mit der Tankstelle
jedes günstigsten Preises (eine Einstellung blendet sie aus) und der letzten
Aktualisierung.

## Aktionen

**API-Schlüssel testen** liest Fuelprices.dk sofort und nennt die Zahl der
Tankstellen ums Haus, die Zahl der verfolgten und den niedrigsten Preis. Die Aktion
wird rot mit dem Grund, wenn der Schlüssel abgelehnt wird, die API die
Anfragen begrenzt oder nicht erreichbar ist.

## Daten und Grenzen

- Quelle: die [Fuelprices.dk-API](https://fuelprices.dk/api/docs), kostenlos
  unter einer Fair-Use-Regel: der Zugang kann bei ungewöhnlicher Nutzung
  begrenzt oder gesperrt werden. Die Preise sind die von den Gesellschaften
  veröffentlichten, mehrmals am Tag erfasst; maßgeblich ist die Anzeige an der
  Tankstelle.
- Anfragen: eine pro Aktualisierung für alle verfolgten Tankstellen und eine
  am Tag (zwei mit Laden) für die Tankstellen ums Haus, dazu eine, wenn du die
  Konfiguration änderst oder die Erkennung öffnest.
- Nach einem Fehler: neuer Versuch nach 30 Minuten, nach einer Stunde bei
  einer 429-Antwort, nach 6 Stunden bei abgelehntem Schlüssel (sofort, wenn du
  die Konfiguration speicherst).
- Nach einer Änderung der verfolgten Kraftstoffe nutze **Aktualisieren** bei
  den Tankstellen in der Erkennung: ein Gerät erhält nur die Preise seiner
  Funktionen. Eine Tankstelle ohne Preise behält ihren letzten Wert (das
  Widget zeigt es an).
- Gladys hat keine Einheit Dänische Krone: die Einheit steht im Namen der
  Preise.
- An Fuelprices.dk geht nur der Schlüssel, das gesuchte Gebiet und die
  Kennungen der verfolgten Tankstellen. Die zuletzt gesehenen Preise bleiben im
  Datenvolume des Containers, für die Auslöser.

## Fehlerbehebung

- **„Fuelprices.dk lehnt den API-Schlüssel ab“**: prüfe den Schlüssel in der
  Konfiguration; er lässt sich auf fuelprices.dk erneuern (Anmeldung).
- **Keine Tankstelle in der Erkennung**: lege den Standort deines Hauses in
  Gladys fest, vergrößere den Radius oder wähle keine Gesellschaft.
- **Eine Tankstelle zeigt keinen Preis für einen Kraftstoff**: ihre Produkte
  dieser Gruppe haben gerade keinen Preis auf fuelprices.dk, oder ein
  Produktname wird nicht erkannt: nenne uns den Namen.
- Mehr Details in den Protokollen mit `LOG_LEVEL=debug`.

## Danksagung

- Preise: [Fuelprices.dk](https://fuelprices.dk).
- Die Home-Assistant-Integration
  [fuelprices_dk](https://www.home-assistant.io/integrations/fuelprices_dk/)
  und die Bibliothek
  [pybraendstofpriser](https://github.com/MTrab/pybraendstofpriser) von MTrab
  haben den Weg zur API gezeigt.

Nicht mit Fuelprices.dk verbunden.
