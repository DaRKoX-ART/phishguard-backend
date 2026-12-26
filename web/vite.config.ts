import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { securityPolicy } from './security-policy.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(),{name:'production-security-policy',apply:'build',transformIndexHtml:()=>[{tag:'meta',attrs:{'http-equiv':'Content-Security-Policy',content:securityPolicy.replace("; frame-ancestors 'none'",'')},injectTo:'head-prepend'}]}],
  preview: {headers:{'Content-Security-Policy':securityPolicy,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}},
  resolve: { dedupe: ["react", "react-dom"] },
  optimizeDeps: { include: ["react", "react-dom/client", "recharts"] },
});
