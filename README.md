# Silvesterparty-App

Musikwünsche mit Rangliste, Partyfotos und Beamer-Ansicht in einer App.

| Adresse | Für wen |
|---|---|
| `/` | Gäste am Handy: Lieder wünschen, abstimmen, Fotos schicken |
| `/wand` | Beamer. Doppelklick schaltet auf Vollbild |
| `/dj` | Musik steuern (Start, Pause, Vor, Zurück mit Spotify), Beamer steuern, Lieder in Deezer öffnen, Fotos ausblenden |
| `/admin` | Veranstaltungen anlegen, ändern, beenden und löschen |

## Anlegen in der Deploy-Automatik

Neues Projekt, Vorlage „Eigenes Programm (ZIP hochladen)“, Port im Container `8080`, Datenordner `/data`.

Umgebungsvariablen (die Compose-Vorlage reicht sie weiter):

| Name | Zweck |
|---|---|
| `ADMIN_KENNWORT` | Kennwort für `/admin` und `/dj`. Ohne Kennwort bleiben beide gesperrt |
| `ADRESSE` | Adresse im QR-Code. Produktiv: `https://silvester.knauff.info`. Leer: die Adresse, unter der die Seite gerade geöffnet ist |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | freiwillig, zum Abspielen mit Spotify. Rückweg im Spotify-Dashboard: `<ADRESSE>/api/spotify/zurueck` |

## Veranstaltungen

Jede Veranstaltung hat eigene Wünsche, Playlist, Fotos und Einstellungen und eine eigene Adresse, zum Beispiel `/geburtstag`, `/geburtstag/wand` und `/geburtstag/dj`. Eine davon liegt auf der Startadresse `/`.
Die erste (`silvester`) speichert direkt im Datenordner, alle weiteren unter `veranstaltungen/<adresse>`.
Das Spotify-Konto gilt für alle. Automatisch weiter spielt nur die Veranstaltung, die zuletzt ein Lied gestartet hat.

## Musikdienste

- **Suche:** Deezer ohne Zugang. Antwortet Deezer nicht, sucht die App bei Apple. Selbst eintragen geht immer.
- **Deezer:** spielt im eingebetteten Player auf der DJ-Seite. Ganze Lieder kommen nur, wenn im selben Browser ein Deezer-Konto mit Abo angemeldet ist, sonst 30 Sekunden. Der Player nimmt keine Befehle an: Pause und Start sind im Player selbst, Vor und Zurück laden ein anderes Lied hinein.
- **Spotify:** unter „Abspielen mit“ umschalten. Die App startet das Lied direkt auf einem Gerät, auf dem Spotify mit dem verbundenen Konto offen ist (Premium nötig), und speichert auf Wunsch die Rangliste als private Playlist. Nach jedem Lied geht es automatisch weiter, erst mit der Playlist, dann mit den Wünschen nach Stimmen (abschaltbar).

## Playlists

Auf der DJ-Seite per Link (Deezer, Spotify), aus dem eigenen Konto oder als Textliste laden. Die Lieder kommen ans Ende der Playlist und erscheinen den Gästen als Vorschläge.
Musikwünsche stehen rechts daneben und lassen sich an jede Stelle der Playlist ziehen.
Deezer: nur öffentliche Playlists, die eigenen über den Profil-Link. Spotify: Konto verbinden; von Spotify selbst erstellte Playlists sind gesperrt.

## Regeln

Eine Stimme je Lied und Handy (Kennung im Cookie), kein Gesamtlimit. Fotos erscheinen sofort, außer die Freigabe ist eingeschaltet.
Liegt eine Veranstaltung auf dem 31.12., übernimmt der Countdown ab 23:45 Uhr die Wand.

Prüfen: `npm ci && npm test`
