import test from 'node:test';
import assert from 'node:assert/strict';
import { INDOOR_ROOMS } from '../data/buildingData';
import { findShortestIndoorPath } from './pathfinding';
import {
  createCustomRoom,
  findNearestNodeOnFloor,
  resolveZoneFromCoordinates
} from './customPlaces';

test('creates a custom room mapped to nearest indoor node and integrates with Dijkstra pathfinding', () => {
  const custom = createCustomRoom({
    name: 'مكتب رعاية المتفوقين',
    floorId: 'second',
    zone: 'front-stairs',
    code: '2-SP'
  });

  assert.equal(custom.floorId, 'second');
  assert.equal(custom.code, '2-SP');
  assert.ok(custom.id.startsWith('custom-'));

  const allRooms = [...INDOOR_ROOMS, custom];
  const route = findShortestIndoorPath(custom.id, 'auditorium-west', {
    rooms: allRooms
  });
  assert.equal(route.found, true);
  assert.ok(route.floorsCrossed.includes('second'));
  assert.ok(route.floorsCrossed.includes('first'));
  assert.ok(route.steps[0].instruction.includes('مكتب رعاية المتفوقين'));
  assert.ok(
    route.steps[route.steps.length - 1].instruction.includes('دكتور حسن يوسف')
  );
});

test('resolves zone and nearest floor node from 3D floor coordinates', () => {
  assert.equal(resolveZoneFromCoordinates(22, 0), 'east-wing');
  assert.equal(resolveZoneFromCoordinates(-22, 0), 'west-wing');
  assert.equal(resolveZoneFromCoordinates(2, 6.5), 'front-stairs');
  assert.equal(resolveZoneFromCoordinates(2, -6.5), 'back-stairs');
  assert.equal(resolveZoneFromCoordinates(0, 0.5), 'center');

  const node = findNearestNodeOnFloor('third', [8.4, 13.4, 5.1]);
  assert.equal(node, 'n-3-e-front');
});

test('all 20 floor x zone anchors create reachable custom places from entrance-main', () => {
  const floors = ['ground', 'first', 'second', 'third'] as const;
  const zones = ['front-stairs', 'back-stairs', 'center', 'east-wing', 'west-wing'] as const;

  for (const floorId of floors) {
    for (const zone of zones) {
      const custom = createCustomRoom({ name: `نقطة ${floorId}-${zone}`, floorId, zone });
      const route = findShortestIndoorPath('entrance-main', custom.id, {
        rooms: [...INDOOR_ROOMS, custom]
      });
      assert.equal(route.found, true, `Failed route for ${floorId}/${zone}`);
    }
  }
});
