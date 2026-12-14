import sharp from "sharp";

export type LogoBounds = { left: number; top: number; right: number; bottom: number };

/** Vision chooses coordinates; libvips extracts the actual uploaded pixels. No model-generated image data. */
export async function cropOriginalLogo(image: string, bounds: LogoBounds, padding = 0): Promise<string | null> {
  if (![bounds.left,bounds.top,bounds.right,bounds.bottom].every(Number.isFinite)) return null;
  const { left,top,right,bottom }=bounds;
  if (left<0 || top<0 || right>1000 || bottom>1000 || right<=left || bottom<=top || (right-left)*(bottom-top)>350_000) return null;
  try {
    const bytes=Buffer.from(image.slice(image.indexOf(",")+1),"base64");
    const oriented=await sharp(bytes,{limitInputPixels:25_000_000,animated:false}).rotate().toBuffer();
    const metadata=await sharp(oriented).metadata();
    if (!metadata.width || !metadata.height) return null;
    const x=Math.max(0,Math.floor(left/1000*metadata.width)-padding), y=Math.max(0,Math.floor(top/1000*metadata.height)-padding);
    const width=Math.min(metadata.width-x,Math.ceil(right/1000*metadata.width)+padding-x);
    const height=Math.min(metadata.height-y,Math.ceil(bottom/1000*metadata.height)+padding-y);
    if (width<2 || height<2) return null;
    const cropped=sharp(oriented).extract({left:x,top:y,width,height});
    let png=await cropped.clone().png({compressionLevel:9}).toBuffer();
    // Bound template size; normal logo crops retain their exact source resolution.
    if (png.length>85_000) png=await cropped.clone().resize({width:600,height:200,fit:"inside",withoutEnlargement:true}).png({compressionLevel:9}).toBuffer();
    return png.length<=85_000 ? `data:image/png;base64,${png.toString("base64")}` : null;
  } catch { return null; }
}

export async function focusedScreenshot(image: string, bounds: LogoBounds) {
  const bytes=Buffer.from(image.slice(image.indexOf(",")+1),"base64");
  const oriented=await sharp(bytes,{limitInputPixels:25_000_000,animated:false}).rotate().toBuffer();
  const m=await sharp(oriented).metadata();
  if (!m.width || !m.height || bounds.right<=bounds.left || bounds.bottom<=bounds.top) throw new Error("Invalid screenshot bounds");
  const left=Math.max(0,Math.floor(bounds.left*m.width/1000));
  const top=Math.max(0,Math.floor(bounds.top*m.height/1000));
  const width=Math.min(m.width-left,Math.ceil(bounds.right*m.width/1000)-left);
  const height=Math.min(m.height-top,Math.ceil(bounds.bottom*m.height/1000)-top);
  const png=await sharp(oriented).extract({left,top,width,height}).png().toBuffer();
  return {image:`data:image/png;base64,${png.toString("base64")}`,width,height,sourceWidth:m.width,sourceHeight:m.height};
}

/** Confident pixel measurements for flat emails with a dark full-width header. */
export async function pixelLayout(image:string) {
 const {data,info}=await sharp(Buffer.from(image.split(",")[1],"base64")).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const w=info.width,h=info.height;if(w>2000||w<100)return null;
 const dark=(i:number)=>data[i]<100&&data[i+1]<100&&data[i+2]<100;
 let headerEnd=0;
 for(let y=0;y<Math.min(h*.35,240);y++){let n=0;for(let x=0;x<w;x++)if(dark((y*w+x)*3))n++;if(n/w>.65)headerEnd=y+1;else if(headerEnd>12)break;else if(y>8)return null;}
 if(headerEnd<12||headerEnd>=h*.35-1)return null;
 const bands:{y:number;height:number}[]=[];let start=-1,minx=w;
 const end=Math.min(h,headerEnd+180);
 for(let y=headerEnd+5;y<end;y++){let n=0;for(let x=2;x<w-2;x++)if(dark((y*w+x)*3)){n++;minx=Math.min(x,minx);}if(n>2&&start<0)start=y;else if(n<=2&&start>=0){if(y-start>=4)bands.push({y:start,height:y-start});start=-1;}}
 if(bands.length<2||minx>w*.12)return null;
 const bodyHeights=bands.slice(1).map(b=>b.height).filter(n=>n>=6&&n<=20).sort((a,b)=>a-b);
 if(!bodyHeights.length)return null;
 const body=Math.round(bodyHeights[Math.floor(bodyHeights.length/2)]*1.3),heading=Math.round(bands[0].height*1.5);
 let buttonStart=-1;let button:{width:number;height:number;color:string}|undefined;
 for(let y=headerEnd;y<h;y++){let n=0,left=w,right=0;let rgb:number[]=[];for(let x=2;x<w-2;x++){const i=(y*w+x)*3;const c=[data[i],data[i+1],data[i+2]];if(Math.max(...c)-Math.min(...c)>85&&Math.max(...c)>150){n++;left=Math.min(left,x);right=Math.max(right,x);rgb=c;}}const solid=n/w>.08&&n/w<.65;if(solid&&buttonStart<0)buttonStart=y;if(!solid&&buttonStart>=0){const height=y-buttonStart;if(height>=18&&height<=80){const mid=Math.floor((y+buttonStart)/2);let l=w,r=0;for(let x=2;x<w-2;x++){const i=(mid*w+x)*3;const c=[data[i],data[i+1],data[i+2]];if(Math.max(...c)-Math.min(...c)>85&&Math.max(...c)>150){l=Math.min(l,x);r=Math.max(r,x);rgb=c;}}button={width:r-l+1,height,color:'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('')};break;}buttonStart=-1;}}
 return {headerEnd,padding:minx,body,heading,top:Math.max(0,bands[0].y-headerEnd-Math.round(heading*.2)),button};
}

export async function detectEmailPanel(image:string) {
 const {data,info}=await sharp(Buffer.from(image.split(",")[1],"base64"),{limitInputPixels:25_000_000}).rotate().removeAlpha().raw().toBuffer({resolveWithObject:true});
 const w=info.width,h=info.height;let best={left:0,right:0,y:0};
 for(let y=0;y<Math.min(h/2,400);y++){let start=-1;for(let x=0;x<=w;x++){
  const i=(y*w+x)*3;const dark=x<w&&data[i]<75&&data[i+1]<75&&data[i+2]<75;
  if(dark&&start<0)start=x;
  if(!dark&&start>=0){const width=x-start;if(width>=150&&width<=1600&&(w<1000||width<w*.9)&&width>best.right-best.left)best={left:start,right:x,y};start=-1;}
 }}
 const width=best.right-best.left;if(!width)return null;
 const ratio=(y:number,white:boolean)=>{let n=0;for(let x=best.left;x<best.right;x++){const i=(y*w+x)*3;if(white?(data[i]>248&&data[i+1]>248&&data[i+2]>248):(data[i]<100&&data[i+1]<100&&data[i+2]<100))n++;}return n/width;};
 let top=best.y,end=best.y;while(top>0&&ratio(top-1,false)>.7)top--;while(end<h&&ratio(end,false)>.7)end++;
 if(end-top<16||end-top>240)return null;
 let bottom=h,nonwhite=0;for(let y=end;y<h;y++){nonwhite=ratio(y,true)<.03?nonwhite+1:0;if(nonwhite>=3){bottom=y-2;break;}}
 if(bottom-end<100)return null;
 return {left:best.left/w*1000,right:best.right/w*1000,top:top/h*1000,bottom:bottom/h*1000};
}
