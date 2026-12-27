export const PREVIEWABLE = ['html', 'css', 'javascript'];

const shell = (body) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui,sans-serif;margin:16px;background:#fff;color:#111}#out{white-space:pre-wrap;font:13px monospace;direction:ltr}</style>${body}`;

const closing = (code, tag) => code.replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1');

export function previewPage({ language, code }) {
  if (language === 'html') return code;
  if (language === 'css') {
    return shell(`<style>${closing(code, 'style')}</style>
<h1>Heading</h1><p>Paragraph with a <a href="#">link</a>.</p><button class="btn button">Button</button> <input placeholder="Input">
<div class="card box container"><h2>Card</h2><p>Content</p></div><ul><li>One</li><li>Two</li></ul>`);
  }
  return shell(`<div id="app"></div><div id="out"></div><script>
for (const kind of ['log','info','warn','error']) console[kind] = (...a) => out.textContent += a.map(v => typeof v === 'object' ? JSON.stringify(v) : String(v)).join(' ') + '\\n';
onerror = (m) => console.error(m);
</script><script type="module">${closing(code, 'script')}</script>`);
}
