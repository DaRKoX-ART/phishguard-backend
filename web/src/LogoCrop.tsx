import { useRef, useState } from "react";

/** Crops source pixels locally. The model never redraws or encodes the logo. */
export function LogoCrop({ source, onChange, label }: { source: string; onChange: (image: string) => void; label: (en: string, ar: string, he: string) => string }) {
  const image = useRef<HTMLImageElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  return <section className="rounded-xl border border-white/10 bg-white/[.03] p-3 space-y-3">
    <p className="text-sm font-medium">{label("Use the original logo", "استخدم الشعار الأصلي", "שימוש בלוגו המקורי")}</p>
    <p className="text-xs text-white/50">{label("Drag a rectangle around the logo. Only the selected pixels are embedded in the template. Exclude personal information.", "اسحب مستطيل حول الشعار. نستخدم نفس البكسلات بالقالب بدون إعادة رسم. لا تشمل معلومات شخصية.", "גררו מלבן סביב הלוגו. הפיקסלים שנבחרו יוטמעו בתבנית ללא ציור מחדש. אל תכללו מידע אישי.")}</p>
    <div dir="ltr" className="relative w-fit max-w-full touch-none select-none"
      onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); start.current = { x: (e.clientX-r.left)/r.width, y: (e.clientY-r.top)/r.height }; e.currentTarget.setPointerCapture(e.pointerId); setBox(null); setError(""); }}
      onPointerMove={(e) => { if (!start.current) return; const r=e.currentTarget.getBoundingClientRect(); const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)); const y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)); setBox({ x:Math.min(x,start.current.x), y:Math.min(y,start.current.y), w:Math.abs(x-start.current.x), h:Math.abs(y-start.current.y) }); }}
      onPointerCancel={() => { start.current=null; setBox(null); }}
      onPointerUp={() => { start.current=null; }}>
      <img ref={image} src={source} draggable={false} alt={label("Select the logo area", "حدد منطقة الشعار", "בחירת אזור הלוגו")} className="block max-h-96 max-w-full rounded object-contain" />
      {box && <div className="pointer-events-none absolute border-2 border-violet-400 bg-violet-400/15" style={{left:`${box.x*100}%`,top:`${box.y*100}%`,width:`${box.w*100}%`,height:`${box.h*100}%`}} />}
    </div>
    <button type="button" className="btn" disabled={!box || box.w<.01 || box.h<.01} onClick={() => {
      if (!box || !image.current) return;
      const img=image.current; const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(box.w*img.naturalWidth)); canvas.height=Math.max(1,Math.round(box.h*img.naturalHeight));
      if (canvas.width*canvas.height>4_000_000) { setError(label("Select a smaller logo area.","اختار منطقة شعار أصغر.","בחרו אזור לוגו קטן יותר.")); return; }
      canvas.getContext("2d")!.drawImage(img,Math.round(box.x*img.naturalWidth),Math.round(box.y*img.naturalHeight),canvas.width,canvas.height,0,0,canvas.width,canvas.height);
      const result=canvas.toDataURL("image/png");
      if (result.length>120_000) { setError(label("Crop more tightly around the logo (maximum 90 KB).", "قصّ أقرب للشعار (الحد 90 KB).", "חתכו קרוב יותר ללוגו (עד 90 KB).")); return; }
      setPreview(result); onChange(result); setError("");
    }}>{label("Use selected logo", "اعتمد الشعار المحدد", "שימוש בלוגו שנבחר")}</button>
    {preview && <div className="flex items-center gap-3"><img src={preview} alt={label("Original logo crop", "قصاصة الشعار الأصلية", "חיתוך הלוגו המקורי")} className="max-h-16 max-w-48 bg-white rounded p-1" /><span className="text-xs text-emerald-300">{label("Original logo ready", "الشعار الأصلي جاهز", "הלוגו המקורי מוכן")}</span><button type="button" className="btn" onClick={()=>{setPreview("");onChange("");}}>{label("Remove logo","إزالة الشعار","הסרת הלוגו")}</button></div>}
    {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
  </section>;
}
