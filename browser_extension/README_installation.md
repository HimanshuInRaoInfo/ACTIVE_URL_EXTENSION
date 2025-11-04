Active Tab Sender — Installation notes

Quick developer install (Chrome / Edge)

1. Open Chrome and navigate to chrome://extensions
2. Enable "Developer mode" (top-right)
3. Click "Load unpacked" and select this `browser_extension` folder
4. The extension will appear and will send active tab title+URL to ws://127.0.0.1:8765 when the Electron app is running.

Limitations and automated install

- Modern browsers do not allow silent installation of unpacked extensions for security reasons.
- Automatic install across all profiles requires enterprise policy or registry changes on Windows and is intentionally out of scope for a simple script.

Options for broader deployment

- Enterprise (Windows): create a registry policy that points to an update manifest. See Chrome enterprise docs.
- Packaging: publish to the Chrome Web Store (recommended for broad user installs). Once published, users can install normally.

Developer convenience script

There is a small PowerShell helper `install_extension.ps1` which can launch Chrome with this extension loaded for a session. This is useful for testing but does not permanently install for existing profiles.
