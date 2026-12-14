import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { focusedScreenshot } from "../src/imageAssets.ts";
import { referenceEmail } from "../src/screenshot.ts";
import { cleanHtml,fillTemplate } from "../src/render.ts";

test("reference email preserves every cropped source pixel and only links to training",async()=>{
  const pixels=Buffer.alloc(100*80*3);for(let i=0;i<pixels.length;i++)pixels[i]=i%251;
  const png=await sharp(pixels,{raw:{width:100,height:80,channels:3}}).png().toBuffer();
  const focus=await focusedScreenshot(`data:image/png;base64,${png.toString("base64")}`,{left:100,top:0,right:900,bottom:1000});
  const html=cleanHtml(referenceEmail({focus,email_background:"#ffffff",page_background:"#eeeeee"}));
  const src=/src="(data:image\/png;base64,[^"]+)"/.exec(html)![1];
  const actual=await sharp(Buffer.from(src.split(",")[1],"base64")).raw().toBuffer();
  const expected=await sharp(png).extract({left:10,top:0,width:80,height:80}).raw().toBuffer();
  assert.deepEqual(actual,expected);
  assert.ok(html.includes('width="80"'));
  assert.equal(html.match(/href=/g)?.length,1);
  assert.ok(html.includes('href="{{link}}"'));
  const personalised=fillTemplate(html,{name:"Lina Test",department:"IT",link:"https://training.example"});
  assert.ok(personalised.includes("Training message for Lina"));
  assert.throws(()=>referenceEmail({focus:{image:"a".repeat(180001),width:80},email_background:"#ffffff",page_background:"#eeeeee"}),/too large/);
});
