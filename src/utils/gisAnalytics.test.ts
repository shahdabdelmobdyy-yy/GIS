import test from 'node:test';
import assert from 'node:assert/strict';
import { INDOOR_ROOMS } from '../data/buildingData';
import {
  computeBuildingGisStats,
  computeFloorIsochroneZones,
  computeMeasureMetrics,
  computeSpatialBufferAnalysis,
  findNearestFacility,
  getGisReadout,
  localToUtm36N,
  localToWgs84
} from './gisAnalytics';

test('projects local metric coordinates accurately to WGS84 and UTM Zone 36N', () => {
  const originWgs = localToWgs84(0, 0);
  const eastWgs = localToWgs84(20, 0);
  const northWgs = localToWgs84(0, -20);
  assert.ok(eastWgs.lng > originWgs.lng, 'Moving +X East increases longitude');
  assert.ok(northWgs.lat > originWgs.lat, 'Moving -Z North increases latitude');

  const utm = localToUtm36N(15, -10);
  assert.equal(utm.zone, '36R');
  assert.ok(utm.easting > 429880);
  assert.ok(utm.northing > 3387742);

  const readout = getGisReadout(0, 0, 'second');
  assert.equal(readout.elevationAslMeters, 24.8);
});

test('computes spatial buffer analysis with Euclidean & network walking distances', () => {
  const buffer = computeSpatialBufferAnalysis('entrance-main', 22, INDOOR_ROOMS, false);
  assert.ok(buffer);
  assert.equal(buffer.centerRoom.id, 'entrance-main');
  assert.ok(buffer.matches.length >= 4, 'Main entrance 22m buffer covers surrounding ground rooms');
  assert.equal(buffer.matches[0].room.id, 'entrance-main');
  assert.equal(buffer.matches[0].euclideanMeters, 0);
});

test('computes multi-floor walking isochrone tiers and closest facility query', () => {
  const iso = computeFloorIsochroneZones('entrance-main', INDOOR_ROOMS, false);
  assert.equal(iso['entrance-main'].tier, 'fast');
  assert.ok(iso['dean-office'].seconds > iso['ground-office-se'].seconds);
  assert.notEqual(iso['dean-office'].tier, 'unreachable');

  const nearestWc = findNearestFacility(
    'entrance-main',
    (r) => r.category === 'facility',
    INDOOR_ROOMS,
    false
  );
  assert.ok(nearestWc);
  assert.equal(nearestWc.room.id, 'wc-ground');
});

test('computes multi-point GIS distance, compass bearing, and Shoelace polygon area', () => {
  const summary = computeMeasureMetrics([
    { x: 0, z: 0 },
    { x: 10, z: 0 },
    { x: 10, z: -5 }
  ]);
  assert.equal(summary.pointCount, 3);
  assert.equal(summary.totalMeters, 15);
  assert.equal(summary.lastBearingDeg, 0); // Pure North (-Z)
  assert.equal(summary.areaSqM, 25);

  const stats = computeBuildingGisStats(INDOOR_ROOMS);
  assert.equal(stats.totalFloors, 4);
  assert.ok(stats.totalCapacity >= 500);
});
