# aurora-flight-courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/herosmeal/aurora-flight-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/herosmeal/aurora-flight-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Aurora Flight Courier is an original chase-view flight game: pilot the Northlight Post courier plane "Sable" over a northern island at dawn, thread eight aurora mail rings, drop parachute cargo onto harbor pads, and bring her home to the runway through a storm — with lit cockpit instruments (compass, altitude and speed tapes, attitude gauge, throttle, fuel and hull), a minimap, keyboard and mouse controls, and synthesized engine, wind and chime audio. No build step and no network requests: plain static files under `game/`, a seeded world and a fixed-timestep flight model.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand the entry in (copies `game/` and `screenshots/` out and writes the dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Controls: arrow keys or A/D bank and turn, up/down climb and descend, W/S or the mouse wheel works the throttle, SPACE or click drops cargo, the mouse steers like a gentle yoke, P pauses, M toggles sound, R restarts, ESC returns to the hangar.

---

Built for the [make.fun](https://make.fun/bounty/best-flight-game-20261219-1200) best flight game bounty. Join make.fun with my referral link: https://make.fun/?ref=k2gx7yjv
