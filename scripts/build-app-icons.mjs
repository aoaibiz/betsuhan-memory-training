import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const asset=name=>new URL('../assets/'+name,import.meta.url);
const svg=await readFile(asset('app-icon.svg'),'utf8');
const marker='<g id="mark">';
if(!svg.includes(marker))throw new Error('Missing maskable foreground marker');
const maskable=svg.replace(marker,'<g id="mark" transform="translate(256 256) scale(.83) translate(-256 -256)">');
const browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
try{
  for(const [name,size,art] of [
    ['app-icon-apple-180.png',180,svg],
    ['app-icon-192.png',192,svg],
    ['app-icon-512.png',512,svg],
    ['app-icon-maskable-512.png',512,maskable]
  ]){
    const page=await browser.newPage({viewport:{width:size,height:size},deviceScaleFactor:1});
    try{
      await page.setContent('<style>html,body{margin:0;width:100%;height:100%}svg{display:block;width:100%;height:100%}</style>'+art);
      await page.screenshot({path:fileURLToPath(asset(name)),animations:'disabled'});
    }finally{await page.close();}
  }
}finally{await browser.close();}
