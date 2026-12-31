# Design audit: /play, /tv and /host (31 December 2026)

Tested with "De Grote Nieuwjaarsquiz 2026" in the Tavern theme, 16 to 17 simulated guests, all 11 question types and every phase. No app code was changed.

**Method:** one reviewer, not the two independent reviewers Impeccable recommends. Evidence comes from screenshots, measurements of all 60 timed questions, axe-core accessibility checks, Impeccable's detector and code reading. No PRODUCT.md exists, so the audience (18 friends and family, 16 to 50+, some first-time players) comes from the commit history.

## Status

P1 items 1 to 6 are fixed. Checked again on all 60 timed questions with 17 players: nothing is cut off on the TV, and every question shows an answer control on both phone sizes. The findings below describe the situation before the fixes.

Item 7 is partly fixed: the Dumpert player now fits on the screen. The pop-up comes from the home network, whose DNS server blocks ad domains, so it has to be solved there.

## Verdict

The look is strong and clearly made for a pub quiz: warm, consistent, large type, plain Dutch. The main problem is **fit**. The picture and power-up take the space that the answers need, on both the TV and the phone.

| Screen | UX score | Weakest point |
|---|---|---|
| Phone `/play` | 24/36 | Answers sit below the visible part of the screen |
| TV `/tv` | 11/20 | Answers and rankings cut off, and nobody can scroll a TV |
| Host `/host` | 26/40 | One key or click can wipe answers or start the finale |

Scores are a judgement on Nielsen's heuristics; ones that don't apply to a screen are left out.

| Heuristic (0 to 4) | Phone | TV | Host |
|---|---|---|---|
| 1. Shows what is happening | 3 | 3 | 4 |
| 2. Speaks the user's language | 3 | 2 | 3 |
| 3. Control and undo | 2 | n/a | 2 |
| 4. Consistency | 3 | 2 | 3 |
| 5. Prevents mistakes | 2 | n/a | 1 |
| 6. Everything needed is visible | 2 | 2 | 3 |
| 7. Shortcuts | n/a | n/a | 3 |
| 8. Focused layout | 2 | 2 | 2 |
| 9. Helps after errors | 3 | n/a | 3 |
| 10. Help | 4 | n/a | 2 |

## P1: fix before playing

### 1. TV cuts off the answers
On **54 of 60** timed questions, content runs past the bottom of the screen. On four-choice questions with a picture, C and D are missing. Fullscreen and browser zoom don't help, because the layout scales with the window.

![Answers C and D cut off](tv-answers-cut.jpg)

- **Where:** `client/src/components/tv/TvQuestion.tsx:316` (question size), `:388` and `:401` (picture size), `client/src/pages/TvView.tsx:603` (hidden scrolling, 4 to 6 rem reserved at the bottom)
- **Fix:** smaller picture and question text, less space reserved at the bottom. Tried in the browser with a 9.5rem picture, 2.25rem question and 1rem bottom padding: **54 went to 0**. A nicer version puts the picture beside the answers.

### 2. Phone hides the answers while the clock runs
On an iPhone-size screen (390x664 visible) **43 of 60** questions show no complete answer control until you scroll. On a small Android (360x640) it is 48. Speed earns points, so this costs first-time players the most.

![Phone problems](phone-problems.jpg)

- **Where:** `client/src/pages/PlayerView.tsx:1412` (picture, already on the TV) and `:1435` (power-up placed above the answers)
- **Fix:** hide the picture on the phone and move the power-up below the answers. Tried in the browser: **43 went to 0** and 48 went to 0. Keep the picture for pin questions, which need it.

### 3. Next question opens already scrolled down
If you scrolled for the last answer, the next question starts at that same spot, with the question text out of view. Measured: 328 px carried over.

- **Where:** `client/src/pages/PlayerView.tsx`; nothing in the client resets the scroll position
- **Fix:** scroll to the top when the question changes

### 4. Ranking questions give away the answer
Options contain the year or height: "Pepsi (1893)", "Eiffeltoren Parijs (330 m)". Affects all three ranking questions (2.10, 4.9, 5.11) and two in the dice pool.

![Years shown in the options](phone-ranking-gives-answer.jpg)

- **Where:** `server/data/quizzes/grote-nieuwjaarsquiz-2026.json`
- **Fix:** remove the text in brackets. Check that the explanation still gives the values.

### 5. Estimate slider starts on or near the answer
The slider starts exactly in the middle. For the medals question (1.7) that is the correct answer, 20. Questions 3.4 and 4.4 also score if you just press send, as do two pool questions.

- **Where:** `client/src/components/player/QuestionInputs.tsx:97`
- **Fix:** change min/max in those questions, or require moving the slider before sending

### 6. One key wipes everyone's answers
Pressing **L** during a question jumps to the leaderboard and deletes all answers given. Tested: 1 answer in, press L, 0 answers and no points. During the podium, L shows the leaderboard before the winner is revealed.

- **Where:** `client/src/components/host/LiveControls.tsx:326`
- **Fix:** allow L only when the answer has been revealed

### 7. Dumpert clips may be covered by a pop-up
On this network Dumpert showed "Adblocker gedetecteerd" over the clip. The quiz has 10 of these slides. The bottom of the player is also cut off.

![Dumpert pop-up](tv-dumpert-popup.jpg)

- **Fix:** test one clip on the actual TV and network. If the pop-up appears, allow Dumpert in the ad blocker.

## P2: noticeable, but playable

| # | Problem | Where | Fix |
|---|---|---|---|
| 8 | TV rankings show about 6 of 17 players, the final results about 5. The list scrolls but never moves by itself. | `AnimatedLeaderboard.tsx:100`, `FinaleCeremony.tsx:495` | Two columns or smaller rows |
| 9 | "Direct naar Finale" and "Sla over" act on one click, without confirmation. | `LiveControls.tsx:759`, `:696`, `:1292` | Use the existing `ConfirmDialog` |
| 10 | Phone header shows "Plaats 1" during the podium, so the winner knows before the TV reveals it. | `PlayerView.tsx:941` | Hide the rank during the finale |
| 11 | Christmas awards in a New Year's quiz: "De Bliksem-Elf", "De Kerst-Professor", "glühwein". | `shared/scoring.ts:430-520` | Neutral or per-theme names |
| 12 | Inactive send button is see-through and floats over names and options, so both texts are unreadable. | `QuestionInputs.tsx:332`, `:740`, `:981`, `:1023`, `:1070` | Solid background, or only float once active |
| 13 | On the TV map, name labels overlap and hide each other and the target. | `TvReveal.tsx:632` | Label only the closest three |
| 14 | One tap sends a final answer. Scrolling makes a wrong tap more likely. | `QuestionInputs.tsx:218` | Allow changing until time is up |
| 15 | After a wrong answer the phone shows the right answer, but not what you chose. | `PlayerView.tsx:1796` | Add "Jouw antwoord" |
| 16 | Rules pop-up stays over the round intro and hides the power-up choice. On a 664 px screen its button is cut off. | `PlayerView.tsx:437`, `HowToPlay.tsx` | Shorten it, keep the button visible |
| 17 | Host's answer sheet starts at the bottom of a 1366x768 laptop, below the theme banner and soundboard. | `LiveControls.tsx:888` | Move it above the soundboard |

![Leaderboard cut off](tv-leaderboard-cut.jpg)
![Overlapping map labels](tv-pin-labels.jpg)
![Christmas awards](tv-christmas-awards.jpg)

## P3: polish

- 18\. The torch runs through the title and subtitle on the phone's join screen (`PixelFxStage.tsx:97-121`).
- 19\. Japanese sound-effect lettering briefly covers text on the phone (`sakugaCore.ts:1272`). Fun, but odd in a Dutch pub.
- 20\. English jargon on the TV: "Woordwolk (Word Cloud)", "Schatting (Slider)", "Volgorde (Ranking)" (`labels.ts:8-10`). Short Dutch labels already exist in the same file.
- 21\. Two players can both join as "Jan" and look the same in votes.
- 22\. The final screen says "Eindstand Pixel-Tavern PubQuiz" instead of the quiz name.
- 23\. Last place appears twice on the phone's final screen.

## Accessibility

axe-core found no missing button or field labels on the screens tested. It found:
- Phone: no level-one heading after joining
- TV and host: QR codes have no text alternative
- Host: two low-contrast texts (3.95:1 and 4.41:1, where 4.5:1 is needed)

Text over the animated background can't be checked automatically. It looked readable in the screenshots.

## Opa Henk, 70, first time

> "I typed my name, fine. Then a page of rules about dice and power-ups. I just want to answer. The question comes up, there's a photo and a purple thing, but where are the answers? By the time I found them I had ten seconds left. On the TV I only see A and B."

- **Real problems:** hidden answers (1, 2), scroll position (3), long rules (16)
- **His taste, not a defect:** power-ups existing at all. They are optional, and one is picked for you if you do nothing.

## What works well: keep this

- Large text, plain Dutch and a "?" that is always there
- Clear confirmation before replacing everyone's question
- One large, obvious next button for the host
- The answer reveal on the TV, with votes per option
- Reconnecting and joining late both have proper screens

## Detector results

Impeccable flagged 8 code spots. I would leave them: the 5 purple or indigo colours mostly mark power-ups and themes, and the 3 bounces are small effects.

## Not tested

- Real phones, a real TV, sound, and frame rate on slow hardware
- The other four themes
- Quiz editor, import and AI studio (only a quick look)
- Losing connection in the middle of a question
