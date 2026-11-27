import test from 'node:test';
import assert from 'node:assert/strict';
import { INDOOR_ROOMS } from '../data/buildingData';
import { findShortestIndoorPath } from './pathfinding';
import {
  computeWalkPoseForStep,
  findRoomByCheckInQuery,
  getArabicBearingDirection,
  haversineMeters,
  resolveUserCampusStatus
} from './geolocation';

test('computes Haversine distance and Arabic cardinal direction accurately', () => {
  const origin = { lat: 30.62, lng: 32.26 };
  const northTarget = { lat: 30.625, lng: 32.26 };
  const dist = haversineMeters(origin, northTarget);
  assert.ok(dist > 500 && dist < 600);
  assert.equal(getArabicBearingDirection(origin, northTarget), 'الشمال');
});

test('resolves at-building, on-campus, and off-campus proximity states', () => {
  const building = { lat: 30.621, lng: 32.268 };

  const inside = resolveUserCampusStatus({ lat: 30.6211, lng: 32.2681 }, building);
  assert.equal(inside.status, 'at-building');
  assert.equal(inside.suggestedOriginId, 'entrance-main');

  const eastCampus = resolveUserCampusStatus({ lat: 30.621, lng: 32.271 }, building);
  assert.equal(eastCampus.status, 'on-campus');
  assert.equal(eastCampus.suggestedOriginId, 'faculty-library');

  const farAway = resolveUserCampusStatus({ lat: 30.0444, lng: 31.2357 }, building);
  assert.equal(farAway.status, 'off-campus');
  assert.equal(farAway.suggestedOriginId, 'entrance-main');
});

test('finds indoor rooms by plaque code, partial Arabic name, doctor/dean name, or character name', () => {
  const byCode = findRoomByCheckInQuery(INDOOR_ROOMS, '1-mr');
  assert.equal(byCode?.id, 'dr-rashad-office');

  const byShortCode = findRoomByCheckInQuery(INDOOR_ROOMS, '2dean');
  assert.equal(byShortCode?.id, 'dean-office');

  const byDeanName = findRoomByCheckInQuery(INDOOR_ROOMS, 'محمد الضبع');
  assert.equal(byDeanName?.id, 'dean-office');

  const byTransName = findRoomByCheckInQuery(INDOOR_ROOMS, 'الترجمة الفورية');
  assert.equal(byTransName?.id, 'trans-english');

  const byWestName = findRoomByCheckInQuery(INDOOR_ROOMS, 'دكتور حسن يوسف');
  assert.equal(byWestName?.id, 'auditorium-west');

  const byCharName = findRoomByCheckInQuery(INDOOR_ROOMS, 'جينا');
  assert.equal(byCharName?.id, 'entrance-main');

  assert.equal(findRoomByCheckInQuery(INDOOR_ROOMS, '   '), null);
});

test('computes valid eye-level walkthrough camera poses along multi-floor route steps', () => {
  const route = findShortestIndoorPath('entrance-main', 'auditorium-east');
  assert.equal(route.found, true);

  const pose0 = computeWalkPoseForStep(route.waypoints, 0, route.steps.length, 'assembled');
  const poseEnd = computeWalkPoseForStep(
    route.waypoints,
    route.steps.length - 1,
    route.steps.length,
    'assembled'
  );
  assert.ok(pose0 !== null);
  assert.ok(poseEnd !== null);
  // Destination is on 1st floor so markerPos Y must be higher at end than at start
  assert.ok(poseEnd!.markerPos[1] > pose0!.markerPos[1]);
});
