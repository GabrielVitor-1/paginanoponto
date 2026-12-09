import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import "./portfolio-carousel.css";

type Project = {
  image: string;
  title: string;
  kind: string;
  text: string;
  /** Glow and accent of the card, light enough to read on the dark page. */
  color: string;
  url: string;
  position: string;
  isNew?: boolean;
};

// Newest work first: the carousel opens on it and lingers longer on the cards marked as new.
const projects: Project[] = [
  {
    image: "vanilla-studio",
    title: "Vanilla Studio",
    kind: "Estética e bem-estar",
    text: "Nove serviços apresentados com calma, cada um com seus detalhes, e agendamento direto pelo WhatsApp.",
    color: "#8fc4a1",
    url: "https://vanilla-studio-nine.vercel.app",
    position: "center top",
    isNew: true,
  },
  {
    image: "tapecaria-finna",
    title: "Tapeçaria Finna",
    kind: "Tapeçaria artesanal",
    text: "Manifesto da marca, a anatomia de um estofado e um antes e depois que mostra a reforma na prática.",
    color: "#9d93ff",
    url: "https://tapecaria-finna.vercel.app",
    position: "left top",
    isNew: true,
  },
  {
    image: "dora-doces",
    title: "Dora Doces",
    kind: "Catálogo digital",
    text: "Presença digital com um catálogo completo, reunindo centenas de produtos num só lugar.",
    color: "#f2b37a",
    url: "https://doradoces.com.br",
    position: "center",
  },
  {
    image: "chacaras-morro-grande",
    title: "Chácaras Morro Grande",
    kind: "Hospedagem",
    text: "Várias hospedagens num só site, cada uma com sua página e consulta direta pelo WhatsApp.",
    color: "#d8b25c",
    url: "https://chacarasmorrogrande.com.br",
    position: "center top",
  },
  {
    image: "nexbr",
    title: "Nexbr",
    kind: "Gráfica",
    text: "Serviços da gráfica bem apresentados e pedido de orçamento direto pelo WhatsApp.",
    color: "#ff7a45",
    url: "https://nexbr.vercel.app",
    position: "center top",
  },
];

const count = projects.length,
  step = 360 / count;
const dwellNew = 5200,
  dwellOld = 3400,
  turnMs = 1150;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Angle wrapped into [-180, 180). */
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
/** 1 in front, 0 straight behind. */
const lightAt = (rel: number) => (Math.cos((rel * Math.PI) / 180) + 1) / 2;
/** Each card orbits the ring but turns part of the way back toward the viewer (no edge-on cards). */
const placeAt = (rel: number) =>
  `rotateY(${rel.toFixed(2)}deg) translateZ(var(--r)) rotateY(${(-rel * 0.62).toFixed(2)}deg)`;
const indexAt = (angle: number) => ((Math.round(-angle / step) % count) + count) % count;

export function PortfolioCarousel() {
  const stage = useRef<HTMLDivElement>(null),
    ring = useRef<HTMLDivElement>(null),
    api = useRef<{ goTo: (i: number) => void; nudge: (d: number) => void } | null>(null);
  const [active, setActive] = useState(0);
  const project = projects[active]!;

  useEffect(() => {
    const host = stage.current!,
      wheel = ring.current!;
    const front = [...wheel.querySelectorAll<HTMLElement>("[data-face='front']")],
      bars = [...host.parentElement!.querySelectorAll<HTMLElement>("[data-bar]")];
    const systemReduced = matchMedia("(prefers-reduced-motion: reduce)");
    const reducedButton = document.querySelector<HTMLButtonElement>("[data-reduced]");
    const isReduced = () =>
      systemReduced.matches || reducedButton?.getAttribute("aria-pressed") === "true";

    const s = {
      angle: 0,
      tween: null as null | {
        from: number;
        to: number;
        t0: number;
        dur: number;
        ease: (t: number) => number;
      },
      drag: null as null | {
        x: number;
        angle: number;
        lastX: number;
        lastT: number;
        v: number;
        moved: boolean;
      },
      dwellStart: performance.now(),
      pausedUntil: 0,
      hover: false,
      visible: false,
      current: 0,
      draggedAt: -1e9,
      raf: 0,
    };

    const dwellOf = (i: number) => (projects[i]!.isNew ? dwellNew : dwellOld);
    const tweenTo = (to: number, dur: number, ease = easeInOut) => {
      s.tween = { from: s.angle, to, t0: performance.now(), dur, ease };
    };
    /** Shortest turn that brings project i to the front. */
    const goTo = (i: number, dur = turnMs) => {
      const target = -i * step;
      tweenTo(s.angle + wrap(target - s.angle), isReduced() ? 0 : dur);
      s.pausedUntil = performance.now() + 6000;
    };
    const nudge = (d: number) => goTo((indexAt(s.angle) + d + count) % count);
    api.current = { goTo, nudge };

    const paint = (now: number) => {
      for (let i = 0; i < count; i++) {
        const rel = wrap(s.angle + i * step),
          light = lightAt(rel);
        front[i]!.style.transform = placeAt(rel);
        front[i]!.style.setProperty("--lit", light.toFixed(3));
        front[i]!.style.setProperty("--sheen", `${(50 - rel * 1.4).toFixed(1)}%`);
      }
      const next = indexAt(s.angle);
      if (next !== s.current) {
        s.current = next;
        s.dwellStart = now;
        setActive(next);
      }
      const progress = s.tween || s.drag ? 0 : Math.min(1, (now - s.dwellStart) / dwellOf(next));
      bars.forEach((bar, i) =>
        bar.style.setProperty("--p", i === next ? progress.toFixed(3) : i < next ? "1" : "0"),
      );
    };

    const tick = (now: number) => {
      s.raf = requestAnimationFrame(tick);
      if (s.tween) {
        const t = s.tween.dur ? Math.min(1, (now - s.tween.t0) / s.tween.dur) : 1;
        s.angle = s.tween.from + (s.tween.to - s.tween.from) * s.tween.ease(t);
        if (t >= 1) {
          s.tween = null;
          s.dwellStart = now;
        }
      } else if (!s.drag) {
        const auto = s.visible && !s.hover && now > s.pausedUntil && !isReduced();
        if (!auto) s.dwellStart = now - Math.min(now - s.dwellStart, dwellOf(s.current) * 0.6);
        else if (now - s.dwellStart > dwellOf(s.current)) {
          tweenTo(s.angle + wrap(-((s.current + 1) % count) * step - s.angle), turnMs);
        }
      }
      paint(now);
    };

    // Drag (mouse, touch, pen) with inertia, then a soft landing on the nearest card.
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      s.tween = null;
      s.drag = {
        x: e.clientX,
        angle: s.angle,
        lastX: e.clientX,
        lastT: e.timeStamp,
        v: 0,
        moved: false,
      };
    };
    const degPerPx = () => 150 / Math.max(320, host.clientWidth);
    const onMove = (e: PointerEvent) => {
      const d = s.drag;
      if (!d) return;
      const dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) > 6) {
        d.moved = true;
        host.setPointerCapture(e.pointerId);
        host.classList.add("is-dragging");
      }
      if (!d.moved) return;
      const dt = Math.max(1, e.timeStamp - d.lastT);
      d.v = d.v * 0.6 + (((e.clientX - d.lastX) * degPerPx()) / dt) * 0.4; // deg per ms
      d.lastX = e.clientX;
      d.lastT = e.timeStamp;
      s.angle = d.angle + dx * degPerPx();
    };
    const onUp = () => {
      const d = s.drag;
      s.drag = null;
      host.classList.remove("is-dragging");
      if (!d?.moved) return;
      const thrown = s.angle + d.v * 320;
      const target = Math.round(thrown / step) * step;
      tweenTo(
        target,
        isReduced() ? 0 : Math.min(1400, 500 + Math.abs(target - s.angle) * 6),
        easeOut,
      );
      s.pausedUntil = performance.now() + 6000;
      s.draggedAt = performance.now(); // the click that follows a drag is not a choice
    };
    // A card that is not in front turns to the front instead of opening.
    const onClick = (e: MouseEvent) => {
      if (performance.now() - s.draggedAt < 300) {
        e.preventDefault();
        return;
      }
      const card = (e.target as Element).closest<HTMLElement>("[data-face='front']");
      if (!card) return;
      const i = Number(card.dataset["i"]);
      if (i !== indexAt(s.angle) || s.tween) {
        e.preventDefault();
        goTo(i);
      }
    };
    const onFocus = (e: FocusEvent) => {
      const card = (e.target as Element).closest<HTMLElement>("[data-face='front']");
      if (card) goTo(Number(card.dataset["i"]));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") nudge(1);
      else if (e.key === "ArrowLeft") nudge(-1);
      else return;
      e.preventDefault();
    };
    const enter = () => (s.hover = true),
      leave = () => {
        s.hover = false;
        s.pausedUntil = Math.max(s.pausedUntil, performance.now() + 1200);
      };

    const seen = new IntersectionObserver(([entry]) => (s.visible = !!entry?.isIntersecting), {
      threshold: 0.35,
    });
    seen.observe(host);
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("click", onClick);
    host.addEventListener("focusin", onFocus);
    host.addEventListener("keydown", onKey);
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", leave);
    host.classList.add("is-live");
    s.raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(s.raf);
      seen.disconnect();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("click", onClick);
      host.removeEventListener("focusin", onFocus);
      host.removeEventListener("keydown", onKey);
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointerleave", leave);
      host.classList.remove("is-live");
      api.current = null;
    };
  }, []);

  return (
    <div className="pf" style={{ "--c": project.color } as CSSProperties}>
      <div
        ref={stage}
        className="pf-stage"
        role="group"
        aria-roledescription="carrossel"
        aria-label="Projetos no ar. Arraste ou use as setas para girar."
      >
        <div className="pf-floor" aria-hidden="true" />
        <div
          ref={ring}
          className="pf-ring"
          style={{ transform: "translateZ(calc(var(--r) * -1)) rotateX(-6deg)" }}
        >
          {projects.map((p, i) => {
            const rel = wrap(i * step);
            return (
              <a
                key={p.title}
                className={i === active ? "pf-card is-front" : "pf-card"}
                data-face="front"
                data-i={i}
                href={p.url}
                target="_blank"
                rel="noopener"
                draggable={false}
                aria-label={`${p.title}: visitar o site`}
                style={
                  {
                    transform: placeAt(rel),
                    "--c": p.color,
                    "--lit": lightAt(rel).toFixed(3),
                  } as CSSProperties
                }
              >
                <span className="pf-top">
                  <span className={p.isNew ? "pf-chip is-new" : "pf-chip"}>
                    {p.isNew ? "Novo" : p.kind}
                  </span>
                  <span className="pf-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </span>
                <span className="pf-shot">
                  <img
                    src={`./portfolio/${p.image}.webp`}
                    alt={`Página inicial do site ${p.title}`}
                    width={1200}
                    height={630}
                    loading={i < 2 ? "eager" : "lazy"}
                    decoding="async"
                    draggable={false}
                    style={{ objectPosition: p.position }}
                  />
                </span>
                <span className="pf-name">{p.title}</span>
              </a>
            );
          })}
        </div>
      </div>

      <div className="pf-info">
        <div className="pf-meta">
          <span className={project.isNew ? "pf-chip is-new" : "pf-chip"}>
            {project.isNew ? "Projeto novo" : project.kind}
          </span>
          <span className="pf-count">
            {String(active + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </span>
        </div>
        <h3 className="pf-title">
          <span key={project.title}>{project.title}</span>
        </h3>
        <p key={project.text} className="pf-text">
          {project.text}
        </p>
        <div className="pf-actions">
          <button
            type="button"
            className="pf-arrow"
            aria-label="Projeto anterior"
            onClick={() => api.current?.nudge(-1)}
          >
            ←
          </button>
          <div className="pf-bars">
            {projects.map((p, i) => (
              <button
                type="button"
                key={p.title}
                data-bar
                className={p.isNew ? "is-new" : undefined}
                aria-label={`Ver ${p.title}`}
                aria-current={i === active ? "true" : undefined}
                onClick={() => api.current?.goTo(i)}
              >
                <b />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="pf-arrow"
            aria-label="Próximo projeto"
            onClick={() => api.current?.nudge(1)}
          >
            →
          </button>
          <a className="pf-visit" href={project.url} target="_blank" rel="noopener">
            Visitar o site
          </a>
        </div>
      </div>
    </div>
  );
}
