import { Golf, COURSES, W, H } from './engine.mjs';

const ID = 'st-waiting-golf',
    STORAGE = 'super-slop-golf-v2',
    game = new Golf();
let prefs = { auto: true, best: [] };
try {
    Object.assign(prefs, JSON.parse(localStorage.getItem(STORAGE)) || {});
} catch {
    /* Optional storage. */
}
// Course records from the old layouts are not comparable; retain the auto-open preference.
if (prefs.courseVersion !== 3 || !Array.isArray(prefs.best)) prefs.best = [];
prefs.courseVersion = 3;
const save = () => {
    try {
        localStorage.setItem(STORAGE, JSON.stringify(prefs));
    } catch {
        /* Private browsing. */
    }
};
let root,
    canvas,
    ctx,
    raf = 0,
    last = 0,
    accumulator = 0,
    open = false,
    generating = false;
let pointer = null,
    angle = -0.48,
    power = 0.5,
    swing = 0,
    trail = [],
    particles = [],
    note = '',
    noteUntil = 0;
const round = Array(COURSES.length).fill(null),
    $ = (s) => root.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function updatePower(v) {
    $('.sg-power i').style.width = `${Math.round(v * 100)}%`;
    $('.sg-power').setAttribute('aria-valuenow', String(Math.round(v * 100)));
}
function cancelAim() {
    pointer = null;
    updatePower(0);
}
function labels() {
    $('.sg-course').textContent =
        `${String(game.level + 1).padStart(2, '0')} / ${String(COURSES.length).padStart(2, '0')} · ${game.course.name}`;
    $('.sg-course-tip').textContent = game.course.tip;
    $('.sg-biome').textContent = game.course.biome;
    $('.sg-par').textContent = `PAR ${game.course.par}`;
    $('.sg-strokes').textContent = game.strokes;
    $('.sg-best').textContent =
        prefs.best[game.level] > 0 ? prefs.best[game.level] : '—';
    $('.sg-state').textContent = generating
        ? 'Генерируется ответ…'
        : 'Можно играть';
    root.classList.toggle('is-generating', generating);
    $('.sg-select').value = String(game.level);
    $('.sg-result').hidden = !game.won;
    const finished = round.every((v) => v !== null);
    $('.sg-result-title').textContent = finished
        ? 'Кубок Slop — твой!'
        : game.strokes === 1
          ? 'HOLE IN ONE!'
          : game.strokes <= game.course.par
            ? 'Красивый свинг!'
            : 'Лунка пройдена!';
    $('.sg-result-text').textContent = finished
        ? `Все 6 лунок · ${round.reduce((a, b) => a + b, 0)} ударов`
        : `Ударов: ${game.strokes} · пар: ${game.course.par}`;
    $('.sg-next').textContent = finished
        ? 'Новый турнир ↻'
        : 'Следующая лунка →';
    $('.sg-dots')
        .querySelectorAll('button')
        .forEach((el, i) => {
            el.classList.toggle('active', i === game.level);
            el.classList.toggle('done', round[i] !== null);
            el.setAttribute(
                'aria-current',
                i === game.level ? 'step' : 'false',
            );
        });
}
function load(level) {
    cancelAim();
    game.load(level);
    trail = [];
    particles = [];
    swing = 0;
    note = '';
    noteUntil = 0;
    accumulator = 0;
    angle = Math.atan2(
        game.course.hole[1] - game.y,
        game.course.hole[0] - game.x,
    );
    labels();
    draw();
}
function setOpen(value) {
    open = value;
    cancelAim();
    root.classList.toggle('is-open', value);
    $('.sg-toggle').setAttribute('aria-expanded', String(value));
    if (value) wake();
    else {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
    }
}
function wake() {
    if (open && !document.hidden && !raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
    }
}
function shoot() {
    if (!game.shoot(angle, power)) return;
    swing = 0.22;
    trail = [];
    updatePower(0);
    labels();
    wake();
}
function position(e) {
    const r = canvas.getBoundingClientRect();
    return [
        ((e.clientX - r.left) * W) / r.width,
        ((e.clientY - r.top) * H) / r.height,
    ];
}
function aimAt(e) {
    const [x, y] = position(e),
        dx = game.x - x,
        dy = game.y - y,
        d = Math.hypot(dx, dy);
    if (d > 2) angle = Math.atan2(dy, dx);
    power = clamp(d / 110, 0, 1);
    updatePower(power);
    draw();
}
function win() {
    round[game.level] = game.strokes;
    if (!prefs.best[game.level] || game.strokes < prefs.best[game.level]) {
        prefs.best[game.level] = game.strokes;
        save();
    }
    for (let i = 0; i < 38; i++)
        particles.push({
            x: game.x,
            y: game.y,
            vx: (Math.random() - 0.5) * 260,
            vy: -80 - Math.random() * 170,
            life: 1.3,
            color: ['#ffda59', '#ff715b', '#a8ebee', '#fff'][i % 4],
        });
    labels();
}
function tick(time) {
    raf = 0;
    const dt = last ? Math.min((time - last) / 1000, 0.05) : 0;
    last = time;
    accumulator += dt;
    while (accumulator >= 1 / 120) {
        const event = game.step(1 / 120);
        if (event === 'win') win();
        if (event === 'water') {
            note = 'Плюх! +1 штраф · мяч возвращён';
            noteUntil = performance.now() + 2600;
            trail = [];
            labels();
        }
        accumulator -= 1 / 120;
    }
    swing = Math.max(0, swing - dt);
    if (game.moving) {
        trail.push([game.x, game.y]);
        if (trail.length > 10) trail.shift();
    } else trail = [];
    particles = particles.filter((p) => {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 250 * dt;
        return p.life > 0;
    });
    draw();
    if (
        open &&
        !document.hidden &&
        (game.moving ||
            swing > 0 ||
            particles.length ||
            performance.now() < noteUntil)
    )
        raf = requestAnimationFrame(tick);
    else last = 0;
}
function box(x, y, w, h, color, r = 8) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}
function circle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}
function drawClub() {
    if (game.won || (game.moving && !swing)) return;
    ctx.save();
    ctx.translate(game.x, game.y);
    ctx.rotate(angle);
    const pull = pointer !== null ? power * 24 : 0;
    ctx.translate(
        -17 - pull + (swing ? Math.sin((1 - swing / 0.22) * Math.PI) * 28 : 0),
        0,
    );
    ctx.rotate(swing ? (-0.4 * swing) / 0.22 : -0.12);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#153b4c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-26, -42);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.strokeStyle = '#d7e8e9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-22, -35);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.strokeStyle = '#ffb64d';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-27, -43);
    ctx.lineTo(-22, -35);
    ctx.stroke();
    box(-4, -4, 12, 21, '#123e50', 4);
    box(-2, -3, 8, 16, '#ecf7f5', 3);
    ctx.restore();
}
function draw() {
    if (!ctx) return;
    const theme = game.course.theme;
    const palette = {
        meadow:  { sky: ['#89dbe8', '#dbf4c7'], rim: '#f5eac1', ground: '#70bb70', wall: ['#b9794d', '#f4c27c'], green: ['#99d587', '#b6e49c'] },
        desert:  { sky: ['#f3ae79', '#ffdd9f'], rim: '#f7dfad', ground: '#d5a969', wall: ['#a6593e', '#e68f5a'], green: ['#d9bd76', '#e4d08d'] },
        jungle:  { sky: ['#4b9b8f', '#a9dca4'], rim: '#acd4a1', ground: '#4d9b69', wall: ['#496458', '#8fa77b'], green: ['#7dbb79', '#a1d68d'] },
        ice:     { sky: ['#7abbdc', '#d9f5ef'], rim: '#e3f8f5', ground: '#a0d6db', wall: ['#5491aa', '#bcebf0'], green: ['#b8e5e3', '#d5f2e9'] },
        volcano: { sky: ['#824f69', '#e7a06d'], rim: '#e3ac83', ground: '#a77c68', wall: ['#5f4850', '#8b6263'], green: ['#c09b78', '#d9b38a'] },
        space:   { sky: ['#282c63', '#806bb0'], rim: '#aea2d3', ground: '#706ea3', wall: ['#4b477f', '#aaa4da'], green: ['#9990c0', '#bab0db'] },
    }[theme];
    ctx.clearRect(0, 0, W, H);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, palette.sky[0]);
    sky.addColorStop(1, palette.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    box(9, 21, 462, 296, '#163d4980', 18);
    box(9, 9, 462, 299, palette.rim, 18);
    box(18, 18, 444, 284, palette.ground, 12);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(18, 18, 444, 284, 12);
    ctx.clip();
    ctx.fillStyle = '#ffffff0d';
    for (let i = -H; i < W; i += 74) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 37, 0);
        ctx.lineTo(i + 37 + H, H);
        ctx.lineTo(i + H, H);
        ctx.fill();
    }
    // Large, translucent landmarks make each biome legible without implying obstacles.
    ctx.save();
    ctx.globalAlpha = 0.23;
    if (theme === 'meadow') {
        for (const [x, y] of [[85, 85], [345, 245], [185, 260]]) {
            circle(x, y, 18, '#fdf4c6'); circle(x - 14, y - 3, 12, '#fdf4c6');
            circle(x + 14, y - 3, 12, '#fdf4c6'); circle(x, y, 6, '#e5a647');
        }
    } else if (theme === 'desert') {
        ctx.strokeStyle = '#855839'; ctx.lineWidth = 8; ctx.lineCap = 'round';
        for (const [x, y] of [[75, 100], [370, 252]]) {
            ctx.beginPath(); ctx.moveTo(x, y + 25); ctx.lineTo(x, y - 20);
            ctx.moveTo(x, y + 4); ctx.lineTo(x - 14, y - 4); ctx.lineTo(x - 14, y - 13);
            ctx.moveTo(x, y - 3); ctx.lineTo(x + 13, y - 10); ctx.lineTo(x + 13, y - 19); ctx.stroke();
        }
    } else if (theme === 'jungle') {
        for (const [x, y] of [[85, 90], [380, 260], [245, 245]]) {
            ctx.fillStyle = '#174c3c';
            for (let n = 0; n < 5; n++) {
                ctx.save(); ctx.translate(x, y); ctx.rotate(n * Math.PI * 2 / 5);
                ctx.beginPath(); ctx.ellipse(13, 0, 16, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
        }
    } else if (theme === 'ice') {
        ctx.fillStyle = '#ffffff';
        for (const [x, y] of [[80, 85], [370, 245]]) {
            ctx.beginPath(); ctx.moveTo(x - 30, y + 18); ctx.lineTo(x, y - 26); ctx.lineTo(x + 30, y + 18); ctx.closePath(); ctx.fill();
        }
    } else if (theme === 'volcano') {
        ctx.strokeStyle = '#ffcf7b'; ctx.lineWidth = 4;
        for (const [x, y] of [[65, 90], [300, 65], [410, 250]]) {
            ctx.beginPath(); ctx.moveTo(x - 22, y - 15); ctx.lineTo(x - 4, y - 3); ctx.lineTo(x - 9, y + 5); ctx.lineTo(x + 20, y + 18); ctx.stroke();
        }
    } else {
        for (const [x, y, r] of [[85, 90, 23], [390, 250, 19], [230, 210, 12]]) {
            circle(x, y, r, '#dfc8fd');
            ctx.strokeStyle = '#fdf1ff'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.4, -0.35, 0, Math.PI * 2); ctx.stroke();
        }
    }
    ctx.restore();
    // Decorative motifs are painted under the play objects and have no collision.
    for (let i = 0; i < 45; i++) {
        const x = 30 + (i * 97 % 420), y = 29 + (i * 53 % 260);
        ctx.save();
        ctx.translate(x, y);
        if (theme === 'meadow') {
            circle(0, 0, 3, '#fff4cfaa'); circle(0, 0, 1, '#edb454');
        } else if (theme === 'desert') {
            ctx.strokeStyle = '#f9db9c88'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(0, 2, 6, Math.PI, Math.PI * 1.9); ctx.stroke();
        } else if (theme === 'jungle') {
            ctx.rotate(i); ctx.fillStyle = '#c5e2a455';
            ctx.beginPath(); ctx.ellipse(0, 0, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
        } else if (theme === 'ice') {
            ctx.strokeStyle = '#efffff99'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
        } else if (theme === 'volcano') {
            circle(0, 0, 2, '#f8bd7a88'); circle(4, -4, 1, '#ffdf9a99');
        } else {
            ctx.fillStyle = '#f5eaffaa'; ctx.fillRect(-1, -3, 2, 6); ctx.fillRect(-3, -1, 6, 2);
        }
        ctx.restore();
    }
    circle(...game.course.hole, 37, palette.green[0]);
    circle(...game.course.hole, 28, palette.green[1]);
    for (const [x, y, w, h] of game.course.sand) {
        box(x, y + 3, w, h, '#a99360', 2);
        box(x, y, w, h, '#f4d28d', 0);
        for (let i = 0; i < 26; i++)
            circle(
                x + 13 + ((i * 37) % Math.max(1, w - 26)),
                y + 12 + ((i * 19) % Math.max(1, h - 24)),
                1.2,
                '#caa76a',
            );
    }
    for (const [x, y, w, h] of game.course.water) {
        box(x - 3, y - 3, w + 6, h + 6, '#377e69', 2);
        box(x, y, w, h, '#329ec3', 0);
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        ctx.strokeStyle = '#8de8eb';
        ctx.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.moveTo(x + 10, y + 17 + i * 22);
            ctx.quadraticCurveTo(
                x + w / 2,
                y + 24 + i * 22,
                x + w - 10,
                y + 17 + i * 22,
            );
            ctx.stroke();
        }
        ctx.restore();
    }
    for (const [x, y, w, h] of game.course.walls) {
        box(x + 5, y + 7, w, h, '#235d5480', 5);
        box(x, y, w, h, palette.wall[0], 5);
        box(x, y, w - 4, h - 5, palette.wall[1], 5);
        box(x + 5, y + 5, 4, h - 15, '#ffffff55', 2);
        ctx.strokeStyle = '#263e3b35'; ctx.lineWidth = 1;
        for (let yy = y + 20; yy < y + h - 4; yy += 24) {
            ctx.beginPath(); ctx.moveTo(x + 5, yy); ctx.lineTo(x + w - 6, yy); ctx.stroke();
        }
    }
    circle(...game.course.start, 14, '#ffffff35');
    const [hx, hy] = game.course.hole;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(1, 0.7);
    circle(0, 0, 13, '#357a56');
    circle(0, 0, 9, '#153d48');
    ctx.restore();
    ctx.strokeStyle = '#18495a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx, hy - 2);
    ctx.lineTo(hx, hy - 39);
    ctx.stroke();
    ctx.strokeStyle = '#fff8d5';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ff7054';
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy - 39);
    ctx.lineTo(hx + 27, hy - 33);
    ctx.lineTo(hx + 1, hy - 24);
    ctx.fill();
    ctx.fillStyle = '#fff4d2';
    ctx.font = 'bold 9px system-ui';
    ctx.fillText(String(game.level + 1), hx + 7, hy - 29);
    trail.forEach(([x, y], i) =>
        circle(x, y, 2 + i * 0.35, `rgba(255,255,235,${i / 22})`),
    );
    if (!game.won && !game.moving) {
        // Preview uses the same physics as the real shot, including bounces and hazards.
        const preview = new Golf();
        preview.load(game.level);
        preview.x = game.x;
        preview.y = game.y;
        preview.shoot(angle, power);
        for (let i = 0; i < 240 && preview.moving; i++) {
            const event = preview.step(1 / 120);
            if (event === 'water') break;
            if (i % 7 === 0) circle(preview.x, preview.y, 2.2, '#fff9cfcc');
            if (event === 'win') break;
        }

    }
    drawClub();
    if (!game.won) {
        ctx.save();
        ctx.translate(game.x + 2, game.y + 5);
        ctx.scale(1, 0.45);
        circle(0, 0, 9, '#164c5966');
        ctx.restore();
        circle(game.x, game.y, 7.5, '#214b58');
        circle(game.x, game.y - 1, 6.5, '#fffdee');
        circle(game.x - 2, game.y - 3, 2, '#fff');
        circle(game.x + 3, game.y + 1, 1, '#c3d6c6');
    }
    for (const p of particles) {
        ctx.globalAlpha = Math.min(1, p.life);
        box(p.x, p.y, 5, 8, p.color, 1);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (note && performance.now() < noteUntil) {
        box(60, 267, 360, 28, '#163f50ed', 12);
        ctx.fillStyle = '#fff4d2';
        ctx.textAlign = 'center';
        ctx.font = 'bold 13px system-ui';
        ctx.fillText(note, 240, 286);
        ctx.textAlign = 'start';
    }
}
function init() {
    if (document.getElementById(ID)) return;
    root = document.createElement('div');
    root.id = ID;
    root.innerHTML = `
 <section class="sg-panel" aria-label="Super Slop Golf">
 <header class="sg-header"><div class="sg-logo" aria-label="Super Slop Golf"><span>SUPER SLOP</span><strong>GOLF<span class="sg-logo-ball">●</span></strong></div><div class="sg-header-right"><span class="sg-edition">WAIT & PLAY</span><button class="sg-close" type="button" aria-label="Закрыть игру">×</button></div></header>
 <div class="sg-topline"><span class="sg-state" role="status"></span><label class="sg-auto"><input type="checkbox"> Автооткрытие</label></div>
 <div class="sg-course-row"><div><span class="sg-eyebrow">МАРШРУТ ТУРА <b class="sg-biome"></b></span><strong class="sg-course"></strong><span class="sg-course-tip"></span></div><span class="sg-par"></span></div>
 <div class="sg-stage"><canvas width="960" height="640" tabindex="0" aria-label="Поле: потяните от мяча назад и отпустите. С клавиатуры: стрелки — направление, плюс и минус — сила, пробел — удар."></canvas><div class="sg-result" role="status" hidden><span class="sg-trophy">★</span><strong class="sg-result-title"></strong><span class="sg-result-text"></span><button class="sg-next" type="button">Следующая лунка →</button></div></div>
 <div class="sg-hud"><div><span>УДАРЫ</span><strong class="sg-strokes">0</strong></div><div><span>РЕКОРД</span><strong class="sg-best">—</strong></div><div class="sg-power-wrap"><span>СИЛА УДАРА</span><div class="sg-power" role="meter" aria-label="Сила удара" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div></div></div>
 <div class="sg-help"><span>↙ ПОТЯНИ НАЗАД</span><span>ОТПУСТИ ДЛЯ УДАРА ↗</span></div>
 <footer class="sg-footer"><label class="sg-level-label"><span class="sg-sr">Выбор лунки</span><select class="sg-select">${COURSES.map((c, i) => `<option value="${i}">${i + 1}. ${c.name}</option>`).join('')}</select></label><button class="sg-reset" type="button" title="Повторить текущую лунку">↻ Заново</button></footer>
 <nav class="sg-dots" aria-label="Лунки">${COURSES.map((c, i) => `<button type="button" data-level="${i}" aria-label="Лунка ${i + 1}: ${c.name}">${i + 1}</button>`).join('')}</nav>
 </section><button class="sg-toggle" type="button" aria-label="Super Slop Golf: открыть или закрыть" aria-expanded="false"><span>⛳</span> GOLF</button>`;
    document.body.append(root);
    canvas = $('canvas');
    ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    $('.sg-toggle').addEventListener('click', () => setOpen(!open));
    $('.sg-close').addEventListener('click', () => setOpen(false));
    $('.sg-reset').addEventListener('click', () => load(game.level));
    $('.sg-select').addEventListener('change', (e) =>
        load(Number(e.target.value)),
    );
    $('.sg-dots').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (b) load(Number(b.dataset.level));
    });
    $('.sg-next').addEventListener('click', () => {
        if (round.every((v) => v !== null)) {
            round.fill(null);
            load(0);
        } else {
            let i = (game.level + 1) % COURSES.length;
            while (round[i] !== null) i = (i + 1) % COURSES.length;
            load(i);
        }
    });
    $('.sg-auto input').checked = prefs.auto;
    $('.sg-auto input').addEventListener('change', (e) => {
        prefs.auto = e.target.checked;
        save();
    });
    canvas.addEventListener('pointerdown', (e) => {
        if (
            pointer !== null ||
            game.moving ||
            game.won ||
            (e.pointerType === 'mouse' && e.button !== 0)
        )
            return;
        const [x, y] = position(e);
        if (Math.hypot(x - game.x, y - game.y) > 36) return;
        pointer = e.pointerId;
        canvas.setPointerCapture(pointer);
        canvas.focus({ preventScroll: true });
        e.preventDefault();
        aimAt(e);
    });
    canvas.addEventListener('pointermove', (e) => {
        if (e.pointerId === pointer) aimAt(e);
    });
    canvas.addEventListener('pointerup', (e) => {
        if (e.pointerId !== pointer) return;
        aimAt(e);
        pointer = null;
        if (power > 0.045) shoot();
        else updatePower(0);
    });
    canvas.addEventListener('pointercancel', cancelAim);
    canvas.addEventListener('lostpointercapture', () => {
        if (pointer !== null) cancelAim();
    });
    canvas.addEventListener('keydown', (e) => {
        if (
            ![
                'ArrowLeft',
                'ArrowRight',
                'ArrowUp',
                'ArrowDown',
                '+',
                '=',
                '-',
                ' ',
                'Escape',
            ].includes(e.key)
        )
            return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
            cancelAim();
            setOpen(false);
            $('.sg-toggle').focus();
            return;
        }
        if (game.moving || game.won) return;
        if (e.key === 'ArrowLeft') angle -= 0.06;
        if (e.key === 'ArrowRight') angle += 0.06;
        if (['ArrowUp', '+', '='].includes(e.key))
            power = clamp(power + 0.05, 0.06, 1);
        if (['ArrowDown', '-'].includes(e.key))
            power = clamp(power - 0.05, 0.06, 1);
        if (e.key === ' ' && !e.repeat) shoot();
        else {
            updatePower(power);
            draw();
        }
    });
    document.addEventListener('visibilitychange', () => {
        cancelAim();
        if (document.hidden) {
            cancelAnimationFrame(raf);
            raf = 0;
            last = 0;
        } else wake();
    });
    load(0);
    const context = globalThis.SillyTavern?.getContext?.();
    if (context?.eventSource) {
        const events = context.eventTypes || context.event_types;
        if (events?.GENERATION_STARTED)
            context.eventSource.on(
                events.GENERATION_STARTED,
                (type, options, dryRun) => {
                    if (dryRun || type === 'quiet') return;
                    generating = true;
                    labels();
                    if (prefs.auto) setOpen(true);
                },
            );
        const finish = () => {
            generating = false;
            labels();
        };
        for (const event of [
            events?.GENERATION_ENDED,
            events?.GENERATION_STOPPED,
        ])
            if (event) context.eventSource.on(event, finish);
        if (events?.CHAT_CHANGED)
            context.eventSource.on(events.CHAT_CHANGED, finish);
    }
}
if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
