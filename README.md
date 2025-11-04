# Active URL (Electron + Browser Extension)

Short overview
---------------
This project tracks the user's currently active browser tab (title + URL) and stores it in the Electron app's local store for logging, filtering, and visualization. Rather than reading browser history files directly, the project uses a lightweight browser extension to detect active-tab changes and send only the active tab information to the Electron application.

Why this design
----------------
- Avoids direct access to browser history SQLite files (permission, locking, and profile complexity).
- Uses a small browser extension (Manifest V3) to detect active-tab events and forward minimal data (title + URL) to the Electron app.
- The Electron app keeps the existing storage and UI pipeline so the renderer doesn't require major changes.

High-level architecture
-----------------------
- Browser Extension (folder `browser_extension/`)
  - `manifest.json` — MV3 manifest, permissions: `tabs`, `activeTab`, `scripting`.
  - `background.js` — service worker that listens to tab activation/updates and posts the active tab to a local endpoint.
  - `install_extension.ps1` — helper for launching Chrome with the unpacked extension for testing.
  - `README_installation.md` — quick install notes and limitations.

- Electron App (root)
  - `index.js` — main process; creates BrowserWindow and live-data watcher.
  - `exctract_url.js` — no longer reads browser history; instead it starts an HTTP+WebSocket server on `127.0.0.1:8765` to receive active-tab payloads from the extension. Incoming messages are normalized and saved to the existing `electron-store` format.
  - `render.js` — unchanged UI code; subscribes to live data and renders current and historical items.
  - `string_filteration.js` — unchanged matching/filtering logic used to compare titles when needed.
  - `test_send.js` — small test script that connects to the internal server and sends a sample payload.

Data contract
-------------
- Extension -> Electron (HTTP POST or WebSocket) payload:
  ```json
  { "title": "Page title", "url": "https://example.com/path", "profile": "optional" }
  ```
- Electron normalizes this to the existing item shape (so `render.js` continues to work):
  - `{ title, profile, memoryUsage?, historyMatches: { optionString, title, url, score, details }, in_time, out_time }`

How to run locally (dev)
-------------------------
1. Install dependencies and run the Electron app

   - Install Node / npm if you don't have them.
   - From project root:

     ```powershell
     npm install
     npm start
     ```

   - When `index.js` requires `exctract_url.js`, the HTTP+WebSocket server starts automatically on `127.0.0.1:8765`.

2. Install the extension for testing (Chrome / Edge)

   - Open Chrome and go to `chrome://extensions`.
   - Enable *Developer mode*.
   - Click *Load unpacked* and pick the `browser_extension` folder in this project.
   - Alternatively, run the helper script to launch a Chrome instance with the extension loaded for a session:

     ```powershell
     .\browser_extension\install_extension.ps1
     ```

3. Verify end-to-end

   - With Electron running (so the local server is active), open Chrome (the one with the extension loaded) and switch tabs or change the page title/URL.
   - The extension background service worker will POST the active tab to `http://127.0.0.1:8765/`.
   - Electron will persist the normalized record to `electron-store` under the key `data.YYYY-MM-DD` and the renderer UI will receive updates via the existing polling watcher.

Quick test without browser
--------------------------
- There is a helper script `test_send.js` that requires `exctract_url.js` (so it starts the server) and sends a sample payload. Run:

  ```powershell
  node test_send.js
  ```

  You should see console logs indicating the HTTP+WebSocket server started and the sample payload was saved.

Troubleshooting
---------------
- ERR_CONNECTION_REFUSED when the extension tries to POST:
  - Ensure the Electron app is running before the extension attempts to send.
  - Check that your firewall/antivirus isn't blocking local loopback binds.
  - Verify the extension background logs (open chrome://extensions → Inspect service worker) for fetch errors and retries.

- If extension logs show CORS or network errors:
  - The local HTTP server is bound to `127.0.0.1` and expects raw POST requests; MV3 service worker `fetch` is used. There is no special CORS configuration required for `fetch` to localhost when called from the extension's background service worker.

Security notes
--------------
- This setup accepts JSON on `127.0.0.1:8765`. For production or wide distribution you should harden the endpoint:
  - Add a shared secret or token the extension includes in the headers/payload and the Electron app validates.
  - Consider using a secure WebSocket (wss) or a TLS-enabled local HTTP server if you need to protect traffic on shared hosts.
  - Publishing the extension to the Chrome Web Store or managing via enterprise policy will be necessary for broader deployment.

Next steps and extension ideas
------------------------------
- Add token-based authentication between the extension and Electron.
- Add an optional fallback to read history files for cases where a native host or extension is not available.
- Prepare an Edge-compatible package (Edge supports MV3) and a Firefox-compatible extension (Firefox may require small changes or a different background model).
- Add a UI indicator in the Electron renderer showing last message timestamp and connection health.

Files touched by the recent change
---------------------------------
- Modified: `exctract_url.js` — removed history scanning, added HTTP+WebSocket server to receive active-tab messages.
- Added: `browser_extension/manifest.json`, `browser_extension/background.js`, `browser_extension/install_extension.ps1`, `browser_extension/README_installation.md`, `test_send.js`.

If you'd like, I can now:
- Add authentication (shared secret) to the POST/WS and update the extension to include it.
- Create an indicator in the renderer UI to show extension connectivity and last-received item.
- Prepare the extension for Edge/Firefox packaging and provide a sample update manifest for enterprise install.

---

If anything in this README should be more concise, or you'd like it tailored to a different audience (developer vs administrator vs user), tell me which audience and I will update it accordingly.
