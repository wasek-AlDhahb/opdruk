# Opdruk

Push-upteller als webapp. Geen bouwstap, geen server: zet deze map op elke statische hosting met https (camera werkt alleen via https).

- `teller.js` telt; drempels staan bovenin bij `INST`
- `app.js` schermen, camera, duels, opslag (localStorage)
- `lib/` MediaPipe tasks-vision 1.2.3 en Pose Landmarker lite
- `sw.js` maakt de app offline bruikbaar: verhoog `VERSIE` bij elke wijziging

Duels zitten volledig in de link (`#duel-seconden-aantal-naam`). Een score is dus op eerlijkheid gebaseerd.
Lokaal proberen: `python3 -m http.server` en open http://localhost:8000
