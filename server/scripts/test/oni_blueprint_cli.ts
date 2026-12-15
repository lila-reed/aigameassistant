/** Command line validation, tiling, and projection utility for blueprint JSON. */
import { open, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { parseBlueprint, projectBlueprint, repeatBlueprint, type OniBlueprint, ONI_BLUEPRINT_MAX_JSON_LENGTH } from '../ai_game_helper/lila_oni_mcp/blueprint.js';

/** Parsed command line options. */
interface CliOptions {
  /** Optional input path; missing means read stdin. */
  input?: string;
  /** Optional output path; missing means write stdout. */
  output?: string;
  /** Optional repeat grid width. */
  columns?: number;
  /** Optional repeat grid height. */
  rows?: number;
  /** Horizontal repeat gap. */
  gapX: number;
  /** Vertical repeat gap. */
  gapY: number;
  /** One or more material substitutions in structures only. */
  materials: Map<string,string>;
  /** Optional projection origin. */
  origin?: [number, number];
}

/** Parse one integer CLI value. */
function parseInteger(value: string | undefined, option: string): number {
  if (value === undefined || !/^-?\d+$/.test(value)) throw new Error(`${option} requires an integer`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error(`${option} is outside the safe integer range`);
  return parsed;
}

/** Parse supported arguments and reject incomplete repeat options. */
function parseArguments(args: string[]): CliOptions {
  const options: CliOptions = { gapX: 0, gapY: 0, materials:new Map() };
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    const value = (): string => {
      const next = args[++index];
      if (next === undefined || next.startsWith('--')) throw new Error(`${arg} requires a value`);
      return next;
    };
    switch (arg) {
      case '--input': options.input = value(); break;
      case '--output': options.output = value(); break;
      case '--columns': options.columns = parseInteger(value(), arg); break;
      case '--rows': options.rows = parseInteger(value(), arg); break;
      case '--gap-x': options.gapX = parseInteger(value(), arg); break;
      case '--gap-y': options.gapY = parseInteger(value(), arg); break;
      case '--material': {
        const pair=value().split('=');
        if(pair.length!==2 || pair.some(v=>!v.trim() || v.length>128)) throw new Error('--material expects from=to');
        options.materials.set(pair[0],pair[1]);
        break;
      }
      case '--origin': {
        const parts = value().split(',');
        if (parts.length !== 2) throw new Error('--origin expects x,y');
        options.origin = [parseInteger(parts[0], '--origin'), parseInteger(parts[1], '--origin')];
        break;
      }
      case '--help':
        process.stdout.write('Usage: node --import tsx server/scripts/test/oni_blueprint_cli.ts [--input file] [--output file] [--columns n --rows n] [--gap-x n] [--gap-y n] [--material from=to] [--origin x,y]\nInput defaults to stdin; output defaults to stdout. Existing output files are never overwritten.\n');
        process.exit(0);
        break;
      default: throw new Error(`unknown option ${arg}`);
    }
  }
  if ((options.columns === undefined) !== (options.rows === undefined)) throw new Error('--columns and --rows must be supplied together');
  if (options.columns !== undefined && options.origin !== undefined) throw new Error('repeat and projection cannot be combined');
  if ((options.gapX || options.gapY) && !options.columns) throw new Error('gap requires repeat options');
  return options;
}

/** Read all standard input as UTF-8 text. */
async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

/** One row per item for readable diffs. Fall back to compact JSON near the interchange limit. */
function encode(sheet:OniBlueprint) {
  const lines = [
    '{',
    '  "format": '+JSON.stringify(sheet.format)+',',
    '  "size": '+JSON.stringify(sheet.size)+',',
    '  "notes": '+JSON.stringify(sheet.notes,null,2).replaceAll('\n','\n  ')+',',
    '  "items": [',
    sheet.items.map(item=>'    '+JSON.stringify(item)).join(',\n'),
    '  ],',
    '  "markers": [',
    sheet.markers.map(marker=>'    '+JSON.stringify(marker)).join(',\n'),
    '  ]',
    '}',
    '',
  ].join('\n');
  return lines.length>ONI_BLUEPRINT_MAX_JSON_LENGTH?JSON.stringify(sheet):lines;
}

/** Execute CLI processing and return a nonzero exit code on failure. */
async function main(): Promise<void> {
  try {
    const options = parseArguments(process.argv.slice(2));
    const input = options.input ? await readFile(options.input, 'utf8') : await readStdin();
    let sheet=parseBlueprint(input.replace(/^\uFEFF/,''));
    for(const item of sheet.items) if(item.kind!=='matter') {
      item.materials=item.materials.map(mat=>options.materials.get(mat)??mat);
    }
    if (options.columns !== undefined && options.rows !== undefined) {
      sheet = repeatBlueprint(sheet, options.columns, options.rows, options.gapX, options.gapY);
    }
    const json=options.origin ? JSON.stringify(projectBlueprint(sheet,...options.origin),null,2)+'\n' : encode(parseBlueprint(sheet));
    if (options.output) {
      const handle = await open(options.output, 'wx');
      try { await handle.writeFile(json, 'utf8'); } finally { await handle.close(); }
    } else {
      process.stdout.write(json);
    }
  } catch (error) {
    process.stderr.write(`oni_blueprint_cli: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

/** Run only when this module is the invoked script. */
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) void main();
