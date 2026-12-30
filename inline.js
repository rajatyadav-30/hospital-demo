// Backup for browsers that block service workers (some in-app browsers). The same server runs in this page and draws each screen in a frame.
(()=>{const frame=document.createElement('iframe');frame.title='Hospital website';frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;background:#fff';
const strip=p=>p.startsWith(BASE)?p.slice(BASE.length)||'/':p,abs=h=>new URL(h,ORIGIN+BASE+cur);let cur='/',n=0;
async function call(method,href,body,type){const u=abs(href);return respond(method,strip(u.pathname),u.search,body,type)}
async function go(href,push=true){const u=abs(href),k=++n;if(u.origin!==ORIGIN){open(u,'_blank','noopener');return}let r=await call('GET',u.href);for(let i=0;i<5&&r.status===302;i++){href=r.headers.get('Location');r=await call('GET',href)}if(k!==n)return;
 const v=abs(href);cur=strip(v.pathname)+v.search+v.hash;let t=await r.text();if(!/html/.test(r.headers.get('Content-Type')||''))return;if(push)try{history.pushState(cur,'',BASE+cur)}catch{}
 t=t.replace('<head>','<head><script>parent.__site.attach(window)<\/script>').replace(/<form action=/g,'<form data-nav action=');frame.srcdoc=t;document.title=/<title>(.*?)<\/title>/.exec(t)?.[1].replace(/&amp;/g,'&')||''}
window.__site={attach(w){const here=()=>abs(cur),d=w.document;
 frame.style.visibility='hidden';d.addEventListener('DOMContentLoaded',()=>{frame.style.visibility=''}); // show a page only when its buttons work
 w.LOC={get href(){return here().href},set href(v){go(v)},get search(){return here().search},get pathname(){return here().pathname},get hash(){return here().hash},get origin(){return ORIGIN},replace:v=>go(v),assign:v=>go(v),reload:()=>go(cur,false),toString:()=>here().href};
 w.HIST={replaceState(_,__,v){const u=new URL(v,here());cur=strip(u.pathname)+u.search+u.hash;try{history.replaceState(cur,'',BASE+cur)}catch{}}};
 const real=w.fetch.bind(w);w.fetch=async(u,o={})=>{u=String(u);if(/^(blob|data):/.test(u))return real(u,o);return call(o.method||'GET',u,o.body!=null?Buf.from(o.body):null,o.headers?.['Content-Type']||'')};
 const blob=async h=>URL.createObjectURL(await(await call('GET',h)).blob()),made=/\/(bill|prescription)\//;
 const pics=r=>{for(const i of r.querySelectorAll?.('img')||[]){const s=i.getAttribute('src')||'';if(made.test(s)&&!s.startsWith('blob:')){i.src='data:image/gif;base64,R0lGODlhAQABAAAAACw=';blob(s).then(b=>i.src=b)}}};
 new w.MutationObserver(L=>L.forEach(m=>m.addedNodes.forEach(x=>{if(x.nodeType===1){pics(x.parentNode||x)}}))).observe(d,{childList:true,subtree:true});
 w.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(!a||e.defaultPrevented||a.download)return;const h=a.getAttribute('href');if(/^(tel|mailto|blob|data):/.test(h))return;if(h[0]==='#')return;const u=abs(h);if(u.origin!==ORIGIN)return;e.preventDefault();if(made.test(u.pathname)){const x=open('','_blank');blob(h).then(b=>{if(x)x.location=b;else frame.src=b})}else go(h)});
 w.addEventListener('submit',e=>{const f=e.target;if(!f.hasAttribute('data-nav'))return;e.preventDefault();go(f.getAttribute('action')+'?'+new URLSearchParams(new FormData(f)))})}};
addEventListener('popstate',e=>go(e.state||'/',false));
document.documentElement.style.overflow='hidden';document.body.append(frame);cur=strip(location.pathname);go(cur+location.search+location.hash,false).catch(e=>{frame.remove();document.getElementById('m').textContent='The demo could not start: '+e.message})})();
