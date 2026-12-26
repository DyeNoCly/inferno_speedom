/*
 * Infernal Speedometer — mengikuti API template jgvrp-speedometer-template.
 * Semua fungsi bersifat global dan dipanggil oleh host (tanpa NUI message / dependensi eksternal).
 *
 *   setEngine(bool)        setSpeed(m/s)          setRPM(0..1)
 *   setFuel(0..1)          setHealth(0..1)        setGear(string|number, 0 = netral/mundur)
 *   setHeadlights(0|1|2)   setLeftIndicator(bool) setRightIndicator(bool)
 *   setSeatbelts(bool)     setSpeedMode(0|1|2)    setOdometer(mil)
 */

// ---- Pengaturan tampilan (boleh diubah) ----
const CONFIG = {
    rpmFull: 9000,    // RPM yang ditampilkan saat setRPM(1) (skala gauge 0-9)
    redline: 6500,    // zona merah / api menyala penuh mulai nilai ini
    gaugeMax: 9000,   // nilai paling kanan pada busur gauge
    margin: 5,        // jarak HUD dari tepi (px)
    scale: 0.45,      // ukuran HUD default di pojok kanan bawah
    engineAnim: true, // animasi saat mesin mati / hidup
    bootMs: 900,      // durasi sapuan jarum (self-test) saat mesin hidup
};

// 0: KMH, 1: MPH, 2: Knots (sesuai template)
const UNITS = [
    { label: 'KM/H',  speed: 3.6,      dist: 1.609344, distLabel: 'KM' },
    { label: 'MPH',   speed: 2.236936, dist: 1,        distLabel: 'MI' },
    { label: 'KNOTS', speed: 1.943844, dist: 0.868976, distLabel: 'NM' },
];

const DIGITS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };

// ---- State (nilai mentah sesuai satuan template) ----
let speedMode = 0;
const state = {
    engine: true,       // boolean | null (belum diketahui)
    speed: 142 / 3.6,   // m/s
    rpm: 0.62,          // 0..1
    fuel: 0.78,         // 0..1
    health: 0.92,       // 0..1 | null
    gear: 4,
    headlights: 1,      // 0 mati, 1 nyala, 2 lampu jauh
    left: false,
    right: false,
    seatbelts: true,    // boolean | null
    odometer: 342.8,    // mil
};

const START = 155, SWEEP = 205, CX = 300, CY = 300;
let elements = {};
let digitEls = [];
let segEls = [];
let ready = false;
let shownRpm = 0;
let bootStart = -Infinity;
let animTimer = 0;

const num = (v, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };
const clamp01 = v => Math.max(0, Math.min(1, v));

// ---------------- API publik ----------------

/** @param {boolean} state true = mesin menyala */
function setEngine(value) {
    const next = !!value, prev = state.engine;
    state.engine = next;
    if (!next) {
        state.left = false;
        state.right = false;
        renderIndicators();
    }
    if (prev !== null && prev !== next) playEngineAnim(next);
    renderEngine();
    renderEngineIcon();
    renderHeat();
}

/** @param {number} speed kecepatan dalam meter/detik (m/s) */
function setSpeed(speed) {
    state.speed = Math.max(0, num(speed));
    renderSpeed();
}

/** @param {number} rpm 0..1 */
function setRPM(rpm) {
    state.rpm = clamp01(num(rpm));
    renderHeat();
}

/** @param {number} fuel 0..1 */
function setFuel(fuel) {
    state.fuel = clamp01(num(fuel));
    renderFuel();
}

/** @param {number} health 0..1 */
function setHealth(health) {
    state.health = clamp01(num(health));
    renderHealth();
}

/** @param {string|number} gear 0 = netral/mundur */
function setGear(gear) {
    state.gear = gear;
    renderGear();
}

/** @param {number} state 0: Mati, 1: Nyala, 2: Lampu jauh */
function setHeadlights(value) {
    state.headlights = num(value);
    renderHeadlights();
}

/** @param {boolean} state */
function setLeftIndicator(value) {
    state.left = !!value;
    if (state.left) state.right = false;
    renderIndicators();
}

/** @param {boolean} state */
function setRightIndicator(value) {
    state.right = !!value;
    if (state.right) state.left = false;
    renderIndicators();
}

/** @param {boolean} state true = sabuk pengaman terpasang */
function setSeatbelts(value) {
    state.seatbelts = !!value;
    renderSeatbelts();
}

/** @param {number} mode 0: KMH, 1: MPH, 2: Knots */
function setSpeedMode(mode) {
    const m = Math.trunc(num(mode));
    speedMode = UNITS[m] ? m : 0;
    renderSpeed();
    renderOdometer();
}

/** @param {number} distance jarak dalam mil (otomatis dikonversi sesuai mode kecepatan) */
function setOdometer(distance) {
    state.odometer = Math.max(0, num(distance));
    renderOdometer();
}

// ---------------- Animasi mesin ----------------
// mati = kedip + meredup + jarum turun pelan; hidup = kedip + jarum menyapu (self-test)
function playEngineAnim(on) {
    if (!ready || !CONFIG.engineAnim) return;
    const hud = elements.hud;
    hud.classList.remove('shutdown', 'boot');
    void hud.offsetWidth; // restart animasi CSS
    hud.classList.add(on ? 'boot' : 'shutdown');
    if (on) bootStart = performance.now();
    clearTimeout(animTimer);
    animTimer = setTimeout(() => hud.classList.remove('shutdown', 'boot'), 1000);
}

// ---------------- Render ----------------
function renderEngine() {
    if (!ready) return;
    elements.hud.classList.toggle('off', state.engine === false);
}

function renderEngineIcon() {
    if (!ready) return;
    const healthState = state.health === null ? 'ok' :
        state.health > 0.6 ? 'ok' : state.health > 0.3 ? 'warn' : 'crit';
    const engineState = state.engine === false ? 'off' : healthState;
    elements.engineIcon.setAttribute('class', `ico ${engineState}`);
}

function renderSpeed() {
    if (!ready) return;
    const u = UNITS[speedMode];
    const v = Math.min(999, Math.round(state.speed * u.speed));
    const s = String(v).padStart(3, ' ');
    digitEls.forEach((segs, i) => {
        const on = s[i] === ' ' ? '' : DIGITS[s[i]];
        segs.forEach(p => p.classList.toggle('on', on.indexOf(p.dataset.s) !== -1));
    });
    elements.unit.textContent = u.label;
}

function renderFuel() {
    if (!ready) return;
    const y = 36 - 60 * state.fuel;                   // permukaan cairan di dalam flask
    elements.fuelLiquid.setAttribute('y', y);
    elements.fuelTop.setAttribute('y', y - 1.5);
    elements.fuelTop.style.opacity = state.fuel <= 0.01 ? 0 : '';
    elements.fuelPct.textContent = `${Math.round(state.fuel * 100)}%`;
    elements.flask.classList.toggle('low', state.fuel < 0.15);
}

function renderHealth() {
    if (!ready || state.health === null) return;
    const h = state.health;
    elements.hpVal.textContent = `${Math.round(h * 100)}%`;
    elements.hpVal.style.fill = h > 0.6 ? '' : h > 0.3 ? '#ffb02e' : '#ff3a1a';
    renderEngineIcon();
}

function gearLabel(g) {
    if (typeof g === 'string' && g.trim() !== '' && Number.isNaN(Number(g))) return g.trim().toUpperCase();
    const n = Math.trunc(num(g));
    if (n === 0) return 'N/R';
    if (n < 0) return 'R';
    return String(n);
}

function renderGear() {
    if (!ready) return;
    const text = gearLabel(state.gear);
    elements.gear.textContent = text;
    elements.gear.style.fontSize = text.length > 3 ? '11px' : text.length > 1 ? '14px' : '';
}

function renderHeadlights() {
    if (!ready) return;
    elements.headlights.classList.toggle('low', state.headlights === 1);
    elements.headlights.classList.toggle('high', state.headlights === 2);
}

function renderIndicators() {
    if (!ready) return;
    elements.left.classList.toggle('on', state.left);
    elements.right.classList.toggle('on', state.right);
}

function renderSeatbelts() {
    if (!ready || state.seatbelts === null) return;
    elements.seatbelts.classList.toggle('ok', state.seatbelts);
    elements.seatbelts.classList.toggle('warn', !state.seatbelts);
}

function renderOdometer() {
    if (!ready) return;
    const u = UNITS[speedMode];
    elements.odometer.textContent = `ODO ${(state.odometer * u.dist).toFixed(1)} ${u.distLabel}`;
}

// api menguat seiring RPM; zona merah = api penuh
function renderHeat() {
    if (!ready) return;
    const rpm = state.rpm * CONFIG.rpmFull;
    const off = state.engine === false;
    const hot = !off && rpm >= CONFIG.redline;
    const fire = off ? 0 : 0.3 + 0.7 * clamp01(rpm / CONFIG.redline);
    elements.flames.style.setProperty('--fire', hot ? 1 : fire.toFixed(2));
    elements.hud.classList.toggle('hot', hot);
}

// ---------------- Jarum dan bara RPM ----------------
function animate() {
    let target = state.engine === false ? 0 : state.rpm * CONFIG.rpmFull;
    let ease = state.engine === false && CONFIG.engineAnim ? 0.07 : 0.35; // mesin mati: jarum turun pelan
    const bt = (performance.now() - bootStart) / CONFIG.bootMs;
    if (CONFIG.engineAnim && bt >= 0 && bt < 1) { target = CONFIG.gaugeMax * Math.sin(Math.PI * bt); ease = 0.4; } // self-test
    shownRpm += (target - shownRpm) * ease;
    if (Math.abs(target - shownRpm) < 1) shownRpm = target;
    const t = clamp01(shownRpm / CONFIG.gaugeMax);
    const lit = Math.round(t * segEls.length);
    for (let i = 0; i < segEls.length; i++) segEls[i].classList.toggle('on', i < lit);
    elements.needle.setAttribute('transform', `rotate(${(START + t * SWEEP).toFixed(2)} ${CX} ${CY})`);
    requestAnimationFrame(animate);
}

// Skala otomatis bila area tampil (iframe) lebih kecil dari HUD
function fit() {
    const m = CONFIG.margin * 2;
    const q = parseFloat(new URLSearchParams(window.location.search).get('scale'));
    const want = Number.isFinite(q) && q > 0 ? q : CONFIG.scale;
    const s = Math.min(want, (window.innerWidth - m) / 760, (window.innerHeight - m) / 780);
    elements.hud.style.transform = `scale(${Math.max(0.1, s)})`;
}

// ---------------- Inisialisasi ----------------
function init() {
    ['hud', 'needle', 'unit', 'odometer', 'gear', 'headlights', 'seatbelts', 'engineIcon', 'flask',
     'fuelLiquid', 'fuelTop', 'fuelPct', 'hpVal', 'flames'].forEach(id => { elements[id] = document.getElementById(id); });
    elements.left = document.getElementById('indicator-left');
    elements.right = document.getElementById('indicator-right');
    digitEls = [0, 1, 2].map(i => Array.from(document.querySelectorAll(`#d${i} .sg`)));
    segEls = Array.from(document.querySelectorAll('#seg path'));
    elements.hud.style.right = elements.hud.style.bottom = `${CONFIG.margin}px`;
    buildRealisticFlames();

    ready = true;
    renderEngine(); renderSpeed(); renderFuel(); renderHealth(); renderGear();
    renderHeadlights(); renderIndicators(); renderSeatbelts(); renderOdometer(); renderEngineIcon(); renderHeat();
    fit();
    window.addEventListener('resize', fit);
    requestAnimationFrame(animate);
}

function buildRealisticFlames() {
    const fireGroup = document.getElementById('fireGroup');
    if (!fireGroup) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    fireGroup.replaceChildren();

    const extra = document.createElementNS(svgNS, 'g');
    extra.setAttribute('id', 'realisticFlames');
    extra.setAttribute('filter', 'url(#glow)');

    for (let i = 0; i < 36; i++) {
        const angleDeg = -180 + i * 10;
        const angleRad = angleDeg * Math.PI / 180;
        const radius = i % 3 === 0 ? 278 : 268;
        const x = 300 + Math.cos(angleRad) * radius;
        const y = 300 + Math.sin(angleRad) * radius;
        const height = 46 + (i % 5) * 7;
        const width = 16 + (i % 4) * 4;
        const outward = angleDeg + 90;

        const g = document.createElementNS(svgNS, 'g');
        g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${outward.toFixed(1)}) scale(${0.72 + (i % 3) * 0.12})`);

        const outer = document.createElementNS(svgNS, 'path');
        outer.setAttribute('class', 'real-flame');
        outer.setAttribute('d', `M0 0 C-${width} -8 -${width + 5} -${height * .42} -${width * .30} -${height * .68} C-${width * .18} -${height * .58} -2 -${height * .88} 5 -${height} C${width * .92} -${height * .70} ${width + 2} -${height * .28} ${width * .46} -7 C${width * .24} -2 8 2 0 0 Z`);
        outer.setAttribute('fill', i % 4 === 0 ? '#ff5418' : i % 3 === 0 ? '#ff3610' : 'url(#gFlame)');
        outer.style.animationDelay = `${-(i * 0.07)}s`;
        g.appendChild(outer);

        const core = document.createElementNS(svgNS, 'path');
        core.setAttribute('class', 'real-core');
        core.setAttribute('d', `M0 0 C-${width * .38} -7 -${width * .30} -${height * .34} -2 -${height * .56} C2 -${height * .78} 5 -${height * .38} ${width * .42} -${height * .16} C${width * .48} -5 9 1 0 0 Z`);
        core.setAttribute('fill', i % 2 ? '#fff09a' : '#ffd25a');
        core.style.animationDelay = `${-(i * 0.05)}s`;
        g.appendChild(core);
        extra.appendChild(g);
    }

    for (let i = 0; i < 26; i++) {
        const angle = (i * 137.5) % 360;
        const radius = 230 + (i % 5) * 18;
        const cx = 300 + Math.cos(angle * Math.PI / 180) * radius;
        const cy = 300 + Math.sin(angle * Math.PI / 180) * radius;
        const ember = document.createElementNS(svgNS, 'circle');
        ember.setAttribute('class', 'ember');
        ember.setAttribute('cx', cx.toFixed(1));
        ember.setAttribute('cy', cy.toFixed(1));
        ember.setAttribute('r', (0.8 + (i % 4) * 0.45).toFixed(1));
        ember.setAttribute('fill', i % 3 ? '#ff9a32' : '#fff2b0');
        ember.style.animationDelay = `${-(i * 0.13)}s`;
        ember.style.setProperty('--drift', `${-14 + (i % 7) * 5}px`);
        extra.appendChild(ember);
    }

    fireGroup.appendChild(extra);
}

// Fungsi boleh dipanggil kapan saja; nilai disimpan dan dirender setelah DOM siap
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
