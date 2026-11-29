# Engine Sound

Web-App ohne Backend für den Tesla-Browser. Sie erzeugt per Web Audio einen V8-Motorsound abhängig von der GPS-Geschwindigkeit (alternativ Simulation): Fehlzündungen, Knistern, 5-Gang-Automatik oder manuell, Lenkrad-Scrollrad über die Media Session. Fahrzeuge sind in `CARS` konfiguriert (Farben, Drehzahlmesser, Getriebe, Klang).

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Cockpit-Bühne: Teilstücke der Grafik als `<img>`/Buttons, Positionen per `--x/--y/--w/--h` in Bildpixeln (1670×942); SVG `.live` für Zeiger und Live-Werte; Klang-Dialog. Lädt `synth.js` → `cars.js` → `app.js` |
| `style.css` | Bühne im Seitenverhältnis der Grafik, eingepasst; Druck-/Leuchtzustände der Knöpfe |
| `synth.js` | `class EngineSynth`: Klangsynthese (Zündfolge, Resonanzen, Knistern, Fehlzündungen) |
| `cars.js` | `const CARS`: Fahrzeuge (`skin`, `gauge`, `boost`, `engine`, `drive`, `shift`, `sound`) |
| `app.js` | Zustand, Zeiger/Anzeigen, Ladedruck-Modell, Auspuff-Voreinstellungen, Audio-Setup, GPS, Media Session/Scrollrad, Fahrphysik, Bedienung |
| `img/<fahrzeug>/` | Teilstücke der Cockpit-Grafik (`bg`, `name`, `card`, `tach`, `boost`, `start`, `switch`, `getriebe`, `auspuff`, `gas`, `brake`) |
| `art/` | Original-Grafik (wird nicht ausgeliefert) |
| `tools/slice-cockpit.py` | Erzeugt `img/<fahrzeug>/` aus der Original-Grafik (Pillow, numpy); entfernt die aufgedruckten Werte |

## Wichtige Regeln

- Kein Build-Schritt, keine Abhängigkeiten, keine Module (`import`/`export`): klassische Skripte, die auch per `file://` laufen.
- `EngineSynth` wird per `EngineSynth.toString()` als Blob in das AudioWorklet geladen (Fallback: ScriptProcessor im Hauptthread). Die Klasse muss deshalb in sich geschlossen bleiben: keine Verweise auf `CARS`, DOM oder andere globale Namen. Kommunikation nur über `msg()` (`config`, Parameter).
- `app.js` ist in einen Block `{ … }` gekapselt; `EngineSynth` und `CARS` sind die einzigen geteilten Globals.
- Zifferblätter sind in die Grafik gedruckt: `gauge`/`boost` in `CARS` (Mittelpunkt, Start-/Schwenkwinkel, Länge in Bildpixeln) und `engine.revLimit` müssen zur Skala passen. Neue Grafik → Koordinaten in `index.html`, `cars.js` und `tools/slice-cockpit.py` gemeinsam anpassen.
- Neues Fahrzeug: Eintrag in `CARS` mit eigenem `skin`-Ordner. Fahrzeugspezifisches gehört nur dorthin.
- Bedienung: roter Kippschalter = GPS/Simulation; GAS ist im GPS-Modus der Gasstoß, BREMSE dann ausgeblendet; Getriebe-Mitte = Auto/Manuell, Pfeile schalten im manuellen Modus.
- Zielplattform Tesla-Browser (Chromium): große Touch-Flächen, Querformat, Lautstärke muss so bleiben, dass Einsatzfahrzeuge hörbar sind.
- UI-Texte und Kommentare auf Deutsch.

## Testen

```bash
python3 -m http.server 8000
```

Dann `http://localhost:8000/` öffnen, Simulation wählen, Start, Gas halten (Tastatur: ↑ Gas, ↓ Bremse, R Gasstoß, Q/E Schalten).

## Deployment

GitHub Pages über `.github/workflows/pages.yml`: jeder Push auf `main` veröffentlicht die fünf Dateien und `img/`. Neue Dateien, die ausgeliefert werden sollen, im Workflow beim `cp` ergänzen.

Cache-Breaker: In `index.html` tragen CSS und Skripte `?v=__V__`; der Workflow ersetzt den Platzhalter durch die Commit-Kennung und schreibt `version.json`. `app.js` hängt dieselbe Version an die Grafik-URLs (`vq()`) und lädt die Seite neu, wenn `version.json` eine neuere Version meldet (beim Öffnen und beim Zurückkehren zur Seite, nie bei laufendem Motor). Neue Dateien immer mit `?v=__V__` bzw. `vq()` einbinden.
