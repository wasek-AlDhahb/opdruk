# Opdruk

Teller voor push-ups, squats en pull-ups als webapp, met dashboard. Geen bouwstap, geen server: zet deze map op elke statische hosting met https (camera werkt alleen via https).

- `denker.js` rekent de lichaamspunten uit op een aparte draad (niet op iPhone)
- `teller.js` telt; drempels staan bovenin bij `OEF`
- `app.js` schermen, camera, duels, dashboard, water, export naar CSV, opslag (localStorage)
- `live.js` live duel met beeld en spraak: WebRTC via PeerJS, met de openbare PeerJS-server om de verbinding te leggen
- `account.js` account met e-mail en wachtwoord (Supabase) en gelijk zetten tussen toestellen; tabel en beveiliging staan in `supabase.sql`
- `lib/` MediaPipe tasks-vision 1.2.3, Pose Landmarker lite en PeerJS 1.5.5 (MIT)
- `sw.js` maakt de app offline bruikbaar: verhoog `VERSIE` bij elke wijziging

Duels zitten volledig in de link (`#duel-seconden-aantal-naam`). Een score is dus op eerlijkheid gebaseerd.
Lokaal proberen: `python3 -m http.server` en open http://localhost:8000

## Inschatting in het profiel
- Push-ups: categorie Good van CSEP-PATH (vrouwen vanaf de knieen).
- Pull-ups: tabel van gymless.org/pull-up-test, 60+ van BoxRox; vrouwen 60+ is een eigen schatting.
- Squats: alleen de uitersten (20-29 en 60+) van topendsports.com zijn gebruikt, ertussen en voor vrouwen is geschat.
- 13 tot 17 jaar, gewicht en trainingsdagen: eigen vuistregels, geen gemeten normen.
