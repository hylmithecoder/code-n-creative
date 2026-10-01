import type { CodeFiles } from './learning'

export function previewDocument(code: CodeFiles, channel: string) {
  const payload=JSON.stringify({code,channel}).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>
  (()=>{const {code,channel}=${payload};
  const send=(level,args)=>{try{parent.postMessage({channel,level,text:args.map(x=>{try{return typeof x==='string'?x:JSON.stringify(x)}catch{return String(x)}}).join(' ').slice(0,4000)},'*')}catch{}};
  for(const level of ['log','warn','error','info']) console[level]=(...args)=>send(level,args);
  addEventListener('error',e=>send('error',[e.message]));
  addEventListener('unhandledrejection',e=>send('error',[String(e.reason)]));
  document.body.innerHTML=code.html;
  const style=document.createElement('style');style.textContent=code.css;document.head.append(style);
  const script=document.createElement('script');script.textContent=code.js;document.body.append(script);
  })();</script></body></html>`
}
