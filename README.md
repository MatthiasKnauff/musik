# Knauff Party Hub

Die Party-App: Technisch heißt sie weiter `silvester` (Repository, Image, Datenspeicher).

Musikwünsche mit Rangliste, Partyfotos und Beamer-Ansicht in einer App.

| Adresse | Für wen |
|---|---|
| `/` | Gäste am Handy: Lieder wünschen, abstimmen, Fotos schicken |
| `/kamera` | Partykamera fürs Handy, dieselbe wie „Schnell fotografieren“ unter Fotos auf der Handyseite: Jedes Foto geht beim Auslösen sofort hoch, ohne Nachfrage. Braucht `https`, sonst öffnet sie die Kamera-App des Handys und jedes Foto muss dort einmal bestätigt werden |
| `/wand` | Beamer. Doppelklick schaltet auf Vollbild |
| `/dj` | Musik steuern (Start, Pause, Vor, Zurück mit Spotify, auch mit Leertaste und Pfeiltasten), Beamer steuern, Lieder in Deezer öffnen, Fotos ausblenden |
| `/admin` | Veranstaltungen anlegen, ändern, beenden und löschen |

## Anlegen in der Deploy-Automatik

Neues Projekt, Vorlage „Eigenes Programm (ZIP hochladen)“, Port im Container `8080`, Datenordner `/data`.

Umgebungsvariablen (die Compose-Vorlage reicht sie weiter):

| Name | Zweck |
|---|---|
| `ADMIN_KENNWORT` | Kennwort für die erste Anmeldung auf `/admin`. Dort legt der Admin E-Mail-Adresse und Passwort an und meldet sich künftig damit an, auch auf jeder DJ-Seite. Das Kennwort bleibt als Notschlüssel gültig, das Feld für die E-Mail-Adresse dabei leer lassen. Ohne Kennwort bleibt `/admin` bis dahin gesperrt. Weitere Admins kommen auf `/admin` unter „Admins“ dazu. Jede Veranstaltung hat unter „Nutzer“ beliebig viele eigene Zugänge für ihre DJ-Seite |
| `MAIL_SERVER`, `MAIL_PORT`, `MAIL_BENUTZER`, `MAIL_KENNWORT`, `MAIL_ABSENDER` | freiwillig, für die Zugangsdaten nach dem Einrichten und „Passwort vergessen“: Mailserver (SMTP). Port leer: 587 mit STARTTLS, 465 geht auch. Absender leer: der Benutzer |
| `ADRESSE` | Adresse im QR-Code. Produktiv: `https://musik.knauff.info`. Dort liegt nur die Admin-Seite. Leer: die Adresse, unter der die Seite gerade geöffnet ist, für Subdomains die der Admin-Seite |
| `PROXY_URL`, `PROXY_EMAIL`, `PROXY_KENNWORT` | freiwillig, für eigene Subdomains: Nginx Proxy Manager. `PROXY_URL` ist die Adresse seiner Verwaltung, lokal reicht, etwa `http://192.168.1.20:81`. Am besten ein eigenes Konto mit Sicht auf alle Einträge und Rechten nur für Proxy-Hosts und Zertifikate, dazu Lesen von Weiterleitungen und 404-Hosts |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | freiwillig, zum Abspielen mit Spotify. Jede Veranstaltung verbindet auf ihrer DJ-Seite ihr eigenes Konto (Premium nötig). Außer dem Besitzer der App gehen höchstens fünf Konten, jedes muss vorher im Spotify-Dashboard unter „User Management“ stehen. Rückweg, für alle Veranstaltungen derselbe, im Spotify-Dashboard: `<ADRESSE>/api/spotify/zurueck` |

## Veranstaltungen

Jede Veranstaltung hat eigene Wünsche, Playlist, Fotos und Einstellungen und eine eigene Adresse. Alle sind gleich, jede lässt sich anlegen, beenden und danach unter „Beendet“ endgültig löschen. Am Anfang ist die Liste leer.
Auf der Hauptadresse (`ADRESSE`) liegt nur die Admin-Seite, `/`, `/dj`, `/wand` und `/kamera` führen dort zu ihr.
Eine Veranstaltung bekommt eine Subdomain daneben, zum Beispiel `geburtstag.knauff.info` mit `/wand` und `/dj`. Die App prüft, ob der Name im Proxy Manager und im DNS frei ist, und legt den Proxy-Host selbst an. Ziel und Zertifikat übernimmt sie vom Eintrag der Hauptadresse; gilt das Zertifikat nicht für `*.knauff.info`, fordert sie ein eigenes bei Let's Encrypt an.
Nötig sind ein DNS-Eintrag `*.knauff.info` und die drei `PROXY_…`-Werte. Ohne sie (etwa auf dem Testserver) liegen neue Veranstaltungen unter `/geburtstag`, `/geburtstag/wand` und `/geburtstag/dj`.
Jede speichert unter `veranstaltungen/<adresse>`. Die `silvester.db` direkt im Datenordner gehört der Verwaltung.
Die frühere feste Silvesterparty entfernt die App beim ersten Start dieser Fassung einmalig und endgültig, samt Wünschen und Fotos.
Das Spotify-Konto gilt für alle. Automatisch weiter spielt nur die Veranstaltung, die zuletzt ein Lied gestartet hat.

## Musikdienste

- **Suche:** Deezer ohne Zugang. Antwortet Deezer nicht, sucht die App bei Apple. Selbst eintragen geht immer.
- **Deezer:** spielt in einem eigenen Browserfenster. Vor und Zurück auf der DJ-Seite wechseln dort das Lied, Pause geht nur im Deezer-Fenster. Der einbettbare Deezer-Player taugt nicht, er spielt auch mit Abo nur 30 Sekunden.
- **Spotify:** unter „Abspielen mit“ umschalten. Die App startet das Lied direkt auf einem Gerät, auf dem Spotify mit dem verbundenen Konto offen ist (Premium nötig), und speichert auf Wunsch die Rangliste als private Playlist. Nach jedem Lied geht es automatisch weiter, erst mit der Playlist, dann mit den Wünschen nach Stimmen (abschaltbar). Wechselst du das Lied von Hand, blendet die App über die Lautstärke des Geräts aus und wieder ein (abschaltbar; manche Geräte, etwa Handys, lassen das nicht zu).

## Playlists

Das Kopfhörer-Zeichen spielt eine Hörprobe (30 Sekunden, von Deezer) in dem Browser, in dem die DJ-Seite offen ist, auf Wunsch auf einem eigenen Ausgang. Den Ausgang wählen geht nur über https und nicht auf Android.
Mit Spotify liegt zwischen den Tasten eine Wellenform, ein Klick springt an diese Stelle im Lied. Ihr Muster ist erfunden, weil Spotify die echte Wellenform nicht herausgibt; Länge und Stelle stimmen. Die Größe der DJ-Seite steht in den Einstellungen (Knopf ganz rechts) und gilt nur in diesem Browser. Die Größe von Beamer und Handyseite steht in den Reitern „Beamer“ und „Handy“ und gilt für alle.
In der Mitte der DJ-Seite lässt sich ganz Spotify durchsuchen (ohne Verbindung Deezer), Treffer kommen per Ziehen oder „+“ in die Playlist.
Auf der DJ-Seite per Link (Deezer, Spotify), aus dem eigenen Konto oder als Textliste laden. Die Lieder kommen ans Ende der Playlist und erscheinen den Gästen als Vorschläge.
Gespielte Lieder rutschen in der Playlist nach unten und werden grau. Der Knopf neben „Vor“ schaltet um: alle wiederholen, alle gemischt wiederholen oder aus. Beim Wiederholen kommen offene Wünsche zuerst.
Musikwünsche stehen rechts daneben und lassen sich an jede Stelle der Playlist ziehen.
Deezer: nur öffentliche Playlists, die eigenen über den Profil-Link. Spotify: Konto verbinden; von Spotify selbst erstellte Playlists sind gesperrt.

## Themes, Hell und Dunkel
Jede Veranstaltung hat ein Thema für Handyseite und Beamer, zum Beispiel Hochzeit, Karneval oder Halloween. Man wählt es auf der Admin-Seite (beim Anlegen oder unter „Bearbeiten“) oder auf der DJ-Seite in den Reitern „Beamer“ (unter den Partyfotos) und „Handy“. Farben und Zeichnungen stehen alle in `oberflaeche/themen.js`; ein neues Thema ist ein weiterer Eintrag in der Liste, der Test prüft die Lesbarkeit.
Hell, Dunkel oder „Wie das Handy des Gasts“ gilt für die Handyseite aller Gäste (Reiter „Handy“). Die DJ-Seite hat dafür eine eigene Einstellung (Knopf ganz rechts), sie gilt nur in diesem Browser.

## Regeln

Eine Stimme je Lied und Handy (Kennung im Cookie), kein Gesamtlimit. Fotos erscheinen sofort, außer die Freigabe ist eingeschaltet.
Partyfotos zeigt der Beamer in sechs Ansichten, die sich abwechseln. Im Reiter „Beamer“ der DJ-Seite lässt sich jede einzeln abschalten, ebenso Wunschliste und Top 3.
Liegt eine Veranstaltung auf dem 31.12., übernimmt der Countdown ab 23:45 Uhr die Wand, vorher erscheint er im Wechsel alle zwei Minuten. Beides stellt der DJ im Reiter „Beamer“ ein, ebenso ein Lied, das beim Ablauf spielt.

Prüfen: `npm ci && npm test`
