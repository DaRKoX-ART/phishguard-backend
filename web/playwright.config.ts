import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./test',fullyParallel:false,workers:1,use:{baseURL:'http://127.0.0.1:4173',headless:true},webServer:{command:'npm run build && npm exec vite preview -- --host 127.0.0.1 --port 4173 --strictPort',url:'http://127.0.0.1:4173',reuseExistingServer:false,timeout:60000}});
