# PickLabs Desktop

The Electron shell loads the built frontend with sandboxing, context isolation, disabled Node integration, denied permissions and blocked external navigation.

Prerequisites: Node.js, npm, and the existing frontend build. Install Electron and electron-builder as development dependencies, configure the package main entry as desktop/main.cjs, and build Vite with a relative base (./). Configure electron-builder to include desktop/main.cjs and dist/**, with Windows NSIS and MSI targets and macOS DMG target. Build on the respective operating system.

This shell is not a complete offline application: the existing backend and local research service still require separate startup and a verified desktop-compatible API transport. Do not disable web security to bypass CORS. Installers, signing, notarization and automatic updates are not yet implemented. No mandatory paid runtime subscription is introduced; public distribution signing may cost money.
