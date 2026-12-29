# Audio Assets

The game currently ships with procedural cartoon Web Audio sound effects in `src/game/audio.js` (`flick`, `pop`, `bounce`, `miss`, `button`, `start`, `gameOver`) so sound works immediately with zero external dependencies.

To replace or add custom audio files, place `.mp3`, `.wav`, or `.ogg` files in this folder and register them through `audioManager.loadBuffer(key, url)`.
