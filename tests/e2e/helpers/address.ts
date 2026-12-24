let issued = 0;

export function forwardedAddress(workerIndex = Number(process.env["TEST_WORKER_INDEX"] ?? 255)): string {
  issued += 1;
  return `10.${workerIndex % 256}.${Math.floor(issued / 256) % 256}.${issued % 256}`;
}
