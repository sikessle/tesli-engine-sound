# Engine Sound

Web-App ohne Backend für den Tesla-Browser. Sie erzeugt per Web Audio einen V8-Motorsound abhängig von der GPS-Geschwindigkeit (alternativ Simulation): Fehlzündungen, Knistern, 5-Gang-Automatik oder manuell, Lenkrad-Scrollrad über die Media Session. Fahrzeuge sind in `CARS` konfiguriert (Farben, Drehzahlmesser, Getriebe, Klang).

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Cockpit-Markup (Kopfzeile, Pedalschienen, Fahrzeug-/Klangtafel, Drehzahlmesser, Bedienleiste, Klang-Dialog); lädt `style.css` und die Skripte in der Reihenfolge `synth.js` → `cars.js` → `app.js` |
| `style.css` | Layout und Theme; Farben kommen als CSS-Variablen (`--bg`, `--accent`, `--face`, …) aus `car.theme`; Umbruch unter 1000 px und 600 px |
| `synth.js` | `class EngineSynth`: Klangsynthese (Zündfolge, Resonanzen, Knistern, Fehlzündungen) |
| `cars.js` | `const CARS`: Fahrzeugkonfigurationen (`theme`, `gauge`, `engine`, `drive`, `shift`, `sound`, `art`) |
| `app.js` | Zustand, Drehzahlmesser-SVG, Schaltlicht, Oszilloskop (AnalyserNode), Auspuff-Voreinstellungen, Audio-Setup, GPS, Media Session/Scrollrad, Fahrphysik, Bedienung |

## Wichtige Regeln

- Kein Build-Schritt, keine Abhängigkeiten, keine Module (`import`/`export`): klassische Skripte, die auch per `file://` laufen.
- `EngineSynth` wird per `EngineSynth.toString()` als Blob in das AudioWorklet geladen (Fallback: ScriptProcessor im Hauptthread). Die Klasse muss deshalb in sich geschlossen bleiben: keine Verweise auf `CARS`, DOM oder andere globale Namen. Kommunikation nur über `msg()` (`config`, Parameter).
- `app.js` ist in einen Block `{ … }` gekapselt; `EngineSynth` und `CARS` sind die einzigen geteilten Globals.
- Neues Fahrzeug: Eintrag in `CARS` anhängen, gleiche Struktur wie `monster-v8`. Fahrzeugspezifisches gehört nur dorthin. `theme.face`/`theme.faceInk` färben das Zifferblatt, `gauge.badge` ist ein Array mit 1–2 Zeilen.
- Keine fremden Marken, Logos oder Fahrzeug-Lackierungen in `art` oder `badge`.
- Zielplattform Tesla-Browser (Chromium): große Touch-Flächen, Querformat, Lautstärke muss so bleiben, dass Einsatzfahrzeuge hörbar sind.
- UI-Texte und Kommentare auf Deutsch.

## Testen

```bash
python3 -m http.server 8000
```

Dann `http://localhost:8000/` öffnen, Simulation wählen, Start, Gas halten (Tastatur: ↑ Gas, ↓ Bremse, R Gasstoß, Q/E Schalten).

## Deployment

GitHub Pages über `.github/workflows/pages.yml`: jeder Push auf `main` veröffentlicht die fünf Dateien. Neue Dateien, die ausgeliefert werden sollen, im Workflow beim `cp` ergänzen.
