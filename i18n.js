// Interface texts. To add a language, copy "en", translate it and add it to TEXTS.
const en = {
  lead: "Your GitHub achievements, as progress bars.",
  user: "GitHub username", check: "See my progress", copy: "Copy link", copied: "Link copied.",
  blocked: "Copy it from the address bar: this browser blocked the button.",
  checking: "Checking…", invalid: "Type a valid GitHub username.", missing: "That user does not exist.",
  offline: "Could not reach GitHub. Check your connection.",
  limit: "GitHub's hourly limit was reached. Try again later.", failed: "GitHub returned an error. Try again later.",
  foot: "Pull requests and stars come from GitHub's public API. The rest is not public, so type your own count: it stays in this browser. Not affiliated with GitHub.",
  tiers: { Base: "Base", Bronze: "Bronze", Silver: "Silver", Gold: "Gold" },
  near: "Closest first",
  hide: "Hide unlocked",
  all: "Every tier unlocked.", unlocked: "Unlocked!",
  has: (tier) => `${tier} unlocked. `,
  left: (percent, n, tier) => `${percent}%, ${n} to go${tier && ` for ${tier}`}`,
  progress: (user) => `Progress for ${user}`,
  count: (name) => `${name} count`,
  total: (n, all) => `${n} of ${all} unlocked`,
  how: {},
};

const es = {
  lead: "Tus logros de GitHub, en barras.",
  user: "Usuario de GitHub", check: "Ver mi progreso", copy: "Copiar enlace", copied: "Enlace copiado.",
  blocked: "Cópialo de la barra de direcciones: este navegador ha bloqueado el botón.",
  checking: "Consultando…", invalid: "Escribe un usuario de GitHub válido.", missing: "Ese usuario no existe.",
  offline: "No se pudo conectar con GitHub. Revisa tu conexión.",
  limit: "Se ha llegado al límite de consultas por hora de GitHub. Prueba más tarde.", failed: "GitHub ha devuelto un error. Prueba más tarde.",
  foot: "Los pull requests y las estrellas salen de la API pública de GitHub. El resto no es público, así que escribe tú la cantidad: se queda en este navegador. Sin relación con GitHub.",
  tiers: { Base: "Base", Bronze: "Bronce", Silver: "Plata", Gold: "Oro" },
  near: "Primero lo que tengo más cerca",
  hide: "Ocultar los conseguidos",
  all: "Todos los niveles conseguidos.", unlocked: "¡Conseguido!",
  has: (tier) => `Nivel ${tier.toLowerCase()} conseguido. `,
  left: (percent, n, tier) => `${percent}%, te ${n === 1 ? "falta" : "faltan"} ${n}${tier && ` para ${tier}`}`,
  progress: (user) => `Progreso de ${user}`,
  count: (name) => `Cantidad de ${name}`,
  total: (n, all) => `${n} de ${all} conseguidos`,
  how: {
    "pull-shark": "Consigue que se fusionen tus pull requests",
    starstruck: "Consigue estrellas en un solo repositorio",
    pair: "Firma en coautoría commits de pull requests fusionados",
    "galaxy-brain": "Consigue que acepten tus respuestas en Discussions",
    quickdraw: "Cierra un issue o pull request en menos de 5 minutos",
    yolo: "Fusiona un pull request con una revisión pedida y pendiente",
    sponsor: "Patrocina a alguien con GitHub Sponsors",
    "finishing-touch": "Fusiona pull requests que mejoren una interfaz",
  },
};

export const TEXTS = { en, es };
export const pick = (languages) => languages.map((l) => l.slice(0, 2).toLowerCase()).find((l) => l in TEXTS) || "en";
export const lang = pick(globalThis.navigator?.languages || []);
export const t = TEXTS[lang];
