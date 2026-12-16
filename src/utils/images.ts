/**
 * The shop's built-in photos (src/assets/images) also exist as light WebP copies, 480 and
 * 1000 px wide. The database keeps the original .jpg URL, which link previews use as well.
 */
const BUILT_IN_PHOTO =
  /^\/src\/assets\/images\/((?:boutique_novante_interior|hero_novante_editorial|product_korean_vitamins|product_modoobareun_mask|product_ordicosy_cream|product_veranum_serum)_\d+)\.jpg$/;

/**
 * <img> attributes that let the browser pick the smallest sufficient copy. `sizes` is the
 * width the photo takes on the page. Any other URL (uploads, external) is used as it is.
 */
export function photoSources(url: string, sizes: string): { sizes?: string; srcSet?: string; src: string } {
  const name = BUILT_IN_PHOTO.exec(url)?.[1];
  if (!name) return { src: url };
  const base = `/src/assets/images/${name}`;
  // srcSet goes before src so that no browser starts loading src first.
  return { sizes, srcSet: `${base}-480.webp 480w, ${base}-1000.webp 1000w`, src: `${base}-1000.webp` };
}
