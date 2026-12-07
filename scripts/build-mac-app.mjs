#!/usr/bin/env node
/**
 * Build and install `/Applications/Museum of Me.app`: a standalone macOS
 * wrapper bundling the freshly built Museum of Me app (with all pocket worlds
 * unlocked via `VITE_POCKET_REHEARSAL=1`), a local HTTP server, an `.icns`
 * icon, and an optional `--dock` flag to pin it to the macOS Dock.
 */
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP_NAME = 'Museum of Me';
const BUNDLE_ID = 'com.westkitty.museum-of-me';
const DEST_APP = `/Applications/${APP_NAME}.app`;
const DIST_DIR = join(ROOT, 'dist');

const args = new Set(process.argv.slice(2));
const skipBuild = args.has('--skip-build');
const pinDock = args.has('--dock');

function run(cmd, cmdArgs, opts = {}) {
  return execFileSync(cmd, cmdArgs, { stdio: 'inherit', ...opts });
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crcBuf]);
}

/** Generate a 1024x1024 RGBA PNG with an obsidian backdrop and gold reliquary emblem. */
function generateIconPng(size = 1024) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size * 0.34;
  const rInner = size * 0.285;
  const cornerR = size * 0.22;
  const pad = size * 0.06;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      // Rounded-rect alpha mask for macOS icon squircle feel.
      const dx = Math.max(0, Math.abs(x - cx) - (size / 2 - pad - cornerR));
      const dy = Math.max(0, Math.abs(y - cy) - (size / 2 - pad - cornerR));
      const cornerDist = Math.hypot(dx, dy);
      if (cornerDist > cornerR) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      const dist = Math.hypot(x - cx, y - cy);
      // Subtle radial obsidian gradient.
      const g = Math.max(0, 1 - dist / (size * 0.72));
      let r = Math.round(14 + g * 18);
      let gr = Math.round(18 + g * 24);
      let b = Math.round(28 + g * 34);

      // Gold ring + inner diamond/portal emblem.
      const onRing = dist >= rInner && dist <= rOuter;
      const diamond = Math.abs(x - cx) * 1.15 + Math.abs(y - cy) * 0.85;
      const onDiamond = diamond <= size * 0.17 && diamond >= size * 0.115;
      const onCore = dist <= size * 0.055;
      if (onRing || onDiamond || onCore) {
        r = 228;
        gr = 186;
        b = 104;
      }

      raw[px] = r;
      raw[px + 1] = gr;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = deflateSync(raw, { level: 6 });

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildIcns(destIcns) {
  const work = mkdtempSync(join(tmpdir(), 'museum-icon-'));
  try {
    const basePng = join(work, 'icon_1024.png');
    const iconset = join(work, 'AppIcon.iconset');
    mkdirSync(iconset, { recursive: true });
    writeFileSync(basePng, generateIconPng(1024));

    const sizes = [
      ['icon_16x16.png', 16],
      ['icon_16x16@2x.png', 32],
      ['icon_32x32.png', 32],
      ['icon_32x32@2x.png', 64],
      ['icon_128x128.png', 128],
      ['icon_128x128@2x.png', 256],
      ['icon_256x256.png', 256],
      ['icon_256x256@2x.png', 512],
      ['icon_512x512.png', 512],
      ['icon_512x512@2x.png', 1024],
    ];
    for (const [name, px] of sizes) {
      execFileSync('sips', ['-z', String(px), String(px), basePng, '--out', join(iconset, name)], {
        stdio: 'ignore',
      });
    }
    execFileSync('iconutil', ['-c', 'icns', iconset, '-o', destIcns], { stdio: 'inherit' });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleIdentifier</key>
  <string>${BUNDLE_ID}</string>
  <key>CFBundleVersion</key>
  <string>1.0.0</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>museum-of-me-launcher</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
`;

const SERVE_MJS = `#!/usr/bin/env node
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('./app', import.meta.url)));
const HOST = '127.0.0.1';
const readyIdx = process.argv.indexOf('--ready-file');
const readyFile = readyIdx >= 0 ? process.argv[readyIdx + 1] : null;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end('Method Not Allowed');
    return;
  }
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let rel = urlPath.replace(/^\\/+/, '');
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  const target = resolve(ROOT, rel);
  if (target !== ROOT && !target.startsWith(ROOT + sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  let filePath = target;
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    const withIndex = join(filePath, 'index.html');
    if (existsSync(withIndex)) filePath = withIndex;
    else {
      res.writeHead(404).end('Not Found');
      return;
    }
  }
  const stat = statSync(filePath);
  const contentType = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range;
  if (range && range.startsWith('bytes=')) {
    const [startStr, endStr] = range.slice(6).split('-');
    const start = Number(startStr);
    const end = endStr ? Math.min(Number(endStr), stat.size - 1) : stat.size - 1;
    if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start <= end) {
      res.writeHead(206, {
        'Content-Type': contentType,
        'Content-Range': \`bytes \${start}-\${end}/\${stat.size}\`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
        'Cache-Control': 'no-cache',
      });
      if (req.method === 'HEAD') res.end();
      else createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
  }
  res.writeHead(200, {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(stat.size),
    'Cache-Control': rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(filePath).pipe(res);
});

server.listen(0, HOST, () => {
  const addr = server.address();
  const url = \`http://\${HOST}:\${addr.port}/\`;
  if (readyFile) writeFileSync(readyFile, url, 'utf8');
  console.log(\`READY \${url}\`);
});
`;

const LAUNCHER_SH = `#!/bin/zsh
set -euo pipefail

RESOURCES_DIR="$(cd "$(dirname "$0")/../Resources" && pwd)"
NODE_BIN="$(command -v node || true)"
if [[ -z "$NODE_BIN" ]]; then
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node; do
    if [[ -x "$candidate" ]]; then
      NODE_BIN="$candidate"
      break
    fi
  done
fi

if [[ -z "$NODE_BIN" ]]; then
  osascript -e 'display alert "Node.js is required" message "Could not find node on PATH or in /opt/homebrew/bin/node."'
  exit 1
fi

BROWSER_BIN=""
for candidate in \
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
do
  if [[ -x "$candidate" ]]; then
    BROWSER_BIN="$candidate"
    break
  fi
done

if [[ -z "$BROWSER_BIN" ]]; then
  osascript -e 'display alert "Browser not found" message "Install Brave Browser or Google Chrome to launch Museum of Me."'
  exit 1
fi

READY_FILE="$(mktemp /tmp/museum-of-me-url.XXXXXX)"
rm -f "$READY_FILE"
"$NODE_BIN" "$RESOURCES_DIR/serve-museum.mjs" --ready-file "$READY_FILE" >/dev/null 2>&1 &
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
  rm -f "$READY_FILE"
}
trap cleanup EXIT INT TERM

URL=""
for _ in {1..100}; do
  if [[ -s "$READY_FILE" ]]; then
    URL="$(cat "$READY_FILE")"
    break
  fi
  sleep 0.1
done

if [[ -z "$URL" ]]; then
  osascript -e 'display alert "Museum of Me failed to start" message "The local server did not report a URL in time."'
  exit 1
fi

PROFILE_DIR="$HOME/Library/Application Support/Museum of Me/profile"
mkdir -p "$PROFILE_DIR"
rm -rf \
  "$PROFILE_DIR/Default/Local Storage" \
  "$PROFILE_DIR/Default/Session Storage" \
  "$PROFILE_DIR/Default/IndexedDB" \
  "$PROFILE_DIR/Default/Cookies" \
  "$PROFILE_DIR/Default/Cookies-journal"

"$BROWSER_BIN" \
  --app="$URL" \
  --user-data-dir="$PROFILE_DIR" \
  --no-first-run \
  --no-default-browser-check \
  --enable-gpu-rasterization \
  --enable-zero-copy \
  --ignore-gpu-blocklist \
  --use-angle=metal \
  --disable-background-timer-throttling \
  --disable-renderer-backgrounding \
  --new-window
`;

if (!skipBuild || !existsSync(join(DIST_DIR, 'index.html'))) {
  console.log('Building Museum of Me with VITE_POCKET_REHEARSAL=1 VITE_ZERO_SAVED_DATA=1...');
  run('npm', ['run', 'build'], {
    cwd: ROOT,
    env: {
      ...process.env,
      VITE_POCKET_REHEARSAL: '1',
      VITE_ZERO_SAVED_DATA: '1',
    },
  });
}

const stageDir = mkdtempSync(join(tmpdir(), 'museum-app-stage-'));
try {
  const appRoot = join(stageDir, `${APP_NAME}.app`);
  const macosDir = join(appRoot, 'Contents', 'MacOS');
  const resDir = join(appRoot, 'Contents', 'Resources');
  mkdirSync(macosDir, { recursive: true });
  mkdirSync(resDir, { recursive: true });

  writeFileSync(join(appRoot, 'Contents', 'Info.plist'), INFO_PLIST, 'utf8');
  writeFileSync(join(resDir, 'serve-museum.mjs'), SERVE_MJS, 'utf8');
  chmodSync(join(resDir, 'serve-museum.mjs'), 0o755);

  const launcherPath = join(macosDir, 'museum-of-me-launcher');
  writeFileSync(launcherPath, LAUNCHER_SH, 'utf8');
  chmodSync(launcherPath, 0o755);

  buildIcns(join(resDir, 'AppIcon.icns'));
  cpSync(DIST_DIR, join(resDir, 'app'), { recursive: true });

  rmSync(DEST_APP, { recursive: true, force: true });
  cpSync(appRoot, DEST_APP, { recursive: true });
  chmodSync(join(DEST_APP, 'Contents', 'MacOS', 'museum-of-me-launcher'), 0o755);
  chmodSync(join(DEST_APP, 'Contents', 'Resources', 'serve-museum.mjs'), 0o755);
  console.log(`Installed ${DEST_APP}`);
} finally {
  rmSync(stageDir, { recursive: true, force: true });
}

if (pinDock) {
  let existing = '';
  try {
    existing = execFileSync('defaults', ['read', 'com.apple.dock', 'persistent-apps'], {
      encoding: 'utf8',
    });
  } catch {
    existing = '';
  }
  if (!existing.includes('Museum%20of%20Me.app') && !existing.includes('Museum of Me.app')) {
    execFileSync('defaults', [
      'write',
      'com.apple.dock',
      'persistent-apps',
      '-array-add',
      `<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>file:///Applications/Museum%20of%20Me.app/</string><key>_CFURLStringType</key><integer>15</integer></dict></dict></dict>`,
    ]);
    console.log('Pinned Museum of Me.app to Dock');
  } else {
    console.log('Museum of Me.app already pinned to Dock; refreshing icon');
  }
  execFileSync('touch', [DEST_APP]);
  execFileSync('killall', ['Dock']);
}
