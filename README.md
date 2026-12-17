# Showdown SV 2.0 + HD 3D Sprites

A Google Chrome (Manifest V3) extension combining **Trustfall's Pokémon Scarlet & Violet 2.0** UI/battlefield graphics overhaul with **Showdown+'s 3D HD Pokémon sprites** and responsive **fullscreen battle scaling**.

---

## Features

- **HD 3D Pokémon Sprites & Animations**
  - Redirects Showdown's animated battle sprites (`ani`, `ani-back`, `ani-shiny`, `ani-back-shiny`) to high-resolution 3D APNG sprites with attack (`tap`, `physical`, `special`) and hit/stat/morph animations.
  - Supports **Terastallize**, **Mega Evolution**, and **Zygarde** transformation effects with optional IndexedDB sprite caching.
- **Scarlet & Violet 2.0 Overhaul (Trustfall)**
  - Applies SV 2.0 battle backgrounds, SV weather/terrain overlays, type-styled move buttons, SV HP nameplates, SV teambuilder/homepage styling, and the `Asap Condensed` typeface.
  - Includes Chrome `:has()` support for animated **Terastallize / Mega / Z-Move / Dynamax** button art.
- **Responsive Fullscreen Battle Scaling & HUD**
  - Scales the `960×700` SV 2.0 battle + control canvas proportionally to fit your browser window (`ResizeObserver` + `BattleRoom.updateLayout` integration).
  - Top-center floating HUD toolbar for:
    - **Chat (`C`)** — toggle the battle log & chat drawer
    - **Classic / Fullscreen** — switch between scaled fullscreen and classic layout
    - **Fullscreen (`F`)** — toggle native browser fullscreen
    - **AA Blur** — live Gaussian blur slider (`0.00px` – `2.50px`) to soften aliasing on 3D Pokémon sprites and SV battlefields
    - **Settings** — open the extension settings page
- **Refined Homepage, Teambuilder & Team Preview**
  - Fixed CSS load order so SV 2.0 styles reliably override Showdown's `battle.css` and `client.css`.
  - Restored Teambuilder clickability, field labels, detail cells, stat rows, set action buttons, and folder sidebar contrast.
  - Fixed Team Preview sprite alignment, gender icon placement, and active player/opponent statbar positions (Singles & Doubles).

---

## Installation (Google Chrome / Chromium)

1. Clone or download this repository folder.
2. Open `chrome://extensions` in Google Chrome.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `pokemon-showdown-sv-hd` directory.
5. Open [Pokémon Showdown](https://play.pokemonshowdown.com/) and set Showdown's **Options → Theme** to **Light** (required by the SV 2.0 stylesheet).

> **Note:** If you have another Showdown theme or Showdown+ extension enabled at the same time, disable it so CSS rules and sprite redirects do not conflict.

---

## Keyboard Shortcuts (In Battle)

| Key | Action |
| --- | --- |
| `F` | Toggle native browser fullscreen |
| `C` | Toggle the battle chat & log drawer |

---

## Extension Settings

Click the extension icon (or the **⚙** button in the battle HUD) to configure:

- **Fullscreen battles (scaled)** & **Open chat drawer by default**
- **AA Gaussian blur** slider (`Off` to `2.50px`)
- **Terastallize FX**, **Cache baked tera sprites**, and **Max Forms Cache** (`6`–`30`)
- **Local sprite source** (`http://localhost:8765` or custom local server)
- **Custom domains** (grant host permissions for private Showdown servers)
- **Debug overlays** (APNG placement boxes, hitboxes, hashes, and Tera cache viewer)

---

## Repository Structure

```text
pokemon-showdown-sv-hd/
├── manifest.json          # Chrome Manifest V3 configuration
├── sw.js                  # MV3 service worker entry point
├── background.js          # DNR dynamic local-source rules, custom domains, placement patches
├── config.js              # Sprite list parser & GitHub/local URL resolver
├── patch.js               # Placement data.json hash verification & fetching
├── loader.js              # Ensures SV CSS order & injects page scripts
├── page.js                # 3D HD sprite animations, placement, doubles layout, morph FX
├── tera.js / tera-bake.js # Terastallize crystal shader/baking & IndexedDB cache
├── debug.js               # Optional APNG hitbox/metadata overlay
├── dnr_rules.json         # Generated declarativeNetRequest rules (6,516 sprite redirects)
├── sprites.txt            # Supported Pokémon sprite directory & form bitmasks
├── render_metadata.json   # Precomputed sprite placement & hitbox metadata
├── doubles.json           # Doubles positioning anchors
├── move.json              # Lunge move animation overrides
├── fx/                    # Local FX assets (Mega, Tera, Zygarde, Stat Boost/Drop)
└── ui/
    ├── sv-2.0.css         # Trustfall Scarlet & Violet 2.0 stylesheet (refined)
    ├── sv-fullscreen.css  # Fullscreen canvas scaling, chat drawer & HUD styles
    ├── sv-fullscreen.js   # Fullscreen layout controller, AA blur slider & HP bar normalizer
    ├── settings.html      # Extension settings page
    └── settings.js        # Extension settings logic
```

---

## Credits

- **Trustfall** — Pokémon Scarlet & Violet 2.0 Stylish overhaul & Imgur UI/battlefield assets
- **JxstMichie / NathanMichael** — [Showdown+ (`PokemonShowdownPlus`)](https://github.com/JxstMichie/PokemonShowdownPlus) & `PokemonHD_Gen` 3D sprite repository
- **Pokémon Showdown** — Battle simulator & client
