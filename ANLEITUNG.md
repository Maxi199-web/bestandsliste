# Bestandsliste Next – Einrichtung auf GitHub Pages mit Firebase

So geht die Bestandsliste von Claude auf eure eigene Adresse
**https://maxi199-web.github.io/bestandsliste/** um. Dauer: etwa 45 Minuten, einmalig.

- **GitHub Pages** liefert die App aus (kostenlos, mit HTTPS, als App installierbar).
- **Firebase** speichert die Daten, kümmert sich um den Login und schützt den Zugriff. Der kostenlose Tarif „Spark“ reicht, eine Kreditkarte ist nicht nötig.
- **Mitarbeiter** melden sich mit ihrer @nextcom.de-Adresse und einem Passwort an. Die Adresse wird einmal per E-Mail bestätigt.
- **Externe** öffnen einen eigenen Link und sehen ohne Anmeldung nur Bild, Name, Gesamt, Verfügbar und Im Einsatz.

Bis ihr umstellt, läuft die Claude-Version unverändert weiter.

---

## Schritt 1: Firebase-Projekt anlegen

1. https://console.firebase.google.com öffnen und mit einem Google-Konto anmelden (am besten ein Firmenkonto, das mehrere Personen verwalten können).
2. **Projekt erstellen** → Name z. B. `bestandsliste-next` → Google Analytics ist nicht nötig → **Projekt erstellen**.
3. Der Tarif bleibt auf **Spark (kostenlos)**.

## Schritt 2: Datenbank einrichten

1. Links **Build → Firestore Database** → **Datenbank erstellen**.
2. Standort: **europe-west3 (Frankfurt)**. Der Standort lässt sich später nicht ändern.
3. Modus: **Produktionsmodus** → **Erstellen**.
4. Reiter **Regeln** öffnen, den gesamten Inhalt löschen, den Inhalt der Datei **`firestore.rules`** aus diesem Paket einfügen → **Veröffentlichen**.

## Schritt 3: Web-App registrieren und Zugangsdaten eintragen

1. Zahnrad oben links → **Projekteinstellungen** → unten bei „Meine Apps“ auf das **</>**-Symbol (Web).
2. Spitzname z. B. `bestandsliste` → **Firebase Hosting NICHT anhaken** → **App registrieren**.
3. Es erscheint ein Block `const firebaseConfig = { … }`. Daraus braucht ihr vier Werte: `apiKey`, `authDomain`, `projectId`, `appId`.
4. Die Datei **`firebase-config.js`** aus diesem Paket öffnen und die vier `HIER_EINTRAGEN` durch diese Werte ersetzen.

Diese Werte sind nicht geheim und dürfen öffentlich im Code stehen. Geschützt werden die Daten durch die Regeln aus Schritt 2.

## Schritt 4: Login einschalten

1. Links **Build → Authentication** → **Jetzt starten**.
2. Reiter **Sign-in method** → **E-Mail-Adresse/Passwort** → **Aktivieren** (nur den ersten Schalter, „E-Mail-Link“ bleibt aus) → **Speichern**.
3. Reiter **Einstellungen → Autorisierte Domains** → **Domain hinzufügen** → `maxi199-web.github.io` → **Hinzufügen**.
4. Empfohlen: Reiter **Vorlagen** → bei „E-Mail-Adressbestätigung“ und „Passwort zurücksetzen“ die Sprache auf **Deutsch** stellen.

## Schritt 5: GitHub-Repository anlegen und Dateien hochladen

1. Auf https://github.com mit dem Konto **Maxi199-web** anmelden → oben rechts **+ → New repository**.
2. Name: **`bestandsliste`** → **Public** (für GitHub Pages im kostenlosen Konto nötig; öffentlich ist nur der Programmcode, nicht eure Daten) → **Create repository**.
3. Auf der leeren Repository-Seite: **uploading an existing file** → alle Dateien und den Ordner `icons` aus diesem Paket hineinziehen (inklusive der geänderten `firebase-config.js`) → **Commit changes**.
   - **Nicht hochladen:** die Exportdatei `bestandsliste-export-….json`. Sie enthält eure internen Daten.
4. **Settings → Pages** → bei „Build and deployment“: Source **Deploy from a branch**, Branch **main**, Ordner **/ (root)** → **Save**.
5. Nach 1–2 Minuten ist die App erreichbar unter **https://maxi199-web.github.io/bestandsliste/**.

## Schritt 6: Erstes Konto anlegen und Daten übernehmen

1. Die App öffnen → **Registrieren** → eure @nextcom.de-Adresse und ein Passwort (mindestens 8 Zeichen) → **Konto anlegen**.
2. Den Link in der Bestätigungs-E-Mail anklicken (ggf. im Spam-Ordner nachsehen) → zurück in der App **Ich habe bestätigt**.
3. Jetzt **https://maxi199-web.github.io/bestandsliste/import.html** öffnen → Exportdatei wählen → **Import starten**.
4. Danach in der App prüfen, ob Artikel, Messestände, Kalender und Logo stimmen.

**Tipp:** Lasst euch kurz vor der endgültigen Umstellung von Claude eine frische Exportdatei geben und importiert sie erneut. Dann sind auch die letzten Änderungen aus der Claude-Version dabei.

## Schritt 7: Kollegen und Externe einladen

- **Kollegen:** Link https://maxi199-web.github.io/bestandsliste/ schicken. Jeder registriert sich selbst mit seiner @nextcom.de-Adresse. Andere Adressen werden abgewiesen.
- **Externe:** In der App unter **Einstellungen → Link für Externe** den Link kopieren und weitergeben. Er lautet https://maxi199-web.github.io/bestandsliste/?extern
- **Als App installieren:**
  - Am PC in Chrome oder Edge das Installieren-Symbol rechts in der Adresszeile anklicken.
  - Auf dem iPhone in Safari **Teilen → Zum Home-Bildschirm**.
  - Auf Android im Chrome-Menü **App installieren**.

---

## Gut zu wissen

- **Wer darf was?** Alle bestätigten @nextcom.de-Konten dürfen alles bearbeiten. Der Externen-Link erlaubt nur Lesen der Mengen. Eine weitere E-Mail-Endung ergänzt ihr in `firebase-config.js` **und** in `firestore.rules` (Zeile mit `nextcom[.]de`).
- **Mitarbeiter sperren:** Firebase-Konsole → Authentication → Nutzer → beim Konto **Deaktivieren**.
- **Bilder** werden verkleinert direkt in der Datenbank gespeichert, damit alles im kostenlosen Tarif bleibt.
- **Grenzen des kostenlosen Tarifs:** großzügig für eure Größe (u. a. 50.000 Lesezugriffe und 20.000 Schreibzugriffe pro Tag, 1 GB Speicher). Aktuelle Werte: https://firebase.google.com/pricing
- **Änderungen an der App:** Neue Dateiversionen einfach im Repository hochladen bzw. ersetzen. Nach 1–2 Minuten sind sie live. Geöffnete Apps übernehmen die neue Version beim nächsten Neuladen.
- **Datensicherung:** In der App unter **Import & Export → Bestand als CSV speichern**. Eine vollständige Sicherung bietet Firestore über den kostenpflichtigen Export, für eure Größe reicht meist die CSV.

## Dateien in diesem Paket

| Datei | Zweck |
|---|---|
| `index.html` | die App |
| `app-firebase.js` | Verbindung zu Firebase: Datenbank, Login, Bilder, Externen-Link |
| `firebase-config.js` | eure Firebase-Zugangsdaten (Schritt 3) und die erlaubte E-Mail-Endung |
| `manifest.webmanifest`, `sw.js`, `icons/` | machen die App installierbar |
| `import.html` | einmaliger Datenimport aus der Claude-Version |
| `firestore.rules` | Zugriffsregeln, die in Firebase eingefügt werden (Schritt 2) |
| `.nojekyll` | sorgt dafür, dass GitHub Pages alle Dateien unverändert ausliefert |
