# Desktop sources and notices

- The Canvas game, original procedural audio, and desktop wrapper come from [basket-of-trouble](https://github.com/rayli1117/basket-of-trouble). No separate redistribution license for the game is asserted here. Confirm rights before public release.
- [Electron 45.8.3](https://github.com/electron/electron/releases/tag/v45.8.3) x64, MIT. See LICENSE and LICENSES.chromium.html at the package root for runtime and third-party terms. The build pins both [published checksums](https://github.com/electron/electron/releases/download/v45.8.3/SHASUMS256.txt). The portable directory includes manifest.json with the runtime URL, archive SHA-256 and hashes of all other packaged files.
- [PeerJS 1.5.5](https://registry.npmjs.org/peerjs/-/peerjs-1.5.5.tgz), MIT. See resources/app/game/vendor/peerjs.LICENSE. The checked-in script matches dist/peerjs.min.js in the npm tarball. Its source map and [upstream lockfile](https://github.com/peers/peerjs/blob/v1.5.5/package-lock.json) identify the bundled dependencies below. Their notices come from the corresponding npm packages.
- [eventemitter3 4.0.7](https://www.npmjs.com/package/eventemitter3/v/4.0.7), MIT, notices/eventemitter3.txt
- [peerjs-js-binarypack 2.1.0](https://www.npmjs.com/package/peerjs-js-binarypack/v/2.1.0), MIT, notices/peerjs-js-binarypack.txt
- [sdp 3.2.0](https://www.npmjs.com/package/sdp/v/3.2.0), MIT, notices/sdp.txt
- [webrtc-adapter 9.0.1](https://www.npmjs.com/package/webrtc-adapter/v/9.0.1), BSD-3-Clause, notices/webrtc-adapter.txt

No Google font is downloaded or bundled by the desktop edition. Install a system font with Traditional Chinese support, for example Noto Sans CJK HK. The HTML entry uses the original CSS fallback stack. PeerJS loads only for online rooms. Those require the public PeerJS signaling service and may contact STUN/TURN servers or peers. Solo play needs none of them.
