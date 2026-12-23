import { banks, bowl, mapScale, wall } from "./layout.ts";
import { useEffect, useRef, useState } from "react";
import {
  RefreshCw,
  Menu,
  X,
  Volume2,
  VolumeX,
  UserRound,
  CodeXml,
  FolderOpen,
  Trophy,
  Mail,
  ArrowUpRight,
  Zap,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  Navigation,
  Gamepad2,
} from "lucide-react";
import { nepal, watchWeather, type Conditions } from "./weather";
import park from "./park";

const stops = [
  {
    name: "About me",
    icon: UserRound,
    x: -8,
    z: -7,
    body: [
      "I’m asdf, a penetration tester focused on web applications, networks and cloud security.",
      "I help teams understand security risks, prioritize fixes and protect the people who use their products.",
    ],
    items: ["OSCP", "CEH", "eJPT", "CompTIA Security+"],
  },
  {
    name: "Skills",
    icon: CodeXml,
    x: -11,
    z: -19,
    items: [
      "Web application security",
      "Network security",
      "Active Directory",
      "Cloud security · AWS / Azure",
      "Malware analysis",
      "Social engineering",
    ],
  },
  {
    name: "Projects",
    icon: FolderOpen,
    x: 11,
    z: -19,
    items: [
      "Enterprise VPN · Security review",
      "Fintech · Authentication assessment",
      "Financial institution · Red team engagement",
      "AutoPT · Security reporting framework",
    ],
  },
  {
    name: "Achievements",
    icon: Trophy,
    x: 8,
    z: -7,
    items: [
      "47+ vulnerabilities found",
      "$12K+ in bug bounties",
      "30+ targets assessed",
      "5+ clients secured",
    ],
  },
  {
    name: "Contact",
    icon: Mail,
    x: 0,
    z: 18,
    body: ["Available for security consulting, penetration testing and responsible disclosure."],
    items: [],
  },
  {
    name: "How to play",
    icon: Gamepad2,
    x: 0,
    z: 0,
    items: [
      "WASD or arrows · Ride and steer",
      "Space · Ollie",
      "F · Kickflip   /   G · Shove-it",
      "H · Heelflip   /   J · Tre flip   /   K · 360 spin",
      "On touchscreens, tap the trick name to switch tricks, then press Flip.",
      "Land parallel on a rail to grind. Carry speed up a ramp to launch.",
      "From spawn, ride straight for the tabletop, left for the bowl or right for the street rails.",
      "R · Reset position",
      "Press E near a sign or tap it to open a portfolio section.",
    ],
  },
];
const keys = {
  "↑": "ArrowUp",
  "←": "ArrowLeft",
  "↓": "ArrowDown",
  "→": "ArrowRight",
  Space: "Space",
  F: "KeyF",
  G: "KeyG",
};
export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null),
    world = useRef<HTMLDivElement>(null),
    dot = useRef<HTMLSpanElement>(null),
    game = useRef<ReturnType<typeof park> | null>(null);
  const [page, show] = useState(-1),
    [sound, toggle] = useState(false),
    [score, points] = useState(0),
    [trick, setTrick] = useState("");
  const [intro, setIntro] = useState(true),
    [ready, setReady] = useState(false),
    [now, setNow] = useState(Date.now),
    [weather, setWeather] = useState<Conditions>(),
    [choice, choose] = useState(0);
  const tricks = ["Kickflip", "Heelflip", "Tre flip", "360 spin"],
    codes = ["KeyF", "KeyH", "KeyJ", "KeyK"];
  const conditions = nepal(now, weather);
  const current = stops[page];
  useEffect(() => {
    const stop = watchWeather(setWeather),
      timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    game.current?.climate(conditions);
  }, [weather, now]);
  useEffect(() => {
    const p = (game.current = park(
      canvas.current!,
      world.current!,
      dot.current!,
      stops.slice(0, 5),
      show,
      points,
      setTrick,
      () => setReady(true),
    ));
    p.climate(nepal(Date.now()));
    return () => p.destroy();
  }, []);
  function enter() {
    if (!ready || !intro) return;
    game.current?.enter();
    setIntro(false);
  }
  function toggleSound() {
    game.current?.audio(!sound);
    toggle(!sound);
  }
  useEffect(() => {
    game.current?.pause(page !== -1);
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") show(-1);
      if (
        intro &&
        page === -1 &&
        !e.repeat &&
        [
          "Enter",
          "Space",
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
        ].includes(e.code) &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        enter();
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [page, intro, ready]);
  function key(k: keyof typeof keys) {
    const Icon = {
      "↑": ArrowUp,
      "←": ArrowLeft,
      "↓": ArrowDown,
      "→": ArrowRight,
      Space: null,
      F: null,
      G: null,
    }[k];
    return (
      <button
        className="key"
        aria-label={k}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          game.current?.press(k === "F" ? codes[choice] : keys[k], true);
        }}
        onLostPointerCapture={() => game.current?.press(k === "F" ? codes[choice] : keys[k], false)}
      >
        {Icon ? <Icon size={17} strokeWidth={3} /> : k}
      </button>
    );
  }
  return (
    <main
      className={`${intro ? "titleScreen" : "playing"} ${conditions.daylight < 0.5 ? "darkPark" : ""}`}
    >
      <canvas ref={canvas} />
      <div ref={world} className="world">
        {stops.slice(0, 5).map(({ name, icon: Icon }, i) => (
          <button key={name} className="sign" onClick={() => show(i)}>
            <Icon size={19} />
            {name}
          </button>
        ))}
      </div>
      {intro && (
        <div className={`opening ${ready ? "ready" : ""}`}>
          <div className="motes" aria-hidden="true">
            {Array.from({ length: 54 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: `${(i * 67) % 100}%`,
                  top: `${(i * 47) % 100}%`,
                  animationDelay: `-${(i * 1.7) % 7}s`,
                  animationDuration: `${5 + (i % 6)}s`,
                }}
              />
            ))}
          </div>
          <button
            disabled={!ready}
            aria-label="Enter Skate Valley"
            className="launchPad"
            onClick={enter}
            onPointerEnter={() => game.current?.hover(true)}
            onPointerLeave={() => game.current?.hover(false)}
          />
          {!ready && (
            <div role="status" className="loading">
              Loading Skate Valley…
            </div>
          )}
          {ready && (
            <div className="invite">
              <button
                className="enter"
                onClick={enter}
                onPointerEnter={() => game.current?.hover(true)}
                onPointerLeave={() => game.current?.hover(false)}
              >
                <span className="keyboard">
                  Press <kbd>ENTER</kbd>
                </span>
                <span className="touch">Tap here</span>
                <span>to skate!</span>
                <svg className="underline" viewBox="0 0 200 28" aria-hidden="true">
                  <path d="M5 16Q80 0 194 9 Q126 8 35 23" />
                </svg>
                <svg className="rays" viewBox="0 0 40 44" aria-hidden="true">
                  <path d="M4 22L10 5M12 29L32 13M18 38L37 35" />
                </svg>
                <svg className="swoop" viewBox="0 0 144 94" aria-hidden="true">
                  <path d="M137 6Q94 82 9 62 M34 42Q19 58 6 61L24 86" />
                </svg>
              </button>
              <button aria-pressed={sound} className="soundChoice" onClick={toggleSound}>
                {sound ? <Volume2 /> : <VolumeX />} Sound {sound ? "on" : "off"}
              </button>
            </div>
          )}
        </div>
      )}
      <header>
        <button
          className="logo"
          onClick={() => {
            game.current?.title();
            setReady(false);
            setIntro(true);
          }}
          aria-label="Return to title screen"
        >
          <svg
            viewBox="0 0 48 48"
            width="46"
            fill="#ffcf21"
            stroke="currentColor"
            strokeWidth="3.4"
            strokeLinecap="round"
          >
            <circle cx="24" cy="24" r="21" />
            <path d="M13 14l7 7m-7 0 7-7m8 0 7 7m0-7-7 7M12 28q12 19 24 0" fill="none" />
          </svg>
        </button>
        <div>
          <button
            className="round"
            aria-label={sound ? "Mute" : "Enable sound"}
            onClick={toggleSound}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button className="menu" onClick={() => show(6)}>
            Menu
            <Menu />
          </button>
        </div>
      </header>
      <button className="map" aria-label="Park menu" onClick={() => show(6)}>
        <svg
          className="layout"
          aria-hidden="true"
          viewBox={`${-wall} ${-wall} ${wall * 2} ${wall * 2}`}
          fill="#9fa6aa"
        >
          {banks.map(({ x, z, w, shape }) => (
            <rect
              key={`${x}/${z}`}
              x={x - w / 2}
              y={z + shape[0][0]}
              width={w}
              height={shape[shape.length - 1][0] - shape[0][0]}
              rx=".6"
            />
          ))}
          <circle cx={bowl.x} cy={bowl.z} r={6} stroke="#70959b" fill="#bad8d7" />
          <path d="M-22.5 -20h7v14h-7z M15.5 -20h7v14h-7z M-16 7h8v12h-8z M8 7h8v12h-8z M-7 20.5h14v5h-14z" />
        </svg>
        {stops.slice(0, 5).map(({ x, z, icon: Icon, name }) => (
          <i key={name} style={{ left: 50 + x * mapScale + "%", top: 50 + z * mapScale + "%" }}>
            <Icon size={13} />
          </i>
        ))}
        <span ref={dot}>
          <Navigation fill="#ffcf21" size={23} />
        </span>
      </button>
      <button className="trickSelect" onClick={() => choose((choice + 1) % 4)}>
        {tricks[choice]} <RefreshCw size={13} />
      </button>
      <footer>
        <div>
          <b>{key("↑")}</b>
          {key("←")}
          {key("↓")}
          {key("→")}
          <label>Move</label>
        </div>
        <div>
          {key("Space")}
          <label>Ollie</label>
        </div>
        <div>
          {key("F")}
          <label>{tricks[choice]}</label>
        </div>
        <div>
          {key("G")}
          <label>Shove-it</label>
        </div>
      </footer>
      <div className="score">
        {trick && <strong>{trick}</strong>}
        <Zap fill="#ffd225" color="#ffd225" />
        <span>{String(score).padStart(5, "0")}</span> PTS
      </div>
      {page !== -1 && (
        <div className="veil" onClick={() => show(-1)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={current?.name || "Menu"}
            onClick={(e) => e.stopPropagation()}
          >
            <button autoFocus className="round close" onClick={() => show(-1)} aria-label="Close">
              <X />
            </button>
            <h1>{current?.name || "Park menu"}</h1>
            {current ? (
              <>
                {current.body?.map((t) => (
                  <p key={t}>{t}</p>
                ))}
                {current.items.map((t) => (
                  <article key={t}>{t}</article>
                ))}
                {page === 4 && (
                  <a href="mailto:mail@swosteekpoudel.com.np">
                    mail@swosteekpoudel.com.np <ArrowUpRight />
                  </a>
                )}
                <button className="back" onClick={() => show(6)}>
                  <ArrowLeft /> Park menu
                </button>
              </>
            ) : (
              <>
                {stops.map(({ name, icon: Icon }, i) => (
                  <button key={name} className="row" onClick={() => show(i)}>
                    <Icon />
                    {name}
                    <ArrowUpRight />
                  </button>
                ))}
                <a
                  className="credit"
                  href="https://open-meteo.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Weather data by Open-Meteo <ArrowUpRight size={14} />
                </a>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
