# Handoff: performance check on the real TV laptop (quiz is TONIGHT, 2026-12-31)

## Your task
Check that the TV page runs smoothly on the laptop used tonight: HP ProBook 450 G10, Chrome only,
connected to a 4K TV over HDMI. The server runs on this PC. About 25 phones join.
Goal: a stable 60 fps over a long session, without making it look worse.
Report to the user in Dutch or English, whatever they write in. Keep it short and concrete.

## What happened before
- Complaint: the frame rate dropped a lot during long sessions on this laptop (on battery, Christmas theme).
- Fixed in 5fe93ce (see that commit): Christmas background on WebGL, cheaper borders and overlays,
  background sharpness lowers itself when the TV stays slow, `/tv?fps` readout.
- Measured only on this PC with an emulated weak GPU: old 18-27 fps, new mostly 47-55 (podium 38).
  60 was NOT reached there. A 60-minute run with 25 simulated players showed no memory leak.
  Nobody has measured the real laptop yet.
- **Tonight's theme is `pub_tavern` (server/data/ui-theme.json), and it has NOT been optimized or
  measured.** All the speed work targeted Christmas. Check this first.
- The pub background animates at 30 fps on purpose (PixelFxStage.tsx). The readout counts page
  frames, so it can show 60 while the background moves at 30. That is intended.

## Setup (the laptop needs nothing installed)
1. This PC: start the quiz with `Start-KerstQuiz.bat` (it rebuilds by itself if the code is newer).
2. Laptop: same router as this PC (cable or Wi-Fi), charger plugged in, Chrome > Settings >
   Performance > Energy Saver OFF, TV connected by HDMI, Chrome full screen (F11).
3. Laptop: open `http://192.168.2.35:3000/tv?fps` (check the IP in the server window; it can change).
4. The top left shows: fps, slowest frame in ms, picture size, background %, graphics chip.

You cannot see the laptop's screen. Ask the user for a photo of that box: in the lobby, on a
question, on the leaderboard, and again after 30+ minutes.

## How to read it
- Graphics chip says SwiftShader / "Basic Render" / `geen WebGL`: Chrome is not using the GPU.
  Check Chrome > Settings > System > graphics acceleration, then restart Chrome.
- Stuck around 30 fps in every screen: Energy Saver or battery.
- Fine at first, slow later: note temperature/fan and Chrome Task Manager memory and GPU use.
- Background below 100%: the safety net kicked in, so the laptop was too slow for 10+ seconds.
- Iris Xe needs two RAM sticks; with one it behaves like the slower UHD graphics.
- Quick way out if it struggles: set the TV to 1080p in Windows display settings.
  Second: pick the Christmas theme in the host screen (that one was optimized).

## Testing with simulated players
Never against the live server on port 3000: bots become real players and host commands move the quiz.
Use a copy on port 3001:
    robocopy D:\Anntigravity $env:TEMP\quizcopy /E /XD .git .claude .agents .tools
    cd $env:TEMP\quizcopy ; $env:PORT=3001 ; node server\dist\server\src\index.js
The laptop can open `http://192.168.2.35:3001/tv?fps` to watch it. The server keeps its data next to
its own files, so the copy does not touch the real quiz.
Socket events are in server/src/index.ts (`player:join`, `host:join`, `host:start_game`,
`host:next_step`, `host:jump_to_question`, `host:trigger_finale`); host:join needs no PIN from this PC.
Older test scripts (may be gone after a reboot):
`C:\Users\Kai20\AppData\Local\Temp\claude\s\903010293954\scratchpad\harness\bench.mjs`
(`node bench.mjs <quizcopy> <port> gpu`, env THEME=pub_tavern, W=1920, H=1080, DPR=2, CPU=4;
starts its own server and browser on this PC).

## Do not
- Do NOT run `npm test` in D:\Anntigravity: it switches the active quiz and theme.
- Do not change anything in server/data. There are uncommitted quiz and theme edits there.
- The quiz is tonight: do not change code, commit or update packages without asking the user first.
  If you do change code, run tests on the copy and check the TV and a phone before handing back.
