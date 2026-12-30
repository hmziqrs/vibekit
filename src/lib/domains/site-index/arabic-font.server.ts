import { rmSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";

const WEIGHTS = [400, 500];
const WOFF_HEADER = 44;
const WOFF_RECORD = 20;
const SFNT_HEADER = 12;
const SFNT_RECORD = 16;

const require = createRequire(import.meta.url);

function tableOf(woff: Buffer, index: number) {
  const record = WOFF_HEADER + index * WOFF_RECORD;
  const offset = woff.readUInt32BE(record + 4);
  const stored = woff.readUInt32BE(record + 8);
  const data = woff.subarray(offset, offset + stored);
  return {
    tag: woff.subarray(record, record + 4),
    checksum: woff.readUInt32BE(record + 16),
    data: stored < woff.readUInt32BE(record + 12) ? inflateSync(data) : data,
  };
}

// why: resvg reads plain sfnt font files and draws nothing from a WOFF or WOFF2 one.
export function sfntFromWoff(woff: Buffer): Buffer {
  const count = woff.readUInt16BE(12);
  const power = Math.floor(Math.log2(count));
  const directory = Buffer.alloc(SFNT_HEADER + count * SFNT_RECORD);
  woff.copy(directory, 0, 4, 8);
  directory.writeUInt16BE(count, 4);
  directory.writeUInt16BE(2 ** power * SFNT_RECORD, 6);
  directory.writeUInt16BE(power, 8);
  directory.writeUInt16BE((count - 2 ** power) * SFNT_RECORD, 10);
  let next = directory.length;
  const bodies = Array.from({ length: count }, (_, index) => {
    const { tag, checksum, data } = tableOf(woff, index);
    const record = SFNT_HEADER + index * SFNT_RECORD;
    tag.copy(directory, record);
    directory.writeUInt32BE(checksum, record + 4);
    directory.writeUInt32BE(next, record + 8);
    directory.writeUInt32BE(data.length, record + 12);
    const body = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
    next += body.length;
    return body;
  });
  return Buffer.concat([directory, ...bodies]);
}

async function convert(directory: string, weight: number): Promise<string> {
  const source = require.resolve(`@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-${weight}-normal.woff`);
  const target = join(directory, `noto-sans-arabic-${weight}.ttf`);
  await Bun.write(target, sfntFromWoff(Buffer.from(await Bun.file(source).arrayBuffer())));
  return target;
}

async function extract(): Promise<string[]> {
  const directory = await mkdtemp(join(tmpdir(), "vibekit-fonts-"));
  process.once("exit", () => rmSync(directory, { recursive: true, force: true }));
  return Promise.all(WEIGHTS.map((weight) => convert(directory, weight)));
}

let files: Promise<string[]> | undefined;

export function arabicFontFiles(): Promise<string[]> {
  files ??= extract();
  return files;
}
