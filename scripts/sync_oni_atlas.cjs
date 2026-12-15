#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

/** The number of tile images exported for each tile building. */
const TILES_PER_BUILDING = 16;
/** The standard PNG file signature. */
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Lookup table used to verify PNG chunk CRC values. */
const CRC32_TABLE = Array.from({ length: 256 }, (_, tableIndex) => {
  let value = tableIndex;
  for (let bitIndex = 0; bitIndex < 8; bitIndex += 1) {
    value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  }
  return value >>> 0;
});

/** Prints command usage and exits with the given status. */
function printUsage(exitCode = 0) {
  console.log('Usage: node scripts/sync_oni_atlas.cjs --build U60-766861 [--source PATH] [--player-log PATH]');
  console.log('Copies a validated Oxygen Not Included atlas export into server/resources.');
  process.exit(exitCode);
}

/** Parses the supported command line options. */
function parseArguments(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--help' || argument === '-h') printUsage();
    if (!['--build', '--source', '--player-log'].includes(argument)) {
      throw new Error(`Unknown argument: ${argument}`);
    }
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${argument}`);
    if (options[argument]) throw new Error(`Duplicate argument: ${argument}`);
    options[argument] = value;
    index += 1;
  }
  if (!options['--build']) throw new Error('Pass --build explicitly, for example --build U60-766861.');
  if (!/^U\d+-\d+$/.test(options['--build'])) throw new Error(`Invalid build identifier: ${options['--build']}`);
  return options;
}

/** Reads JSON from disk and reports a useful parse error. */
function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read valid JSON from ${filePath}: ${error.message}`);
  }
}

/** Calculates the PNG CRC-32 checksum for a chunk type and its data. */
function calculateCrc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Verifies PNG chunk framing, CRC values, dimensions, and the terminal IEND chunk. */
function validatePng(contents, relativePath) {
  if (contents.length < PNG_SIGNATURE.length || !contents.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    throw new Error(`Atlas asset is not a valid PNG: ${relativePath}`);
  }
  let offset = PNG_SIGNATURE.length;
  let chunkIndex = 0;
  let sawImageData = false;
  let sawEnd = false;
  while (offset < contents.length) {
    if (offset + 12 > contents.length) throw new Error(`Truncated PNG chunk header: ${relativePath}`);
    const dataLength = contents.readUInt32BE(offset);
    const dataStart = offset + 8;
    const dataEnd = dataStart + dataLength;
    const chunkEnd = dataEnd + 4;
    if (dataEnd < dataStart || chunkEnd > contents.length) throw new Error(`Truncated PNG chunk data: ${relativePath}`);
    const chunkType = contents.toString('ascii', offset + 4, offset + 8);
    const expectedCrc = contents.readUInt32BE(dataEnd);
    const actualCrc = calculateCrc32(contents.subarray(offset + 4, dataEnd));
    if (actualCrc !== expectedCrc) throw new Error(`PNG chunk CRC mismatch (${chunkType}): ${relativePath}`);
    if (chunkIndex === 0) {
      if (chunkType !== 'IHDR' || dataLength !== 13 || contents.readUInt32BE(dataStart) === 0 || contents.readUInt32BE(dataStart + 4) === 0) {
        throw new Error(`Invalid PNG image header: ${relativePath}`);
      }
    }
    if (chunkType === 'IDAT') sawImageData = true;
    if (chunkType === 'IEND') {
      if (dataLength !== 0 || !sawImageData || chunkEnd !== contents.length) throw new Error(`Invalid PNG end chunk: ${relativePath}`);
      sawEnd = true;
      offset = chunkEnd;
      break;
    }
    offset = chunkEnd;
    chunkIndex += 1;
  }
  if (!sawEnd) throw new Error(`PNG is missing its terminal IEND chunk: ${relativePath}`);
}

/** Confirms the latest game build and a successful later atlas export in Player.log. */
function verifyPlayerLog(logPath, expectedBuild) {
  const log = fs.readFileSync(logPath, 'utf8');
  const buildMatches = [...log.matchAll(/Build: (U\d+-\d+)-[^\s]+\s+\(release\)/g)];
  const latestBuild = buildMatches.at(-1)?.[1];
  if (latestBuild !== expectedBuild) {
    throw new Error(`Player.log latest build is ${latestBuild ?? 'unknown'}, expected ${expectedBuild}.`);
  }
  const buildLineIndex = log.lastIndexOf(buildMatches.at(-1)[0]);
  const exportMatch = [...log.matchAll(/OniExtract: atlas complete\s+(\d+)\s*\/\s*(\d+)/g)].at(-1);
  if (!exportMatch) throw new Error('Player.log does not contain a successful "OniExtract: atlas complete" entry.');
  const exportLineIndex = log.lastIndexOf(exportMatch[0]);
  if (exportLineIndex < buildLineIndex) throw new Error('The successful atlas export predates the latest game build entry.');
  return { buildingImages: Number(exportMatch[1]), elements: Number(exportMatch[2]) };
}

/** Ensures a relative export path stays under the source directory and names a regular file. */
function validateSourceFile(sourceRoot, relativePath) {
  if (path.isAbsolute(relativePath) || relativePath.split(/[\\/]/).some((part) => part === '..' || part === '')) {
    throw new Error(`Unsafe atlas path: ${relativePath}`);
  }
  const filePath = path.resolve(sourceRoot, relativePath);
  const relativeToRoot = path.relative(sourceRoot, filePath);
  if (!relativeToRoot || relativeToRoot.startsWith(`..${path.sep}`) || path.isAbsolute(relativeToRoot)) {
    throw new Error(`Atlas path escapes the export directory: ${relativePath}`);
  }
  const stats = fs.lstatSync(filePath);
  if (!stats.isFile() || stats.isSymbolicLink()) throw new Error(`Atlas asset is not a regular file: ${relativePath}`);
  const realPath = fs.realpathSync(filePath);
  const realRelativePath = path.relative(sourceRoot, realPath);
  if (realRelativePath.startsWith(`..${path.sep}`) || path.isAbsolute(realRelativePath)) {
    throw new Error(`Atlas asset resolves outside the export directory: ${relativePath}`);
  }
  const contents = fs.readFileSync(filePath);
  validatePng(contents, relativePath);
  return contents;
}

/** Collects and validates all PNG paths referenced by the exported atlas index. */
function createAssetPlan(sourceRoot, index) {
  if (!index || typeof index !== 'object' || !index.buildings || typeof index.buildings !== 'object' ||
      !index.elements || typeof index.elements !== 'object') {
    throw new Error('Atlas index must contain buildings and elements objects.');
  }
  const buildings = {};
  const assets = [];
  let buildingImages = 0;
  let tileBuildings = 0;
  for (const [id, entry] of Object.entries(index.buildings)) {
    if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(`Unsafe building identifier: ${id}`);
    if (!entry || typeof entry.name !== 'string' || typeof entry.image !== 'boolean' || typeof entry.tiles !== 'boolean') {
      throw new Error(`Invalid atlas building entry: ${id}`);
    }
    let image = null;
    let tiles = null;
    if (entry.image) {
      image = `${id}.png`;
      assets.push(image);
      buildingImages += 1;
    }
    if (entry.tiles) {
      tiles = Array.from({ length: TILES_PER_BUILDING }, (_, tileIndex) => `${id}/${tileIndex}.png`);
      assets.push(...tiles);
      tileBuildings += 1;
    }
    buildings[id] = { name: entry.name, image, tiles };
  }
  const expectedPaths = new Set(assets);
  const discoveredPaths = new Set();
  /** Recursively lists PNG files using source-relative paths. */
  function visitDirectory(directoryPath, relativeDirectory = '') {
    for (const item of fs.readdirSync(directoryPath, { withFileTypes: true })) {
      const relativePath = relativeDirectory ? `${relativeDirectory}/${item.name}` : item.name;
      if (item.isSymbolicLink()) throw new Error(`Symbolic links are not allowed in atlas exports: ${relativePath}`);
      if (item.isDirectory()) visitDirectory(path.join(directoryPath, item.name), relativePath);
      else if (item.isFile() && item.name.toLowerCase().endsWith('.png')) discoveredPaths.add(relativePath);
    }
  }
  visitDirectory(sourceRoot);
  for (const relativePath of expectedPaths) {
    if (!discoveredPaths.has(relativePath)) throw new Error(`Missing atlas PNG (including exact path casing): ${relativePath}`);
  }
  for (const relativePath of discoveredPaths) {
    if (!expectedPaths.has(relativePath)) throw new Error(`Unreferenced PNG in atlas export: ${relativePath}`);
  }
  if (discoveredPaths.size !== expectedPaths.size) {
    throw new Error(`Atlas export contains ${discoveredPaths.size} PNG files, but the index references ${expectedPaths.size}.`);
  }
  return { buildings, assets: [...expectedPaths].sort(), buildingImages, tileBuildings };
}

/** Synchronizes validated assets and writes the built-in atlas configuration. */
function synchronize(options) {
  const repositoryRoot = path.resolve(__dirname, '..');
  const defaultSource = path.join(process.env.LOCALAPPDATA || '', 'Lila.OniMcp', 'atlas');
  const sourceRoot = path.resolve(options['--source'] || defaultSource);
  const indexPath = path.join(sourceRoot, 'index.json');
  const defaultPlayerLog = path.join(process.env.USERPROFILE || '', 'AppData', 'LocalLow', 'Klei', 'Oxygen Not Included', 'Player.log');
  const playerLogPath = path.resolve(options['--player-log'] || defaultPlayerLog);
  if (!fs.existsSync(sourceRoot) || !fs.statSync(sourceRoot).isDirectory()) throw new Error(`Atlas source directory not found: ${sourceRoot}`);
  if (!fs.existsSync(indexPath)) throw new Error(`Atlas index not found: ${indexPath}`);
  if (!fs.existsSync(playerLogPath)) throw new Error(`Player.log not found: ${playerLogPath}`);

  const exportCounts = verifyPlayerLog(playerLogPath, options['--build']);
  const index = readJson(indexPath);
  const assetPlan = createAssetPlan(sourceRoot, index);
  if (exportCounts.buildingImages !== assetPlan.buildingImages) {
    throw new Error(`Player.log reports ${exportCounts.buildingImages} building images, but index.json references ${assetPlan.buildingImages}.`);
  }
  const elementCount = Object.keys(index.elements).length;
  if (exportCounts.elements !== elementCount) {
    throw new Error(`Player.log reports ${exportCounts.elements} atlas elements, but index.json contains ${elementCount}.`);
  }
  const sourceHashes = new Map();
  const revisionHash = crypto.createHash('sha256');
  revisionHash.update(fs.readFileSync(indexPath));
  for (const relativePath of assetPlan.assets) {
    const contents = validateSourceFile(sourceRoot, relativePath);
    const hash = crypto.createHash('sha256').update(contents).digest('hex');
    sourceHashes.set(relativePath, hash);
    revisionHash.update(relativePath);
    revisionHash.update('\0');
    revisionHash.update(contents);
    revisionHash.update('\0');
  }
  const revision = revisionHash.digest('hex');
  const imageRoot = path.join(repositoryRoot, 'server', 'resources', 'image', 'oni');
  const configPath = path.join(repositoryRoot, 'server', 'resources', 'config', 'oni_atlas.json');
  const config = {
    gameBuild: options['--build'],
    baseUrl: '/image/oni/',
    revision,
    buildings: assetPlan.buildings,
    elements: index.elements,
  };

  fs.mkdirSync(imageRoot, { recursive: true });
  for (const relativePath of assetPlan.assets) {
    const sourcePath = path.join(sourceRoot, ...relativePath.split('/'));
    const targetPath = path.join(imageRoot, ...relativePath.split('/'));
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.copyFileSync(sourcePath, targetPath);
  }
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');

  for (const relativePath of assetPlan.assets) {
    const targetPath = path.join(imageRoot, ...relativePath.split('/'));
    const targetHash = crypto.createHash('sha256').update(fs.readFileSync(targetPath)).digest('hex');
    if (targetHash !== sourceHashes.get(relativePath)) throw new Error(`Post-copy hash mismatch: ${relativePath}`);
  }
  console.log(`Synced ${assetPlan.assets.length} PNG files for ${options['--build']}.`);
  console.log(`Buildings: ${Object.keys(assetPlan.buildings).length}; building images: ${assetPlan.buildingImages}; tile groups: ${assetPlan.tileBuildings}.`);
  console.log(`Revision: ${revision}`);
  console.log(`Config: ${path.relative(repositoryRoot, configPath).replaceAll(path.sep, '/')}`);
}

try {
  synchronize(parseArguments(process.argv.slice(2)));
} catch (error) {
  console.error(`Atlas sync failed: ${error.message}`);
  process.exitCode = 1;
}
