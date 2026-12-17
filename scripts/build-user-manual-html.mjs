// Builds docs/Manual/USER_MANUAL.html from docs/Manual/USER_MANUAL.md (no dependencies).
// Run: npm run docs:user-manual   — edit the .md, never the generated .html.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "docs/Manual/USER_MANUAL.md");
const out = join(root, "docs/Manual/USER_MANUAL.html");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function inline(text) {
  let s = esc(text);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => {
    const h = href.replace(/\.md(#|$)/, ".html$1");
    return `<a href="${h}">${t}</a>`;
  });
  return s;
}

const lines = readFileSync(src, "utf8").replace(/\r\n/g, "\n").split("\n");
const html = [];
const toc = [];
let i = 0;
let list = null; // "ul" | "ol"
const closeList = () => {
  if (list) html.push(`</${list}>`);
  list = null;
};

while (i < lines.length) {
  const line = lines[i];
  if (/^```/.test(line)) {
    closeList();
    const buf = [];
    i++;
    while (i < lines.length && !/^```/.test(lines[i])) buf.push(esc(lines[i++]));
    html.push(`<pre><code>${buf.join("\n")}</code></pre>`);
    i++;
    continue;
  }
  const h = line.match(/^(#{1,4})\s+(.*)$/);
  if (h) {
    closeList();
    const level = h[1].length;
    const text = inline(h[2]);
    const id = slug(h[2]);
    if (level === 2 || level === 3) toc.push({ level, id, text });
    html.push(`<h${level} id="${id}">${text}</h${level}>`);
    i++;
    continue;
  }
  if (/^\|/.test(line)) {
    closeList();
    const rows = [];
    while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
    const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    const [head, , ...body] = rows;
    html.push("<table><thead><tr>" + cells(head).map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>");
    for (const r of body) html.push("<tr>" + cells(r).map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>");
    html.push("</tbody></table>");
    continue;
  }
  if (/^>\s?/.test(line)) {
    closeList();
    html.push(`<blockquote>${inline(line.replace(/^>\s?/, ""))}</blockquote>`);
    i++;
    continue;
  }
  if (/^---+\s*$/.test(line)) {
    closeList();
    html.push("<hr>");
    i++;
    continue;
  }
  const li = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
  if (li) {
    const kind = /\d/.test(li[2]) ? "ol" : "ul";
    if (list !== kind) {
      closeList();
      html.push(`<${kind}>`);
      list = kind;
    }
    html.push(`<li${li[1].length ? ' class="sub"' : ""}>${inline(li[3])}</li>`);
    i++;
    continue;
  }
  if (!line.trim()) {
    closeList();
    i++;
    continue;
  }
  closeList();
  const para = [line];
  i++;
  while (i < lines.length && lines[i].trim() && !/^(#|\||```|>|---|\s*([-*]|\d+\.)\s)/.test(lines[i])) para.push(lines[i++]);
  html.push(`<p>${inline(para.join(" "))}</p>`);
}
closeList();

const tocHtml = toc
  .map((t) => `<li class="l${t.level}"><a href="#${t.id}">${t.text}</a></li>`)
  .join("\n");

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hearth — User Manual</title>
<!-- GENERATED from USER_MANUAL.md by scripts/build-user-manual-html.mjs. Do not edit by hand. -->
<style>
  :root { --ink:#1C2A26; --muted:#52635E; --line:#E7E0D3; --bg:#FAF7F2; --accent:#D97706; }
  * { box-sizing: border-box; }
  body { margin:0; font:16px/1.65 system-ui, -apple-system, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  .wrap { display:grid; grid-template-columns: 260px 1fr; max-width:1200px; margin:0 auto; }
  nav { position:sticky; top:0; height:100vh; overflow:auto; padding:24px 16px; border-right:1px solid var(--line); background:#fff; }
  nav h2 { font-size:13px; text-transform:uppercase; letter-spacing:.12em; color:var(--muted); margin:0 0 12px; }
  nav ul { list-style:none; padding:0; margin:0; }
  nav li { margin:2px 0; } nav li.l3 { padding-left:14px; font-size:14px; }
  nav a { color:var(--ink); text-decoration:none; } nav a:hover { color:var(--accent); }
  main { padding:32px 40px 80px; min-width:0; }
  h1 { font-family: Georgia, serif; font-size:2.2rem; margin-top:0; }
  h2 { font-family: Georgia, serif; border-top:1px solid var(--line); padding-top:24px; margin-top:36px; }
  h3 { margin-top:28px; }
  code { background:#F1ECE3; padding:1px 5px; border-radius:4px; font-size:.92em; }
  pre { background:#1C2A26; color:#FAF7F2; padding:14px; border-radius:10px; overflow:auto; }
  pre code { background:none; color:inherit; }
  table { border-collapse:collapse; width:100%; margin:12px 0; background:#fff; border-radius:10px; overflow:hidden; display:block; overflow-x:auto; }
  th, td { border:1px solid var(--line); padding:8px 12px; text-align:left; vertical-align:top; }
  th { background:#F5F0E7; }
  blockquote { margin:12px 0; padding:10px 14px; border-left:4px solid var(--accent); background:#FFF7EB; border-radius:6px; }
  li.sub { margin-left:18px; }
  hr { border:0; border-top:1px solid var(--line); margin:28px 0; }
  @media (max-width: 820px) { .wrap { display:block; } nav { position:static; height:auto; border-right:0; border-bottom:1px solid var(--line); } main { padding:20px; } }
  @media print { nav { display:none; } .wrap { display:block; } body { background:#fff; } }
</style>
</head>
<body>
<div class="wrap">
<nav aria-label="Contents"><h2>Contents</h2><ul>
${tocHtml}
</ul></nav>
<main>
${html.join("\n")}
</main>
</div>
</body>
</html>
`;

writeFileSync(out, page);
console.log(`Wrote ${out} (${toc.length} sections)`);
