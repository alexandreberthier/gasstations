# AGENTS.md – Spritpreis-Finder

Anweisungen für Coding-Agents (Claude Code, Codex, Cursor …) in diesem Repository.
Lies diese Datei vollständig, bevor du Code änderst.

## Projektziel

Eine Web-App (mobil zuerst), die zeigt, **wo Sprit gerade am günstigsten ist** –
in der Nähe des eigenen Standorts oder generell in einer Region.
Karte + Liste, Filter nach Kraftstoff, Umkreis, Öffnungsstatus und Marke.

Primärmarkt: **Österreich** (E-Control). Deutschland (Tankerkönig) ist optional und
muss hinter einer sauberen Provider-Abstraktion liegen.

## Tech-Stack (nicht ohne Rückfrage ändern)

- **Next.js (App Router) + TypeScript (strict)**
- **Tailwind CSS** für Styling, mobil-first, Dark Mode via `prefers-color-scheme`
- **MapLibre GL JS** (`maplibre-gl`) für die Karte, Vektorkacheln/Stil von **OpenFreeMap**
  (kostenlos, kein Key, keine Cookies; Stile `positron` hell / `dark` dunkel). Nur clientseitig
  laden: `dynamic(() => import(...), { ssr: false })`. Entscheidung 2026-12-03 (statt Leaflet
  mit OSM-Rasterkacheln; Google Maps verworfen: Kreditkarte/Kosten, Einwilligungsbanner).
  Der MapLibre-Worker wird von `scripts/copy-maplibre-worker.mjs` nach `public/vendor/`
  kopiert (läuft bei install/dev/build) – der Bundler liefert ihn nicht mit.
- **Zod** zur Validierung aller externen API-Antworten
- **TanStack Query** für Datenabruf, Caching und Loading-/Error-States im Client
- **Vitest** für Unit-Tests, **Playwright** für E2E
- Paketmanager: **pnpm**

## Befehle

```bash
pnpm install          # Abhängigkeiten
pnpm dev              # Dev-Server (http://localhost:3000)
pnpm build            # Produktions-Build – muss fehlerfrei laufen
pnpm lint             # ESLint
pnpm typecheck        # tsc --noEmit
pnpm test             # Vitest
pnpm test:e2e         # Playwright (Chromium mobil + Desktop, WebKit/iPhone)
pnpm brand-images     # Icons + Link-Vorschaubild neu erzeugen (nach Design-Änderungen)
```

Vor jedem Abschluss einer Aufgabe: `pnpm typecheck && pnpm lint && pnpm test` grün.

## Projektstruktur

```
src/
  app/
    page.tsx                  # Hauptseite: Karte + Liste + Filter
    api/stations/route.ts     # Umkreissuche (Proxy zu Providern)
    api/stations/[id]/route.ts # Eine Station mit allen Kraftstoffpreisen
    api/region/route.ts       # Suche nach Bundesland/Bezirk
    api/regions/route.ts      # Liste der Bundesländer/Bezirke
    api/geocode/route.ts      # Adresse/PLZ -> Koordinaten (Proxy)
  components/                 # UI-Komponenten (Map, StationList, FilterBar, …)
  lib/
    providers/
      types.ts                # Gemeinsames Domain-Modell + FuelProvider-Interface
      econtrol.ts             # Österreich
      econtrol.schema.ts      # Zod-Schemas der E-Control-API
      issues.ts               # Fehler-/Hinweiscodes mit deutschen UI-Texten
      tankerkoenig.ts         # Deutschland (optional)
      index.ts                # Provider-Auswahl nach Land/Koordinate
    api/                      # Antworttypen, Query-Parsing (Zod), HTTP-Status
    cache.ts                  # Server-Cache (In-Memory, TTL)
    geo.ts                    # Distanz (Haversine), Bounding Box
    http.ts                   # fetchJson: 8 s Timeout, 1 Retry bei 5xx
    geocode.ts                # PLZ via E-Control, sonst Nominatim (1 req/s)
    stations.ts               # Filter, Sortierung, Merge (rein, getestet)
    brands.ts                 # Marke aus Stationsname ableiten
  hooks/                      # useGeolocation, useStations, useFilters
tests/                        # Vitest + Playwright, inkl. JSON-Fixtures
```

## Domain-Modell (verbindlich)

Alle Provider mappen auf dieses Modell. UI-Code kennt **nur** dieses Modell, nie Rohdaten.

```ts
type FuelType = "diesel" | "super" | "cng"; // DE zusätzlich: "e5" | "e10"

interface Station {
  id: string;              // Provider-Präfix, z. B. "at:1476471"
  name: string;
  brand?: string;
  address: string;
  postalCode: string;
  city: string;
  lat: number;
  lng: number;
  distanceKm?: number;
  isOpen: boolean | null;  // null = unbekannt
  openingHours?: { day: string; from: string; to: string }[];
  prices: { fuel: FuelType; price: number | null }[]; // null = kein Preis gemeldet
  country: "AT" | "DE";
  source: "e-control" | "tankerkoenig";
  fetchedAt: string;       // ISO
}
```

## Datenquellen – Regeln

### Österreich: E-Control Spritpreisrechner API
- Basis-URL: `https://api.e-control.at/sprit/1.0`
  (Achtung: Die Swagger-Doku erzeugt teils URLs mit `/api/` – korrekt ist `/sprit/1.0/`.)
- Umkreis: `GET /search/gas-stations/by-address?latitude=..&longitude=..&fuelType=DIE|SUP|GAS&includeClosed=true|false`
- Region: `GET /search/gas-stations/by-region?code=..&type=BL|PB&fuelType=..&includeClosed=..`
  Regionscodes über `GET /regions` holen und cachen (ändern sich praktisch nie).
- Kein API-Key nötig.
- **Wichtig:** Die API liefert nur eine begrenzte Zahl Tankstellen und nicht für alle
  einen Preis. Das in der UI ehrlich darstellen ("ohne Preisangabe"), nie Preise erfinden
  oder interpolieren. Verhalten beim ersten Implementieren mit echten Requests prüfen
  und hier in AGENTS.md dokumentieren.
- Distanzen der API sind Luftlinie – so beschriften.
- Pro Kraftstoff ist ein eigener Request nötig.

#### Verifiziertes API-Verhalten (echte Requests vom 2026-12-03, `/ping` → Version 3.3.0)

Fixtures dazu liegen in `tests/fixtures/econtrol/` (Dateinamen = Endpunkt-Ort/Region-Kraftstoff).

**`by-address` (Umkreis)**
- Liefert **immer genau die 10 nächstgelegenen Tankstellen** für den Kraftstoff – es gibt
  **keinen Radius-Parameter**. Wien-Zentrum: alle 10 innerhalb 2,1 km; CNG ab Wien: bis
  72 km; Koordinate in München: österreichische Stationen in ~75 km. → Radius-Filter und
  "außerhalb Österreichs"-Erkennung müssen wir selbst machen (`distanceKm`).
- Nur die **5 günstigsten der 10** haben einen Preis (bei Gleichstand auf Platz 5 auch
  mehr, z. B. Klagenfurt-Diesel: 6). Die übrigen haben `prices: []`. Bei CNG (wenige
  Stationen) hatten 9 von 10 einen Preis. → "kein Preis gemeldet" anzeigen, nie ableiten.
- Reihenfolge = `position` 1..10: zuerst nach Preis aufsteigend, dann die ohne Preis
  (in nicht nachvollziehbarer Reihenfolge, **nicht** nach Distanz).
- `distance` in km (Luftlinie), weicht < 0,2 % von Haversine ab.
- Jede Station enthält in `prices` nur den angefragten Kraftstoff (max. 1 Eintrag).
  "Alle Preise" einer Station = mehrere Requests (einer pro Kraftstoff) und zusammenführen.

**`by-region` (Bundesland `BL` / Bezirk `PB`)**
- Bundesland: ~10 Tankstellen (bei Preisgleichstand 11), Bezirk: 5 – **alle mit Preis**,
  sortiert nach Preis. Wien-CNG: nur 3. Kein `distance`-Feld.
- `includeClosed=true` kann geschlossene Stationen enthalten (`open: false`), z. B. Tirol-Diesel
  Platz 3 "Not Public" mit leeren `openingHours`. Mit `includeClosed=false` rückt die
  nächstteurere offene Station nach (Liste bleibt 10 lang).
- Vormittags waren bei `by-address` die Antworten mit/ohne `includeClosed` identisch.

**`/regions`** – 9 Bundesländer (`code` 1–9, `type: "BL"`) mit `subRegions` (Bezirke,
`type: "PB"`, z. B. 900 = "Wien(Stadt)", 901 = "Wien  1.,Innere Stadt"; Namen teils mit
Doppel-Leerzeichen → trimmen/normalisieren) und `postalCodes`.
**`/regions/units`** – gleiche Hierarchie in Kurzform (`c` Code, `n` Name, `b` Bezirke,
`g` Gemeinden mit `p` PLZ, `n` Name, `l` Längengrad, `b` Breitengrad) → nutzbar als
PLZ → Koordinate ohne Nominatim.

**Felder einer Station** (228 Stationen ausgewertet)
- Immer vorhanden: `id` (number), `name`, `location.{address,postalCode,city,latitude,longitude}`,
  `contact` (Objekt, Einzelfelder optional), `openingHours` (Array, kann leer sein),
  `offerInformation`, `paymentMethods`, `paymentArrangements`, `position`, `open` (boolean),
  `prices` (Array, kann leer sein).
- Nur bei `by-address`: `distance`. Optional: `otherServiceOffers`, `contact.*`,
  `paymentMethods.others`, `paymentArrangements.clubCardText|accessMod`.
- **Kein Markenfeld.** Marke steckt im `name` ("OMV - Wien …", "BP", "Shell Austria",
  "eni", "Turmöl", "AVANTI - …", "DISK", "AVIA") → Marke per Namensliste ableiten,
  sonst `brand` leer lassen.
- **Kein Zeitstempel der Preismeldung** → "Preise Stand" = Abrufzeit (`fetchedAt`).
- `prices[]`: `{ fuelType: "DIE"|"SUP"|"GAS", amount: number, label: "Diesel"|"Super 95"|"CNG" }`.
- `openingHours[]`: `{ day: "MO"|"DI"|"MI"|"DO"|"FR"|"SA"|"SO"|"FE", label, order, from, to }`,
  7–8 Einträge (`FE` = Feiertag fehlt teils). `"00:00"–"24:00"` = 24 h geöffnet,
  `"00:00"–"00:00"` = an dem Tag geschlossen. Für `isOpen` das Feld `open` der API nutzen.
- Die OpenAPI-Spezifikation ist nicht öffentlich (401). Einen Endpunkt für einzelne Stationen
  per ID haben wir nicht gefunden.

#### Umgesetzte Strategie (`lib/providers/econtrol.ts`)

- **Umkreissuche** = by-address am Mittelpunkt (ab 5 km Radius zusätzlich 6 Punkte auf
  einem Ring bei 60 % des Radius) **plus** by-region für alle Bundesländer und die bis zu 8
  nächsten Bezirke, die der Kreis berührt (bestimmt über die PLZ-Koordinaten aus
  `/regions/units`, Radius + 2 km). Alles wird per ID zusammengeführt (gemeldeter Preis
  gewinnt) und auf den Radius gefiltert. Max. 6 parallele Requests.
  Grund: Nur mit by-address fehlten bei 25 km um Wien 8 der 11 günstigsten Wiener
  Tankstellen – inkl. der günstigsten (2,3 km entfernt). Regressionstest in
  `tests/unit/econtrol.test.ts`.
- `distanceKm` wird immer selbst per Haversine vom Suchmittelpunkt berechnet (die
  API-Distanz bezieht sich auf den jeweiligen Abfragepunkt).
- **Detailansicht** (`/api/stations/[id]?lat&lng`): kein Endpunkt per ID → je Kraftstoff
  by-address an den Koordinaten der Station, Station per ID herausgreifen. Fehlt sie in der
  Liste eines Kraftstoffs, wird dieser Kraftstoff nicht angezeigt (nicht angeboten).
- **Abdeckung:** Provider deckt die AT-Bounding-Box (+ Radius) ab; außerhalb →
  Hinweis `outside-coverage` ohne API-Call. Punkte wie München liegen in der Box, liefern
  nach dem Radius-Filter aber korrekt eine leere Liste.
- Restlücke: Bei großem Radius werden nicht alle Bezirke abgefragt (max. 8); weiter
  entfernte günstige Stationen erscheinen nur, wenn sie zu den ~10 günstigsten ihres
  Bundeslands gehören.
- **Unplausible Preise kommen vor:** Am 2026-12-03 meldete E-Control für "TS02",
  Währinger Straße 57, 1090 Wien, Diesel **14,000 €**. Regel (`lib/stations.ts`): Preise
  außerhalb 0,50–4,00 € werden wie gemeldet angezeigt, aber als "unplausibel" markiert und
  nie gerankt, eingefärbt oder als "Günstigste" ausgewiesen. Nicht korrigieren, nicht löschen.

- **Preise ohne Veröffentlichung:** E-Control zeigt je Abfrage nur die 5 günstigsten von 10
  (lt. Berichten aus wettbewerbsrechtlichen Gründen). In der UI heißt das "Preis nicht
  veröffentlicht" (nicht "kein Preis gemeldet") und wird einmal erklärt ("Warum fehlen
  manche Preise?"), nicht in jeder Zeile. Ein gemeldeter Preis darf in der Detailansicht nie
  zu "nicht veröffentlicht" werden: `withKnownPrices()` führt Listen- und Detaildaten zusammen.
  Die Detailabfrage fragt zusätzlich den Bezirk der Station ab (dessen 5 günstigste).
- **Kein Verlauf, keine Durchschnitte in der API.** Die "Jetzt"-Statistik (`lib/price-stats.ts`:
  Spanne, Ø, Ersparnis pro 50 l) bezieht sich nur auf veröffentlichte Preise und ist deshalb
  nach unten verzerrt – so beschriften ("Ø veröffentlicht"). Einen ehrlichen Tageshöchstpreis
  gibt es mit diesen Daten nicht. Echte Tageswerte (Tagestief, Verlauf) brauchen eigene
  Aufzeichnung (DB + zeitgesteuerter Job) – entschieden: später, eigener Schritt.
- Preiserhöhungen sind in AT nur einmal täglich um 12 Uhr erlaubt, Senkungen jederzeit
  (Spritpreisverordnung; Stand 2026 laut WKO/ÖAMTC) – als Hinweis in der Info-Box.

#### UI-Entscheidungen (Schritt 4, überarbeitet)

- Aufbau: zuerst die Antwort (Kasten "Günstigster … im Umkreis" mit Preis, Route-Button,
  Details), darunter Jetzt-Statistik, dann "Alle Preise". Stationen ohne Preis sind
  eingeklappt ("N weitere ohne veröffentlichten Preis") und erst dann auf der Karte.
- Filter als Chips (Kraftstoff, Umkreis, Nur geöffnete, Marke), die umbrechen statt
  horizontal zu scrollen (abgeschnittene Optionen wurden übersehen); Suchmodus
  "In der Nähe | Nach Region" als Segment oben.
- Kraftstoffe in der UI: **Super 95 (Standard) und Diesel**. CNG auf Wunsch des Nutzers
  ausgeblendet (2026-12-03: kaum CNG-Stationen, meist leere Ergebnisse); API/Provider
  unterstützen CNG weiterhin (`UI_FUELS` in `hooks/useFilters.ts`).
- Unter 3 veröffentlichten Preisen im Umkreis: Hinweis mit Button "Auf N km erweitern"
  (ländliche Gegenden, z. B. Obertrum: 5 km → 1 Preis). Standard-Umkreis seit 2026-12-03
  **10 km** (vorher 5).
- **Start ohne Sprung über Wien** (2026-12-03): Letzter GPS-Standort und letzter gesuchter
  Ort liegen in localStorage (`spritpreis:lastGpsOrigin`, `spritpreis:lastSearchOrigin`,
  nur auf dem Gerät, 30 Tage). Während GPS sucht, wird sofort der letzte GPS-Standort
  verwendet – nie die letzte Suche (die würde vor dem echten Standort aufblitzen). Ohne
  gemerkten Standort zeigt die Karte Österreich (über dem Bottom-Sheet eingepasst) plus
  "Standort wird ermittelt …". Wien nur noch als letzter Fallback ohne Standortzugriff.
- **Mobil zuerst** (2026-12-03): Kopf nur zwei Zeilen (Suche + Standort-Knopf, dann
  Kraftstoff/Umkreis/"Filter"); Suchmodus, "Nur geöffnete" und Marken liegen mobil im
  Filter-Blatt. Alle Popovers (`.popover-sheet`) sind mobil Bottom-Sheets, ab `md` Karten.
  Formularfelder mobil ≥ 16 px (sonst zoomt iOS hinein). `viewport-fit=cover` +
  `env(safe-area-inset-*)` für Notch/Home-Leiste. Die Detailansicht hat einen eigenen
  History-Eintrag → Zurück-Taste/-Geste des Handys führt zur Liste zurück.
  Kartennachweis mobil oben rechts (unten verdeckt das Sheet).
- **Design-Richtung B "Graphit & Orange"** (vom Nutzer gewählt, 2026-12-03, Mockups:
  https://claude.ai/artifact/TybNer3AbVHp45zzSUJpJh): Hauptaktionen Graphit (`bg-ink`/
  `text-on-ink`, im Dark Mode hell invertiert), Orange als einziger Akzent (`brand-*`:
  Günstigste-Markierung, aktive Filter, Fokusrahmen), sonst Grautöne; "Dein Standort" in
  Karten-Blau. Schrift Inter (`next/font`, selbst gehostet). Icons als SVG
  (`components/icons.tsx`), keine Emojis/Symbolzeichen (rendern je Plattform anders).
- **Filter merken / teilbare Links** (Schritt 5, `lib/filters.ts`): URL mit deutschen,
  kurzen Schlüsseln, nur Abweichungen vom Standard:
  `?sorte=diesel&umkreis=5&offen=1&marken=BP,Shell&sort=entfernung&region=at-bl-9`, dazu
  ein **gesuchter** Ort als `ort=…&lat=…&lng=…` – der GPS-Standort kommt **nie** in die URL
  (Teilen würde den Aufenthaltsort verraten). Start: URL > localStorage
  (`spritpreis:filters`, nur Nutzeränderungen) > Standard. Ungültige Werte werden ignoriert.
  Links mit Ort starten ohne automatische GPS-Abfrage. URL wird per
  `history.replaceState` erst nach dem Lesen geschrieben (sonst überschreibt die
  Hydration einen geteilten Link).
- **Barrierefreiheit** (Schritt 5): Sprunglink "Zu den Ergebnissen springen" (öffnet mobil
  das Sheet), `aria-live`-Ansage des Ergebnisses (Anzahl, günstigster Preis), deutsche
  Beschriftungen der MapLibre-Bedienelemente, sichtbarer Text = zugänglicher Name (WCAG
  2.5.3). E2E prüft mit axe (`@axe-core/playwright`, WCAG 2.1 A/AA) hell und dunkel; keine
  Verstöße "serious"/"critical" erlaubt (nur die WebGL-Kartenfläche ist ausgenommen).
- **Farben zentral:** `--ink*` und `--color-brand-*` in `globals.css`; Preisskala separat
  (`--tier-*`, `--map-tier-*`): warme Ordinalskala **hell = günstig → dunkelrot = teuer**
  (Nutzerwunsch 2026-12-03), mit dem Dataviz-Validator geprüft – hell `#fb923c #ea580c
  #dc2626 #b91c1c #7f1d1d`, dunkel `#fdba74 #fb923c #ea580c #dc2626 #b91c1c` (günstig
  zuerst; dunkleres Rot verschwände auf dem dunklen Grund), Textfarbe je Stufe ≥ 4,5:1.
  Die günstigste Station bleibt trotz heller Farbe hervorgehoben (Stern, größer, Rahmen).
- **"Lohnt sich der Umweg?"** (`lib/detour.ts`): Vergleich mit der nächstgelegenen Tankstelle
  mit veröffentlichtem Preis. Netto-Ersparnis = Preisvorteil × 50 l − Sprit für die
  Mehrstrecke (Hin- und Rückfahrt ab Suchort, Straße ≈ 1,3 × Luftlinie, 7 l/100 km).
  Nur auf Nachfrage sichtbar (Nutzerwunsch: nicht so präsent): "ⓘ Lohnt sich der Weg?" im
  Ergebnis-Kasten (Popover) und zugeklappt in der Detailansicht, keine Hinweise in den
  Listenzeilen. Annahmen immer mitgenannt ("Grobe Schätzung"); ab 0,50 € netto "lohnt
  sich", darunter "lohnt sich kaum". Die Statistik-Kachel heißt deshalb "Unterschied / 50 l"
  (Brutto-Spanne), nicht "Ersparnis".
- Stationen ohne Preis: Text "gehören nicht zu den günstigsten in ihrer Umgebung – die
  E-Control veröffentlicht ihre Preise deshalb nicht" (Liste und Detailansicht).
- Stationsnamen kommen vom Betreiber, nicht von der Marke des Standorts: z. B. "DISKONT",
  Seekirchner Straße 1, Obertrum = "DISKONT TANKEN am HOFER Parkplatz". Nicht pauschal
  umbenennen (nicht jede "DISKONT"-Station ist bei Hofer).
- Detailansicht im Panel (Seitenleiste/Bottom-Sheet) statt Modal – die Karte bleibt sichtbar
  (Google-Maps-Muster). Fokus geht beim Öffnen auf die Überschrift, beim Zurück auf die Zeile.
- Karte: Punkte (GPU-Layer) für alle Stationen mit Preis, Preis-Pins (HTML-Buttons, per
  Tastatur bedienbar) nur für die günstigsten 8 (mobil 5) + die ausgewählte. Beschriftung
  deutsch (`name:de`), Stil folgt dem Dark Mode.
- Preisfarben: warme Ordinalskala (5 Stufen, günstig = hell, teuer = dunkelrot), siehe
  "Farben zentral". Preis steht immer als Text im Pin, Farbe ist nie die einzige Info.
- Mobil: Karte + Bottom-Sheet (peek/halb/voll, Griff ist ein Button → per Tastatur
  bedienbar). Ab `md`: Seitenleiste. Eine einzige DOM-Instanz der Liste (CSS-Grid).
- Next.js 16 erlaubt nur einen `next dev` pro Projektordner – vor `pnpm test:e2e` einen
  laufenden Dev-Server beenden. E2E ersetzt den OpenFreeMap-Stil durch einen leeren Stil;
  Chromium läuft mit `--enable-unsafe-swiftshader` (Software-WebGL).
  Playwright prüft die zuletzt registrierte Route zuerst → in `tests/e2e/mock-api.ts` die
  Sammelregel vor der Stil-Regel registrieren (sonst lädt die Testkarte nie; bis 2026-12-03
  unbemerkt). Der Smoke-Test schlägt jetzt bei `[map]`-Fehlern fehl.
- **Safari/iPhone** (2026-12-03): E2E läuft zusätzlich als Projekt `iphone` (WebKit,
  "iPhone 15"), einmalig `pnpm exec playwright install webkit`. Mobil-Erkennung in Tests
  über `project.use.isMobile`, nicht über den Projektnamen.
- **App-Icon, Installierbarkeit, Link-Vorschau** (2026-12-03): Icon = Logo-Kachel aus dem
  Kopf (Orange `brand-600`, weiße Zapfsäule als Fläche – Linien werden bei 16 px zu dünn).
  `scripts/generate-brand-images.mjs` (`pnpm brand-images`, Playwright-Chromium, keine neue
  Dependency) erzeugt `icon.svg`, `favicon.ico`, `apple-icon.png`, `public/icons/*` (192/512,
  maskable mit Schutzzone) und `opengraph-image.png` (1200×630, ohne Preise – keine
  erfundenen Zahlen); die Ausgaben werden committet. `app/manifest.ts`: `display:
  standalone`, **kein Service Worker** (Preise müssen live sein; Chrome/Safari brauchen für
  "Zum Startbildschirm" nur Manifest + HTTPS). Die absolute Bild-URL setzt Next auf Vercel
  aus `VERCEL_PROJECT_PRODUCTION_URL`; lokal warnt der Build über fehlendes
  `metadataBase` (harmlos). `opengraph-image.alt.txt` ohne Zeilenumbruch am Ende (wird
  wörtlich übernommen).

### Deutschland: Tankerkönig (optional, Phase 2)
- `https://creativecommons.tankerkoenig.de/json/list.php` (Umkreis, max. 25 km),
  `prices.php` (bis 10 IDs pro Request).
- API-Key nur serverseitig über `TANKERKOENIG_API_KEY` in `.env.local`. **Niemals** im
  Client-Bundle, in Logs oder im Repo.
- Lizenz CC BY 4.0: sichtbare Quellenangabe mit Link in der UI.
- Daten nicht weiterverteilen (kein öffentlicher Export/Download der Rohdaten).
- Sparsam abfragen: Cache benutzen, kein Polling im Sekundentakt.

### Geocoding & Karte
- Adresssuche über Nominatim (OSM) **nur über den eigenen Proxy** `api/geocode`, mit
  eigenem `User-Agent`, max. 1 Request/Sekunde, Debounce ≥ 500 ms im Client.
- Karte: Attribution von OpenFreeMap/OpenMapTiles/OpenStreetMap immer sichtbar
  (MapLibre-Attribution nicht kompakt) und zusätzlich im Footer.

## Architektur-Regeln

- **Alle externen Requests laufen über Next.js Route Handlers** (CORS, Caching, Keys).
  Der Browser ruft nie direkt E-Control/Tankerkönig/Nominatim auf.
- **Server-Cache:** Preise 5 Minuten, Regionen/Stammdaten 24 h. Cache-Key aus
  gerundeten Koordinaten (3 Nachkommastellen) + Kraftstoff + Filter.
- Jede externe Antwort mit Zod validieren; bei Schema-Fehlern loggen und leere,
  typisierte Antwort mit Fehlerhinweis zurückgeben – nie crashen.
- Timeouts (8 s) und eine Wiederholung bei 5xx; danach freundliche Fehlermeldung.
- Provider-spezifischer Code bleibt in `lib/providers/*`. Neue Länder = neuer Provider.

## UX-Anforderungen

- Startzustand: Standort per Browser-Geolocation anfragen. Bei Ablehnung: Adressfeld
  bzw. Default Wien anzeigen – nie blockieren.
- Karte und Liste sind synchron: Klick auf Marker hebt Listeneintrag hervor und umgekehrt.
- Marker farbcodiert nach Preis (günstig → teuer), günstigste Tankstelle hervorgehoben.
- Jede Tankstelle: Preis, Distanz, offen/geschlossen, Öffnungszeiten,
  Button "Route" (Link zu Google Maps / Apple Maps / OSM).
- Filter: Kraftstoff, Umkreis, nur geöffnete, Marke; Sortierung nach Preis/Distanz.
- Filter im URL-Query halten (teilbare Links) und in `localStorage` merken
  (Zugriffe in try/catch).
- Zeitstempel "Preise Stand: hh:mm" anzeigen.
- Barrierefreiheit: Liste muss ohne Karte voll benutzbar sein, Tastaturbedienung,
  Kontrast AA, Preise nicht nur über Farbe kommunizieren.
- Preise immer mit 3 Nachkommastellen im Format `de-AT` (`1,589 €`).

## Code-Stil

- TypeScript strict, kein `any`. Kleine, reine Funktionen in `lib/`, gut testbar.
- Komponenten: Funktionskomponenten, Props typisiert, keine Logik im JSX.
- UI-Texte auf Deutsch, Code/Kommentare/Commits auf Englisch.
- Keine neuen Dependencies ohne kurze Begründung im PR/Commit.

## Tests

- Mapper (Rohdaten → `Station`) mit echten, gespeicherten JSON-Fixtures testen
  (`tests/fixtures/`) – auch fehlende Preise und geschlossene Stationen.
- Filter-, Sortier- und Distanzlogik als Unit-Tests.
- E2E: Seite lädt, Geolocation gemockt, Liste zeigt sortierte Tankstellen, Filter wirkt.
- In Tests nie echte externe APIs aufrufen – Requests mocken.

## Arbeitsweise für Agents

1. Bei größeren Änderungen erst einen kurzen Plan schreiben, dann umsetzen.
2. In kleinen, lauffähigen Schritten arbeiten; nach jedem Schritt Typecheck/Tests.
3. Wenn sich eine API anders verhält als hier beschrieben: Verhalten verifizieren,
   Code anpassen **und diese Datei aktualisieren**.
4. Keine Secrets committen. `.env.local` steht in `.gitignore`, `.env.example` pflegen.
5. Nichts als "fertig" melden, was nicht gebaut und getestet wurde.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
