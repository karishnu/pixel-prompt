const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const outDir = path.resolve(__dirname, '..', 'dist');

async function build() {
    // Ensure output directories exist
    fs.mkdirSync(path.join(outDir, 'content'), { recursive: true });
    fs.mkdirSync(path.join(outDir, 'background'), { recursive: true });
    fs.mkdirSync(path.join(outDir, 'images'), { recursive: true });

    // Bundle content script
    await esbuild.build({
        entryPoints: ['src/content/select-mode.ts'],
        bundle: true,
        outfile: 'dist/content/content.js',
        format: 'iife',
        target: ['chrome90'],
    });

    // Bundle page bridge script (runs in MAIN world)
    await esbuild.build({
        entryPoints: ['src/content/page-bridge.ts'],
        bundle: true,
        outfile: 'dist/content/page-bridge.js',
        format: 'iife',
        target: ['chrome90'],
    });

    // Bundle background service worker
    await esbuild.build({
        entryPoints: ['src/background/service-worker.ts'],
        bundle: true,
        outfile: 'dist/background/service-worker.js',
        format: 'esm',
        target: ['chrome90'],
    });

    // Copy static assets
    fs.copyFileSync('src/manifest.json', 'dist/manifest.json');

    // Copy icons
    const iconsDir = 'src/images';
    if (fs.existsSync(iconsDir)) {
        for (const file of fs.readdirSync(iconsDir)) {
            fs.copyFileSync(path.join(iconsDir, file), path.join(outDir, 'images', file));
        }
    }

    console.log('Build complete! Load dist/ folder in Chrome.');
}

build().catch((err) => {
    console.error(err);
    process.exit(1);
});
