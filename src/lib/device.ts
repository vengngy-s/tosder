export type Theme = "light" | "dark" | "system";
type InstallPrompt = Event & { prompt: () => Promise<unknown> };
declare global { interface Window { tosderInstall?: InstallPrompt | null; tosderTheme?: () => void } }

export const themeKey = "tosder.theme";
const changed = "tosder:device";

/**
 * Runs in <head> before the page is drawn, so a dark page never flashes white.
 * It also keeps the browser's install offer, which can arrive before React is ready.
 */
export const startScript = `(function(){
var dark=matchMedia("(prefers-color-scheme: dark)");
window.tosderTheme=function(){var t=null;try{t=localStorage.getItem("${themeKey}")}catch(e){}
document.documentElement.dataset.theme=t==="dark"||t==="light"?t:dark.matches?"dark":"light"};
tosderTheme();dark.addEventListener("change",tosderTheme);
var tell=function(){dispatchEvent(new Event("${changed}"))};
addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.tosderInstall=e;tell()});
addEventListener("appinstalled",function(){window.tosderInstall=null;tell()});
})()`;

export function onDeviceChange(listener: () => void) {
  const fromOtherTab = () => { window.tosderTheme?.(); listener(); };
  window.addEventListener(changed, listener);
  window.addEventListener("storage", fromOtherTab);
  return () => { window.removeEventListener(changed, listener); window.removeEventListener("storage", fromOtherTab); };
}

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(themeKey);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch { return "system"; }
}

export function saveTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(themeKey);
    else localStorage.setItem(themeKey, theme);
  } catch { /* Private browsing: the choice isn't remembered. */ }
  window.tosderTheme?.();
  window.dispatchEvent(new Event(changed));
}

export type InstallState = "offered" | "manual" | "installed";
export function readInstall(): InstallState {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
  return standalone ? "installed" : window.tosderInstall ? "offered" : "manual";
}

export async function install() {
  const offer = window.tosderInstall;
  if (!offer) return;
  window.tosderInstall = null; // A browser's offer can be used once.
  await offer.prompt();
  window.dispatchEvent(new Event(changed));
}
