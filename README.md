![Tiny Tarmac: Moon Base, a red truck full of supplies floating down beside a gold lander](public/assets/img/og-image.jpg)

# Tiny Tarmac: Moon Base

> **Small bumps, big bounces.**

[![Play Tiny Tarmac: Moon Base](play-the-game.svg)](https://tiny-tarmac-moon.games.trovster.com/)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/moon/)

The truck from [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/) has gone to the moon. There is no tarmac. There is hardly any gravity either, so every crest is a take-off and every landing is a slide.

Follow the arrow: white means something to pick up, yellow means somewhere to take it. Stop in the yellow ring. There are three kinds of job.

- **Moon rocks.** Drive over them to pick them up, then take the lot to the lab. You can't pick up a rock that you float over.
- **A stranded rover.** Somebody left the lights on. Stop with your back to it to tie on a rope, pull it out of its hole and tow it to the garage. Snatch at it and the rope snaps.
- **Supplies.** Load up at the lander, and drop a crate at each astronaut's tent.

The ground is the game.

- **Crests** throw the truck into the air. The faster you go, the longer you float. You can turn a little on the way, and thrusters keep you level.
- **The shadow** straight under the truck shows where you will come down, and how high you are.
- **Landings** kick up dust and slide, so line up before you touch down. The dust falls straight back, as there is no air to hold it up.
- **Your tracks** stay where you leave them. There is no wind, either.

A hard knock or a very hard landing bounces the top thing off the truck. It takes its time to come down, and then you can go and fetch it. Whatever you flatten goes on the bill: a cone is £5, a flag £20, a lamp £250 and a dish £400.

There are three stars a shift: finish it, beat the bot's time, and lose nothing. A snapped rope counts as something lost. There are five shifts, and finishing one opens the next.

| Shift | Jobs |
| --- | --- |
| One Small Step | Three moon rocks |
| Space Rations | Supplies for four astronauts |
| Rover and Out | A rover and four rocks, under a low sun |
| Dark Side | Three crates, a rover and four rocks, in the long lunar night |
| Christmas | Five rocks, four presents, a rover and four more presents |

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Pads, bottom left (or a thumbstick, in the pause menu) |
| Drive / brake and reverse | ↑ ↓ or W S | Pedals, bottom right |
| Handbrake | Space | Pedal |
| Horn | H | Tap the screen |
| Lights on or off | L | – |
| Reset to the nearest clear spot | R | Button |
| Pause / mute | P or Escape / M | Buttons |

It plays on iPhones, iPads and desktops, and works offline once it has loaded.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the ground, the truck, floating, all three jobs, the edge of the map, the traffic and the bot
npm run build
node tests/play.mjs  # the bot works every shift and reports its time
```

`?unlock` opens every shift, `?shift=3` starts one, and `?touch=1` shows the touch controls on a desktop.

Three.js, TypeScript and Vite; every model is built in code. The simulation draws nothing, so the tests replay whole shifts:

- `src/world/Moon.ts` is the map: the craters and ridges, the base, the outposts and things to run over. `land(x, z)` is the height of the ground, which the wheels feel and the picture is drawn from.
- `src/world/Dust.ts` keeps every wheel track, footprint and landing, for every 25 cm of the map.
- `src/game/Vehicle.ts` is the truck. `TUNING` at the top has the gravity, the springs and how long a landing slides.
- `src/game/Shift.ts` has the shifts and the rules, `Rope.ts` the rovers, `Traffic.ts` everyone else, and `Bot.ts` the driver who sets the times to beat and plays behind the title.
- `src/world/Scenery.ts` and `Base.ts` draw the moon and what has been built on it, and `src/models.ts` the truck, the traffic, the astronauts and the load.

Which rocks, astronauts and rovers come up comes from each shift's `seed`. After changing a seed or the map, run `node tests/play.mjs` and set the shift's `par` a little above the bot's time.

See `docs/artwork.md` to regenerate the icons, logo and launch images (`npm run artwork`).
