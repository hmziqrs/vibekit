import { readFile } from "node:fs/promises";

import { sniffImageType } from "#lib/server/storage/sniff.ts";

const DANGEROUS_PATTERNS: { name: string; pattern: number[] }[] = [
  { name: "EICAR-Test", pattern: [0x58, 0x35, 0x4f, 0x21, 0x50, 0x25, 0x40, 0x41, 0x50, 0x5b] },
  { name: "PE-Executable", pattern: [0x4d, 0x5a, 0x90, 0x00] },
  { name: "ELF-Executable", pattern: [0x7f, 0x45, 0x4c, 0x46] },
  { name: "MachO-Executable", pattern: [0xcf, 0xfa, 0xed, 0xfe] },
  { name: "MachO64-Executable", pattern: [0xce, 0xfa, 0xed, 0xfe] },
  { name: "MachO-Universal", pattern: [0xca, 0xfe, 0xba, 0xbe] },
  { name: "COM-Executable", pattern: [0xe9] },
  { name: "Java-Class", pattern: [0xca, 0xfe, 0xba, 0xbe] },
];

const DANGEROUS_CONTENT_PATTERNS: { name: string; pattern: string }[] = [
  { name: "ActiveX-Object", pattern: "<object" },
  { name: "VBA-Macro", pattern: "Attribute VB_Name" },
  { name: "PS-Encoded", pattern: "-EncodedCommand" },
  { name: "WScript-Shell", pattern: "WScript.Shell" },
];

export interface ScanResult {
  clean: boolean;
  threats: string[];
  scannedAt: Date;
}

function inspect(data: Uint8Array): ScanResult {
  const threats = DANGEROUS_PATTERNS.filter(
    ({ pattern }) => data.length >= pattern.length && pattern.every((byte, index) => data[index] === byte),
  ).map(({ name }) => name);

  const windowSize = 4;
  for (let offset = 1; offset < Math.min(data.length, 1024) - windowSize; offset++) {
    if (data[offset] === 0x50 && data[offset + 1] === 0x45 && data[offset + 2] === 0x00 && data[offset + 3] === 0x00) {
      if (!threats.includes("PE-Executable")) threats.push("Embedded-PE");
    }
  }
  const textContent = new TextDecoder("utf-8", { fatal: false }).decode(data.slice(0, 4096));
  const isMedia = sniffImageType(data.subarray(0, 16)) !== null;
  for (const { name, pattern } of isMedia ? [] : DANGEROUS_CONTENT_PATTERNS) {
    if (textContent.toLowerCase().includes(pattern.toLowerCase())) {
      threats.push(name);
    }
  }

  return { clean: threats.length === 0, scannedAt: new Date(), threats };
}

export function scanBuffer(data: Uint8Array): Promise<ScanResult> {
  return Promise.resolve(inspect(data));
}

export async function scanFile(filePath: string): Promise<ScanResult> {
  const data = await readFile(filePath);
  return scanBuffer(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
}

export async function scanUploadedFile(file: File): Promise<ScanResult> {
  const buffer = await file.slice(0, 2048).arrayBuffer();
  return scanBuffer(new Uint8Array(buffer));
}
