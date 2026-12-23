# Booth for Two

A photobooth for two people in different places. You both join the same
room from your own devices, take turns posing (or pose together), and you
each download the same photostrip. It also has a solo mode for one person.

It runs entirely in the browser. There's no account and no server: photos go
straight from one person's browser to the other's (WebRTC via PeerJS) and are
never uploaded or stored anywhere.

## How to use it

1. Open the site and tap the curtain to step in.
2. Pick **create a room** and send the link (or the 8-character code) to the
   other person. They open the link, or type the code and press **join**.
   For one person, pick **go solo**.
3. Choose your settings: 4 or 6 photos, taking turns or posing together,
   colour or black and white, a frame, and whether to print text.
4. Dress up if you like: tap an item on the rail, or drag it onto your window.
   Pick big or googly eyes, and add glasses, hearts or a crown. Or become the
   cat: it replaces your whole head, and talks, winks and grins when you do.
   Your partner sees it live and it's in the photos.
5. Press the green button. A countdown runs before each photo.
6. When the strip prints, both of you can download it as a PNG.

Allow camera access when the browser asks. Without a camera you can still
take part with a drawn stand-in or an uploaded photo.

## How to install and run it locally

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
git clone https://github.com/goannabe/photobooth.git
cd photobooth
npm install
npm run dev
```

Then open http://localhost:5173. To try it as two people on one computer,
open it in two browser windows.

Browsers only allow the camera on `https://` or `localhost`. To test from a
phone or another computer on your network, run `npm run dev:https` and open
the `https://` address it prints. Accept the self-signed certificate warning.

## How dress-up works

Your face is found by [MediaPipe](https://ai.google.dev/edge/mediapipe) running
in your own browser. The tracker and its model are served with the site and are
only downloaded the first time someone dresses up. It needs a live camera, and
follows one face per camera.

`@mediapipe/tasks-vision` is pinned to 0.10.35 on purpose: 1.5.0, the version
current when this was built, sends usage metrics to Google. Check that before
upgrading.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm run lint` | Runs oxlint |
| `npm test` | Unit tests for the googly-eye pupils, the cat's head and mouth, and the photo crop |
| `npm run e2e` | Runs the whole flow with two headless Chrome peers (needs `npm run dev` running and an internet connection) |
| `npm run e2e:dressup` | Tests dress-up with a drawn, moving face as the camera (same needs as above) |

## Deploying

`npm run build` produces a fully static site in `dist/`, so any static host
that serves HTTPS works (Vercel, Cloudflare Pages, Netlify).
