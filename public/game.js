// Okegom Online Social Network — canvas-rendered login + user-gesture audio gate

const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
let W = 320;
let H = 240;
ctx.imageSmoothingEnabled = false;

// ---- RPG Maker 2000 font (bitmap-style TrueType) ----
const rmFont = new FontFace("RM2000", "url(/assets/fonts/RM2000.ttf)");
let rmReady = false;
rmFont.load().then(() => {
  document.fonts.add(rmFont);
  rmReady = true;
}).catch(() => { rmReady = false; });

// ---- responsive 240p: canvas matches the screen's aspect ratio ----
// design space is 320x240; coords scale to current W/H
// landscape: fill width (x scales, y stays 240p)
// portrait: uniform scale + vertical centering (no distortion)
let SX = 1, SY = 1, OX = 0, OY = 0;
function sx(x) { return Math.round(OX + x * SX); }
function sy(y) { return Math.round(OY + y * SY); }
function sw(w) { return Math.round(w * SX); }
function sh(h) { return Math.round(h * SY); }
function fontScale() { return Math.min(SX, SY); }

function resizeCanvas() {
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = document.documentElement.clientHeight || window.innerHeight;
  const aspect = vw / Math.max(1, vh);
  if (aspect >= 1) {
    // landscape: height stays 240p, width follows aspect, fill width
    H = 240;
    W = Math.max(240, Math.min(960, Math.round(240 * aspect)));
    SX = W / 320;
    SY = 1;
    OX = 0;
    OY = 0;
  } else {
    // portrait: width stays 240p, height follows aspect,
    // uniform scale (fit width) + centered vertically
    W = 240;
    H = Math.max(240, Math.min(960, Math.round(240 / aspect)));
    SX = W / 320;
    SY = W / 320;
    OX = 0;
    OY = Math.floor((H - 240 * SX) / 2);
  }
  canvas.width = W;
  canvas.height = H;
  mouseX = Math.floor(W / 2);
  mouseY = Math.floor(H / 2);
  if (loginDone) drawDone();
}
window.addEventListener("resize", resizeCanvas);

// pick the largest scale (2 or 1) whose rendered width fits maxW
function textScaleFit(str, maxW) {
  for (const s of [2, 1]) {
    ctx.font = `${8 * s * fontScale()}px ${rmReady ? "RM2000" : "monospace"}`;
    if (ctx.measureText(str).width <= maxW) return s;
  }
  return 1;
}

function drawText(str, x, y, scale, color, align = "left") {
  const fontSize = 8 * scale * fontScale();
  ctx.font = `${fontSize}px ${rmReady ? "RM2000" : "monospace"}`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  let sx = x;
  if (align === "center") sx = x - Math.floor(ctx.measureText(str).width / 2);
  else if (align === "right") sx = x - ctx.measureText(str).width;
  ctx.fillStyle = color;
  ctx.fillText(str, sx, y);
}

// ---- cute reddit-like name generator ----
const CUTE_A = ["Fluffy","Floppy","Shiro","Soft","Tiny","Sleepy","Mochi","Bubbly","Cuddly","Smol","Pixel","Minty","Cocoa","Peachy","Wobbly","Snuggle","Pudgy","Fuzzy","Lil","Drowsy","Toasty","Sugary","Cloudy","Rosy"];
const CUTE_N = ["Ears","Girl","Wolf","Cat","Bun","Kitty","Pup","Fox","Bear","Bean","Neko","Star","Cloud","Mochi","Bunny","Kitten","Paws","Tail","Chu","Nyan"];

function genName() {
  const a = CUTE_A[Math.floor(Math.random() * CUTE_A.length)];
  const n = CUTE_N[Math.floor(Math.random() * CUTE_N.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return a + n + num;
}

// names already in the game (cannot be taken as-is)
const RESERVED = ["FEMZANGOS"];

function sanitizeName(raw) {
  let name = (raw || "").trim();
  if (!name) name = genName();
  if (RESERVED.includes(name.toUpperCase())) name = name + "-2";
  return name;
}

// ---- state ----
let started = false;
let state = "choose"; // choose | guest | done
let loginDone = false;
let music = null;
let statusMsg = "";
let cursorOn = true;

let username = [];
let finalName = "";

// custom pixel cursor (internal 320x240 coords)
let mouseX = 160;
let mouseY = 120;
let mouseInside = false;

const gate = document.getElementById("gate");

function start() {
  if (started) return;
  started = true;
  gate.style.display = "none";

  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    window.__audioCtx = new AC();
    if (window.__audioCtx.state === "suspended") window.__audioCtx.resume();
  } catch (e) {}

  music = new Audio("/assets/music/loginscreen.mp3");
  music.loop = true;
  music.volume = 0.6;
  music.play().catch(() => {});

  requestAnimationFrame(render);
}

gate.addEventListener("click", start);
gate.addEventListener(
  "touchstart",
  (e) => { e.preventDefault(); start(); },
  { passive: false }
);

// ---- layouts ----
const CHOOSE_BTNS = {
  google:  { x: 70, y: 96,  w: 180, h: 26, label: "Google",  fill: "#4285F4", text: "#ffffff" },
  discord: { x: 70, y: 128, w: 180, h: 26, label: "Discord", fill: "#5865F2", text: "#ffffff" },
  guest:   { x: 70, y: 160, w: 180, h: 26, label: "Guest",   fill: "#444444", text: "#ffffff" },
};

const NAME_FIELD = { x: 50, y: 116, w: 220, h: 20 };
const LOGIN_BTN = { x: 110, y: 152, w: 100, h: 24, label: "LOGIN", fill: "#e94560", text: "#ffffff" };

function drawButton(b, hi) {
  const X = sx(b.x);
  const Y = sy(b.y);
  const BW = sw(b.w);
  const BH = sh(b.h);
  ctx.fillStyle = b.fill;
  ctx.fillRect(X, Y, BW, BH);
  if (hi) {
    ctx.strokeStyle = "#e94560";
    ctx.lineWidth = 2;
    ctx.strokeRect(X + 1, Y + 1, BW - 2, BH - 2);
  }
  const scale = 2;
  ctx.font = `${8 * scale * fontScale()}px ${rmReady ? "RM2000" : "monospace"}`;
  const tw = ctx.measureText(b.label).width;
  drawText(b.label, X + Math.floor((BW - tw) / 2), Y + Math.floor((BH - 8 * scale * fontScale()) / 2), scale, b.text, "left");
}

function drawChoose() {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  const PX = sx(40);
  const PY = sy(40);
  const PW = sw(240);
  const PH = sh(168);
  ctx.fillStyle = "#0f3460";
  ctx.fillRect(PX, PY, PW, PH);
  ctx.strokeStyle = "#e94560";
  ctx.lineWidth = 2;
  ctx.strokeRect(PX + 0.5, PY + 0.5, PW - 1, PH - 1);

  const tScale = textScaleFit("Okegom Online", PW - sw(8));
  drawText("Okegom Online", W / 2, sy(56), tScale, "#f5f5f5", "center");
  drawButton(CHOOSE_BTNS.google);
  drawButton(CHOOSE_BTNS.discord);
  drawButton(CHOOSE_BTNS.guest);

  if (statusMsg) drawText(statusMsg, W / 2, sy(200), 1, "#888", "center");
  else drawText("choose how to sign in", W / 2, sy(200), 1, "#888", "center");
  drawCursor();
}

function drawGuest() {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  const PX = sx(30);
  const PY = sy(40);
  const PW = sw(260);
  const PH = sh(170);
  ctx.fillStyle = "#0f3460";
  ctx.fillRect(PX, PY, PW, PH);
  ctx.strokeStyle = "#e94560";
  ctx.lineWidth = 2;
  ctx.strokeRect(PX + 0.5, PY + 0.5, PW - 1, PH - 1);

  drawText("guest login", W / 2, sy(56), 2, "#f5f5f5", "center");
  drawText("pick a username", W / 2, sy(80), 1, "#aaa", "center");

  // username field
  const FX = sx(NAME_FIELD.x);
  const FY = sy(NAME_FIELD.y);
  const FW = sw(NAME_FIELD.w);
  const FH = sh(NAME_FIELD.h);
  ctx.fillStyle = "#111";
  ctx.fillRect(FX, FY, FW, FH);
  ctx.strokeStyle = "#e94560";
  ctx.lineWidth = 1;
  ctx.strokeRect(FX + 0.5, FY + 0.5, FW - 1, FH - 1);

  const scale = 2;
  const tx = FX + sw(4);
  const ty = FY + sh(3);
  const disp = username.join("");
  drawText(disp, tx, ty, scale, "#f5f5f5");
  if (cursorOn) {
    const cx = tx + ctx.measureText(disp).width;
    ctx.fillStyle = "#e94560";
    ctx.fillRect(cx, ty - sh(1), sw(scale), sh(7 * scale + 2));
  }

  drawButton(LOGIN_BTN, false);
  drawText("cancel", W / 2, sy(188), 1, "#888", "center");
  drawCursor();
}

function drawDone() {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  drawText("logged in", W / 2, sy(100), 2, "#e94560", "center");
  const fs = textScaleFit(finalName, W - 16);
  drawText(finalName, W / 2, sy(124), fs, "#f5f5f5", "center");
  drawCursor();
}

function render() {
  if (state === "choose") drawChoose();
  else if (state === "guest") drawGuest();
  else if (state === "done") drawDone();
  if (state !== "done") requestAnimationFrame(render);
}

// ---- actions ----
function goGuest() {
  username = genName().split("");
  state = "guest";
  statusMsg = "";
}
function doLogin() {
  finalName = sanitizeName(username.join(""));
  state = "done";
  loginDone = true;
}

// ---- input ----
function toCanvas(e) {
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (W / rect.width);
  const py = (e.clientY - rect.top) * (H / rect.height);
  return { px, py };
}
function inBtn(b, px, py) {
  return px >= sx(b.x) && px <= sx(b.x) + sw(b.w) && py >= sy(b.y) && py <= sy(b.y) + sh(b.h);
}

canvas.addEventListener("click", (e) => {
  if (!started || loginDone) return;
  const { px, py } = toCanvas(e);

  if (state === "choose") {
    if (inBtn(CHOOSE_BTNS.guest, px, py)) { goGuest(); return; }
    if (inBtn(CHOOSE_BTNS.google, px, py) || inBtn(CHOOSE_BTNS.discord, px, py)) {
      statusMsg = "not available yet";
    }
    return;
  }

  if (state === "guest") {
    if (inBtn(LOGIN_BTN, px, py)) { doLogin(); return; }
    if (py > sy(184) && py < sy(196)) { state = "choose"; return; } // cancel
    if (px >= sx(NAME_FIELD.x) && px <= sx(NAME_FIELD.x) + sw(NAME_FIELD.w) && py >= sy(NAME_FIELD.y) && py <= sy(NAME_FIELD.y) + sh(NAME_FIELD.h)) {
      // field focused by default; clicking it is a no-op but keeps focus
    }
  }
});

window.addEventListener("keydown", (e) => {
  if (!started || loginDone || state !== "guest") return;
  if (e.key === "Enter") { doLogin(); e.preventDefault(); return; }
  if (e.key === "Escape") { state = "choose"; e.preventDefault(); return; }
  if (e.key === "Backspace") { username.pop(); e.preventDefault(); return; }
  if (e.key.length === 1 && e.key.charCodeAt(0) >= 32 && e.key.charCodeAt(0) < 127) {
    if (username.length < 22) username.push(e.key);
    e.preventDefault();
  }
});

// ---- custom pixel cursor ----
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseX = Math.max(0, Math.min(W - 1, Math.floor((e.clientX - rect.left) * (W / rect.width))));
  mouseY = Math.max(0, Math.min(H - 1, Math.floor((e.clientY - rect.top) * (H / rect.height))));
  mouseInside = true;
});
canvas.addEventListener("mouseenter", () => { mouseInside = true; });
canvas.addEventListener("mouseleave", () => { mouseInside = false; });

// 11x11 pixel pointer (classic arrow), 1 = white outline, 2 = black, 3 = fill
const PTR = [
  "11100000000",
  "12210000000",
  "12221000000",
  "12222100000",
  "12222210000",
  "12222221000",
  "12222222111",
  "12222221121",
  "1222121.121",
  "121.11..121",
  "1.1...11.1.",
];
function drawCursor() {
  if (!mouseInside) return;
  for (let r = 0; r < PTR.length; r++) {
    const row = PTR[r];
    for (let c = 0; c < row.length; c++) {
      const v = row[c];
      if (v === "1") ctx.fillStyle = "#ffffff";
      else if (v === "2") ctx.fillStyle = "#000000";
      else if (v === "3") ctx.fillStyle = "#e94560";
      else continue;
      ctx.fillRect(mouseX + c, mouseY + r, 1, 1);
    }
  }
}

setInterval(() => { cursorOn = !cursorOn; }, 500);

// initial sizing (after all declarations)
resizeCanvas();
