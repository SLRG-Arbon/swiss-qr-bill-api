import sharp from 'sharp';
import { renderQrBillSvg } from './renderer-svg.js';
import type { OutputSize, QrBillData } from './types.js';

export type RasterFormat = 'png' | 'jpg' | 'webp';

export const MIN_DPI = 72;
export const MAX_DPI = 600;
export const DEFAULT_DPI = 300;

/**
 * Rasterizes the generated SVG QR-bill via sharp into png, jpg (white flattened),
 * or webp (white flattened) at the requested DPI (72..600, default 300).
 */
export async function renderQrBillRaster(
  data: QrBillData,
  format: RasterFormat,
  outputSize: OutputSize = 'a4',
  dpi: number = DEFAULT_DPI,
): Promise<Buffer> {
  if (!Number.isInteger(dpi) || dpi < MIN_DPI || dpi > MAX_DPI) {
    throw new RangeError(`DPI must be an integer between ${MIN_DPI} and ${MAX_DPI}`);
  }

  const svg = renderQrBillSvg(data, outputSize);
  const pipeline = sharp(Buffer.from(svg, 'utf8'), { density: dpi });

  switch (format) {
    case 'png':
      return pipeline.png({ compressionLevel: 9 }).toBuffer();
    case 'jpg':
      return pipeline
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 92, mozjpeg: true })
        .toBuffer();
    case 'webp':
      return pipeline.flatten({ background: '#ffffff' }).webp({ quality: 92 }).toBuffer();
  }
}
