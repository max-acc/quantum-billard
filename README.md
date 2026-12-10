# Quantum Billiard

A browser billiard game in which every shot and every collision is a probability distribution instead of a deterministic line.

![Quantum Billiard](docs/screenshot.png)

## Idea

In classical billiards, aiming perfectly means hitting perfectly. Here the direction of a shot is deflected by a random angle drawn from a distribution whose width grows with the shot's power: hit softly and the ball goes almost where you aim, hit hard and the outcome spreads out. Ball-ball collisions are deflected in the same way, so even a "clean" break stays unpredictable.

## Play

```bash
npm install
npm run dev
```

Then open the URL Vite prints.

- Move the cursor to aim. The ball is shot **away** from the cursor, like pulling back a slingshot.
- The distance between cursor and white ball sets the power (shown by the cue pull-back and the power meter).
- Click to shoot. You can only shoot while all balls are at rest.
- If the white ball is pocketed it respawns once everything has stopped.
- When the game ends, click to rack the balls again.

## Settings

The **Settings** button (top right) opens a panel that slides in from the right. Everything is applied live and remembered in the browser; _Reset to defaults_ restores the original values.

- **Physics:** friction, ball and cushion bounciness, maximum shot speed, pull distance per speed
- **Quantum:** randomness of shots and collisions (0 = classic billiards), the quantum effects below and a cone showing the spread of the shot you are about to take
- **Gravity:** gravity wells and attraction between balls
- **Table:** ball and pocket size
- **Display:** aim line

New settings are one entry in [`src/settings/schema.js`](src/settings/schema.js); the panel is generated from that list.

## Quantum effects

All of them are off by default and can be switched on in the settings.

- **Quantum tunneling:** when two balls meet, or a ball meets a cushion, it may pass through instead of bouncing. Through a cushion the ball re-emerges on the opposite side. The chance is the textbook barrier transmission `T = exp(-2 * kappa * w)` with `kappa = sqrt(2 * (V - E)) / hbar`, where `E` is the kinetic energy, `V` the energy of a full-power shot and `w` the ball diameter, so fast balls tunnel far more often. A blue ring marks the two places involved.
- **Wave-packet cloud:** a moving ball is drawn as a probability cloud whose width grows like a free wave packet, `sigma(t) = sigma0 * sqrt(1 + (t / tau)^2)`, and collapses to a sharp ball whenever it hits a ball or cushion or is shot.
- **Heisenberg mode:** direction and power cannot both be sharp. A shot whose direction is uncertain by `sigma` gets a relative power uncertainty of `constant / sigma` (at most 60 %), so gentle shots with a precise direction have an uncertain power. The aim cone shows the band of possible speeds.
- **Impact deviations:** at every hit the classic direction (dashed), the direction actually used (solid) and the one-sigma cone the angle was drawn from are shown for about a second. This makes the randomness visible.

## Gravity

Not a quantum effect, but it bends the paths of the balls. Turn on _Gravity wells_ in the settings, press _Place an attractor_ or _Place a repeller_ and click the table (up to six wells; right-click a well to remove it). A well accelerates every ball by the softened gravity `a = G * d / (|d|^2 + eps^2)^(3/2)`, which points at the well, falls off like `1/r^2` and is zero at the centre, so balls can fall in and settle there. A resting ball stays put while the pull is below the stop threshold, like static friction. While you aim, the dashed line follows the curve the ball would take. _Balls attract each other_ adds the same pull between all balls.

## The math

The angular deviation `x` of a shot, in `[-pi, pi]`, follows

```
p(x) = G(x; sigma) + (1 - erf(pi / (sqrt(2) * sigma))) / (2 * pi)

G(x; sigma) = exp(-x^2 / (2 * sigma^2)) / sqrt(2 * pi * sigma^2)
```

a Gaussian around the aimed direction plus a uniform offset carrying the Gaussian mass that falls outside `[-pi, pi]`, so `p` integrates to exactly 1. Samples are drawn exactly: with the probability of the uniform part draw uniformly, otherwise draw from the Gaussian restricted to `[-pi, pi]`. The width `sigma` is mapped linearly from the speed to `[0, pi/2]` and multiplied by the `deviationScale` setting.

Ball-ball collisions are elastic hits of equal masses. The collision axis is tilted by an angle drawn from the same distribution, with a `sigma` computed for each collision from the speed at which the balls hit each other (0 at rest, `pi/2` at full shot power). The impulse acts along the tilted axis, so momentum and kinetic energy stay conserved. If a tilt would turn the hit into a miss, the angle is drawn again. See [`src/math.js`](src/math.js) and [`src/Physics.js`](src/Physics.js).

The simulation runs in fixed 60 Hz steps, so the game plays the same on every display. Fast balls are moved in sub-steps so they cannot pass through each other.

## Rules

Pocket every coloured ball, then the black ball, to win. Sinking the black ball too early loses. The white ball respawns once everything has stopped.

## Project structure

```
index.html            entry point
src/
  main.js             bootstrap and game loop
  config.js           static values and the defaults derived from the settings schema
  Game.js             game state, shooting, wells, white ball respawn, rules
  Physics.js          movement, friction, gravity, pockets, collisions, tunneling
  Renderer.js         canvas rendering (table, balls, cue, aim helpers)
  effects.js          drawing of the quantum effects and the wells
  Input.js            cursor tracking, shooting and placing wells
  math.js             erf, gaussian, deviation sampling
  quantum.js          tunneling probability, packet spreading, uncertainty
  gravity.js          softened gravity and well potential
  settings/           settings schema and the persistent settings store
  ui/                 the settings panel
.github/workflows/    CI and deployment
```

## Development

| Command                | Description                      |
| ---------------------- | -------------------------------- |
| `npm run dev`          | Start the Vite dev server        |
| `npm run build`        | Production build into `dist/`    |
| `npm run preview`      | Serve the production build       |
| `npm test`             | Unit tests (Vitest)              |
| `npm run lint`         | ESLint                           |
| `npm run format:check` | Prettier check (`format` to fix) |

### Workflow

- Work happens on branches named after the change type (`feat/...`, `fix/...`, `refactor/...`, `docs/...`, `ci/...`) and is merged into `dev` via pull request.
- `dev` is merged into `master`. A push to `master` triggers the deploy workflow, which builds the site and publishes it to the `deployment` branch (served via GitHub Pages).
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/).

## Roadmap

- Info page explaining the effects and their math ([#8](../../issues/8))

## License

See [LICENSE](LICENSE).
