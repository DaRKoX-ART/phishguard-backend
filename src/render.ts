import sanitizeHtml from "sanitize-html";

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Template HTML written by admins: formatting and inline styles only, no scripts or event handlers. */
export const cleanHtml = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "h1", "h2", "span", "font"],
    allowedAttributes: {
      "*": ["style", "dir", "align"], a: ["href"], img: ["src", "alt", "width", "height"], font: ["color", "size", "face"],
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
