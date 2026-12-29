# Axzora Super App — landing page

The public front door for the Axzora Super App (Happy Paisa on BNB Smart Chain),
and a one-page directory of everything else in the ecosystem.

This repo is a **single static `index.html`**: no build step, no dependencies, no
fonts or scripts loaded from third parties. Open it directly, or serve the folder.

```bash
python3 -m http.server 8000     # http://localhost:8000
```

It also works from `file://` (all CSS and JS are inline), which is how it is used
inside the AxzoraOS WebView.

## What is on the page

| Section | Notes |
|---|---|
| Hero + token facts | HP address, USDT address, chain id 56, reference price |
| What the app does | Mint/burn/transfer, staking, pricing, voice, biometrics, wallet |
| Ecosystem | Five public repositories (AxzoraOS, Ecosystem, Ludo, Docs, Mr Happy) plus the live OTA hub |
| Token facts table | Copy-pasteable addresses; verify before signing (with `?bsc_key=` sharing warning) |
| Quick start | Public repo clone/run commands, plus AxzoraOS verification via official release checksums |
| Live status | Fetches the OTA manifest and Ludo `/health` **from your browser**, with in-place updates and a **Recheck** button |

## Live status behaviour

Two probes run on load (and on **Recheck**), each with an 8 s `AbortController` timeout:

- `https://axzora-server-k39z.onrender.com/update/check` → expected `v18.59 · code 251` (dynamically updates on-page AxzoraOS version copy when reachable)
- `https://axzora-ludo.onrender.com/health` → expects `{"ok":true, …}`

States are honest rather than decorative: `online`, `not deployed` (404/405),
`http <code>`, `invalid response` (non-JSON HTTP 200), `unhealthy` (rejected payload such as `{"ok":false}`), `timed out`, or `CORS / offline` (network or CORS failure). An invalid or failing payload is never marked green.

## Design notes

- Dark by default, system font stack, no external asset requests except the two live probes.
- Theme toggle persists in `localStorage` under `axzora.theme` and restores before first paint in `<head>` to avoid a dark flash in light mode; light theme is a full WCAG AA token set.
- Accessible: skip-to-content link, `<main>` landmark, visible focus rings, `aria-live` on the status region, `aria-pressed` synced on `#theme`, responsive mobile jump-link bar, real `<table>` semantics, and reduced-motion support.

## Verification

Run the zero-dependency probe and static verification script with Node:

```bash
node scripts/verify.mjs
```

## Replaced content

The repo previously contained a generic **"Aurora Studio"** agency template:
placeholder copy, an invented team, and a contact form that faked success with a
`setTimeout` ("Request sent!") without sending anything. That fake form is gone —
nothing on this page pretends to submit data.

## Related

- Ecosystem hub: <https://github.com/axzoraharry/axzora-ecosystem>
- APK channel & checksums: <https://github.com/axzoraharry/axzora-ota/releases/latest>
- Docs: <https://axzoraharry.github.io/axzora-docs/>
- Ludo server: <https://github.com/axzoraharry/axzora-ludo>
- Mr Happy Assistant: <https://github.com/axzoraharry/mr-happy-assistant-app>

*(Note: the standalone Super App web source and OTA server repositories are currently private.)*

MIT.
