import test from 'node:test';
import assert from 'node:assert/strict';
import { getRoomVisualMedia, INDOOR_ROOMS } from '../data/buildingData';
import {
  buildArchitecturalPathPoints,
  filterRooms,
  findShortestIndoorPath,
  formatWalkingDuration,
  getFloorExplosionOffset
} from './pathfinding';

test('finds same-floor shortest path from Main Entrance to Ground Floor Library and Translation Halls', () => {
  const libRoute = findShortestIndoorPath('entrance-main', 'faculty-library');
  assert.equal(libRoute.found, true);
  assert.deepEqual(libRoute.floorsCrossed, ['ground']);
  assert.ok(libRoute.totalDistanceMeters > 10 && libRoute.totalDistanceMeters < 45);
  assert.equal(libRoute.steps[0].kind, 'start');
  assert.equal(libRoute.steps[libRoute.steps.length - 1].kind, 'arrive');

  const transRoute = findShortestIndoorPath('entrance-main', 'trans-english');
  assert.equal(transRoute.found, true);
  assert.deepEqual(transRoute.floorsCrossed, ['ground']);
});

test('finds multi-floor route via stairs by default and via elevator when accessibleOnly is true', () => {
  const stairRoute = findShortestIndoorPath('entrance-main', 'dean-office', {
    accessibleOnly: false
  });
  assert.equal(stairRoute.found, true);
  assert.ok(stairRoute.floorsCrossed.includes('ground'));
  assert.ok(stairRoute.floorsCrossed.includes('second'));
  assert.ok(stairRoute.steps.some((s) => s.kind === 'stair'));

  const elevatorRoute = findShortestIndoorPath('entrance-main', 'controls-unit', {
    accessibleOnly: true
  });
  assert.equal(elevatorRoute.found, true);
  assert.ok(elevatorRoute.floorsCrossed.includes('third'));
  assert.equal(
    elevatorRoute.steps.some((s) => s.kind === 'stair'),
    false
  );
  assert.ok(elevatorRoute.steps.some((s) => s.kind === 'elevator'));
});

test('handles identical origin and destination cleanly', () => {
  const result = findShortestIndoorPath('dr-rashad-office', 'dr-rashad-office');
  assert.equal(result.found, true);
  assert.equal(result.totalDistanceMeters, 0);
  assert.equal(result.steps.length, 1);
  assert.equal(result.steps[0].kind, 'arrive');
});

test('returns found=false for unknown room IDs', () => {
  const result = findShortestIndoorPath('non-existent', 'entrance-main');
  assert.equal(result.found, false);
  assert.equal(result.waypoints.length, 0);
});

test('enforces updated 4-floor directory rules (no Arabic Dept, Dean & Chinese on 2nd, Controls on 3rd, Doctors beside East Auditorium)', () => {
  assert.equal(
    INDOOR_ROOMS.some((r) => r.name.includes('اللغة العربية') || r.id === 'dept-arabic'),
    false
  );

  const rashad = filterRooms(INDOOR_ROOMS, 'محمد رشاد', 'first');
  assert.equal(rashad.length, 1);
  assert.equal(rashad[0].id, 'dr-rashad-office');
  assert.equal(rashad[0].markerGender, 'male');

  const adelOffice = filterRooms(INDOOR_ROOMS, '1-AD', 'first');
  assert.equal(adelOffice.length, 1);
  assert.equal(adelOffice[0].markerGender, 'male');

  const chineseDept = filterRooms(INDOOR_ROOMS, 'اللغة الصينية', 'second');
  assert.ok(chineseDept.some((r) => r.id === 'dept-chinese'));

  const dean = filterRooms(INDOOR_ROOMS, 'محمد الضبع', 'second');
  assert.equal(dean.length, 1);
  assert.equal(dean[0].id, 'dean-office');
  assert.equal(dean[0].markerGender, 'male');

  const thirdFloor = filterRooms(INDOOR_ROOMS, '', 'third');
  assert.ok(thirdFloor.some((r) => r.id === 'controls-unit'));
  assert.ok(thirdFloor.some((r) => r.id === 'dept-french-3'));

  const byCode = filterRooms(INDOOR_ROOMS, 'G-LIB', 'ground');
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].id, 'faculty-library');

  // Matches characterName guides (شهد, جينا, مادونا وملك)
  assert.ok(filterRooms(INDOOR_ROOMS, 'شهد', 'all').some((r) => r.id === 'auditorium-east'));
  assert.ok(filterRooms(INDOOR_ROOMS, 'جينا', 'all').some((r) => r.id === 'entrance-main'));
  assert.ok(filterRooms(INDOOR_ROOMS, 'مادونا', 'all').some((r) => r.id === 'auditorium-west'));
});

test('verifies every room in INDOOR_ROOMS has unique ID/code, valid media, and reachable routes via stairs & elevator', () => {
  const ids = new Set<string>();
  const codes = new Set<string>();

  for (const room of INDOOR_ROOMS) {
    assert.equal(ids.has(room.id), false, `Duplicate room id: ${room.id}`);
    assert.equal(codes.has(room.code), false, `Duplicate room code: ${room.code}`);
    ids.add(room.id);
    codes.add(room.code);

    const media = getRoomVisualMedia(room);
    assert.ok(media.primaryUrl.startsWith('/'), `Invalid media URL for ${room.id}`);

    const stairRoute = findShortestIndoorPath('entrance-main', room.id, {
      accessibleOnly: false
    });
    assert.equal(stairRoute.found, true, `Unreachable via stairs: ${room.id}`);

    const elevRoute = findShortestIndoorPath('entrance-main', room.id, {
      accessibleOnly: true
    });
    assert.equal(elevRoute.found, true, `Unreachable via elevator: ${room.id}`);
  }
});

test('computes floor explosion offsets and walking duration formatting', () => {
  assert.equal(getFloorExplosionOffset(2, 'assembled'), 0);
  assert.equal(getFloorExplosionOffset(2, 'cutaway'), 0);
  assert.equal(getFloorExplosionOffset(2, 'exploded'), 10.4);
  assert.equal(formatWalkingDuration(45), '45 ثانية');
  assert.equal(formatWalkingDuration(75), '1 د 15 ث');
});

test('expands multi-floor stair route into zig-zag stair flights and orthogonal corridor turns', () => {
  const route = findShortestIndoorPath('dean-office', 'dr-rashad-office', {
    accessibleOnly: false
  });
  assert.equal(route.found, true);
  const pts = buildArchitecturalPathPoints(route.waypoints, 'exploded');
  assert.ok(pts.length > route.waypoints.length + 4);
  assert.ok(pts.some((p) => p[2] <= -2.4));
  for (let i = 1; i < pts.length; i++) {
    const dist = Math.hypot(
      pts[i][0] - pts[i - 1][0],
      pts[i][1] - pts[i - 1][1],
      pts[i][2] - pts[i - 1][2]
    );
    assert.ok(dist > 0.1);
  }
});
