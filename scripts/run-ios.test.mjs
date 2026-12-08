import assert from 'node:assert/strict';
import test from 'node:test';
import { needsSimulatorSelection, selectSimulator } from './run-ios.mjs';

const supported = '11111111-1111-1111-1111-111111111111';
const unsupported = '22222222-2222-2222-2222-222222222222';
const destinations = `{ platform:iOS Simulator, arch:x86_64, id:${supported}, OS:18.0, name:iPhone 16 }`;
const simulator = (udid, state) => ({
  udid,
  state,
  name: 'iPhone 16',
  isAvailable: true,
});

test('ignores a booted simulator excluded by the Xcode scheme', () => {
  const result = selectSimulator(destinations, {
    'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
      simulator(unsupported, 'Booted'),
    ],
    'com.apple.CoreSimulator.SimRuntime.iOS-18-0': [
      simulator(supported, 'Shutdown'),
    ],
  });
  assert.equal(result.udid, supported);
});

test('prefers an already booted compatible device and rejects unavailable devices', () => {
  const second = '33333333-3333-3333-3333-333333333333';
  const choices =
    destinations +
    `\n{ platform:iOS Simulator, arch:x86_64, id:${second}, OS:18.0, name:QA }`;
  const devices = {
    'com.apple.CoreSimulator.SimRuntime.iOS-18-0': [
      simulator(supported, 'Shutdown'),
      simulator(second, 'Booted'),
    ],
  };
  assert.equal(selectSimulator(choices, devices).udid, second);
  devices['com.apple.CoreSimulator.SimRuntime.iOS-18-0'][1].isAvailable = false;
  assert.equal(selectSimulator(choices, devices).udid, supported);
});

test('does not silently select an unsupported device when none can build', () => {
  assert.equal(
    selectSimulator(destinations, {
      'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
        simulator(unsupported, 'Booted'),
      ],
    }),
    null,
  );
});

test('preserves explicit physical/simulator choices, help and interactive selection', () => {
  for (const args of [
    ['--device', 'KingDarkness'],
    ['--device=KingDarkness'],
    ['--udid', supported],
    ['--simulator', 'iPhone 16'],
    ['--list-devices'],
    ['--help'],
    ['-h'],
  ])
    assert.equal(needsSimulatorSelection(args), false);
  assert.equal(needsSimulatorSelection(['--scheme', 'GStudy']), true);
});
