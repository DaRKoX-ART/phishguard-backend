import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { cropOriginalLogo,pixelLayout,detectEmailPanel } from "../src/imageAssets.ts";

test("vision coordinates crop the original source pixels at the correct dimensions", async () => {
  const pixels=Buffer.alloc(200*100*3);
  for (let y=0;y<100;y++) for (let x=0;x<200;x++) { const i=(y*200+x)*3; pixels[i]=x;pixels[i+1]=y;pixels[i+2]=80; }
  const png=await sharp(pixels,{raw:{width:200,height:100,channels:3}}).png().toBuffer();
  const image=`data:image/png;base64,${png.toString("base64")}`;
  const result=await cropOriginalLogo(image,{left:100,top:200,right:500,bottom:600});
  assert.ok(result);
  const crop=await sharp(Buffer.from(result.split(",")[1],"base64")).raw().toBuffer({resolveWithObject:true});
  assert.equal(crop.info.width,80);assert.equal(crop.info.height,40);
  assert.deepEqual([...crop.data.subarray(0,3)],[20,20,80]);
  assert.deepEqual([...crop.data.subarray(-3)],[99,59,80]);
  assert.equal(await cropOriginalLogo(image,{left:0,top:0,right:1000,bottom:1000}),null,"never embed the entire screenshot");
  assert.equal(await cropOriginalLogo(image,{left:500,top:0,right:100,bottom:100}),null);
  assert.equal(await cropOriginalLogo("data:image/png;base64,bm90YW5pbWFnZQ==",{left:0,top:0,right:200,bottom:200}),null);
});

test("flat-header pixel measurements recover source padding, ink sizes and CTA dimensions",async()=>{
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="280"><rect width="300" height="280" fill="white"/><rect width="300" height="40" fill="#202226"/><rect x="12" y="58" width="170" height="13" fill="black"/><rect x="12" y="90" width="160" height="10" fill="black"/><rect x="12" y="108" width="180" height="10" fill="black"/><rect x="12" y="145" width="150" height="32" fill="#ffdb33"/></svg>';
 const png=await sharp(Buffer.from(svg)).png().toBuffer();
 const m=await pixelLayout(`data:image/png;base64,${png.toString("base64")}`);
 assert.equal(m?.headerEnd,40);assert.equal(m?.padding,12);assert.equal(m?.body,13);assert.equal(m?.heading,20);assert.deepEqual(m?.button,{width:150,height:32,color:"#ffdb33"});
 const panel=await detectEmailPanel(`data:image/png;base64,${png.toString("base64")}`);
 assert.equal(panel?.left,0);assert.equal(panel?.right,1000);assert.equal(panel?.top,0);assert.equal(panel?.bottom,1000);
});
