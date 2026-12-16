import assert from "node:assert/strict";
import {test} from "node:test";
import {applyMeasuredLayout,cleanHtml} from "../src/render.ts";
import {screenshotMeasurements} from "../src/screenshot.ts";
test("measured HTML keeps editable text and overrides model typography and spacing",()=>{
 const measured=screenshotMeasurements.parse({email_bounds:{left:0,top:0,right:1000,bottom:1000},logo_bounds:null,logo_text:"",body_font_px:13,heading_font_px:20,page_background:"#eeeeee",email_background:"#ffffff",layout_notes:"Compact email"});
 measured.typography.content_padding_px=13;measured.typography.footer_gap_px=75;
 const html=applyMeasuredLayout(cleanHtml('<table><tr><td data-pg-region="header" style="height:140px;overflow:hidden">LOGO</td></tr><tr><td data-pg-region="content" style="padding:40px"><h1>Editable heading</h1><p>Editable paragraph {{.FirstName}}</p><a data-pg-region="button" href="{{link}}" style="padding:24px;font-size:24px">Editable button</a><p data-pg-region="footnote">Legal text</p></td></tr></table>'),measured);
 assert.ok(html.includes('padding:16px 13px'));assert.ok(html.includes('height:75px'));assert.ok(html.includes('font-size:13px'));assert.ok(html.includes('font-size:10px'));assert.ok(html.includes('height:32px'));assert.ok(html.includes('background:#ffdb33'));assert.ok(html.includes('Editable paragraph {{.FirstName}}'));
 assert.ok(!html.includes('padding:40px'));assert.ok(!html.includes('overflow:hidden'));assert.ok(!html.includes('data-pg-region'));
 assert.equal((html.match(/<img/g)||[]).length,0);
});
