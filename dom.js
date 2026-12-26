export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

const CONFETTI = 60;

export function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = el("div", { className: "confetti", ariaHidden: "true" });
  for (let i = 0; i < CONFETTI; i++) {
    const piece = el("i");
    const left = `left: ${Math.random() * 100}%`;
    const color = `background: hsl(${Math.random() * 360} 85% 60%)`;
    const delay = `animation-delay: ${Math.random() * 0.6}s`;
    piece.style.cssText = [left, color, delay].join("; ");
    box.append(piece);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3200);
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  el("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
