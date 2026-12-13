# Watching the canvas

Folio is built by an agent that cannot sit in front of the screen. Without a channel, the only way
to judge a stroke is a screenshot and the owner's description, which is how the pressure bug survived
a first merge. The watch mode is that channel: the canvas reports what it recorded, on the process
output, and saves each stroke as it is drawn.

It is off by default, and it is the shell's only debug surface.

## Start it

```bash
FOLIO_WATCH=1 ./folio-app
```

The window shows `Watch mode: each stroke is printed and saved.` so nobody has to remember whether
the mode is on.

## What appears

One line per event, prefixed with `folio-watch`, on standard output:

```
folio-watch start pointer=mouse
folio-watch live points=37 p=0.412 tilt=12.1,4.5
folio-watch stroke points=74 cadence=58.3 p=0.11..0.94 tiltx=-2.8..37.6 gaps=0
folio-watch saved /home/alice/.local/share/com.laguill.folio/page.folio
```

- `start` names the pointer type the webview reported. `mouse` for a stylus means the evdev path is
  carrying the stroke; `pen` means the webview is also delivering it.
- `live` arrives every 250 ms during a stroke, with the newest pressure and tilt.
- `stroke` summarises the finished stroke: point count, points per second inside the stroke, pressure
  and tilt ranges, and the number of intervals longer than 50 ms, which is how dropped samples show
  up.
- `saved` gives the path that was written, because the watch mode saves on every stroke end.

The page file itself stays the source of truth. `folio-cli inspect` reads it, and `folio-cli render`
turns it into an SVG, so the owner does not have to describe the stroke and the agent does not have to
guess.

## Cost

The stream is a `println!` per event, about four lines per second of drawing. Nothing is sent over the
network, no socket is opened, and no new dependency is added. When `FOLIO_WATCH` is unset, the
commands return immediately and the canvas never calls them.

## What it does not do

It does not expose the live canvas to a remote agent, and it does not replace the filmed latency
protocol: it explains what the app recorded, not when the pixels lit up.
