import test from 'node:test';
import assert from 'node:assert/strict';
import { INDOOR_ROOMS } from '../data/buildingData';
import { findShortestIndoorPath } from './pathfinding';
import {
  computeCompassHeadingAr,
  computeContinuousWalkPose,
  computeRelativeTurnKind,
  evaluateLiveWalkingGps,
  resolveFloorFromY
} from './gpsGuidance';

test('resolves current floor accurately from walking Y elevation', () => {
  assert.equal(resolveFloorFromY(1.85, 'cutaway').id, 'ground');
  assert.equal(resolveFloorFromY(6.05, 'cutaway').id, 'first');
  assert.equal(resolveFloorFromY(10.25, 'cutaway').id, 'second');
  assert.equal(resolveFloorFromY(14.45, 'cutaway').id, 'third');
  assert.equal(resolveFloorFromY(15.45, 'exploded').id, 'second');
});

test('computes accurate relative GPS turns and Arabic compass directions', () => {
  assert.match(computeCompassHeadingAr(0, -1), /الشمال/);
  assert.match(computeCompassHeadingAr(1, 0), /الشرق/);
  assert.match(computeCompassHeadingAr(0, 1), /الجنوب/);
  assert.match(computeCompassHeadingAr(-1, 0), /الغرب/);

  // Facing North (0, -1): +X target is right turn, -X target is left turn
  assert.equal(computeRelativeTurnKind(0, -1, 0, -5), 'straight');
  assert.equal(computeRelativeTurnKind(0, -1, 5, 0), 'right');
  assert.equal(computeRelativeTurnKind(0, -1, -5, 0), 'left');
  assert.equal(computeRelativeTurnKind(0, -1, 0, 5), 'u-turn');
});

test('detects stairwell proximity and stair climb instruction along multi-floor route', () => {
  const route = findShortestIndoorPath('entrance-main', 'dean-office');
  assert.equal(route.found, true);

  // Walker standing right near East Stairwell on Ground floor facing North
  const gpsNearStair = evaluateLiveWalkingGps(
    { x: 5.8, y: 1.85, z: 0.4, dirX: 0, dirZ: -1 },
    route,
    'cutaway',
    INDOOR_ROOMS
  );
  assert.equal(gpsNearStair.currentFloorId, 'ground');
  assert.equal(gpsNearStair.nearStairSide, 'east');
  assert.equal(gpsNearStair.canClimbUp, true);
  assert.equal(gpsNearStair.canClimbDown, false);
  assert.equal(gpsNearStair.turnKind, 'stairs-up');
  assert.match(gpsNearStair.instructionAr, /اصعد السلم/);

  // Walker arrived at Dean's office on Second Floor
  const gpsArrive = evaluateLiveWalkingGps(
    { x: 5.4, y: 10.2, z: -7.5, dirX: 0, dirZ: -1 },
    route,
    'cutaway',
    INDOOR_ROOMS
  );
  assert.equal(gpsArrive.currentFloorId, 'second');
  assert.equal(gpsArrive.turnKind, 'arrive');
  assert.equal(gpsArrive.remainingMeters, 0);
});

test('interpolates smooth continuous walk poses across floor stairs from 0 to 1', () => {
  const route = findShortestIndoorPath('entrance-main', 'dean-office');
  const startPose = computeContinuousWalkPose(route, 0, 'cutaway');
  const midPose = computeContinuousWalkPose(route, 0.5, 'cutaway');
  const endPose = computeContinuousWalkPose(route, 1, 'cutaway');

  assert.ok(startPose && midPose && endPose);
  assert.ok(startPose.eye[1] < 3.5);
  assert.ok(endPose.eye[1] > 9.0);
  assert.ok(Math.hypot(endPose.markerPos[0] - 5.4, endPose.markerPos[2] - -8.2) < 1.5);
});
