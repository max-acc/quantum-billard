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
index.html          entry point
src/
  main.js           bootstrap and game loop
  config.js         tunable values and initial ball layout
  Game.js           game state, shooting, white ball respawn
  Physics.js        movement, friction, pockets, collisions
  Renderer.js       canvas rendering (table, balls, cue)
  Input.js          cursor tracking and shooting
  math.js           erf, gaussian, deviation sampling
.github/workflows/  CI and deployment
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

- Extendable settings menu ([#4](../../issues/4))
- More quantum effects such as tunneling ([#5](../../issues/5))
- Info page explaining the effects and their math ([#8](../../issues/8))

## License

See [LICENSE](LICENSE).
