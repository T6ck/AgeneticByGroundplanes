import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCamera, layoutText, hexA} from '../public/desk-render.mjs';

test('a desk point projected to the screen comes back to the same desk point', () => {
  for (const v of [{tilt: 50, turn: -3, zoom: 1, fx: 0, fy: 0}, {tilt: 32, turn: 18, zoom: 2.4, fx: -300, fy: 120}, {tilt: 64, turn: -25, zoom: .4, fx: 90, fy: -500}]) {
    const cam = makeCamera({...v, cx: 700, cy: 460, perspective: 2200});
    for (const [x, y, h] of [[0, 0, 0], [-420, 260, 0], [380, -510, 0], [120, 40, 18]]) {
      const [sx, sy] = cam.project(x, y, h);
      const [bx, by] = cam.unproject(sx, sy, h);
      assert.ok(Math.abs(bx - x) < 1e-6 && Math.abs(by - y) < 1e-6, JSON.stringify({v, x, y, h, bx, by}));
    }
  }
});

test('the far edge of the desk is drawn smaller than the near edge', () => {
  const cam = makeCamera({tilt: 50, turn: 0, zoom: 1, fx: 0, fy: 0, cx: 0, cy: 0, perspective: 2200});
  const near = cam.project(100, 300)[0] - cam.project(-100, 300)[0], far = cam.project(100, -300)[0] - cam.project(-100, -300)[0];
  assert.ok(far < near);
  assert.ok(cam.project(0, -300)[1] < cam.project(0, 300)[1], 'away from the viewer is up the screen');
});

test('text wraps to the width and keeps each quoted passage as one marked run', () => {
  const measure = text => text.length * 7;
  const layout = layoutText(measure, [{text: 'Sample interview: Mira runs a practice. '}, {text: 'She needs to see which document supports a decision.', claims: ['C1']}, {text: ' Related notes follow.'}], 210, 14, 1.5);
  for (const line of layout.lines) assert.ok(line.width <= 210, 'no line is wider than the paper');
  const marked = layout.lines.flatMap(l => l.runs).filter(r => r.seg === 1).map(r => r.text).join(' ');
  assert.equal(marked, 'She needs to see which document supports a decision.');
  assert.equal(layout.lineHeight, 21);
});

test('colours are written with the alpha they are given', () => {
  assert.equal(hexA('#6f9fe6', .2), 'rgba(111,159,230,0.2)');
});
