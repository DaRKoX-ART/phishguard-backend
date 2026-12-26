import {jsonrepair} from "jsonrepair";
/** Parse data only; repaired output must still pass its task's strict Zod schema. */
export function providerJson(text:string):unknown {
 const value=text.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/i,"");
 try{return JSON.parse(value);}catch{return JSON.parse(jsonrepair(value));}
}
