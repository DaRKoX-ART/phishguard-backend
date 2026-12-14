import sharp from "sharp";

export type LogoBounds = { left: number; top: number; right: number; bottom: number };

/** Vision chooses coordinates; libvips extracts the actual uploaded pixels. No model-generated image data. */
export async function cropOriginalLogo(image: string, bounds: LogoBounds): Promise<string | null> {
  if (![bounds.left,bounds.top,bounds.right,bounds.bottom].every(Number.isFinite)) return null;
  const { left,top,right,bottom }=bounds;
  if (left<0 || top<0 || right>1000 || bottom>1000 || right<=left || bottom<=top || (right-left)*(bottom-top)>350_000) return null;
  try {
    const bytes=Buffer.from(image.slice(image.indexOf(",")+1),"base64");
    const oriented=await sharp(bytes,{limitInputPixels:25_000_000,animated:false}).rotate().toBuffer();
    const metadata=await sharp(oriented).metadata();
    if (!metadata.width || !metadata.height) return null;
    const x=Math.floor(left/1000*metadata.width), y=Math.floor(top/1000*metadata.height);
    const width=Math.min(metadata.width-x,Math.ceil((right-left)/1000*metadata.width));
    const height=Math.min(metadata.height-y,Math.ceil((bottom-top)/1000*metadata.height));
    if (width<2 || height<2) return null;
    const cropped=sharp(oriented).extract({left:x,top:y,width,height});
    let png=await cropped.clone().png({compressionLevel:9}).toBuffer();
    // Bound template size; normal logo crops retain their exact source resolution.
    if (png.length>85_000) png=await cropped.clone().resize({width:600,height:200,fit:"inside",withoutEnlargement:true}).png({compressionLevel:9}).toBuffer();
    return png.length<=85_000 ? `data:image/png;base64,${png.toString("base64")}` : null;
  } catch { return null; }
}
