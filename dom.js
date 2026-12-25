export const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = el("div", { className: "confetti", ariaHidden: "true" });
  for (let i = 0; i < 60; i++) {
    const bit = el("i");
    bit.style.cssText = `left: ${Math.random() * 100}%; background: hsl(${Math.random() * 360} 85% 60%); animation-delay: ${Math.random() * 0.6}s`;
    box.append(bit);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3200);
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  el("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
