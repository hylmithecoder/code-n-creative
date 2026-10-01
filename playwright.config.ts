import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'./tests',testMatch:'*.e2e.ts',fullyParallel:false,workers:1,
  use:{baseURL:'http://127.0.0.1:4178',headless:true,launchOptions:{executablePath:process.env.CHROME_PATH||'/run/current-system/sw/bin/google-chrome',args:['--no-sandbox']},viewport:{width:1280,height:900}},
  webServer:{command:'bun tests/browser-server.ts',url:'http://127.0.0.1:4178',reuseExistingServer:false},
})
