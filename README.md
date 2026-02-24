# DriveScape — Google Maps Driving Simulator Website

DriveScape is a website that includes a full driving simulator experience built on top of Google Maps.

## What it includes

- Landing page with hero, feature cards, usage instructions, and footer
- Embedded simulator panel with live telemetry (speed, gear, heading, throttle)
- Keyboard driving controls with follow-camera mode
- Tunable physics and map spawn settings via `config.js`

## Run locally

1. Create a Google Maps JavaScript API key with billing enabled.
2. Edit `config.js` and set `googleMapsApiKey`.
3. Start a local server:

```bash
python3 -m http.server 8080
```

4. Visit `http://localhost:8080`.

## Controls

- `W`: accelerate
- `S`: brake / reverse
- `A`: steer left
- `D`: steer right
- `Space`: handbrake
- `R`: reset vehicle
