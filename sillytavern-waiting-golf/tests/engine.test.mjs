import { strict as assert } from 'node:assert';
import { Golf, COURSES, R, W, H, inside } from '../engine.mjs';

for (let level = 0; level < COURSES.length; level++) {
    const course = COURSES[level];
    const game = new Golf();
    game.load(level);
    for (const point of [course.start, course.hole]) {
        assert(point[0] >= 18 + R && point[0] <= W - 18 - R);
        assert(point[1] >= 18 + R && point[1] <= H - 18 - R);
        assert(![...course.walls, ...course.water].some(r => inside(...point, r)), `${course.name}: blocked point`);
    }
    // Check a ball-sized route exists through the playable area.
    const step = 4, blocked = (x, y) => x < 25 || x > 455 || y < 25 || y > 295 ||
        [...course.walls, ...course.water].some(([rx, ry, rw, rh]) =>
            x > rx - R && x < rx + rw + R && y > ry - R && y < ry + rh + R);
    const start = course.start.map(v => Math.round(v / step));
    const queue = [start], seen = new Set([start.join(',')]);
    let found = false;
    for (let i = 0; i < queue.length; i++) {
        const [x, y] = queue[i];
        if (Math.hypot(x * step - course.hole[0], y * step - course.hole[1]) < 10) { found = true; break; }
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const nx = x + dx, ny = y + dy, key = `${nx},${ny}`;
            if (!seen.has(key) && !blocked(nx * step, ny * step)) { seen.add(key); queue.push([nx, ny]); }
        }
    }
    assert(found, `${course.name}: no route to hole`);
    assert(game.shoot(0, 0.5));
    assert(!game.shoot(0, 0.5));
    for (let i = 0; i < 1200 && game.moving; i++) game.step(1 / 120);
    assert(!game.moving, `${course.name}: ball never stopped`);
}
const game = new Golf();
game.load(3);
game.x = 214; game.y = 80; game.lastShot = [100, 80]; game.vx = 150; game.vy = 0;
assert.equal(game.step(1 / 120), 'water');
assert.deepEqual([game.x, game.y, game.strokes], [100, 80, 1]);
console.log('Course routes and physics checks passed.');
assert.equal(new Set(COURSES.map(c => c.theme)).size, COURSES.length, 'Every course has its own biome');
// The ice biome should roll farther than normal turf at the same speed.
const normal = new Golf(), ice = new Golf();
normal.load(0); ice.load(3);
normal.x = ice.x = 70; normal.y = ice.y = 170;
normal.vx = ice.vx = 100; normal.vy = ice.vy = 0;
for (let i = 0; i < 30; i++) { normal.step(1 / 120); ice.step(1 / 120); }
assert(ice.x > normal.x, 'Ice should have less friction');
