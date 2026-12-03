import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createPackage } from '@electron/asar';
import { inject } from 'postject';
import { createICO, HERMITE } from 'png2icons';
import * as resedit from 'resedit';
import * as peLibrary from 'pe-library';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const NEUTRALINO_VERSION = 'v6.10.0';
const NEUTRALINO_ZIP_URL = `https://github.com/neutralinojs/neutralinojs/releases/download/${NEUTRALINO_VERSION}/neutralinojs-${NEUTRALINO_VERSION}.zip`;
const TMP_ZIP_PATH = path.join(os.tmpdir(), 'neutralinojs-win.zip');

const PORTABLE_CONFIG_DIR = path.join(ROOT_DIR, 'portable');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORTABLE_OUT_DIR = path.join(ROOT_DIR, 'release', 'TGSGE-Portable');
const TARGET_EXE_PATH = path.join(PORTABLE_OUT_DIR, 'TGSGE.exe');

const RESOURCE_NAME_EMBEDDED = 'NEUTRALINOJS_RESOURCES_NEU';
const SENTINEL_FUSE = 'POSTJECT_SENTINEL_fce680ab2cc467b6e072b8b5df1996b2';
const EN_US = 1033;

// --- Zero-dependency 256x256 RGBA PNG icon generator ---
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateTgsgeIconPng(outPath) {
  const size = 256;
  const raw = Buffer.alloc(size * (1 + size * 4));

  const setPixel = (x, y, r, g, b, a = 255) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = y * (1 + size * 4) + 1 + x * 4;
    raw[idx] = r;
    raw[idx + 1] = g;
    raw[idx + 2] = b;
    raw[idx + 3] = a;
  };

  const blendPixel = (x, y, r, g, b, alpha) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = y * (1 + size * 4) + 1 + x * 4;
    const a = alpha / 255;
    raw[idx] = Math.round(raw[idx] * (1 - a) + r * a);
    raw[idx + 1] = Math.round(raw[idx + 1] * (1 - a) + g * a);
    raw[idx + 2] = Math.round(raw[idx + 2] * (1 - a) + b * a);
  };

  const radius = 44;
  const pad = 8;
  for (let y = 0; y < size; y++) {
    raw[y * (1 + size * 4)] = 0;
    for (let x = 0; x < size; x++) {
      const cx = Math.min(Math.max(x, pad + radius), size - 1 - pad - radius);
      const cy = Math.min(Math.max(y, pad + radius), size - 1 - pad - radius);
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= radius) {
        const t = y / size;
        let r = Math.round(31 * (1 - t) + 17 * t);
        let g = Math.round(41 * (1 - t) + 24 * t);
        let b = Math.round(55 * (1 - t) + 39 * t);

        if (dist >= radius - 5) {
          r = 38;
          g = 128;
          b = 235;
        }
        setPixel(x, y, r, g, b, 255);
      } else {
        setPixel(x, y, 0, 0, 0, 0);
      }
    }
  }

  const drawRect = (x0, y0, w, h, r, g, b, alpha = 255) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        blendPixel(x, y, r, g, b, alpha);
      }
    }
  };

  const drawCircle = (cx, cy, rad, r, g, b) => {
    for (let y = cy - rad; y <= cy + rad; y++) {
      for (let x = cx - rad; x <= cx + rad; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rad ** 2) {
          setPixel(x, y, r, g, b, 255);
        }
      }
    }
  };

  for (let i = 0; i <= 400; i++) {
    const t = i / 400;
    const p0x = 112, p0y = 92;
    const p1x = 152, p1y = 92;
    const p2x = 104, p2y = 166;
    const p3x = 144, p3y = 166;
    const mt = 1 - t;
    const x = Math.round(mt ** 3 * p0x + 3 * mt ** 2 * t * p1x + 3 * mt * t ** 2 * p2x + t ** 3 * p3x);
    const y = Math.round(mt ** 3 * p0y + 3 * mt ** 2 * t * p1y + 3 * mt * t ** 2 * p2y + t ** 3 * p3y);
    drawCircle(x, y, 4, 56, 189, 248);
  }

  drawRect(44, 54, 72, 54, 30, 41, 59, 255);
  drawRect(44, 54, 72, 16, 16, 185, 129, 255);
  drawCircle(112, 92, 7, 255, 255, 255);

  drawRect(140, 128, 72, 56, 30, 41, 59, 255);
  drawRect(140, 128, 72, 16, 38, 128, 235, 255);
  drawCircle(144, 166, 7, 255, 255, 255);

  drawCircle(198, 62, 10, 245, 158, 11);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  fs.writeFileSync(outPath, png);
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function patchWindowsMetadataAndIcon(exePath, iconPngPath) {
  const pngBuf = fs.readFileSync(iconPngPath);
  const icoBuf = createICO(pngBuf, HERMITE, 0, true, true);
  if (!icoBuf) {
    throw new Error('Failed to convert icon.png to .ico buffer');
  }

  const exe = peLibrary.NtExecutable.from(fs.readFileSync(exePath));
  const res = peLibrary.NtExecutableResource.from(exe);

  const iconFile = resedit.Data.IconFile.from(icoBuf);
  resedit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    0,
    EN_US,
    iconFile.icons.map((i) => i.data)
  );

  const vi = resedit.Resource.VersionInfo.createEmpty();
  vi.setFileVersion(1, 0, 0, 0, EN_US);
  vi.setProductVersion(1, 0, 0, 0, EN_US);
  vi.setStringValues(
    { lang: EN_US, codepage: 1200 },
    {
      CompanyName: 'TGSGE',
      FileDescription: 'The Gambler Story Graph Editor (TGSGE) - Portable',
      ProductName: 'The Gambler Story Graph Editor (TGSGE)',
      ProductVersion: '1.0.0',
      FileVersion: '1.0.0',
      InternalName: 'TGSGE',
      OriginalFilename: 'TGSGE.exe',
      LegalCopyright: `Copyright © ${new Date().getFullYear()} TGSGE`,
    }
  );
  vi.outputToResourceEntries(res.entries);

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
}

async function run() {
  console.log('[TGSGE Portable] 1/5 Building production frontend bundle...');
  execSync('npm run build', { cwd: ROOT_DIR, stdio: 'inherit' });

  console.log('[TGSGE Portable] 2/5 Generating application icon...');
  fs.mkdirSync(PORTABLE_CONFIG_DIR, { recursive: true });
  const iconPath = path.join(PORTABLE_CONFIG_DIR, 'icon.png');
  generateTgsgeIconPng(iconPath);

  console.log('[TGSGE Portable] 3/5 Packing offline resources bundle (ASAR)...');
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tgsge-stage-'));
  const neuBundlePath = path.join(os.tmpdir(), `tgsge-resources-${Date.now()}.neu`);

  try {
    fs.copyFileSync(
      path.join(PORTABLE_CONFIG_DIR, 'neutralino.config.json'),
      path.join(stageDir, 'neutralino.config.json')
    );
    fs.copyFileSync(iconPath, path.join(stageDir, 'icon.png'));
    copyDirRecursive(DIST_DIR, path.join(stageDir, 'dist'));

    await createPackage(stageDir, neuBundlePath);
    const resourceData = fs.readFileSync(neuBundlePath);

    console.log('[TGSGE Portable] 4/5 Preparing lightweight Windows x64 runtime...');
    if (!fs.existsSync(TMP_ZIP_PATH)) {
      console.log(`[TGSGE Portable] Downloading ${NEUTRALINO_ZIP_URL}...`);
      execSync(`curl -fL --retry 3 -o "${TMP_ZIP_PATH}" "${NEUTRALINO_ZIP_URL}"`, {
        stdio: 'inherit',
      });
    }

    fs.rmSync(PORTABLE_OUT_DIR, { recursive: true, force: true });
    fs.mkdirSync(PORTABLE_OUT_DIR, { recursive: true });

    const extractTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tgsge-neu-bin-'));
    try {
      if (process.platform === 'win32') {
        execSync(
          `powershell -NoProfile -Command "Expand-Archive -Force '${TMP_ZIP_PATH}' '${extractTmpDir}'"`,
          { stdio: 'inherit' }
        );
      } else {
        execSync(`unzip -q -o "${TMP_ZIP_PATH}" neutralino-win_x64.exe -d "${extractTmpDir}"`, {
          stdio: 'inherit',
        });
      }
      fs.copyFileSync(path.join(extractTmpDir, 'neutralino-win_x64.exe'), TARGET_EXE_PATH);
    } finally {
      fs.rmSync(extractTmpDir, { recursive: true, force: true });
    }

    console.log('[TGSGE Portable] 5/5 Embedding offline app & icon into single TGSGE.exe...');
    await inject(TARGET_EXE_PATH, RESOURCE_NAME_EMBEDDED, resourceData, {
      overwrite: true,
      sentinelFuse: SENTINEL_FUSE,
    });

    patchWindowsMetadataAndIcon(TARGET_EXE_PATH, iconPath);

    // Verify embedded PE integrity
    const finalBuf = fs.readFileSync(TARGET_EXE_PATH);
    if (!finalBuf.includes(Buffer.from(`${SENTINEL_FUSE}:1`, 'ascii'))) {
      throw new Error('Embedded resource sentinel fuse verification failed');
    }
    const verifyExe = peLibrary.NtExecutable.from(finalBuf);
    const verifyRes = peLibrary.NtExecutableResource.from(verifyExe);
    const hasEmbeddedNeu = verifyRes.entries.some(
      (e) => e.type === 10 && e.id === RESOURCE_NAME_EMBEDDED && e.bin.byteLength === resourceData.length
    );
    if (!hasEmbeddedNeu) {
      throw new Error('Embedded NEUTRALINOJS_RESOURCES_NEU PE resource verification failed');
    }

    const readmeContent = `The Gambler Story Graph Editor (TGSGE) - Windows Portable Edition
================================================================

راهنمای اجرای سریع (فارسی):
1. فایل TGSGE.exe یک نسخه پرتابل تک‌فایلی و مستقل است (تمام رابط کاربری، فونت‌های آفلاین و منطق برنامه داخل همین یک فایل قرار دارند).
2. برای اجرا، کافی است روی TGSGE.exe دوبار کلیک کنید — نیازی به نصب، Node.js، npm، ترمینال یا اینترنت نیست.
3. فایل TGSGE.exe را می‌توانید مستقیماً در دسکتاپ، فلش مموری یا هر پوشه دلخواهی جابجا کنید.

Quick Start (English):
1. TGSGE.exe is a self-contained single-file Windows Portable executable (Windows 10/11 x64).
2. Double-click TGSGE.exe to launch — no installation, Node.js, npm, terminal, or internet required.
`;
    fs.writeFileSync(path.join(PORTABLE_OUT_DIR, 'README-PORTABLE.txt'), readmeContent, 'utf8');

    const mb = (finalBuf.length / (1024 * 1024)).toFixed(2);
    console.log(`[TGSGE Portable] Done! Single-file executable ready: ${TARGET_EXE_PATH} (${mb} MB)`);
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
    fs.rmSync(neuBundlePath, { force: true });
  }
}

run().catch((err) => {
  console.error('[TGSGE Portable] Build failed:', err);
  process.exit(1);
});
