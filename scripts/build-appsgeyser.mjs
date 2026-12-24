import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'appsgeyser');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run "npm run build" first.');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const distTemplatePath = path.join(distDir, 'index.template.html');
const distIndexPath = path.join(distDir, 'index.html');
const entryHtmlPath = fs.existsSync(distTemplatePath) ? distTemplatePath : distIndexPath;
let html = fs.readFileSync(entryHtmlPath, 'utf8');

// Remove external manifest and font links in standalone single-file HTML to avoid CORS, offline, or sandbox link errors
html = html.replace(/[ \t]*<link\s+[^>]*rel="(?:manifest|preconnect)"[^>]*\/?>[ \t]*\r?\n?/gi, '');
html = html.replace(/[ \t]*<link\s+[^>]*href="https:\/\/fonts\.googleapis\.com[^"]*"[^>]*\/?>[ \t]*\r?\n?/gi, '');

// Inline stylesheet links using a replacer function so special "$" sequences are never interpreted
html = html.replace(
  /<link\s+[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*\/?>/gi,
  (match, href) => {
    if (/^https?:\/\//i.test(href)) return match;
    const rel = href.replace(/^\.\//, '');
    const cssPath = path.join(distDir, rel);
    if (!fs.existsSync(cssPath)) return match;
    const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `\n    <!-- Pure Modern CSS (All App Styles Combined) -->\n    <style>${css}</style>\n`;
  }
);

// Inline JS bundles as classic <script> tags placed cleanly before </body>
// Using classic <script> avoids type="module" restrictions in file://, srcdoc, and older Android WebViews
const inlinedScripts = [];
const scriptSizes = [];
html = html.replace(
  /<script\b[^>]*src="([^"]+)"[^>]*><\/script>/gi,
  (match, src) => {
    if (/^https?:\/\//i.test(src)) return match;
    const rel = src.replace(/^\.\//, '');
    const jsPath = path.join(distDir, rel);
    if (!fs.existsSync(jsPath)) return match;

    const rawJs = fs.readFileSync(jsPath, 'utf8');

    // Validate JS parses cleanly as a classic (non-module) script; this accurately rejects real import/export/import.meta syntax
    try {
      new vm.Script(rawJs, { filename: rel });
    } catch (err) {
      console.error(`Classic script syntax check failed for ${src}:`, err);
      process.exit(1);
    }

    // Escape closing script tags and HTML comment openers safely for inline HTML embedding
    const safeJs = rawJs
      .replace(/<\/script/gi, '<\\/script')
      .replace(/<!--/g, '<\\!--');

    scriptSizes.push({ src, rawLength: rawJs.length, safeLength: safeJs.length });
    inlinedScripts.push(`    <!-- ChatBC Application Code (All JS Combined) -->\n    <script>${safeJs}</script>`);
    return '';
  }
);

if (inlinedScripts.length === 0) {
  console.error('No local script bundles were found to inline from dist HTML.');
  process.exit(1);
}

// Lightweight boot fallback so a broken WebView shows a clear message instead of a blank white screen
const bootErrorGuard = `    <!-- Boot Safety Guard -->\n    <script>(function(){window.addEventListener('error',function(e){var r=document.getElementById('root');if(r&&!r.hasChildNodes()){r.innerHTML='<div style="font-family:sans-serif;padding:24px;max-width:420px;margin:48px auto;text-align:center;color:#0f172a"><h2 style="margin:0 0 8px">ChatBC</h2><p style="margin:0;color:#475569;font-size:14px">'+(e&&e.message?String(e.message).replace(/</g,'&lt;'):'Unable to render preview.')+'</p></div>';}});})();</script>`;

// Use a replacer function so "$", "$$", "$&", "$`" in minified JS are preserved byte-for-byte
const bodyInjection = `\n${bootErrorGuard}\n${inlinedScripts.join('\n')}\n  </body>`;
if (html.includes('</body>')) {
  html = html.replace('</body>', () => bodyInjection);
} else {
  html += `\n${bootErrorGuard}\n${inlinedScripts.join('\n')}`;
}

// Inline SVG favicon and apple-touch-icon safely as data URIs
const iconPath = path.join(distDir, 'icon.svg');
if (fs.existsSync(iconPath)) {
  const iconSvg = fs.readFileSync(iconPath, 'utf8');
  const iconDataUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent(iconSvg);
  html = html.replace(/href="\.\/icon\.svg"/gi, () => `href="${iconDataUrl}"`);
  fs.copyFileSync(iconPath, path.join(outDir, 'icon.svg'));
}

const manifestPath = path.join(distDir, 'manifest.webmanifest');
if (fs.existsSync(manifestPath)) {
  fs.copyFileSync(manifestPath, path.join(outDir, 'manifest.webmanifest'));
}

const outHtml = path.join(outDir, 'index.html');
fs.writeFileSync(outHtml, html, 'utf8');

const publicDir = path.join(root, 'public');
if (fs.existsSync(publicDir)) {
  fs.writeFileSync(path.join(publicDir, 'chatbc.html'), html, 'utf8');
}

// Also replace root index.html with the verified all-in-one single-file HTML preview when requested via --write-root
if (process.argv.includes('--write-root')) {
  fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
}

// Sanity-check every script tag in the generated HTML parses cleanly without corruption
const generatedScripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
for (const [idx, m] of generatedScripts.entries()) {
  try {
    new vm.Script(m[1], { filename: `appsgeyser-script-${idx}.js` });
  } catch (err) {
    console.error(`Generated inline script #${idx} failed syntax check:`, err);
    process.exit(1);
  }
}

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
const totalRawJs = scriptSizes.reduce((sum, s) => sum + s.rawLength, 0);
console.log(
  `Built standalone all-in-one HTML: appsgeyser/index.html (${sizeKb} KB, JS ${(totalRawJs / 1024).toFixed(1)} KB, ${generatedScripts.length} verified inline scripts)` +
    (process.argv.includes('--write-root') ? ' + updated root index.html' : '')
);


