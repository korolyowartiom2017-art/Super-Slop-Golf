export const W = 480,
    H = 320,
    R = 7,
    MAX_SPEED = 510;
// Each course introduces a different decision before combining hazards in the finale.
export const COURSES = [
    {
        name: 'Цветочный луг', biome: 'ЛУГ', par: 2, theme: 'meadow',
        tip: 'Разогрейся: потяни мяч назад и отпусти.',
        start: [76, 242], hole: [389, 83],
        walls: [], sand: [], water: [],
    },
    {
        name: 'Пески миража', biome: 'ПУСТЫНЯ', par: 3, theme: 'desert',
        tip: 'Обойди каменную стену снизу или сыграй рикошетом.',
        start: [70, 245], hole: [400, 73],
        walls: [[214, 18, 28, 190]],
        sand: [[286, 199, 92, 51]], water: [],
    },
    {
        name: 'Затерянные джунгли', biome: 'ДЖУНГЛИ', par: 3, theme: 'jungle',
        tip: 'Песок гасит скорость — ищи дорожку вокруг него.',
        start: [65, 247], hole: [408, 70],
        walls: [[310, 114, 26, 118]],
        sand: [[135, 118, 130, 86], [255, 238, 77, 44]], water: [],
    },
    {
        name: 'Ледяной пролив', biome: 'ЛЕДНИК', par: 3, theme: 'ice', drag: 110,
        tip: 'На льду мяч катится дальше. Вода: возврат и +1 удар.',
        start: [68, 241], hole: [409, 78],
        walls: [[335, 144, 24, 90]], sand: [[91, 93, 78, 48]],
        water: [[215, 18, 60, 106], [215, 196, 60, 106]],
    },
    {
        name: 'Огненный каньон', biome: 'ВУЛКАН', par: 4, theme: 'volcano',
        tip: 'Проведи мяч через чередующиеся повороты.',
        start: [65, 250], hole: [412, 67],
        walls: [[145, 18, 27, 176], [250, 126, 27, 176], [349, 18, 27, 166]],
        sand: [[176, 224, 60, 46]], water: [],
    },
    {
        name: 'Звёздный финал', biome: 'КОСМОС', par: 4, theme: 'space',
        tip: 'Сначала выбери безопасный путь, затем целься к флажку.',
        start: [65, 252], hole: [411, 69],
        walls: [[142, 118, 27, 184], [310, 18, 27, 144]],
        sand: [[181, 50, 105, 68]], water: [[218, 202, 68, 100]],
    },
];
export const inside = (x, y, r) =>
    x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3];
export class Golf {
    constructor() {
        this.load(0);
    }
    get course() {
        return COURSES[this.level];
    }
    get moving() {
        return Math.hypot(this.vx, this.vy) > 0;
    }
    load(level) {
        this.level = Math.max(0, Math.min(COURSES.length - 1, level));
        [this.x, this.y] = this.course.start;
        this.vx = this.vy = this.strokes = 0;
        this.won = false;
        this.lastShot = [this.x, this.y];
    }
    shoot(angle, power) {
        if (this.won || this.moving || power <= 0) return false;
        this.lastShot = [this.x, this.y];
        const speed = MAX_SPEED * Math.max(0.06, Math.min(1, power));
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.strokes++;
        return true;
    }
    // Fixed 120 Hz simulation; maximum travel per step is 4.25 pixels.
    step(dt) {
        if (!this.moving || this.won) return null;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        const min = 18 + R,
            maxX = W - min,
            maxY = H - min;
        if (this.x < min) {
            this.x = min;
            this.vx = Math.abs(this.vx) * 0.78;
        }
        if (this.x > maxX) {
            this.x = maxX;
            this.vx = -Math.abs(this.vx) * 0.78;
        }
        if (this.y < min) {
            this.y = min;
            this.vy = Math.abs(this.vy) * 0.78;
        }
        if (this.y > maxY) {
            this.y = maxY;
            this.vy = -Math.abs(this.vy) * 0.78;
        }
        for (const [x, y, w, h] of this.course.walls) {
            const cx = Math.max(x, Math.min(this.x, x + w)),
                cy = Math.max(y, Math.min(this.y, y + h));
            const dx = this.x - cx,
                dy = this.y - cy,
                d = Math.hypot(dx, dy);
            if (d >= R) continue;
            if (d > 0) {
                const nx = dx / d,
                    ny = dy / d;
                this.x += nx * (R - d);
                this.y += ny * (R - d);
                const dot = this.vx * nx + this.vy * ny;
                if (dot < 0) {
                    this.vx -= 1.78 * dot * nx;
                    this.vy -= 1.78 * dot * ny;
                }
            } else {
                this.x = x - R;
                this.vx = -Math.abs(this.vx);
            }
        }
        if (this.course.water.some((r) => inside(this.x, this.y, r))) {
            [this.x, this.y] = this.lastShot;
            this.vx = this.vy = 0;
            this.strokes++;
            return 'water';
        }
        const speed = Math.hypot(this.vx, this.vy);
        if (
            Math.hypot(
                this.x - this.course.hole[0],
                this.y - this.course.hole[1],
            ) < 12 &&
            speed < 170
        ) {
            [this.x, this.y] = this.course.hole;
            this.vx = this.vy = 0;
            this.won = true;
            return 'win';
        }
        const drag = this.course.sand.some((r) => inside(this.x, this.y, r))
            ? 540
            : (this.course.drag ?? 180);
        const next = Math.max(0, speed - drag * dt);
        this.vx *= next / speed;
        this.vy *= next / speed;
        return null;
    }
}
