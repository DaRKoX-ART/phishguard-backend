import sanitizeHtml from "sanitize-html";
import type { z } from "zod";
import type { screenshotMeasurements } from "./screenshot.ts";
import {parseDocument} from "htmlparser2";
import serialize from "dom-serializer";

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Template HTML written by admins: formatting and inline styles only, no scripts or event handlers. */
export const cleanHtml = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "h1", "h2", "span", "font"],
    allowedAttributes: {
      "*": ["style", "dir", "align", "data-pg-region"], a: ["href"], img: ["src", "alt", "width", "height"], font: ["color", "size", "face"],
      table: ["width", "height", "bgcolor", "border", "cellpadding", "cellspacing", "role"],
      td: ["width", "height", "bgcolor", "valign", "colspan", "rowspan"],
      th: ["width", "height", "bgcolor", "valign", "colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https", "data"] },
    transformTags: {
      img: (_tag, attrs) => {
        if (attrs.src?.startsWith("data:") && !/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(attrs.src)) {
          delete attrs.src;
        }
        return { tagName: "img", attribs: attrs };
      },
    },
  });

/** Enforce measured typography after generation; source images are never altered here. */
export function applyMeasuredLayout(html:string, reference:z.infer<typeof screenshotMeasurements>) {
  const m=reference.typography;
  const dom=parseDocument(html);
  const contains=(node:any,tag:string):boolean=>(node.children??[]).some((c:any)=>c.name===tag||contains(c,tag));
  const nodes:any[]=[];const walk=(node:any)=>{if(node.attribs)nodes.push(node);for(const child of node.children??[])walk(child);};walk(dom);
  for(const node of nodes){
    const a=node.attribs,style=a.style??"";
    if(a["data-pg-region"])continue;
    if(node.name==="a"&&/display\s*:\s*inline-block|font-weight\s*:\s*bold/i.test(style))a["data-pg-region"]="button";
    if(node.name==="p"&&/font-size\s*:\s*(?:8|9|10|11)px/i.test(style))a["data-pg-region"]="footnote";
    if(node.name==="td"&&contains(node,"img")&&!contains(node,"p")&&!contains(node,"table"))a["data-pg-region"]="header";
    if(node.name==="td"&&(contains(node,"h1")||contains(node,"h2"))&&!nodes.some(n=>n!==node&&n.name==="td"&&(contains(n,"h1")||contains(n,"h2"))&&(()=>{let p=n.parent;while(p){if(p===node)return true;p=p.parent;}return false;})()))a["data-pg-region"]="content";
  }
  html=serialize(dom);
  return sanitizeHtml(html,{allowedTags:[...sanitizeHtml.defaults.allowedTags,"img","h1","h2","span","font"],allowedAttributes:false,allowedSchemesByTag:{img:["http","https","data"]},transformTags:{"*":(tag,attrs)=>{
    const role=attrs["data-pg-region"] || (/^h[1-3]$/.test(tag)?"title":tag==="p"?"paragraph":"");
    const css:Record<string,string>={};
    for(const part of (attrs.style||"").split(";")){const colon=part.indexOf(":");if(colon>0)css[part.slice(0,colon).trim().toLowerCase()]=part.slice(colon+1).trim();}
    const px=(n:number)=>`${n}px`;
    const set=(values:Record<string,string>)=>{for(const [key,value] of Object.entries(values)){
      if(["padding","margin","background"].includes(key))for(const old of Object.keys(css))if(old.startsWith(`${key}-`))delete css[old];
      css[key]=value;
    }};
    if(["title","paragraph","footnote","content","footer","button"].includes(role))set({"font-family":`${m.font_family},sans-serif`});
    if(role==="header"){set({height:px(m.header_height_px),padding:"0",overflow:"visible","vertical-align":"middle","text-align":"center"});attrs.height=String(m.header_height_px);delete css["max-height"];}
    if(role==="content")set({padding:`${m.content_top_px}px ${m.content_padding_px}px`,"font-size":px(reference.body_font_px),"line-height":px(m.body_line_px)});
    if(role==="title")set({"font-size":px(reference.heading_font_px),"line-height":px(Math.round(reference.heading_font_px*1.2)),margin:`0 0 ${m.heading_bottom_px}px`,padding:"0","font-weight":"bold"});
    if(role==="paragraph")set({"font-size":px(reference.body_font_px),"line-height":px(m.body_line_px),margin:`0 0 ${m.paragraph_gap_px}px`,padding:"0"});
    if(role==="footer")set({"padding-top":px(m.footer_gap_px),"font-size":px(m.footer_font_px),"line-height":px(m.footer_line_px)});
    if(role==="footnote")set({"font-size":px(m.footer_font_px),"line-height":px(m.footer_line_px),margin:`0 0 ${m.paragraph_gap_px}px`});
    if(role==="button")set({display:"inline-block",width:px(m.button_width_px),height:px(m.button_height_px),"line-height":px(m.button_height_px),padding:"0",background:m.button_color,color:m.button_text_color,"text-align":"center","font-size":px(reference.body_font_px),"font-weight":"bold","text-decoration":"none","box-sizing":"border-box"});
    if(role)attrs.style=Object.entries(css).map(([k,v])=>`${k}:${v}`).join(";");
    delete attrs["data-pg-region"];
    return {tagName:tag,attribs:attrs};
  }}});
}

interface TemplateValues { name: string; department: string; link: string; email?: string; company?: string }

function personalise(text: string, values: TemplateValues, encode: (value: string) => string): string {
  const parts = values.name.trim().split(/\s+/).filter(Boolean);
  const fields: Record<string, string> = {
    name: values.name, department: values.department, link: values.link,
    FirstName: parts[0] ?? "", LastName: parts.slice(1).join(" "),
    Email: values.email ?? "", URL: values.link,
    company_name: values.company ?? values.email?.split("@")[1] ?? "",
  };
  return text.replace(/\{\{\s*\.?\s*(name|department|link|FirstName|LastName|Email|URL|company_name)\s*\}\}/g,
    (_, key: string) => encode(fields[key]));
}

export function fillTemplate(html: string, values: TemplateValues): string {
  return personalise(html, values, escapeHtml);
}

/** Same placeholders as fillTemplate, for plain text (SMS) — no HTML escaping, and control characters stripped. */
export function fillText(text: string, values: TemplateValues): string {
  return personalise(text, values, (value) => value)
    .replace(/[\r\n\t]+/g, " ");
}
