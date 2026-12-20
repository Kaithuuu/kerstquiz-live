# KerstQuiz Live

Interactieve multiplayer quiz-app inclusief opgeslagen quizzes, geüploade media (foto's, video's en audio) en draagbare tools (`Node.js` + `cloudflared`).

## Snel starten op een lege Windows-laptop (via ZIP)

Je hoeft **niets** vooraf te installeren (ook geen Node.js of cloudflared):

1. Open deze private GitHub-repository en klik op **Code → Download ZIP**.
2. Pak het ZIP-bestand uit (rechtermuisknop → *Alles uitpakken...*).
3. Dubbelklik op **`Start-KerstQuiz.bat`**.
   - Krijg je een Windows SmartScreen-melding? Klik op *Meer informatie* → *Toch uitvoeren*.
   - Bij de **eerste keer starten** worden automatisch de `node_modules` geïnstalleerd en de server & client gebouwd (dit duurt ~1 minuut en vereist internet).
4. Je browser opent automatisch het host-dashboard op `http://localhost:3000/host`.

## Wat zit erin?
- **`server/data/quizzes/`** — Alle opgeslagen quizzes (inclusief de actieve quiz).
- **`server/data/uploads/`** — Alle geüploade foto's, video's en audio.
- **`.tools/nodejs/` & `.tools/cloudflared/`** — Portable Node.js (v22.23.5) en cloudflared (2026.11.2), zodat een lege Windows-laptop direct werkt.

## Let op: AI API-key (beveiliging)
Om veiligheidsredenen is `server/data/ai-settings.json` **niet** meegenomen naar GitHub.
Wil je op je laptop AI-functies (zoals automatisch nakijken of vragen genereren) gebruiken? Vul je Gemini API-key dan opnieuw in via de instellingen in het host-dashboard (of zet de environment variable `GEMINI_API_KEY`).
