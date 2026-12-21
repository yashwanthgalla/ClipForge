import test from 'node:test';
import assert from 'node:assert/strict';
import { splitVideo, partLabel } from '../src/utils/clips.ts';
import { normalizeSignedAngle, rotatedBounds } from '../src/utils/videoTransform.ts';

test('three hours yields 360 adjacent 30-second clips', () => {
  const clips = splitVideo(10800);
  assert.equal(clips.length, 360);
  assert.equal(new Set(clips.map(c => c.id)).size, clips.length);
  clips.forEach((clip, i) => {
    assert.equal(clip.start, i * 30);
    assert.equal(clip.end, i * 30 + 30);
  });
});

test('merge only a trailing remainder shorter than 1.5 seconds', () => {
  const ends = duration => splitVideo(duration).map(c => c.end);
  assert.deepEqual(ends(0.5), [0.5]);
  assert.deepEqual(ends(30), [30]);
  assert.deepEqual(ends(61.49), [30, 61.49]);
  assert.deepEqual(ends(61.5), [30, 60, 61.5]);
  for (const invalid of [0, -1, Infinity, NaN]) assert.deepEqual(ends(invalid), []);
});

test('part labels use original numbers and omit unused separators', () => {
  assert.equal(partLabel(' Summit ', true, 23), 'Summit • PART 23');
  assert.equal(partLabel(' ', true, 23), 'PART 23');
  assert.equal(partLabel('Summit', false, 23), 'Summit');
  assert.equal(partLabel('', false, 23), '');
});

test('rotation wraps angles and swaps crop bounds at a quarter turn', () => {
  assert.equal(normalizeSignedAngle(270), -90);
  assert.equal(normalizeSignedAngle(-270), 90);
  const quarter = rotatedBounds(1080, 1920, -90);
  assert.equal(Math.round(quarter.width), 1920);
  assert.equal(Math.round(quarter.height), 1080);
  const diagonal = rotatedBounds(1080, 1920, 45);
  assert.ok(Math.abs(diagonal.width - diagonal.height) < 0.001);
});
