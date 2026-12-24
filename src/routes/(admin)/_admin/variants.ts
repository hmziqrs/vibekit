export interface Variant {
  isControl: boolean;
  name: string;
  payload: string;
  trafficPercentage: number;
}

const FULL_TRAFFIC = 100;

export function splitEvenly(variants: Variant[]): Variant[] {
  const share = Math.floor(FULL_TRAFFIC / variants.length);
  const remainder = FULL_TRAFFIC - share * variants.length;
  return variants.map((variant, index) => ({
    ...variant,
    trafficPercentage: index === 0 ? share + remainder : share,
  }));
}

export function defaultVariants(): Variant[] {
  return splitEvenly([
    { isControl: true, name: "Control", payload: "{}", trafficPercentage: 0 },
    { isControl: false, name: "Variant A", payload: "{}", trafficPercentage: 0 },
  ]);
}

export function addVariant(variants: Variant[]): Variant[] {
  const name = `Variant ${String.fromCharCode(64 + variants.length)}`;
  return splitEvenly([...variants, { isControl: false, name, payload: "{}", trafficPercentage: 0 }]);
}
