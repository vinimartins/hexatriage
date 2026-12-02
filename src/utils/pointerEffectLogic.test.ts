import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSparseHexNodeAnchors,
  clampNumber,
  computeHexNodeResponse,
  findActivePortLinks,
  findPointerConnections,
  getPointyHexVertices,
  shouldEnableInteractivePointer,
} from './pointerEffectLogic';

test('clampNumber constrains values within inclusive bounds and guards non-finite inputs', () => {
  assert.equal(clampNumber(1.5, -1, 1), 1);
  assert.equal(clampNumber(-2.5, -1, 1), -1);
  assert.equal(clampNumber(0.3, -1, 1), 0.3);
  assert.equal(clampNumber(Number.NaN, -1, 1), 0);
});

test('shouldEnableInteractivePointer disables effects under reduced motion or coarse pointer', () => {
  assert.equal(shouldEnableInteractivePointer({ reducedMotion: false, coarsePointer: false }), true);
  assert.equal(shouldEnableInteractivePointer({ reducedMotion: true, coarsePointer: false }), false);
  assert.equal(shouldEnableInteractivePointer({ reducedMotion: false, coarsePointer: true }), false);
});

test('buildSparseHexNodeAnchors generates spaced-out staggered rows without crowding', () => {
  assert.deepEqual(buildSparseHexNodeAnchors(0, 500), []);
  const spacing = 112;
  const anchors = buildSparseHexNodeAnchors(1440, 900, spacing);
  assert.ok(anchors.length > 80 && anchors.length < 260);

  const evenRowFirst = anchors.find((a) => a.cy === 0);
  const oddRowFirst = anchors.find((a) => a.cy > 0);
  assert.ok(evenRowFirst && oddRowFirst);
  assert.equal(oddRowFirst.cx - evenRowFirst.cx, spacing * 0.5);
});

test('getPointyHexVertices returns 6 symmetrical vertices at requested radius', () => {
  const vertices = getPointyHexVertices(100, 200, 10);
  assert.equal(vertices.length, 6);
  assert.equal(vertices[0].x, 100);
  assert.equal(vertices[0].y, 190);
  assert.equal(vertices[3].x, 100);
  assert.equal(vertices[3].y, 210);
});

test('computeHexNodeResponse produces smooth radial falloff and subtle expansion inside influence radius', () => {
  const outside = computeHexNodeResponse(0, 0, 320, 0, 250, 10);
  assert.equal(outside.intensity, 0);
  assert.equal(outside.offsetX, 0);
  assert.equal(outside.offsetY, 0);
  assert.equal(outside.scale, 1);

  const inside = computeHexNodeResponse(100, 100, 180, 100, 250, 10);
  assert.ok(inside.intensity > 0 && inside.intensity < 1);
  assert.ok(inside.offsetX > 0 && inside.offsetX <= 10);
  assert.ok(inside.scale > 1 && inside.scale <= 1.34);
});

test('findActivePortLinks connects nearby activated hexagonal nodes and excludes distant/cold pairs', () => {
  const links = findActivePortLinks(
    [
      { x: 100, y: 100, intensity: 0.7 },
      { x: 210, y: 120, intensity: 0.25 },
      { x: 600, y: 600, intensity: 0.8 },
      { x: 140, y: 120, intensity: 0.01 },
    ],
    175,
    0.14
  );

  assert.equal(links.length, 1);
  assert.equal(links[0].fromIndex, 0);
  assert.equal(links[0].toIndex, 1);
  assert.ok(links[0].strength > 0.1 && links[0].strength <= 1);
});

test('findPointerConnections returns closest nodes sorted by distance capped at maxCount', () => {
  const nodes = [
    { x: 110, y: 100 },
    { x: 150, y: 100 },
    { x: 230, y: 100 },
    { x: 500, y: 500 },
  ];

  const connections = findPointerConnections(nodes, 100, 100, 195, 2);
  assert.equal(connections.length, 2);
  assert.equal(connections[0].nodeIndex, 0);
  assert.equal(connections[1].nodeIndex, 1);
  assert.ok(connections[0].strength > connections[1].strength);
});
