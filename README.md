# sky-courier-dawn-run

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/helloworld-x3/sky-courier-dawn-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/helloworld-x3/sky-courier-dawn-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Sky Courier: Dawn Run** — a dawn mail run over an island chain in a little
red biplane. Thread the glowing courier rings in order, mind the fuel gauge,
and land back on the home strip before breakfast.

Three sorties: the eight-ring **Dawn Run**, the low and tight **Canyon
Slalom**, and the short-tank **Mail Drop**. Chase and cockpit cameras, a lit
instrument panel (compass tape, airspeed and altitude tapes, artificial
horizon, throttle/fuel/hull bars, minimap), stalls, hard landings, ditching,
and a debrief that pays bonuses for fuel and hull you bring home.

## Controls

- **W / S** — throttle lever (X cuts it)
- **Mouse** or **arrow keys / A, D** — stick (bank to turn, pull to climb)
- **B** or **Space** — brake · **C** — cockpit/chase camera
- **P** — pause · **R** — restart sortie · **M** — mute

Rotate at about 60 knots, climb gently, and watch the stall warning: she
drops a wing if you haul her nose up too slowly.

## Run it

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080 in a desktop browser
```

Static files only, no build step and no network requests: the terrain,
aircraft, instruments and sounds are all drawn and synthesised in code.

---

<sub>Entered on [make.fun](https://make.fun/?ref=75k23xv8&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
