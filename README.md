# Sand Frame

[Open Sand Frame](https://peterkuo.github.io/sand-frame/) · [More apps by TaiOne](https://peterkuo.github.io/webApps/)

A minimalist, offline liquid sand art frame for iPhone, iPad, Android phones and tablets, and desktop browsers. Flip the frame (or tilt your phone) and watch fine buoyant bubbles cradle four layers of muted natural sand as they drift slowly into a one-of-a-kind abstract mountain horizon.

## Features

- **Lightweight 2D cellular-automaton physics**: Smooth 60fps simulation with automatic idle sleep and visibility pause to stay cool and battery-friendly.
- **Buoyant bubble curtain**: Fine bubbles form delicate temporary channels so denser sands settle first and lighter sands trace ridges overhead.
- **3 Muji / Wabi-sabi natural palettes**:
  1. Ocean & Gold (deep sea blue, warm sand gold, volcanic ash, snow white)
  2. Moss & Mist (deep pine ink, terracotta clay, linen ash, mica white)
  3. Basalt & Dusk (basalt charcoal, slate indigo, cool dusk sand, frost white)
- **One-tap snapshot**: Save the framed mountain landscape as a clean PNG image.
- **Optional tilt-to-flip**: Enable DeviceOrientation inside Help (?) on supported mobile devices. Tap gently inside the glass to release trapped bubbles.
- **Real desk photo backdrop**: Import, drag-and-drop, or paste your own desk photo in Help (?), adjust framing and depth-of-field blur, and lock the translucent glass sand frame right onto your real desk.

## Controls

- **Flip** (or `Space` / `F`): Rotate the frame 180° and form a new horizon.
- **Tap the glass**: Release nearby bubbles to soften slow streams.
- **Palette dots** (or `1`–`3`): Switch palettes while keeping the current sand shape.
- **Save**: Download the current framed horizon as a PNG.
- **Help (`?`)**: Share link, adjust settling pace, toggle tilt-to-flip, reseed horizon, check installed updates, download offline HTML, view version history, or submit feedback.

## Privacy & page views

All settings (`sand-frame.language`, `sand-frame.settings`) and any imported backdrop photo (`IndexedDB` + framing prefs) stay locally in your browser. No user data, images, or sensor readings leave your device.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/sand-frame/`. The request uses a fixed title and a random cache buster, excluding URL parameters, fragments, user input, and actions. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** inside the installed app to upgrade it.

With the page focused, use `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to save a fixed standalone HTML copy that works completely offline without external requests.

- **iPhone / iPad**: In Safari, tap **Share** → **Add to Home Screen** → **Add**.
- **Android**: In Chrome, open the **⋮** menu and choose **Install** or **Add to Home screen**.

## Languages

Supports 18 languages (`en`, `zh-TW`, `zh-CN`, `ja`, `ko`, `es`, `pt`, `fr`, `de`, `it`, `ru`, `tr`, `ar`, `hi`, `bn`, `id`, `vi`, `th`). Automatic mode follows the browser’s primary language and falls back to English.

## Limitations

- Tilt-to-flip requires a device with orientation sensors and explicit motion permission on iOS 13+; desktop browsers use the Flip button or keyboard.
- Portrait and landscape grid proportions adapt cleanly on resize; rotating between portrait and landscape resets the resting horizon to match the new aspect ratio.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root.

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the preview](http://127.0.0.1:4173/). Publish from a clean `main` branch via the sibling `webapp-kit` (`node tools/publish-app.mjs sand-frame --publish --queue`).

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
