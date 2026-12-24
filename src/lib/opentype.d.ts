declare module "opentype.js" {
  interface Path {
    toPathData: (decimals: number) => string;
    getBoundingBox: () => Record<"x1" | "x2" | "y1" | "y2", number>;
  }

  interface Font {
    getPath: (
      text: string,
      x: number,
      y: number,
      size: number,
      options: { kerning: boolean; letterSpacing: number },
    ) => Path;
  }

  const opentype: { parse: (buffer: ArrayBuffer) => Font };
  export default opentype;
}
