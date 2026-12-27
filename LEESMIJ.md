# Opdruk

Teller voor push-ups, squats en pull-ups als webapp, met dashboard. Geen bouwstap, geen server: zet deze map op elke statische hosting met https (camera werkt alleen via https).

- `teller.js` telt; drempels staan bovenin bij `OEF`
- `app.js` schermen, camera, duels, dashboard, water, export naar CSV, opslag (localStorage)
- `lib/` MediaPipe tasks-vision 1.2.3 en Pose Landmarker lite
- `sw.js` maakt de app offline bruikbaar: verhoog `VERSIE` bij elke wijziging

Duels zitten volledig in de link (`#duel-seconden-aantal-naam`). Een score is dus op eerlijkheid gebaseerd.
Lokaal proberen: `python3 -m http.server` en open http://localhost:8000
