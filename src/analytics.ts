// Google Analytics 4 with Consent Mode v2. Only runs in a production build that has VITE_GA_ID.
// Basic mode: nothing from Google is loaded or sent until the visitor accepts. The choice can be
// changed at any time from the footer button marked with `data-consent`. Imported only by the
// client entry, never by the prerender (it touches window and document at load time).
import "./home/consent.css";

type Choice = "granted" | "denied";

const CONSENT_KEY = "pp-consent";
const gaId = import.meta.env.VITE_GA_ID?.trim();
const enabled = import.meta.env.PROD && Boolean(gaId);

const readChoice = (): Choice | null => {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
};

const saveChoice = (choice: Choice) => {
  try {
    localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    // Private mode or blocked storage: the choice lasts only for this visit.
  }
};

/** Removes the GA cookies when consent is withdrawn (set on the host and on the parent domain). */
const clearGaCookies = () => {
  const host = location.hostname;
  const domains = ["", host, `.${host}`, `.${host.replace(/^www\./, "")}`];
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.split("=")[0]?.trim();
    if (!name || !/^_ga(_|$)/.test(name)) continue;
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ""}`;
    }
  }
};

let banner: HTMLElement | null = null;

let started = false;
let granted = false;

/** Loads gtag.js. Only called after consent; the `config` call sends the page_view. */
const startGa = (id: string) => {
  started = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js expects the `arguments` object itself, not an array.
    window.dataLayer.push(arguments);
  };
  window.gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "granted",
  });
  window.gtag("js", new Date());
  window.gtag("config", id);

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
};

const applyChoice = (choice: Choice) => {
  saveChoice(choice);
  if (!gaId) return;
  const wasGranted = granted;
  granted = choice === "granted";
  // Official opt-out switch: stops an already loaded tag from sending anything on this page.
  Object.assign(window, { [`ga-disable-${gaId}`]: !granted });
  if (started) {
    window.gtag("consent", "update", { analytics_storage: choice });
    // Accepting again after a refusal on the same page: count this visit now, as on the first accept.
    if (granted && !wasGranted) window.gtag("event", "page_view");
  } else if (granted) startGa(gaId);
  if (!granted) clearGaCookies();
};

const showBanner = (returnFocus?: HTMLElement) => {
  if (banner) {
    banner.querySelector("button")?.focus();
    return;
  }
  banner = document.createElement("section");
  banner.className = "pp-consent";
  banner.setAttribute("aria-label", "Privacidade e cookies");

  const text = document.createElement("p");
  text.textContent =
    "Usamos o Google Analytics para entender, de forma agregada, como o site é usado. Nada é enviado ao Google antes de você aceitar, e você pode mudar a escolha quando quiser em Privacidade e cookies, no rodapé.";

  const actions = document.createElement("div");
  const button = (label: string, choice: Choice) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.dataset["choice"] = choice;
    element.addEventListener("click", () => {
      applyChoice(choice);
      banner?.remove();
      banner = null;
      returnFocus?.focus();
    });
    return element;
  };
  actions.append(button("Recusar", "denied"), button("Aceitar", "granted"));

  banner.append(text, actions);
  document.body.append(banner);
  if (returnFocus) banner.querySelector("button")?.focus();
};

if (enabled && gaId) {
  const choice = readChoice();
  if (choice === "granted") applyChoice(choice);
  // Leftovers from an earlier visit that accepted (or from an older version of this script).
  if (choice === "denied") clearGaCookies();
  if (!choice) showBanner();
  document.addEventListener("click", (event) => {
    const trigger = (event.target as Element | null)?.closest?.<HTMLElement>("[data-consent]");
    if (trigger) showBanner(trigger);
  });
}

export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  if (granted) window.gtag("event", name, params);
}
