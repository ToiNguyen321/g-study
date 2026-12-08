import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Explicit CLI destinations, interactive selection and help remain owned by RN CLI. */
export function needsSimulatorSelection(args) {
  return !args.some(arg =>
    [
      '--device',
      '--simulator',
      '--udid',
      '--list-devices',
      '--help',
      '-h',
    ].some(option => arg === option || arg.startsWith(`${option}=`)),
  );
}

/** Intersect Xcode's buildable destinations with CoreSimulator's devices.
 * ML Kit 9 excludes arm64 Simulator; a booted iOS 26 Simulator can therefore
 * exist in simctl while being absent from the scheme's supported destinations.
 * Never pass that unsupported device to RN CLI just because it is booted.
 */
export function selectSimulator(destinations, devices) {
  const supported = new Set(
    [...destinations.matchAll(/\{\s*platform:iOS Simulator,([^}\n]+)\}/g)]
      .map(match => match[1].match(/\bid:([a-f\d-]{36})(?:,|\s|$)/i)?.[1])
      .filter(Boolean),
  );
  const candidates = Object.entries(devices).flatMap(([runtime, entries]) => {
    if (!runtime.includes('.iOS-')) return [];
    const version = runtime.split('.iOS-')[1].split('-').map(Number);
    return entries
      .filter(device => device.isAvailable && supported.has(device.udid))
      .map(device => ({ ...device, version }));
  });
  candidates.sort((a, b) => {
    const booted = Number(b.state === 'Booted') - Number(a.state === 'Booted');
    if (booted) return booted;
    for (let i = 0; i < 3; i++) {
      const delta = (b.version[i] ?? 0) - (a.version[i] ?? 0);
      if (delta) return delta;
    }
    return (
      Number(b.name.startsWith('iPhone')) -
        Number(a.name.startsWith('iPhone')) ||
      a.name.localeCompare(b.name) ||
      a.udid.localeCompare(b.udid)
    );
  });
  return candidates[0] ?? null;
}

function main() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const args = process.argv.slice(2);
  if (needsSimulatorSelection(args)) {
    const schemeIndex = args.indexOf('--scheme');
    const scheme =
      args.find(arg => arg.startsWith('--scheme='))?.slice(9) ??
      (schemeIndex >= 0 ? args[schemeIndex + 1] : 'GStudy');
    const query = (command, options) => {
      const result = spawnSync(command, options, {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 4 * 1024 * 1024,
      });
      if (result.error || result.status !== 0) {
        throw new Error(
          result.error?.message || result.stderr || `${command} failed`,
        );
      }
      return result.stdout;
    };
    const destinations = query('xcodebuild', [
      '-workspace',
      'ios/GStudy.xcworkspace',
      '-scheme',
      scheme,
      '-showdestinations',
    ]);
    const { devices } = JSON.parse(
      query('xcrun', ['simctl', 'list', 'devices', 'available', '--json']),
    );
    const device = selectSimulator(destinations, devices);
    if (!device) {
      throw new Error(
        'No compatible iOS Simulator is installed. ML Kit 9 requires an x86_64 Simulator, such as iOS 18 with Rosetta.',
      );
    }
    console.log(
      `Using compatible simulator: ${device.name} (iOS ${device.version.join(
        '.',
      )})`,
    );
    args.push('--udid', device.udid);
  }
  const result = spawnSync(
    process.execPath,
    [path.join(root, 'node_modules/react-native/cli.js'), 'run-ios', ...args],
    { cwd: root, stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
