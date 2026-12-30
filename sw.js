self.BASE_PATH="/hospital-demo";if(!self.document)importScripts("/hospital-demo/vendor/sql-wasm.js");
const TEXT={"/app/config.json":"{\n  \"name\": \"Neemtal Hospital\",\n  \"tagline\": \"Multispeciality hospital and pharmacy\",\n  \"phone\": \"+91 00000 00000\",\n  \"emergency\": \"+91 00000 00000\",\n  \"email\": \"care@example.com\",\n  \"address\": \"Station Road, Mohali, Punjab\",\n  \"mapQuery\": \"Mohali, Punjab\",\n  \"opd\": \"Monday to Saturday, 9 am to 8 pm\",\n  \"pharmacyHours\": \"Every day, 7 am to 11 pm\",\n  \"visiting\": \"11 am to 12 noon and 5 pm to 7 pm\",\n  \"drugLicence\": \"\",\n  \"gstin\": \"\",\n  \"deliveryFee\": 40,\n  \"freeDeliveryAbove\": 500,\n  \"reminderDays\": 3,\n  \"reminderHour\": 9,\n  \"demoNotice\": \"Demonstration website. The hospital, doctors, fees and test prices are samples; photographs are licensed stock photos.\"\n}\n","/app/public/staff.html":"<!doctype html><html lang=\"en-IN\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex\"><title>Staff dashboard</title><link rel=\"icon\" href=\"/icon.svg\"><link rel=\"stylesheet\" href=\"/site.css\"><link rel=\"stylesheet\" href=\"/staff.css\"></head><body>\n<form id=\"login\" hidden><h1>Staff login</h1><label>Password<input name=\"password\" type=\"password\" autocomplete=\"current-password\"></label><p class=\"err\" hidden role=\"alert\"></p><button class=\"btn\">Log in</button><p class=\"q\"><a href=\"/\">Back to the website</a></p></form>\n<div id=\"app\" hidden><aside><b id=\"hn\"></b><nav aria-label=\"Staff\"></nav><button class=\"link\" id=\"out\">Log out</button></aside><main><div id=\"clock\"></div><div id=\"view\"></div></main></div>\n<dialog id=\"dlg\"></dialog><div id=\"toast\" role=\"status\" aria-live=\"polite\"></div><span hidden class=\"menu\"></span><script src=\"/site.js\" defer></script><script src=\"/staff.js\" defer></script></body></html>\n"};
const MODULES={"/app/server.js":function(module,exports,require,__dirname,process,Buffer,setInterval){const fs=require('fs'),path=require('path'),http=require('http'),crypto=require('crypto');
// .env: created on first start with a random staff password
const envFile=path.join(__dirname,'.env');
if(!fs.existsSync(envFile))fs.writeFileSync(envFile,fs.readFileSync(path.join(__dirname,'.env.example'),'utf8').replace('STAFF_PASSWORD=','STAFF_PASSWORD='+crypto.randomBytes(6).toString('base64url')));
for(const l of fs.readFileSync(envFile,'utf8').split(/\r?\n/)){const m=l.match(/^([A-Z_]+)=(.*)$/);if(m&&process.env[m[1]]===undefined)process.env[m[1]]=m[2].trim()}
const D=require('./lib/db'),{all,get,run,cfg,Bad,today,diff,nice,addDays,meta,DEMO,dataDir}=D,C=require('./lib/core'),W=require('./lib/wa'),V=require('./lib/views');
const PORT=+process.env.PORT||4300,PUB=path.join(__dirname,'public');
const MIME={'.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.pdf':'application/pdf','.svg':'image/svg+xml','.woff2':'font/woff2','.html':'text/html; charset=utf-8'};
const sessions=new Map(),tries=new Map(),hits=new Map();
const sha=s=>crypto.createHash('sha256').update(String(s)).digest(),same=(a,b)=>crypto.timingSafeEqual(sha(a),sha(b));
const send=(r,c,b,t='text/html; charset=utf-8',h={})=>{r.writeHead(c,{'Content-Type':t,...h});r.end(b)},json=(r,o,c=200,h)=>send(r,c,JSON.stringify(o),'application/json; charset=utf-8',{'Cache-Control':'no-store',...h});
const raw=(q,max=7.5e6)=>new Promise((ok,no)=>{let n=0;const a=[];q.on('data',d=>{n+=d.length;if(n>max){no(new Bad('That file is too large.',413));q.destroy()}else a.push(d)});q.on('end',()=>ok(Buffer.concat(a)));q.on('error',no)});
const file=(r,f,cache='public, max-age=3600',h={})=>fs.readFile(f,(e,b)=>e?send(r,404,V.message('Page not found','The link may be old or typed wrongly.')):send(r,200,b,MIME[path.extname(f)]||'application/octet-stream',{'Cache-Control':cache,...h}));
const staff=q=>{const t=(q.headers.cookie||'').match(/(?:^|; )s=([\w-]+)/)?.[1],s=t&&sessions.get(t);return s&&s>Date.now()?t:null};
const limit=(m,ip,n,ms)=>{const a=(m.get(ip)||[]).filter(t=>t>Date.now()-ms);if(a.length>=n)throw new Bad('Too many attempts. Please wait a few minutes.',429);a.push(Date.now());m.set(ip,a)};

const pages={'/':V.home,'/doctors':V.doctors,'/consultation':V.consultation,'/pharmacy':V.pharmacy,'/checkout':V.checkout,'/tests':V.tests,'/departments':V.departments,'/contact':V.contact,'/privacy':V.privacy};
const NF=[404,V.message('Page not found','The link may be old or typed wrongly.')];
const api={
 'GET /api/medicines':()=>all('SELECT id,name,kind,form,price,rx,refill,stock FROM medicines WHERE active=1'),
 'GET /api/delivery':()=>({fee:cfg.deliveryFee*100,free:cfg.freeDeliveryAbove*100}),
 'GET /api/slots':(b,u)=>{const d=get('SELECT * FROM doctors WHERE id=? AND active=1',+u.searchParams.get('doctor')||0);return d?C.slots(d,u.searchParams.get('date')||''):[]},
 'POST /api/orders':b=>({url:'/order/'+C.createOrder(b).token}),
 'POST /api/visits':b=>({url:'/visit/'+C.book(b).token}),
 'POST /api/visits/cancel':b=>{const v=get('SELECT * FROM visits WHERE token=?',String(b.token));if(!v)throw new Bad('Booking not found.',404);C.setVisit(v.id,'cancelled');return{ok:1}},
 'POST /api/reminders/stop':b=>{const o=get('SELECT * FROM orders WHERE token=?',String(b.token));if(!o)throw new Bad('Order not found.',404);C.stopReminders(o.phone);return{ok:1}}
};
const money=(v,l)=>{v=Math.round(Number(v)*100);if(!(v>=0&&v<=1e9))throw new Bad(l+' is not a valid amount.');return v};
const flag=v=>v?1:0;
const saveMed=(b,id)=>{const n=C.txt(b.name,120,'the medicine name',2),p=money(b.price,'Price'),st=C.int(b.stock,0,1e6,'Stock');if(!p)throw new Bad('Price must be more than zero.');
  if(get('SELECT 1 x FROM medicines WHERE name=? AND id<>?',n,id||0))throw new Bad(n+' is already in the list.');
  if(id)run('UPDATE medicines SET name=?,price=?,stock=?,rx=?,refill=?,active=? WHERE id=?',n,p,st,flag(b.rx),flag(b.refill),flag(b.active),id);
  else run('INSERT INTO medicines(name,form,grp,price,kind,rx,refill,stock) VALUES(?,?,?,?,?,?,?,?)',n,C.txt(b.form,30,'the form'),C.txt(b.grp,60,'the group'),p,b.kind==='p'?'p':'u',flag(b.rx),flag(b.refill),st)};
const staffApi={
 'GET /api/staff/state':()=>{const t=today(),orders=all('SELECT * FROM orders ORDER BY id DESC LIMIT 200'),items=all('SELECT * FROM items WHERE order_id>=?',orders.at(-1)?.id||0);
   const days=[];for(let i=13;i>=0;i--){const d=addDays(t,-i),r=get("SELECT COALESCE(SUM(total),0) s,COUNT(*) n FROM orders WHERE substr(billed,1,10)=? AND status<>'cancelled'",d);days.push({d,label:nice(d,{day:'numeric',month:'short'}),sales:r.s,n:r.n})}
   return{today:t,todayNice:nice(t,{weekday:'long',day:'numeric',month:'long',year:'numeric'}),demo:DEMO,offset:+(meta('offset')||0),connected:W.connected(),name:cfg.name,reminderDays:cfg.reminderDays,remindedOn:meta('reminded_on')||'',days,
    orders:orders.map(o=>({...o,rx_file:!!o.rx_file,items:items.filter(i=>i.order_id===o.id)})),
    visits:all("SELECT v.*,d.dept FROM visits v LEFT JOIN doctors d ON d.id=v.doctor_id ORDER BY v.date DESC,v.slot LIMIT 200"),
    refills:all("SELECT r.*,o.token FROM refills r JOIN orders o ON o.id=r.order_id ORDER BY r.ends LIMIT 400").map(r=>({...r,left:diff(r.ends,t)})),
    medicines:all('SELECT * FROM medicines ORDER BY name'),doctors:all('SELECT * FROM doctors'),services:all('SELECT * FROM services'),
    messages:all('SELECT * FROM messages ORDER BY id DESC LIMIT 200')}},
 'POST /api/staff/logout':(b,u,q)=>{sessions.delete(staff(q));return{ok:1}},
 'POST /api/staff/sale':b=>{const o=C.createOrder(b,{counter:true});return{url:'/order/'+o.token,token:o.token,no:o.no,wa:o.wa,total:o.total}},
 'POST /api/staff/order':b=>{const id=+b.id;if(b.to==='approve')C.billOrder(id,'packing',b.rxSeen===true);else if(b.to==='decline')C.rejectOrder(id,b.why);else C.moveOrder(id,b.to);return{ok:1}},
 'POST /api/staff/visit':b=>{C.setVisit(+b.id,b.to);return{ok:1}},
 'POST /api/staff/medicine':b=>{saveMed(b,+b.id||0);return{ok:1}},
 'POST /api/staff/import':b=>{const L=String(b.csv||'').split(/\r?\n/).filter(x=>x.trim());let up=0,skip=[];D.tx(()=>L.forEach((l,i)=>{const c=(l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)||[]).map(x=>x.replace(/,$/,'').replace(/^"|"$/g,'').replace(/""/g,'"').trim());if(!i&&/name/i.test(c[0]))return;const p=Math.round(+c[1]*100),st=c[2]===''||c[2]===undefined?null:+c[2];
     if(!(p>0)||(st!==null&&!(Number.isInteger(st)&&st>=0)))return skip.push(c[0]||'line '+(i+1));const r=run('UPDATE medicines SET price=?,stock=COALESCE(?,stock) WHERE lower(name)=lower(?)',p,st,c[0]);r.changes?up++:skip.push(c[0])}));return{up,skip}},
 'POST /api/staff/doctor':b=>{const f=k=>C.int(+b[k],0,100000,'Fee');run('UPDATE doctors SET fee_clinic=?,fee_video=?,fee_home=?,active=? WHERE id=?',f('fee_clinic'),f('fee_video'),f('fee_home'),flag(b.active),+b.id);return{ok:1}},
 'POST /api/staff/service':b=>{run('UPDATE services SET price=? WHERE id=?',money(b.price,'Price'),+b.id);return{ok:1}},
 'POST /api/staff/refill':b=>{const s=b.on?'active':'stopped';run("UPDATE refills SET status=? WHERE id=? AND status IN ('active','stopped')",s,+b.id);return{ok:1}},
 'POST /api/staff/reminders':()=>({sent:C.runReminders()}),
 'POST /api/staff/retry':async b=>{await W.retry(+b.id);return{ok:1}},
 'POST /api/staff/day':b=>{if(!DEMO)throw new Bad('Only available in demo mode.');if(W.connected())throw new Bad('Turned off while WhatsApp is connected, so real patients are not messaged early.');const n=C.int(b.n,-1,30,'Days');meta('offset',n<0?0:+(meta('offset')||0)+n);return{sent:n>0?C.runReminders():0}}
};
async function handle(q,r){
  const u=new URL(q.url,'http://x'),p=decodeURIComponent(u.pathname),ip=q.socket.remoteAddress;let m;
  r.setHeader('X-Content-Type-Options','nosniff');r.setHeader('X-Frame-Options','SAMEORIGIN');r.setHeader('Referrer-Policy','same-origin');r.setHeader('Content-Security-Policy',"default-src 'self';img-src 'self' data: blob:;style-src 'self' 'unsafe-inline';frame-ancestors 'self'");
  if(p==='/webhook/whatsapp'){ // delivery status and STOP replies from WhatsApp
    if(q.method==='GET'){const ok=process.env.WHATSAPP_VERIFY_TOKEN&&u.searchParams.get('hub.verify_token')===process.env.WHATSAPP_VERIFY_TOKEN;return send(r,ok?200:403,ok?u.searchParams.get('hub.challenge')||'':'','text/plain')}
    const b=await raw(q,1e6),sig=String(q.headers['x-hub-signature-256']||''),key=process.env.WHATSAPP_APP_SECRET;
    if(!key||!same(sig,'sha256='+crypto.createHmac('sha256',key).update(b).digest('hex')))return send(r,403,'','text/plain');
    for(const e of JSON.parse(b).entry||[])for(const c of e.changes||[]){for(const s of c.value?.statuses||[])run('UPDATE messages SET status=?,error=? WHERE wamid=?',s.status,s.errors?.[0]?.title||null,s.id);for(const x of c.value?.messages||[])if(/^\s*stop\s*$/i.test(x.text?.body||x.button?.text||''))C.stopReminders(String(x.from).slice(-10))}
    return send(r,200,'ok','text/plain')}
  if(p.startsWith('/api/')){
    const k=q.method+' '+p,isStaff=p.startsWith('/api/staff/');let b={};
    if(q.method==='POST'){if(q.headers.origin&&new URL(q.headers.origin).host!==q.headers.host)throw new Bad('Not allowed.',403);if(!/json/.test(q.headers['content-type']||''))throw new Bad('Not allowed.',415);try{b=JSON.parse(await raw(q))}catch(e){throw e instanceof Bad?e:new Bad('The request was not readable.')}if(!b||typeof b!=='object')throw new Bad('The request was not readable.')}
    if(k==='POST /api/staff/login'){limit(tries,ip,10,6e5);if(!process.env.STAFF_PASSWORD||!same(b.password||'',process.env.STAFF_PASSWORD))throw new Bad('That password is not correct.',401);const t=crypto.randomBytes(24).toString('base64url');sessions.set(t,Date.now()+12*36e5);tries.delete(ip);return json(r,{ok:1},200,{'Set-Cookie':`s=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${/^https/.test(process.env.PUBLIC_URL||'')?'; Secure':''}`})}
    if(isStaff&&!staff(q))throw new Bad('Please log in.',401);
    if(!isStaff&&q.method==='POST')limit(hits,ip,60,6e5);
    const f=(isStaff?staffApi:api)[k];if(!f)throw new Bad('Not found.',404);return json(r,await f(b,u,q))}
  if(q.method!=='GET'&&q.method!=='HEAD')return send(r,405,'','text/plain');
  if(p==='/robots.txt')return send(r,200,(process.env.PUBLIC_URL?'User-agent: *\nDisallow: /staff\nDisallow: /order/\nDisallow: /visit/\nDisallow: /refill/\nDisallow: /bill/\nSitemap: '+C.base()+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n'),'text/plain');
  if(p==='/sitemap.xml')return send(r,200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Object.keys(pages).filter(x=>x!=='/checkout').map(x=>`<url><loc>${C.base()+x}</loc></url>`).join('')+'</urlset>','application/xml');
  if(pages[p])return send(r,200,pages[p]());
  if(p==='/book'){const h=V.bookPage(u);return h?send(r,200,h):(r.writeHead(302,{Location:'/doctors'}),r.end())}
  if(p==='/staff')return file(r,path.join(PUB,'staff.html'),'no-store');
  if(m=p.match(/^\/order\/([\w-]{16})$/)){const o=get('SELECT * FROM orders WHERE token=?',m[1]);return send(r,...(o?[200,V.orderPage(o)]:NF))}
  if(m=p.match(/^\/visit\/([\w-]{16})$/)){const v=get('SELECT * FROM visits WHERE token=?',m[1]);return send(r,...(v?[200,V.visitPage(v)]:NF))}
  if(m=p.match(/^\/refill\/([\w-]{16})$/)){const o=get('SELECT * FROM orders WHERE token=?',m[1]);if(!o)return send(r,...NF);
    const it=all('SELECT i.med_id id,i.dose,i.days,i.qty FROM items i JOIN medicines m ON m.id=i.med_id WHERE i.order_id=? AND i.days>0 AND m.refill=1 AND m.active=1',o.id);return send(r,200,V.layout({title:'Refill',js:'refill.js',body:`<div class="wrap page text"><h1>Loading your refill</h1><p>Your last order is being added to the basket.</p><div id="refill" data-items="${V.esc(JSON.stringify(it))}" data-name="${V.esc(o.name)}" data-phone="${V.esc(o.phone)}"></div><a class="btn" href="/checkout">Go to basket</a></div>`}))}
  if(m=p.match(/^\/bill\/([\w-]{16}\.jpg)$/))return file(r,path.join(dataDir,'bills',m[1]),'private, no-store');
  if(m=p.match(/^\/prescription\/(\d+)$/)){if(!staff(q))throw new Bad('Please log in.',401);const o=get('SELECT rx_file FROM orders WHERE id=?',+m[1]);return o?.rx_file?file(r,path.join(dataDir,'prescriptions',o.rx_file),'private, no-store'):send(r,...NF)}
  const f=path.normalize(path.join(PUB,p));if(f.startsWith(PUB+path.sep)&&path.extname(f)&&path.extname(f)!=='.html')return file(r,f);
  send(r,...NF)}
http.createServer((q,r)=>handle(q,r).catch(e=>{const c=e instanceof Bad?e.code:e instanceof URIError?400:500;if(c===500)console.error(e);if(r.headersSent)return r.end();json(r,{error:c===500?'Something went wrong on our side. Please try again.':e.message},c)})).listen(PORT,()=>console.log(`${cfg.name}: http://localhost:${PORT}  Staff password is in .env. WhatsApp ${W.connected()?'connected':'not connected yet'}.`));
C.tick();setInterval(C.tick,60000).unref();

},
"/app/demo.js":function(module,exports,require,__dirname,process,Buffer,setInterval){// Fills an empty database with sample patients so the dashboard has something to show: node demo.js
process.env.WHATSAPP_TOKEN='';process.env.DEMO_MODE='on';
const D=require('./lib/db'),C=require('./lib/core');if(D.get('SELECT 1 x FROM orders')){console.log('Orders already exist. Nothing was changed.');process.exit()}
const id=n=>D.get('SELECT id FROM medicines WHERE name=?',n).id,u=(n,dose,days)=>({id:id(n),dose,days}),keep=D.meta('offset')||0;
const S=[[-19,'Suresh Kumar',[u('Metformin 500 mg',2,30),u('Glimepiride 1 mg',1,30),u('Atorvastatin 10 mg',1,30)]],[-13,'Harpreet Kaur',[u('Telmisartan 40 mg',1,15),u('Rosuvastatin 10 mg',1,15)]],[-13,'Rakesh Verma',[u('Sitagliptin 100 mg',1,30)]],[-12,'Anjali Sharma',[u('Thyroxine 50 mcg',1,30),u('Calcium 500 mg + Vitamin D3 250 IU',1,30)]],[-11,'Mohd Salim',[u('Clopidogrel 75 mg',1,30),u('Atorvastatin 40 mg',1,30)]],[-10,'Gurdeep Singh',[u('Dapagliflozin 10 mg',1,30),u('Metformin 1000 mg',2,30)]],[-8,'Pooja Mehra',[u('Azithromycin 500 mg',1,3),u('Paracetamol 650 mg',3,5)]],[-7,'Kamla Devi',[u('Amlodipine 5 mg',1,60),u('Losartan 50 mg',1,60)]],[-6,'Vinod Rana',[u('Empagliflozin 25 mg',1,30)]],[-5,'Sunita Yadav',[u('Pantoprazole 40 mg',1,15)]],[-4,'Joseph Mathew',[u('Linagliptin 5 mg',1,30),u('Rosuvastatin 20 mg',1,30)]],[-3,'Neelam Gupta',[u('Cefuroxime 500 mg',2,5)]],[-2,'Balwinder Singh',[u('Febuxostat 40 mg',1,30),u('Telmisartan 80 mg',1,30)]],[-1,'Farah Khan',[u('Montelukast 10 mg + Levocetirizine 5 mg',1,15)]],[0,'Deepak Arora',[u('Ursodeoxycholic acid 300 mg',2,15)]]];
S.forEach(([off,name,items],i)=>{D.meta('offset',off);const o=C.createOrder({name,phone:'9000000000',items,pay:i%3?'UPI':'Cash',whatsapp:'yes',rxSeen:1},{counter:true});
  const p='00000000'+String(i+10);for(const t of ['orders','refills','messages'])D.run(`UPDATE ${t} SET phone=? WHERE ${t==='orders'?'id':t==='refills'?'order_id':'id'}=?`,p,t==='messages'?D.get('SELECT MAX(id) m FROM messages').m:o.id)});
D.meta('offset',0);
const day=n=>{for(;;n++){const x=D.addDays(D.today(),n);if(new Date(x+'T00:00:00Z').getUTCDay())return x}},doc=n=>D.get('SELECT * FROM doctors WHERE name=?',n);let k=0;
for(const[d,name,age,reason,mode]of[['Dr Sameer Khanna','Suresh Kumar',58,'Sugar high in the morning','clinic'],['Dr Anita Deshmukh','Kamla Devi',71,'Dizziness on standing','home'],['Dr Priya Tamang','Aarav Mehra',4,'Fever since yesterday','video'],['Dr Vikram Sethi','Mohd Salim',63,'Follow-up after stent','clinic']]){
  for(let n=0;n<8;n++){const date=D.addDays(D.today(),n),s=C.slots(doc(d),date).filter(x=>x.free)[k];if(!s)continue;const v=C.book({doctor:doc(d).id,name,age,reason,mode,phone:'9000000000',address:'House 14, Phase 7, Mohali',whatsapp:'no',date,slot:s.t});D.run('UPDATE visits SET phone=? WHERE id=?','00000000'+(40+k),v.id);k++;break}}
C.runReminders();console.log('Sample patients added.');

},
"/app/lib/db.js":function(module,exports,require,__dirname,process,Buffer,setInterval){const {DatabaseSync}=require('node:sqlite'),path=require('path'),fs=require('fs'),crypto=require('crypto');
const root=path.join(__dirname,'..');const dataDir=process.env.DATA_DIR||path.join(root,'data');
for(const d of ['','bills','prescriptions'])fs.mkdirSync(path.join(dataDir,d),{recursive:true});
const db=new DatabaseSync(path.join(dataDir,'hospital.db'));
db.exec(`PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS doctors(id INTEGER PRIMARY KEY,name TEXT,dept TEXT,qual TEXT,years INT,fee_clinic INT,fee_video INT,fee_home INT,days TEXT,start TEXT,end TEXT,langs TEXT,photo TEXT,focus TEXT,active INT DEFAULT 1);
CREATE TABLE IF NOT EXISTS medicines(id INTEGER PRIMARY KEY,name TEXT UNIQUE,form TEXT,grp TEXT,price INT,kind TEXT,rx INT,refill INT,stock INT,active INT DEFAULT 1);
CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY,grp TEXT,name TEXT,price INT,note TEXT);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,no TEXT,token TEXT UNIQUE,source TEXT,name TEXT,phone TEXT,delivery TEXT,address TEXT,pay TEXT,status TEXT,subtotal INT,fee INT,round INT,total INT,rx_file TEXT,wa INT,created TEXT,billed TEXT,note TEXT);
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY,order_id INT REFERENCES orders(id),med_id INT,name TEXT,kind TEXT,price INT,dose REAL,days INT,qty INT,line INT);
CREATE TABLE IF NOT EXISTS refills(id INTEGER PRIMARY KEY,order_id INT,med_id INT,name TEXT,phone TEXT,patient TEXT,days INT,starts TEXT,ends TEXT,status TEXT,last_sent TEXT,sent INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS visits(id INTEGER PRIMARY KEY,no TEXT,token TEXT UNIQUE,kind TEXT,doctor_id INT,service_id INT,title TEXT,name TEXT,phone TEXT,age INT,reason TEXT,mode TEXT,address TEXT,date TEXT,slot TEXT,fee INT,status TEXT,wa INT,created TEXT,reminded INT DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS one_slot ON visits(doctor_id,date,slot) WHERE kind='doctor' AND status<>'cancelled';
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,phone TEXT,patient TEXT,kind TEXT,vars TEXT,body TEXT,image TEXT,status TEXT,wamid TEXT,error TEXT,created TEXT);`);
const q=(s)=>db.prepare(s);
const all=(s,...a)=>q(s).all(...a),get=(s,...a)=>q(s).get(...a),run=(s,...a)=>q(s).run(...a);
const meta=(k,v)=>v===undefined?get('SELECT v FROM meta WHERE k=?',k)?.v:run('INSERT INTO meta VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',k,String(v));
function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
if(!get('SELECT 1 x FROM doctors')){const s=require('./seed');tx(()=>{
  s.doctors.forEach(d=>run('INSERT INTO doctors(name,dept,qual,years,fee_clinic,fee_video,fee_home,days,start,end,langs,photo,focus) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',...d.map(x=>Array.isArray(x)?JSON.stringify(x):x)));
  s.med.forEach(m=>run('INSERT INTO medicines(name,form,grp,price,kind,rx,refill,stock) VALUES(?,?,?,?,?,?,?,?)',...m));
  s.services.forEach(([g,l,n])=>l.forEach(([a,p])=>run('INSERT INTO services(grp,name,price,note) VALUES(?,?,?,?)',g,a,p*100,n)));
});}
const cfg=JSON.parse(fs.readFileSync(path.join(root,'config.json'),'utf8'));
// Clock. The day offset is only ever changed by the demo control in the staff area.
const DAY=864e5,DEMO=process.env.DEMO_MODE!=='off';
const now=()=>new Date(Date.now()+(DEMO?+(meta('offset')||0):0)*DAY);
const ymd=d=>d.toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
const today=()=>ymd(now());
const addDays=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const diff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY);
const nice=(s,o={day:'numeric',month:'short',year:'numeric'})=>new Date(s+'T00:00:00Z').toLocaleDateString('en-IN',{...o,timeZone:'UTC'});
const hhmm=()=>now().toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
const stamp=()=>today()+' '+hhmm();
const slotNice=t=>{let[h,m]=t.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'am':'pm'}`};
const rs=p=>'₹'+(p/100).toLocaleString('en-IN',p%100?{minimumFractionDigits:2,maximumFractionDigits:2}:{});
const rs2=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const token=()=>crypto.randomBytes(12).toString('base64url');
class Bad extends Error{constructor(m,code=400){super(m);this.code=code}}
module.exports={db,all,get,run,meta,tx,cfg,now,today,addDays,diff,nice,hhmm,stamp,slotNice,rs,rs2,token,Bad,dataDir,root,DEMO};

},
"/app/lib/core.js":function(module,exports,require,__dirname,process,Buffer,setInterval){// Business rules: orders, bills, bookings, refill reminders.
const fs=require('fs'),path=require('path');
const D=require('./db'),{all,get,run,tx,cfg,today,addDays,diff,nice,hhmm,stamp,slotNice,rs,token,Bad,dataDir}=D;
const wa=require('./wa'),draw=require('./draw');
const base=()=>(process.env.PUBLIC_URL||'http://localhost:'+(process.env.PORT||4300)).replace(/\/$/,'');
const txt=(v,max,label,min=1)=>{v=String(v??'').trim().replace(/\s+/g,' ');if(v.length<min)throw new Bad(`Please enter ${label}.`);if(v.length>max)throw new Bad(`${label[0].toUpperCase()+label.slice(1)} is too long.`);return v};
const mobile=v=>{v=String(v??'').replace(/\D/g,'').replace(/^(91|0)(?=\d{10}$)/,'');if(!/^[6-9]\d{9}$/.test(v))throw new Bad('Please enter a 10-digit mobile number.');return v};
const int=(v,a,b,label)=>{v=Number(v);if(!Number.isInteger(v)||v<a||v>b)throw new Bad(`${label} must be between ${a} and ${b}.`);return v};
const nextNo=(t,p)=>p+'-'+String(1001+(get(`SELECT COALESCE(MAX(id),0) m FROM ${t}`).m)).padStart(4,'0');

function price(lines){
  if(!Array.isArray(lines)||!lines.length)throw new Bad('Your basket is empty.');if(lines.length>40)throw new Bad('Please split this into two orders.');
  const seen=new Set();
  return lines.map(l=>{const m=get('SELECT * FROM medicines WHERE id=? AND active=1',Number(l.id)||0);if(!m)throw new Bad('A medicine in your basket is no longer sold.');
    if(seen.has(m.id))throw new Bad(m.name+' is in the basket twice.');seen.add(m.id);
    let days=int(l.days||0,0,180,'Days'),dose=null,qty;
    if(m.kind==='u'){if(!days)throw new Bad('Choose the number of days for '+m.name+'.');dose=Number(l.dose);if(!(dose>=.5&&dose<=8&&Number.isInteger(dose*2)))throw new Bad('Choose how many a day for '+m.name+'.');qty=Math.ceil(dose*days)}
    else qty=int(l.qty,1,50,'Quantity');
    if(qty>m.stock)throw new Bad(m.stock?`Only ${m.stock} left of ${m.name}. Please choose fewer days.`:`${m.name} is out of stock.`);
    return{m,days,dose,qty,line:qty*m.price}})}

function createOrder(b,{counter=false}={}){
  const name=txt(b.name,60,'the patient’s name',2),phone=mobile(b.phone),lines=price(b.items);
  const home=!counter&&b.delivery==='home',address=home?txt(b.address,240,'the delivery address',8):'';
  const pay=['Cash','UPI','Card'].includes(b.pay)?b.pay:'Cash';
  if(!counter&&!['yes','no'].includes(b.whatsapp))throw new Bad('Please choose how you want your bill.');
  const rx=lines.some(l=>l.m.rx);if(counter&&rx&&!b.rxSeen)throw new Bad('Confirm that you have seen the prescription.');
  let file=null;if(rx&&!counter)file=saveRx(b.prescription);
  const subtotal=lines.reduce((a,l)=>a+l.line,0),fee=home&&subtotal<cfg.freeDeliveryAbove*100?cfg.deliveryFee*100:0;
  const total=Math.round((subtotal+fee)/100)*100;
  const id=tx(()=>{const r=run('INSERT INTO orders(no,token,source,name,phone,delivery,address,pay,status,subtotal,fee,round,total,rx_file,wa,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      nextNo('orders','MB'),token(),counter?'Counter':'Website',name,phone,home?'Home delivery':'Collect at pharmacy',address,pay,'checking',subtotal,fee,total-subtotal-fee,total,file,b.whatsapp==='yes'?1:0,stamp());
    lines.forEach(l=>run('INSERT INTO items(order_id,med_id,name,kind,price,dose,days,qty,line) VALUES(?,?,?,?,?,?,?,?,?)',r.lastInsertRowid,l.m.id,l.m.name,l.m.kind,l.m.price,l.dose,l.days,l.qty,l.line));return r.lastInsertRowid});
  if(counter||!rx)billOrder(id,counter?'completed':'packing');
  return get('SELECT * FROM orders WHERE id=?',id)}

function saveRx(p){
  if(!p)return null;const buf=Buffer.from(String(p).replace(/^data:[^,]*,/,''),'base64');
  if(buf.length>5*1024*1024)throw new Bad('The prescription file is over 5 MB.');
  const h=buf.subarray(0,4).toString('hex'),ext=h.startsWith('ffd8ff')?'jpg':h==='89504e47'?'png':h==='25504446'?'pdf':null;
  if(!ext)throw new Bad('Please add the prescription as a JPG, PNG or PDF.');
  const n=token()+'.'+ext;fs.writeFileSync(path.join(dataDir,'prescriptions',n),buf);return n}

// Turns an order into a bill: takes stock, draws the JPG, starts refill tracking, sends WhatsApp.
function billOrder(id,status='packing',seen=false){
  const w=get("SELECT rx_file,source,status FROM orders WHERE id=?",id);
  if(w?.status==='checking'&&w.source==='Website'&&!w.rx_file&&!seen&&get('SELECT 1 x FROM items i JOIN medicines m ON m.id=i.med_id WHERE i.order_id=? AND m.rx=1',id))throw new Bad('Confirm that you have seen the prescription.');
  const o=tx(()=>{const o=get('SELECT * FROM orders WHERE id=?',id);if(!o)throw new Bad('Order not found.',404);if(o.billed||o.status!=='checking')throw new Bad('This order has already been handled.');
    const items=all('SELECT * FROM items WHERE order_id=?',id);
    for(const i of items){if(!run('UPDATE medicines SET stock=stock-? WHERE id=? AND stock>=?',i.qty,i.med_id,i.qty).changes)throw new Bad(`Not enough stock of ${i.name}.`)}
    const at=stamp(),t=today();run('UPDATE orders SET billed=?,status=? WHERE id=?',at,status,id);
    for(const i of items){const m=get('SELECT refill FROM medicines WHERE id=?',i.med_id);if(!i.days||!m.refill)continue;
      run("UPDATE refills SET status='refilled' WHERE phone=? AND med_id=? AND status='active'",o.phone,i.med_id);
      run("INSERT INTO refills(order_id,med_id,name,phone,patient,days,starts,ends,status,last_sent) VALUES(?,?,?,?,?,?,?,?,?,?)",id,i.med_id,i.name,o.phone,o.name,i.days,t,addDays(t,i.days),o.wa?'active':'off',i.days<=cfg.reminderDays?t:null)}
    return{...o,billed:at,status,items}});
  const remindDays=get("SELECT MIN(days) d FROM refills WHERE order_id=? AND status='active'",id).d;
  draw.save(o.token+'.jpg',draw.bill({...o,remindDays},o.items));
  if(o.wa)wa.send('bill',o,[o.name,o.no,cfg.name,rs(o.total),`${base()}/order/${o.token}`],o.token+'.jpg');
  return o}
function rejectOrder(id,why){const o=get('SELECT * FROM orders WHERE id=?',id);if(!o||o.status!=='checking')throw new Bad('This order has already been handled.');
  why=txt(why,160,'a reason',3);run("UPDATE orders SET status='declined',note=? WHERE id=?",why,id);
  if(o.wa)wa.send('order',o,[o.name,o.no,cfg.name,'not accepted. '+why,`${base()}/order/${o.token}`])}
const NEXT={packing:['ready','cancelled'],ready:['completed','cancelled']};
function moveOrder(id,to){const o=get('SELECT * FROM orders WHERE id=?',id);if(!o||!NEXT[o.status]?.includes(to))throw new Bad('That change is not possible.');
  tx(()=>{run('UPDATE orders SET status=? WHERE id=?',to,id);if(to==='cancelled'){all('SELECT * FROM items WHERE order_id=?',id).forEach(i=>run('UPDATE medicines SET stock=stock+? WHERE id=?',i.qty,i.med_id));run("UPDATE refills SET status='stopped' WHERE order_id=? AND status='active'",id)}});
  if(o.wa&&to!=='completed')wa.send('order',o,[o.name,o.no,cfg.name,to==='ready'?(o.delivery==='Home delivery'?'out for delivery':'ready to collect'):'cancelled',`${base()}/order/${o.token}`])}

// Bookings
const FEE={clinic:['At the hospital','fee_clinic'],video:['Video call','fee_video'],home:['Home visit','fee_home']};
function slots(doc,date){
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||isNaN(Date.parse(date)))return[];const ahead=diff(date,today());if(ahead<0||ahead>30)return[];
  if(!JSON.parse(doc.days).includes(new Date(date+'T00:00:00Z').getUTCDay()))return[];
  const mins=t=>{const[a,b]=t.split(':');return a*60+ +b},taken=new Set(all("SELECT slot FROM visits WHERE kind='doctor' AND doctor_id=? AND date=? AND status<>'cancelled'",doc.id,date).map(r=>r.slot)),out=[];
  for(let m=mins(doc.start);m<mins(doc.end);m+=20){const s=String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0');out.push({t:s,label:slotNice(s),free:!taken.has(s)&&(ahead>0||m>mins(hhmm())+30)})}return out}
function book(b){
  const name=txt(b.name,60,'the patient’s name',2),phone=mobile(b.phone),age=int(b.age,0,120,'Age'),reason=String(b.reason||'').trim().slice(0,400);
  if(!['yes','no'].includes(b.whatsapp))throw new Bad('Please choose how you want your slip.');
  let r;const T=token();
  if(b.kind==='test'){const s=get("SELECT * FROM services WHERE id=? AND grp IN ('Blood tests','Scans and heart tests','Health packages')",Number(b.service)||0);if(!s)throw new Bad('Please choose a test.');
    const home=b.mode==='home'&&s.grp==='Blood tests',ahead=diff(b.date,today());if(!(ahead>=1&&ahead<=30))throw new Bad('Please choose a date from tomorrow.');
    if(!['07:00','09:00','11:00','14:00','16:00'].includes(b.slot))throw new Bad('Please choose a time.');
    r=run('INSERT INTO visits(no,token,kind,service_id,title,name,phone,age,reason,mode,address,date,slot,fee,status,wa,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',nextNo('visits','AP'),T,'test',s.id,s.name,name,phone,age,reason,home?'Home collection':'At the hospital',home?txt(b.address,240,'your address',8):'',b.date,b.slot,s.price+(home?10000:0),'booked',b.whatsapp==='yes'?1:0,stamp());
  }else{const d=get('SELECT * FROM doctors WHERE id=? AND active=1',Number(b.doctor)||0);if(!d)throw new Bad('Please choose a doctor.');const f=Object.hasOwn(FEE,b.mode)&&FEE[b.mode];if(!f||!d[f[1]])throw new Bad('This doctor does not offer that type of visit.');
    if(!slots(d,String(b.date)).find(s=>s.t===b.slot&&s.free))throw new Bad('That time has just been taken. Please choose another.',409);
    try{r=run('INSERT INTO visits(no,token,kind,doctor_id,title,name,phone,age,reason,mode,address,date,slot,fee,status,wa,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',nextNo('visits','AP'),T,'doctor',d.id,d.name,name,phone,age,reason,f[0],b.mode==='home'?txt(b.address,240,'your address',8):'',b.date,b.slot,d[f[1]]*100,'booked',b.whatsapp==='yes'?1:0,stamp())}
    catch(e){if(/UNIQUE/.test(e.message))throw new Bad('That time has just been taken. Please choose another.',409);throw e}}
  const v=get('SELECT * FROM visits WHERE id=?',r.lastInsertRowid),doc=v.doctor_id&&get('SELECT * FROM doctors WHERE id=?',v.doctor_id);
  draw.save(v.token+'.jpg',draw.slip({...v,sub:doc?doc.dept+', '+doc.qual:''}));
  if(v.wa)wa.send('visit',v,[v.name,v.no,`${nice(v.date)}, ${slotNice(v.slot)}`,cfg.name,`${base()}/visit/${v.token}`],v.token+'.jpg');
  return v}
function setVisit(id,to){const v=get('SELECT * FROM visits WHERE id=?',id);if(!v||v.status!=='booked'||!['done','cancelled'].includes(to))throw new Bad('This booking cannot be changed.');run('UPDATE visits SET status=? WHERE id=?',to,id)}

// Daily job: from 3 days before medicines run out, one message a day until refilled, stopped or finished.
function runReminders(){
  const t=today();let n=0;const due=all("SELECT * FROM refills WHERE status='active' AND ends<=? AND (last_sent IS NULL OR last_sent<?) ORDER BY ends",addDays(t,cfg.reminderDays),t),groups={};
  for(const r of due){if(diff(r.ends,t)<1){run("UPDATE refills SET status='finished' WHERE id=?",r.id);continue}(groups[r.phone+'|'+r.order_id+'|'+r.ends]??=[]).push(r)}
  for(const g of Object.values(groups)){const o=get('SELECT * FROM orders WHERE id=?',g[0].order_id),left=diff(g[0].ends,t),names=g.map(r=>r.name),list=names.length>1?names.slice(0,-1).join(', ')+' and '+names.at(-1):names[0];
    g.forEach(r=>run('UPDATE refills SET last_sent=?,sent=sent+1 WHERE id=?',t,r.id));
    wa.send('refill',o,[o.name,list,left===1?'1 day':left+' days',cfg.name,`${base()}/refill/${o.token}`]);n++}
  for(const v of all("SELECT * FROM visits WHERE status='booked' AND wa=1 AND reminded=0 AND date=?",addDays(t,1))){run('UPDATE visits SET reminded=1 WHERE id=?',v.id);
    if(v.created.slice(0,10)===t)continue;wa.send('visit_soon',v,[v.name,`${nice(v.date)}, ${slotNice(v.slot)}`,v.title,cfg.name,`${base()}/visit/${v.token}`]);n++}
  D.meta('reminded_on',t);return n}
function tick(){if(+hhmm().slice(0,2)>=cfg.reminderHour&&D.meta('reminded_on')!==today())runReminders()}
const stopReminders=phone=>run("UPDATE refills SET status='stopped' WHERE phone=? AND status='active'",phone).changes;
module.exports={createOrder,billOrder,rejectOrder,moveOrder,slots,book,setVisit,runReminders,tick,stopReminders,mobile,base,txt,int};

},
"/app/lib/wa.js":function(module,exports,require,__dirname,process,Buffer,setInterval){// WhatsApp Business Cloud API. Until the keys are in .env, messages are kept in the outbox and marked "not connected".
const fs=require('fs'),path=require('path');const {run,get,stamp,dataDir,cfg,DEMO}=require('./db');
const E=process.env,VER=E.WHATSAPP_API_VERSION||'v26.0';
const connected=()=>!!(E.WHATSAPP_TOKEN&&E.WHATSAPP_PHONE_ID);
// Approved template name and the text it must be registered with in WhatsApp Manager.
const TPL={
 bill:{name:'medicine_bill',image:1,text:'Hello {{1}}, here is your medicine bill {{2}} from {{3}} for {{4}}. See your order here: {{5}} . Thank you.'},
 refill:{name:'refill_reminder',image:0,text:'Hello {{1}}, your {{2}} will finish in {{3}}. Order the next refill from {{4}} here: {{5}} Reply STOP to end these reminders.'},
 visit:{name:'appointment_slip',image:1,text:'Hello {{1}}, your booking {{2}} is confirmed for {{3}} at {{4}}. See or cancel it here: {{5}} . Thank you.'},
 visit_soon:{name:'appointment_reminder',image:0,text:'Hello {{1}}, a reminder of your visit tomorrow, {{2}}, with {{3}} at {{4}}. See or cancel it here: {{5}} . Thank you.'},
 order:{name:'order_update',image:0,text:'Hello {{1}}, your medicine order {{2}} at {{3}}: {{4}}. See your order here: {{5}} . Thank you.'}
};
const fill=(k,v)=>TPL[k].text.replace(/\{\{(\d)\}\}/g,(_,n)=>v[n-1]);
async function call(url,opt){const r=await fetch(`${E.WHATSAPP_API_BASE||"https://graph.facebook.com"}/${VER}/${E.WHATSAPP_PHONE_ID}/${url}`,{...opt,headers:{Authorization:'Bearer '+E.WHATSAPP_TOKEN,...opt.headers},signal:AbortSignal.timeout(20000)});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error?.message||'WhatsApp returned '+r.status);return j}
async function deliver(m){
  if(!connected())return run("UPDATE messages SET status='not connected' WHERE id=?",m.id);
  if(!/^[6-9]\d{9}$/.test(m.phone))return run("UPDATE messages SET status='failed',error='Not a valid mobile number' WHERE id=?",m.id);
  try{const t=TPL[m.kind],components=[];
    if(t.image&&m.image){const f=new FormData();f.append('messaging_product','whatsapp');f.append('type','image/jpeg');f.append('file',new Blob([fs.readFileSync(path.join(dataDir,'bills',m.image))],{type:'image/jpeg'}),m.image);
      const{id}=await call('media',{method:'POST',body:f});components.push({type:'header',parameters:[{type:'image',image:{id}}]})}
    components.push({type:'body',parameters:JSON.parse(m.vars).map(text=>({type:'text',text:String(text)}))});
    const r=await call('messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:'91'+m.phone,type:'template',template:{name:t.name,language:{code:E.WHATSAPP_TEMPLATE_LANG||'en'},components}})});
    run("UPDATE messages SET status='sent',wamid=?,error=NULL WHERE id=?",r.messages[0].id,m.id);
  }catch(e){run("UPDATE messages SET status='failed',error=? WHERE id=?",e.message,m.id)}}
function send(kind,{phone,name},vars,image=null){
  const r=run("INSERT INTO messages(phone,patient,kind,vars,body,image,status,created) VALUES(?,?,?,?,?,?,'sending',?)",phone,name,kind,JSON.stringify(vars),fill(kind,vars),image,stamp());
  const m=get('SELECT * FROM messages WHERE id=?',r.lastInsertRowid);return connected()?(deliver(m),m):(deliver(m),m)}
const retry=id=>{const m=get('SELECT * FROM messages WHERE id=?',id);return m&&deliver(m)};
module.exports={send,retry,connected,TPL};

},
"/app/lib/draw.js":function(module,exports,require,__dirname,process,Buffer,setInterval){// Draws bills and appointment slips as JPG files, on the server.
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas'),path=require('path'),fs=require('fs');
const {cfg,nice,rs,rs2,slotNice,addDays,dataDir}=require('./db');
for(const w of ['400Regular','600SemiBold','700Bold'])GlobalFonts.registerFromPath(path.join(__dirname,`PublicSans_${w}.ttf`),'Bill'+w.slice(0,3));
const W=1080,M=64,INK='#18231e',MUTE='#56635c',GREEN='#14553f',LINE='#cfd8d2',TINT='#eef4f0';
const font=(s,w=400)=>`${s}px Bill${w}`;
function wrap(c,t,max){const out=[];let l='';for(const w of String(t).split(' ')){if(l&&c.measureText(l+' '+w).width>max){out.push(l);l=w}else l=l?l+' '+w:w}out.push(l);return out}
function sheet(paint){ // first pass measures the height, second pass draws
  let h=paint(createCanvas(W,10).getContext('2d'));const cv=createCanvas(W,Math.ceil(h)),c=cv.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,W,h);paint(c);return cv.toBuffer('image/jpeg',90)}
const T=(c,t,x,y,s,w=400,col=INK,al='left')=>{c.font=font(s,w);c.fillStyle=col;c.textAlign=al;c.fillText(String(t),x,y);c.textAlign='left'};
const rule=(c,y,col=LINE,h=2)=>{c.fillStyle=col;c.fillRect(M,y,W-2*M,h)};
function head(c,title){
  c.fillStyle=GREEN;c.fillRect(0,0,W,14);
  T(c,cfg.name,M,88,42,700,GREEN);T(c,cfg.address,M,124,23,400,MUTE);T(c,'Phone '+cfg.phone,M,154,23,400,MUTE);
  T(c,title,W-M,88,32,600,INK,'right');
  let y=124;for(const[k,v]of[['Drug licence',cfg.drugLicence],['GSTIN',cfg.gstin]])if(v){T(c,`${k} ${v}`,W-M,y,21,400,MUTE,'right');y+=30}
  rule(c,184,GREEN,3);return 184}
const pair=(c,k,v,x,y)=>{T(c,k,x,y,21,400,MUTE);T(c,v,x,y+34,27,600)};
function bill(o,items){
  return sheet(c=>{let y=head(c,'Medicine bill')+48;
    pair(c,'Bill number',o.no,M,y);pair(c,'Date',nice(o.billed.slice(0,10)),420,y);pair(c,'Payment',o.pay,740,y);y+=86;
    pair(c,'Patient',o.name,M,y);pair(c,'Mobile',o.phone,420,y);pair(c,'Received by',o.delivery==='Home delivery'?'Home delivery':'Pharmacy counter',740,y);y+=72;
    c.fillStyle=TINT;c.fillRect(M,y,W-2*M,52);const by=y+35;
    T(c,'Medicine',M+16,by,22,600);T(c,'Quantity',690,by,22,600,INK,'right');T(c,'Rate',830,by,22,600,INK,'right');T(c,'Amount',W-M-16,by,22,600,INK,'right');y+=52;
    for(const i of items){c.font=font(26,600);const ls=wrap(c,i.name,470);let ty=y+42;ls.forEach((l,n)=>T(c,l,M+16,ty+n*32,26,600));
      T(c,i.qty,690,ty,26,400,INK,'right');T(c,rs2(i.price),830,ty,26,400,INK,'right');T(c,rs2(i.line),W-M-16,ty,26,600,INK,'right');
      y=ty+(ls.length-1)*32;
      if(i.days){y+=32;T(c,i.kind==='u'?`${i.dose} a day for ${i.days} days`:`For ${i.days} days`,M+16,y,22,400,MUTE)}
      y+=24;rule(c,y,LINE,1)}
    y+=46;const row=(k,v,b)=>{T(c,k,620,y,b?32:24,b?700:400,b?GREEN:MUTE);T(c,v,W-M-16,y,b?36:24,b?700:400,b?GREEN:INK,'right');y+=b?30:38};
    row('Medicines',rs2(o.subtotal));if(o.fee)row('Delivery',rs2(o.fee));if(o.round)row('Round off',(o.round>0?'+':'−')+rs2(Math.abs(o.round)));y+=12;row('Total',rs(o.total),1);
    const c2=items.filter(i=>i.days);
    if(c2.length){const last=o.remindDays||Math.min(...c2.map(i=>i.days)),end=addDays(o.billed.slice(0,10),last);
      y+=20;c.fillStyle=TINT;c.fillRect(M,y,W-2*M,116);c.fillStyle=GREEN;c.fillRect(M,y,6,116);
      T(c,`${last} days of medicine, until ${nice(addDays(end,-1))}`,M+28,y+48,28,600);
      T(c,o.remindDays>cfg.reminderDays?`We will remind you on WhatsApp from ${nice(addDays(end,-cfg.reminderDays))}.`:'Take medicines only as your doctor has advised.',M+28,y+86,24,400,MUTE);y+=116}
    y+=52;T(c,'Prices include GST. Please check medicine name, strength and expiry before use.',M,y,21,400,MUTE);
    if(cfg.demoNotice){y+=32;T(c,'Sample bill from a demonstration website.',M,y,21,400,MUTE)}
    return y+44})}
function slip(v){
  return sheet(c=>{let y=head(c,v.kind==='doctor'?'Appointment slip':'Test booking')+48;
    pair(c,'Booking number',v.no,M,y);pair(c,'Patient',v.name+(v.age?`, ${v.age} years`:''),420,y);y+=92;
    c.fillStyle=TINT;c.fillRect(M,y,W-2*M,150);c.fillStyle=GREEN;c.fillRect(M,y,6,150);
    T(c,`${nice(v.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}`,M+30,y+62,38,700);T(c,(v.slot?slotNice(v.slot):'')+'  ·  '+v.mode,M+30,y+114,30,400,INK);y+=204;
    T(c,v.title,M,y,30,600);y+=36;if(v.sub){T(c,v.sub,M,y,24,400,MUTE);y+=36}
    y+=14;rule(c,y,LINE,1);y+=48;T(c,'Fee, payable at the hospital or on UPI',M,y,24,400,MUTE);T(c,rs(v.fee),W-M,y+4,34,700,GREEN,'right');y+=34;rule(c,y,LINE,1);y+=46;
    const tip=v.mode==='Video call'?'The doctor will call you on WhatsApp video. Keep your reports and medicines nearby.':v.mode==='Home visit'||v.mode==='Home collection'?'Our team will call before arriving at your address.':'Please arrive 10 minutes early and bring old prescriptions and reports.';
    T(c,tip,M,y,23,400,MUTE);if(cfg.demoNotice){y+=32;T(c,'Sample slip from a demonstration website.',M,y,21,400,MUTE)}
    return y+44})}
const save=(name,buf)=>{fs.writeFileSync(path.join(dataDir,'bills',name),buf);return name};
module.exports={bill,slip,save};

},
"/app/lib/views.js":function(module,exports,require,__dirname,process,Buffer,setInterval){const {all,get,cfg,today,nice,rs,slotNice,diff,addDays}=require('./db');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const V=Date.now().toString(36);const tel=p=>'tel:'+p.replace(/[^+\d]/g,'');
const NAV=[['/doctors','Doctors'],['/consultation','Consultation'],['/pharmacy','Pharmacy'],['/tests','Tests and prices'],['/departments','Departments'],['/contact','Contact']];
const site=()=>(process.env.PUBLIC_URL||'http://localhost:'+(process.env.PORT||4300)).replace(/\/$/,'');
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function dayText(j){const d=JSON.parse(j);let runs=[],s=d[0],p=d[0];for(const x of [...d.slice(1),null]){if(x===p+1){p=x;continue}runs.push(s===p?DAYS[s]:p===s+1?DAYS[s]+', '+DAYS[p]:DAYS[s]+' to '+DAYS[p]);s=p=x}return runs.join(', ')}
const hours=d=>`${slotNice(d.start)} to ${slotNice(d.end)}`;
const inr=n=>'₹'+n.toLocaleString('en-IN');
// What the patient is told matches what really happened to the WhatsApp message.
const waNote=(image,phone,what)=>{const m=get('SELECT status FROM messages WHERE image=? ORDER BY id DESC',image);return m&&['sent','delivered','read','sending'].includes(m.status)?`Your ${what} is on its way to WhatsApp on ${esc(phone)}. You can also save it here.`:m?.status==='not connected'?`Your ${what} is ready for WhatsApp on ${esc(phone)}. WhatsApp sending is not switched on yet, so please save it here.`:`We could not reach ${esc(phone)} on WhatsApp. Please save your ${what} here.`};
function layout({title,desc='',path='',body,js='',cls=''}){return `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | ${esc(cfg.name)}</title><meta name="description" content="${esc(desc||cfg.tagline)}"><link rel="preload" href="/fonts/public-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/site.css?${V}">${path?`<link rel="canonical" href="${esc(site()+path)}"><meta property="og:title" content="${esc(title)} | ${esc(cfg.name)}"><meta property="og:description" content="${esc(desc||cfg.tagline)}"><meta property="og:image" content="${esc(site())}/img/corridor-team.jpg">`:'<meta name="robots" content="noindex">'}${path==='/'?`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Hospital',name:cfg.name,description:cfg.tagline,url:site(),telephone:cfg.phone,address:cfg.address,medicalSpecialty:[...new Set(docs().map(d=>d.dept))]}).replace(/</g,'\\u003c')}</script>`:''}</head><body class="${cls}">
<a class="skip" href="#main">Skip to content</a>
<div class="strip"><div class="wrap"><span><b>Emergency, open 24 hours</b> <a href="${tel(cfg.emergency)}">${esc(cfg.emergency)}</a></span><span class="hide-s">Ambulance <a href="tel:108">108</a></span><span class="hide-s end">OPD: ${esc(cfg.opd)}</span></div></div>
<header class="top"><div class="wrap"><a class="brand" href="/"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3C9 9 5 18 8 28c2 5 6 8 12 9 6-1 10-4 12-9 3-10-1-19-12-25Z" fill="#14553f"/><path d="M20 12v19M20 20l-6-4M20 20l6-4M20 26l-7-4M20 26l7-4" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/></svg><span>${esc(cfg.name)}</span></a>
<button class="menu" aria-expanded="false" aria-controls="nav">Menu</button>
<nav id="nav" aria-label="Main">${NAV.map(([h,t])=>`<a href="${h}"${path===h?' aria-current="page"':''}>${t}</a>`).join('')}</nav>
<a class="basket" href="/checkout">Basket <b data-count>0</b></a><a class="btn small" href="/doctors">Book appointment</a></div></header>
<main id="main">${body}</main>
<footer><div class="wrap cols"><div><b>${esc(cfg.name)}</b><p>${esc(cfg.tagline)}<br>${esc(cfg.address)}</p></div><div><b>Hours</b><p>OPD: ${esc(cfg.opd)}<br>Pharmacy: ${esc(cfg.pharmacyHours)}<br>Emergency: 24 hours</p></div><div><b>Contact</b><p><a href="${tel(cfg.phone)}">${esc(cfg.phone)}</a><br><a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a></p></div><div><b>More</b><p><a href="/tests">Price list</a><br><a href="/privacy">Privacy</a><br><a href="/staff">Staff login</a></p></div></div>
<div class="wrap fine">${cfg.demoNotice?esc(cfg.demoNotice)+' ':''}In an emergency, call 108 or come straight to the hospital.</div></footer>
<div id="toast" role="status" aria-live="polite"></div><script src="/site.js?${V}" defer></script>${js?`<script src="/${js}?${V}" defer></script>`:''}</body></html>`}
const docs=()=>all('SELECT * FROM doctors WHERE active=1');
const img=(n,alt,w=1600,h=1067,x='')=>`<img src="/img/${n}.jpg" alt="${esc(alt)}" width="${w}" height="${h}" ${x||'loading="lazy"'}>`;

function home(){const dow=new Date(today()+'T00:00:00Z').getUTCDay(),D=docs(),on=D.filter(d=>JSON.parse(d.days).includes(dow)),depts=[...new Set(D.map(d=>d.dept))].sort();
  const f=k=>Math.min(...D.map(d=>d[k]).filter(Boolean));const n=get('SELECT COUNT(*) n FROM medicines WHERE active=1').n;
  const t=all("SELECT * FROM services WHERE name IN ('Complete blood count (CBC)','HbA1c (3-month sugar average)','Thyroid profile (T3, T4, TSH)','ECG','Ultrasound, whole abdomen','Basic check-up: 32 tests and doctor review')");
  return layout({title:'Doctors, consultation and pharmacy',path:'/',desc:'Book a doctor, order medicines and see every price before you come.',body:`
<section class="hero"><div class="hero-pic">${img('corridor-team','A doctor and a nurse talking in a hospital corridor',1600,1067,'fetchpriority="high"')}</div><div class="wrap"><div class="hero-box"><h1>See the right doctor today. Know the fee before you come.</h1>
<form action="/doctors" class="find"><label>Department<select name="dept"><option value="">All departments</option>${depts.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label><label>Type of visit<select name="mode"><option value="">Any</option><option value="clinic">At the hospital</option><option value="video">Video call</option><option value="home">Home visit</option></select></label><button class="btn">Find a doctor</button></form>
<form action="/pharmacy" class="find two"><label>Medicine name<input name="q" placeholder="For example, Telmisartan" autocomplete="off"></label><button class="btn line">Search pharmacy</button></form></div></div></section>
<section class="wrap block"><div class="head"><h2>Doctors in OPD today, ${nice(today(),{weekday:'long',day:'numeric',month:'long'})}</h2><a href="/doctors">All ${D.length} doctors</a></div>
${on.length?`<div class="today">${on.map(d=>`<a href="/book?doctor=${d.id}"><img src="/img/${d.photo}.jpg" alt="" width="64" height="80" loading="lazy"><span><b>${esc(d.name)}</b><i>${esc(d.dept)}</i></span><span class="t">${hours(d)}</span><span class="fee">${inr(d.fee_clinic)}</span></a>`).join('')}</div>`:'<p>There is no OPD today. Emergency is open 24 hours, and you can book any doctor for another day.</p>'}</section>
<section class="tint"><div class="wrap block"><h2>Three ways to consult</h2><div class="ways">
<article>${img('consult','A doctor explaining a report to a patient')}<h3>At the hospital</h3><p>Pick a 20-minute slot and walk in at that time. Fees start at ₹${f('fee_clinic')}.</p><a href="/doctors?mode=clinic">Book a hospital visit</a></article>
<article>${img('video-consult','A doctor on a video consultation')}<h3>On a video call</h3><p>The doctor calls you on WhatsApp video at your booked time. Fees start at ₹${f('fee_video')}.</p><a href="/doctors?mode=video">Book a video call</a></article>
<article>${img('bp-check','A doctor checking blood pressure')}<h3>At your home</h3><p>For older patients, newborns and recovery after surgery. Fees start at ₹${f('fee_home')}.</p><a href="/doctors?mode=home">Book a home visit</a></article></div></div></section>
<section class="wrap block split"><div><h2>Medicines for the exact number of days you need</h2><p>Tell us how many tablets you take a day and for how many days. We count the tablets, show the price and send the bill to your WhatsApp as a picture.</p>
<ol class="line15" aria-label="What happens with a 15-day order"><li><b>Day 1</b><span>You order 15 days of medicine. The bill reaches your WhatsApp.</span></li><li><b>Day 13</b><span>3 days of medicine are left. The first refill reminder is sent.</span></li><li><b>Day 14 and 15</b><span>One reminder a day, until you reorder or reply STOP.</span></li></ol>
<a class="btn" href="/pharmacy">See ${n} medicines and prices</a></div><div class="pic">${img('tablets','Strips of tablets and capsules')}</div></section>
<section class="wrap block split rev"><div class="pic">${img('lab','Blood samples in a laboratory')}</div><div><h2>Test prices, before you book</h2><table class="price"><tbody>${t.map(x=>`<tr><td>${esc(x.name)}</td><td>${rs(x.price)}</td></tr>`).join('')}</tbody></table><a href="/tests">See the full price list</a></div></section>
<section class="wrap block"><h2>Inside the hospital</h2><div class="gal"><figure>${img('ward','A hospital bed in a ward',1200,1600)}<figcaption>General ward</figcaption></figure><figure>${img('theatre','Surgeons at work in an operating theatre')}<figcaption>Operating theatre</figcaption></figure><figure>${img('corridor','A bright hospital corridor')}<figcaption>OPD corridor</figcaption></figure></div>
<p class="visit"><b>Visiting hours:</b> ${esc(cfg.visiting)}. Two visitors per patient. <a href="/contact">How to reach us</a></p></section>`})}

const card=(d,mode)=>`<article class="doc" data-dept="${esc(d.dept)}" data-modes="${[d.fee_clinic&&'clinic',d.fee_video&&'video',d.fee_home&&'home'].filter(Boolean).join(' ')}" data-days="${JSON.parse(d.days).join(' ')}" data-text="${esc((d.name+' '+d.dept+' '+d.focus+' '+d.langs).toLowerCase())}">
<img src="/img/${d.photo}.jpg" alt="${esc(d.name)}" width="640" height="800" loading="lazy"><div class="doc-b"><h2>${esc(d.name)}</h2><p class="dept">${esc(d.dept)}</p><p class="q">${esc(d.qual)}. ${d.years} years of practice.</p><p>${esc(d.focus)}</p><p class="q">${dayText(d.days)}, ${hours(d)}<br>Speaks ${esc(d.langs)}</p>
<dl class="fees">${[['Hospital',d.fee_clinic],['Video',d.fee_video],['Home',d.fee_home]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v?inr(v):'Not offered'}</dd></div>`).join('')}</dl><a class="btn" data-book href="/book?doctor=${d.id}">Book ${esc(d.name)}</a></div></article>`;
function doctors(){const D=docs(),depts=[...new Set(D.map(d=>d.dept))].sort();return layout({title:'Doctors, specialities and fees',desc:'Every doctor with speciality, experience, OPD timings and fees for hospital, video and home visits.',path:'/doctors',js:'doctors.js',body:`<div class="wrap page"><h1>Doctors and fees</h1>
<form class="filters" id="f"><label>Name or problem<input name="q" type="search" placeholder="For example, back pain"></label><label>Department<select name="dept"><option value="">All departments</option>${depts.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label><label>Type of visit<select name="mode"><option value="">Any</option><option value="clinic">At the hospital</option><option value="video">Video call</option><option value="home">Home visit</option></select></label><label>Day<select name="day"><option value="">Any day</option>${[1,2,3,4,5,6].map(i=>`<option value="${i}">${['','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][i]}</option>`).join('')}</select></label><button type="reset" class="btn line">Clear</button></form>
<p id="n" class="q" role="status"></p><div class="docs">${D.map(d=>card(d)).join('')}</div><p id="none" hidden>No doctor matches those choices. Clear a filter, or call ${esc(cfg.phone)} and we will help you choose.</p></div>`})}

function bookPage(url){const id=+url.searchParams.get('doctor'),sid=+url.searchParams.get('test');const d=id&&get('SELECT * FROM doctors WHERE id=? AND active=1',id),s=sid&&get("SELECT * FROM services WHERE id=? AND grp IN ('Blood tests','Scans and heart tests','Health packages')",sid);
  if(!d&&!s)return null;
  const modes=d?[['clinic','At the hospital',d.fee_clinic],['video','Video call',d.fee_video],['home','Home visit',d.fee_home]].filter(m=>m[2]):[['clinic','At the hospital',s.price/100],...(s.grp==='Blood tests'?[['home','Home collection',s.price/100+100]]:[])];
  const want=url.searchParams.get('mode'),sel=modes.some(m=>m[0]===want)?want:modes[0][0];
  const dates=[];for(let i=d?0:1;dates.length<10&&i<=30;i++){const x=addDays(today(),i);if(!d||JSON.parse(d.days).includes(new Date(x+'T00:00:00Z').getUTCDay()))dates.push(x)}
  return layout({title:d?'Book '+d.name:'Book '+s.name,js:'book.js',path:d?'/doctors':'/tests',body:`<div class="wrap page two-col"><form id="book" novalidate data-kind="${d?'doctor':'test'}" data-id="${d?d.id:s.id}"><h1>${d?'Book '+esc(d.name):'Book a test'}</h1>
<fieldset><legend>Type of visit</legend><div class="opts">${modes.map(m=>`<label><input type="radio" name="mode" value="${m[0]}" data-fee="${m[2]}"${m[0]===sel?' checked':''}><span><b>${m[1]}</b>₹${m[2].toLocaleString('en-IN')}</span></label>`).join('')}</div></fieldset>
<fieldset><legend>Date</legend><div class="opts dates">${dates.map((x,i)=>`<label><input type="radio" name="date" value="${x}"${i?'':' checked'}><span><b>${x===today()?'Today':nice(x,{weekday:'short'})}</b>${nice(x,{day:'numeric',month:'short'})}</span></label>`).join('')}</div></fieldset>
<fieldset><legend>Time</legend><div class="opts times" id="times">${d?'':[['07:00','7 to 9 am'],['09:00','9 to 11 am'],['11:00','11 am to 1 pm'],['14:00','2 to 4 pm'],['16:00','4 to 6 pm']].map(([v,l])=>`<label><input type="radio" name="slot" value="${v}"><span>${l}</span></label>`).join('')}</div></fieldset>
<fieldset><legend>Patient</legend><div class="grid"><label>Full name<input name="name" autocomplete="name" maxlength="60"></label><label>Age<input name="age" inputmode="numeric" maxlength="3"></label><label>WhatsApp or mobile number<input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14"></label><label class="full" id="addr" hidden>Home address<textarea name="address" rows="2" maxlength="240" autocomplete="street-address"></textarea></label><label class="full">${d?'What is the problem?':'Note for the lab'} <span class="q">Optional</span><textarea name="reason" rows="3" maxlength="400"></textarea></label></div></fieldset>
<fieldset><legend>Your booking slip</legend><div class="opts wide"><label><input type="radio" name="whatsapp" value="yes"><span><b>Send it on WhatsApp</b>Slip as a picture, and a reminder the day before</span></label><label><input type="radio" name="whatsapp" value="no"><span><b>I will download it</b>No WhatsApp messages</span></label></div></fieldset>
<p class="err" role="alert" hidden></p><button class="btn big">Confirm booking</button></form>
<aside class="side">${d?`<img src="/img/${d.photo}.jpg" alt="${esc(d.name)}" width="640" height="800"><h2>${esc(d.name)}</h2><p class="dept">${esc(d.dept)}</p><p class="q">${esc(d.qual)}<br>${d.years} years of practice<br>${dayText(d.days)}, ${hours(d)}</p>`:`<h2>${esc(s.name)}</h2><p class="q">${esc(s.grp)}. ${esc(s.note)}.</p>`}<p class="sum">Fee <b id="fee"></b></p><p class="q">Pay at the hospital or on UPI. Nothing is charged online.</p></aside></div>`})}

function consultation(){const D=docs();const guide=[['Fever, infection, weakness','General medicine'],['Chest pain on walking, high blood pressure','Cardiology'],['High sugar, thyroid','Diabetes and endocrinology'],['Knee, back or shoulder pain, fracture','Orthopaedics'],['Headache, fits, numbness','Neurology'],['Pregnancy, periods, PCOS','Obstetrics and gynaecology'],['Child fever, vaccination','Paediatrics'],['Skin rash, acne, hair fall','Dermatology'],['Ear pain, sinus, sore throat','Ear, nose and throat'],['Blurred vision, red eye','Eye care'],['Hernia, gallstones, piles','General surgery'],['Stiffness after injury or surgery','Physiotherapy and rehabilitation']];
  return layout({title:'How consultation works',desc:'How to choose a doctor and book a hospital visit, video call or home visit.',path:'/consultation',body:`<div class="wrap page"><h1>How consultation works</h1><p class="lead">From choosing a doctor to your next refill, this is each step and what it costs.</p>
<div class="alert"><b>Do not book online for</b> severe chest pain, trouble breathing, heavy bleeding, sudden weakness on one side, or loss of consciousness. Call <a href="tel:108">108</a> or come straight to emergency.</div>
<div class="split top"><ol class="steps"><li><h3>Choose the doctor</h3><p>Use the guide on this page if you are not sure which department you need, or call us and the front desk will help.</p></li><li><h3>Choose hospital, video or home</h3><p>Each doctor’s page shows which visits they offer and the fee for each.</p></li><li><h3>Pick a date and a time</h3><p>Slots are 20 minutes. A time disappears as soon as someone books it, so two patients never get the same slot.</p></li><li><h3>Get your slip on WhatsApp</h3><p>It arrives as a picture with your booking number, time and fee. We remind you the day before.</p></li><li><h3>Meet the doctor</h3><p>Bring or send old reports. The doctor examines you, explains the problem and writes a prescription.</p></li><li><h3>Collect medicines or get them delivered</h3><p>Upload the prescription in the pharmacy. A pharmacist checks it before the medicines are billed.</p></li><li><h3>Refill on time</h3><p>When 3 days of a regular medicine are left, we remind you on WhatsApp with a link to reorder.</p></li></ol>
<div class="pic">${img('consult','A doctor explaining a report to a patient')}</div></div>
<h2>Which doctor do I need?</h2><table class="price guide"><thead><tr><th>Problem</th><th>Department</th><th>Doctor</th><th>Hospital fee</th><th></th></tr></thead><tbody>${guide.map(([p,d])=>{const x=D.find(z=>z.dept===d);return x?`<tr><td>${esc(p)}</td><td>${esc(d)}</td><td>${esc(x.name)}</td><td>${inr(x.fee_clinic)}</td><td><a href="/book?doctor=${x.id}">Book</a></td></tr>`:''}).join('')}</tbody></table>
<h2>Common questions</h2><div class="faq"><details><summary>How do I pay the fee?</summary><p>Pay by cash, card or UPI at the hospital. For a video call, the front desk sends you the UPI details before the call.</p></details><details><summary>Can I cancel?</summary><p>Yes. Open the link on your slip and choose Cancel booking. The time is released for another patient.</p></details><details><summary>What do I need for a video call?</summary><p>A phone with WhatsApp and a quiet, well-lit place. Keep your reports and current medicines next to you.</p></details><details><summary>Can the doctor see everything on video?</summary><p>No. If the doctor needs to examine you or run a test, they will ask you to come to the hospital.</p></details></div></div>`})}

function pharmacy(){const M=all('SELECT * FROM medicines WHERE active=1 ORDER BY grp,name'),g=[...new Set(M.map(m=>m.grp))];const pics=[['tablets','Tablets and capsules'],['syrup','Syrups'],['eyedrops','Eye drops'],['strips','Strips of tablets']];
  return layout({title:'Pharmacy and medicine prices',desc:'Medicine prices per tablet, home delivery and refill reminders on WhatsApp.',path:'/pharmacy',js:'pharmacy.js',body:`<div class="wrap page"><h1>Pharmacy</h1><p class="lead">Choose how many a day and for how many days. We count the tablets for you.</p>
<div class="strip-pics">${pics.map(([p,a])=>`<div>${img(p,a)}</div>`).join('')}</div>
<form class="filters" id="f"><label>Medicine name<input name="q" type="search" placeholder="For example, Metformin" autocomplete="off"></label><label>Used for<select name="g"><option value="">All medicines</option>${g.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label><label>Prescription<select name="rx"><option value="">All</option><option value="0">Not needed</option><option value="1">Needed</option></select></label><button type="reset" class="btn line">Clear</button></form>
<p id="n" class="q" role="status"></p>
<div class="meds">${M.map(m=>`<article class="med" data-id="${m.id}" data-kind="${m.kind}" data-price="${m.price}" data-g="${esc(m.grp)}" data-rx="${m.rx}" data-text="${esc((m.name+' '+m.grp+' '+m.form).toLowerCase())}"><div><h2>${esc(m.name)}</h2><p class="q">${esc(m.form)}, ${esc(m.grp.toLowerCase())}${m.rx?' <span class="rx">Prescription needed</span>':''}</p></div><p class="mp"><b>${rs(m.price)}</b><span class="q">${m.kind==='u'?'per '+m.form.toLowerCase():'each'}</span></p>${m.stock>0?`<button class="btn line" data-add>Add</button>`:'<span class="q">Out of stock</span>'}</article>`).join('')}</div><p id="none" hidden>We do not have that medicine listed. Call the pharmacy on ${esc(cfg.phone)} and we will check for you.</p>
<p class="q note">Prices are per tablet, capsule or pack and include GST. Starting prices follow the Jan Aushadhi generic price list of December 2026 and are updated by the pharmacy. Take medicines only as advised by your doctor.</p></div>
<dialog id="add"><form method="dialog" id="addf"><h2></h2><div class="u"><p class="lab">How many a day, as on your prescription?</p><div class="opts" data-g="dose">${[['0.5','Half'],['1','1'],['2','2'],['3','3'],['4','4']].map(([v,l])=>`<label><input type="radio" name="dose" value="${v}"${v==='1'?' checked':''}><span>${l}</span></label>`).join('')}</div></div><div class="p"><label>How many packs?<input name="qty" type="number" min="1" max="50" value="1"></label></div>
<p class="lab">For how many days?</p><div class="opts">${[7,15,30,60].map(v=>`<label><input type="radio" name="days" value="${v}"${v===15?' checked':''}><span>${v} days</span></label>`).join('')}<label><input type="radio" name="days" value="x"><span>Other</span></label></div><label class="other" hidden>Number of days<input name="other" type="number" min="1" max="180" value="10"></label>
<p class="calc" role="status"></p><p class="err" hidden role="alert"></p><div class="row"><button class="btn" value="ok">Add to basket</button><button class="btn line" value="cancel" formnovalidate>Cancel</button></div></form></dialog>
<div class="bar" hidden><div class="wrap"><span></span><a class="btn" href="/checkout">Go to basket</a></div></div>`})}

function checkout(){return layout({title:'Basket',js:'checkout.js',body:`<div class="wrap page"><h1>Basket</h1><div id="empty" hidden><p>Your basket is empty.</p><a class="btn" href="/pharmacy">See medicines</a></div>
<form id="co" class="two-col" novalidate hidden><div><div id="lines"></div>
<fieldset id="rxbox"><legend>Prescription photo <span class="q">Optional</span></legend><p id="rxwhy"></p><label class="file">Photo or PDF of the prescription, up to 5 MB<input type="file" name="rx" accept="image/jpeg,image/png,application/pdf"></label><p id="rxname" class="q"></p></fieldset>
<fieldset><legend>How will you get it?</legend><div class="opts wide"><label><input type="radio" name="delivery" value="pickup" checked><span><b>Collect at pharmacy</b>${esc(cfg.pharmacyHours)}</span></label><label><input type="radio" name="delivery" value="home"><span><b>Home delivery</b>₹${cfg.deliveryFee}, free from ₹${cfg.freeDeliveryAbove}</span></label></div></fieldset>
<fieldset><legend>Patient</legend><div class="grid"><label>Full name<input name="name" autocomplete="name" maxlength="60"></label><label>WhatsApp or mobile number<input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14"></label><label class="full" id="addr" hidden>Delivery address<textarea name="address" rows="2" maxlength="240" autocomplete="street-address"></textarea></label></div></fieldset>
<fieldset><legend>Payment, when you receive the medicines</legend><div class="opts"><label><input type="radio" name="pay" value="UPI" checked><span>UPI</span></label><label><input type="radio" name="pay" value="Cash"><span>Cash</span></label><label><input type="radio" name="pay" value="Card"><span>Card</span></label></div></fieldset>
<fieldset><legend>Your bill</legend><div class="opts wide"><label><input type="radio" name="whatsapp" value="yes"><span><b>Send it on WhatsApp</b>Bill as a picture, and refill reminders when 3 days are left</span></label><label><input type="radio" name="whatsapp" value="no"><span><b>I will download it</b>No WhatsApp messages</span></label></div></fieldset>
<p class="err" role="alert" hidden></p><button class="btn big">Place order</button></div>
<aside class="side" id="sum"></aside></form></div>`})}

const STAT={checking:'The pharmacist is checking your prescription',packing:'Your medicines are being packed',ready:'Ready',completed:'Completed',declined:'Not accepted',cancelled:'Cancelled'};
function orderPage(o){const it=all('SELECT * FROM items WHERE order_id=?',o.id),rf=all("SELECT * FROM refills WHERE order_id=? AND status='active'",o.id),end=rf.length?rf.reduce((a,r)=>r.ends<a?r.ends:a,'9999'):null;
  const st=o.status==='ready'?(o.delivery==='Home delivery'?'Out for delivery':'Ready to collect at the pharmacy'):STAT[o.status];
  return layout({title:'Order '+o.no,js:'done.js',body:`<div class="wrap page two-col"><div><h1>${o.billed?'Order confirmed':o.status==='declined'?'Order not accepted':'Order received'}</h1><p class="lead">${esc(st)}${o.note?': '+esc(o.note):''}.</p>
<p>${o.billed?(o.wa?waNote(o.token+'.jpg',o.phone,'bill'):'Save your bill from this page.'):o.status==='checking'?'We make the bill as soon as the prescription is approved.'+(o.wa?' It will reach you on WhatsApp.':' Come back to this page to download it.'):''}</p>
<table class="price"><thead><tr><th>Medicine</th><th>Course</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${it.map(i=>`<tr><td>${esc(i.name)}</td><td>${i.days?(i.dose?i.dose+' a day, ':'')+i.days+' days':'As needed'}</td><td>${i.qty}</td><td>${rs(i.line)}</td></tr>`).join('')}${o.fee?`<tr><td colspan="3">Delivery</td><td>${rs(o.fee)}</td></tr>`:''}<tr class="tot"><td colspan="3">Total</td><td>${rs(o.total)}</td></tr></tbody></table>
${end&&o.billed?`<p class="calc">Your medicines last until ${nice(addDays(end,-1))}. We will remind you from ${nice(addDays(end,-cfg.reminderDays))}.</p>`:''}<div class="row"><a class="btn line" href="/pharmacy">Back to pharmacy</a>${end?`<button class="btn line" data-stop="${o.token}">Stop refill reminders</button>`:''}</div></div>
${o.billed?bill(`/bill/${o.token}.jpg`,'bill-'+o.no,'Bill'):''}</div>`})}
const bill=(u,n,l)=>`<aside class="side paper"><a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="${l} as a picture"></a><div class="row"><a class="btn" href="${u}" download="${n}.jpg">Save ${l.toLowerCase()} (JPG)</a><button class="btn line" data-share="${u}" data-name="${n}.jpg">Share</button></div></aside>`;
function visitPage(v){const d=v.doctor_id&&get('SELECT * FROM doctors WHERE id=?',v.doctor_id),ok=v.status==='booked';return layout({title:'Booking '+v.no,js:'done.js',body:`<div class="wrap page two-col"><div><h1>${ok?'Booking confirmed':v.status==='cancelled'?'Booking cancelled':'Visit completed'}</h1><p class="lead">${esc(v.title)}${d?', '+esc(d.dept):''}</p><p>${nice(v.date,{weekday:'long',day:'numeric',month:'long'})} at ${slotNice(v.slot)}. ${esc(v.mode)}. Fee ${rs(v.fee)}.</p>${ok?`<p>${v.wa?waNote(v.token+'.jpg',v.phone,'slip'):'Save your slip from this page.'}</p>`:''}<div class="row"><a class="btn line" href="/">Back to home</a>${ok&&v.date>=today()?`<button class="btn line red" data-cancel="${v.token}">Cancel booking</button>`:''}</div></div>${ok?bill(`/bill/${v.token}.jpg`,'booking-'+v.no,'Slip'):''}</div>`})}

function tests(){const S=all('SELECT * FROM services'),g=[...new Set(S.map(s=>s.grp))],B=['Blood tests','Scans and heart tests','Health packages'];return layout({title:'Tests and price list',desc:'Prices of blood tests, scans, health packages, procedures and rooms.',path:'/tests',js:'tests.js',body:`<div class="wrap page"><h1>Tests and price list</h1><p class="lead">Every standard charge in one place. Doctors’ fees are on the <a href="/doctors">doctors page</a> and medicine prices are in the <a href="/pharmacy">pharmacy</a>.</p>
<form class="filters" id="f"><label>Search the price list<input name="q" type="search" placeholder="For example, ultrasound"></label></form><nav class="jump" aria-label="Sections">${g.map((x,i)=>`<a href="#s${i}">${esc(x)}</a>`).join('')}</nav><p id="none" hidden>Nothing matches that search.</p>
${g.map((x,i)=>{const R=S.filter(s=>s.grp===x);return`<section class="pl" id="s${i}"><div><h2>${esc(x)}</h2><p class="q">${esc(R[0].note)}</p></div><table class="price"><tbody>${R.map(s=>`<tr data-text="${esc((s.name+' '+x).toLowerCase())}"><td>${esc(s.name)}</td><td>${rs(s.price)}</td>${B.includes(x)?`<td><a href="/book?test=${s.id}">Book</a></td>`:''}</tr>`).join('')}</tbody></table></section>`}).join('')}</div>`})}

function departments(){const D=docs();const P={'Cardiology':'theatre','Obstetrics and gynaecology':'ward-women','General medicine':'consult'};return layout({title:'Departments',path:'/departments',body:`<div class="wrap page"><h1>Departments</h1><p class="lead">${new Set(D.map(d=>d.dept)).size} departments, a laboratory, a pharmacy and an emergency room under one roof.</p><div class="wide-pic">${img('theatre','Surgeons at work in an operating theatre')}</div>
<table class="price guide"><thead><tr><th>Department</th><th>What we treat</th><th>Doctor</th><th>OPD days</th><th></th></tr></thead><tbody>${[...D].sort((a,b)=>a.dept.localeCompare(b.dept)).map(d=>`<tr><td><b>${esc(d.dept)}</b></td><td>${esc(d.focus)}</td><td>${esc(d.name)}</td><td>${dayText(d.days)}</td><td><a href="/book?doctor=${d.id}">Book</a></td></tr>`).join('')}</tbody></table>
<div class="split"><div><h2>Laboratory</h2><p>Blood, urine and infection tests. Samples can be collected at home between 7 am and 6 pm.</p><h2>Emergency</h2><p>Open 24 hours with a doctor on duty. Come straight in; no booking is needed.</p><h2>Pharmacy</h2><p>${esc(cfg.pharmacyHours)}. Counter sale, home delivery and refill reminders.</p><a class="btn" href="/tests">See all charges</a></div><div class="pic">${img('lab-work','A laboratory technician at work',1067,1600)}</div></div></div>`})}
function contact(){return layout({title:'Contact and directions',path:'/contact',body:`<div class="wrap page"><h1>Contact and directions</h1><div class="split top"><div><table class="price"><tbody><tr><td>Emergency, 24 hours</td><td><a href="${tel(cfg.emergency)}">${esc(cfg.emergency)}</a></td></tr><tr><td>Appointments and pharmacy</td><td><a href="${tel(cfg.phone)}">${esc(cfg.phone)}</a></td></tr><tr><td>Email</td><td><a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a></td></tr><tr><td>Address</td><td>${esc(cfg.address)}</td></tr><tr><td>OPD</td><td>${esc(cfg.opd)}</td></tr><tr><td>Pharmacy</td><td>${esc(cfg.pharmacyHours)}</td></tr><tr><td>Visiting hours</td><td>${esc(cfg.visiting)}</td></tr></tbody></table><div class="row"><a class="btn" href="/doctors">Book appointment</a><a class="btn line" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cfg.mapQuery)}">Open in Google Maps</a></div></div><div class="pic">${img('corridor','A bright hospital corridor')}</div></div></div>`})}
function privacy(){return layout({title:'Privacy',body:`<div class="wrap page text"><h1>Privacy</h1><p>We keep the name, mobile number, address, prescription and booking details you give us so that we can treat you, supply your medicines and make your bill.</p><h2>WhatsApp messages</h2><p>We send bills, slips and reminders on WhatsApp only if you choose that option. Reply STOP to any reminder, or use the button on your order page, to end them.</p><h2>Who can see your details</h2><p>Hospital and pharmacy staff who are logged in. Your bill and slip open only from the private link sent to you, so please do not forward that link.</p><h2>Changing or deleting your details</h2><p>Call ${esc(cfg.phone)} or write to ${esc(cfg.email)}. Some medical and billing records must be kept for the period set by law.</p></div>`})}
const message=(t,p)=>layout({title:t,body:`<div class="wrap page text"><h1>${esc(t)}</h1><p>${esc(p)}</p><a class="btn" href="/">Back to home</a></div>`});
module.exports={layout,home,doctors,bookPage,consultation,pharmacy,checkout,orderPage,visitPage,tests,departments,contact,privacy,message,esc};

},
"/app/lib/seed.js":function(module,exports,require,__dirname,process,Buffer,setInterval){// Starting data. After the first run everything here is edited from the staff dashboard.
const doctors = [
 // name, department, qualification, years, clinic, video, home (0 = not offered), days (0 Sun..6 Sat), start, end, languages, photo, focus
 ['Dr Vikram Sethi','Cardiology','MBBS, MD (Medicine), DM (Cardiology)',14,900,800,0,[1,2,3,4,5],'10:00','13:00','Hindi, English, Punjabi','dr-vikram','High blood pressure, chest pain, heart failure and care after a stent or bypass.'],
 ['Dr Anita Deshmukh','General medicine','MBBS, MD (Medicine)',26,500,400,1200,[1,2,3,4,5,6],'09:00','13:00','Hindi, English, Marathi','dr-anita','Fever, infections, thyroid problems and long-term illness in older adults.'],
 ['Dr Harish Malhotra','Orthopaedics','MBBS, MS (Orthopaedics)',31,800,600,0,[1,3,5,6],'11:00','15:00','Hindi, English, Punjabi','dr-harish','Knee and hip replacement, fractures, back and shoulder pain.'],
 ['Dr Neha Bansal','Obstetrics and gynaecology','MBBS, MS (Obstetrics and Gynaecology)',12,700,600,0,[1,2,3,4,5,6],'10:00','14:00','Hindi, English','dr-neha','Pregnancy care, delivery, PCOS and menstrual problems.'],
 ['Dr Sameer Khanna','Diabetes and endocrinology','MBBS, MD (Medicine), DM (Endocrinology)',13,800,700,0,[1,2,4,5],'16:00','19:00','Hindi, English, Punjabi','dr-sameer','Diabetes, thyroid disease, insulin adjustment and weight problems.'],
 ['Dr Priya Tamang','Paediatrics','MBBS, MD (Paediatrics)',8,600,500,1300,[1,2,3,4,5,6],'10:00','13:00','Hindi, English, Nepali','dr-priya','Newborn care, vaccination, childhood fever, growth and nutrition.'],
 ['Dr Arjun Pillai','Neurology','MBBS, MD (Medicine), DM (Neurology)',11,1000,900,0,[2,4,6],'15:00','18:00','Hindi, English, Malayalam','dr-arjun','Headache, epilepsy, stroke follow-up and nerve pain.'],
 ['Dr Meera Nair','Dermatology','MBBS, MD (Dermatology)',10,650,550,0,[1,3,5,6],'16:00','19:00','Hindi, English, Malayalam','dr-meera','Acne, eczema, fungal infection, hair fall and allergy.'],
 ['Dr Imran Qureshi','General surgery','MBBS, MS (General Surgery)',9,700,500,0,[1,2,3,4,5],'14:00','17:00','Hindi, English, Urdu','dr-imran','Hernia, gallstones, appendix, piles and wound care.'],
 ['Dr Kavita Grewal','Ear, nose and throat','MBBS, MS (ENT)',17,600,500,0,[2,3,5,6],'10:00','13:00','Hindi, English, Punjabi','dr-kavita','Sinus trouble, hearing loss, tonsils and voice problems.'],
 ['Dr Ritu Lama','Eye care','MBBS, MS (Ophthalmology)',9,600,400,0,[1,2,4,6],'11:00','14:00','Hindi, English, Nepali','dr-ritu','Cataract, glaucoma, diabetic eye checks and spectacles.'],
 ['Dr Rohan Bhatia','Physiotherapy and rehabilitation','BPT, MPT (Musculoskeletal)',7,400,300,800,[1,2,3,4,5,6],'08:00','12:00','Hindi, English, Punjabi','dr-rohan','Recovery after surgery, sports injury, neck and back pain.']
];

// name | form | group | price each | sold in (label) | rx | refill | stock
// kind u = counted (tablet/capsule), p = pack (bottle/tube)
const G={h:'Heart and blood pressure',d:'Diabetes',p:'Pain and fever',s:'Stomach and digestion',a:'Allergy, cough and breathing',i:'Infection',v:'Vitamins and supplements',k:'Skin',e:'Eye care',t:'Thyroid'};
const med = `
Amlodipine 5 mg|Tablet|h|.57|u|1|1
Atenolol 50 mg|Tablet|h|.49|u|1|1
Atorvastatin 10 mg|Tablet|h|.91|u|1|1
Atorvastatin 20 mg|Tablet|h|1.25|u|1|1
Atorvastatin 40 mg|Tablet|h|2.27|u|1|1
Bisoprolol 5 mg|Tablet|h|1.55|u|1|1
Cilnidipine 10 mg|Tablet|h|1.70|u|1|1
Clopidogrel 75 mg|Tablet|h|1.93|u|1|1
Losartan 50 mg|Tablet|h|1.25|u|1|1
Losartan 50 mg + Hydrochlorothiazide 12.5 mg|Tablet|h|1.36|u|1|1
Metoprolol ER 50 mg|Tablet|h|1.02|u|1|1
Olmesartan 20 mg|Tablet|h|1.75|u|1|1
Ramipril 5 mg|Tablet|h|1.03|u|1|1
Rosuvastatin 10 mg|Tablet|h|1.29|u|1|1
Rosuvastatin 20 mg|Tablet|h|2.95|u|1|1
Telmisartan 40 mg|Tablet|h|1.24|u|1|1
Telmisartan 80 mg|Tablet|h|2.50|u|1|1
Telmisartan 40 mg + Amlodipine 5 mg|Tablet|h|1.66|u|1|1
Torasemide 10 mg|Tablet|h|1.17|u|1|1
Dapagliflozin 10 mg|Tablet|d|3.30|u|1|1
Empagliflozin 25 mg|Tablet|d|6.19|u|1|1
Glimepiride 1 mg|Tablet|d|.45|u|1|1
Glimepiride 2 mg|Tablet|d|.57|u|1|1
Glimepiride 2 mg + Metformin 500 mg|Tablet|d|1.82|u|1|1
Gliclazide 80 mg|Tablet|d|2.48|u|1|1
Insulin 30/70, 40 IU/ml, 10 ml vial|Injection|d|91.35|p|1|1
Linagliptin 5 mg|Tablet|d|3.92|u|1|1
Metformin 500 mg|Tablet|d|.68|u|1|1
Metformin 1000 mg|Tablet|d|1.36|u|1|1
Pioglitazone 15 mg|Tablet|d|.91|u|1|1
Sitagliptin 50 mg|Tablet|d|4.43|u|1|1
Sitagliptin 100 mg|Tablet|d|8.25|u|1|1
Teneligliptin 20 mg|Tablet|d|2.06|u|1|1
Vildagliptin 50 mg|Tablet|d|1.38|u|1|1
Vildagliptin 50 mg + Metformin 500 mg|Tablet|d|2.06|u|1|1
Voglibose 0.3 mg|Tablet|d|1.59|u|1|1
Thyroxine 50 mcg|Tablet|t|.56|u|1|1
Aceclofenac 100 mg + Paracetamol 325 mg|Tablet|p|1.03|u|1|0
Aspirin 75 mg enteric coated|Tablet|h|.20|u|1|1
Diclofenac 50 mg + Paracetamol 325 mg|Tablet|p|1.02|u|1|0
Diclofenac and menthol gel, 30 g|Gel|p|24.60|p|0|0
Etoricoxib 90 mg|Tablet|p|3.20|u|1|0
Febuxostat 40 mg|Tablet|p|2.06|u|1|1
Paracetamol 500 mg|Tablet|p|.66|u|0|0
Paracetamol 650 mg|Tablet|p|1.03|u|0|0
Paracetamol suspension 250 mg/5 ml, 60 ml|Syrup|p|19.80|p|0|0
Drotaverine 80 mg|Tablet|s|1.38|u|1|0
Esomeprazole 40 mg|Tablet|s|2.15|u|1|1
Lactulose solution, 100 ml|Syrup|s|57.00|p|0|0
Magaldrate and simethicone antacid, 170 ml|Syrup|s|39.10|p|0|0
Omeprazole 20 mg + Domperidone 10 mg|Capsule|s|1.13|u|1|0
Ondansetron 4 mg|Tablet|s|.68|u|1|0
ORS sachet, WHO formula, 20.5 g|Sachet|s|10.98|p|0|0
Pantoprazole 40 mg|Tablet|s|1.25|u|1|1
Rabeprazole 20 mg + Domperidone 30 mg SR|Capsule|s|1.86|u|1|0
Ursodeoxycholic acid 300 mg|Tablet|s|17.67|u|1|1
Acebrophylline 100 mg|Capsule|a|2.27|u|1|1
Ambroxol, guaifenesin and levosalbutamol syrup, 100 ml|Syrup|a|22.00|p|1|0
Bilastine 20 mg|Tablet|a|3.28|u|1|0
Cetirizine 10 mg|Tablet|a|.57|u|0|0
Cetirizine syrup 5 mg/5 ml, 60 ml|Syrup|a|13.20|p|1|0
Doxofylline 400 mg|Tablet|a|1.75|u|1|1
Fexofenadine 120 mg|Tablet|a|2.48|u|1|0
Levocetirizine 5 mg|Tablet|a|.79|u|1|0
Montelukast 10 mg + Levocetirizine 5 mg|Tablet|a|2.06|u|1|1
Albendazole 400 mg|Tablet|i|3.40|u|1|0
Amoxicillin 500 mg|Capsule|i|3.61|u|1|0
Amoxicillin 500 mg + Clavulanic acid 125 mg|Tablet|i|9.64|u|1|0
Azithromycin 500 mg|Tablet|i|13.13|u|1|0
Cefixime 200 mg|Tablet|i|5.25|u|1|0
Cefuroxime 500 mg|Tablet|i|14.64|u|1|0
Ciprofloxacin 500 mg|Tablet|i|2.06|u|1|0
Fluconazole 150 mg|Tablet|i|5.68|u|1|0
Itraconazole 100 mg|Capsule|i|6.24|u|1|0
Levofloxacin 500 mg|Tablet|i|3.40|u|1|0
Nitrofurantoin 100 mg|Tablet|i|1.88|u|1|0
Ofloxacin 200 mg|Tablet|i|1.44|u|1|0
Calcium 500 mg + Vitamin D3 250 IU|Tablet|v|.79|u|0|1
Ferrous ascorbate 100 mg + Folic acid 1.5 mg|Tablet|v|2.38|u|1|1
Vitamin D3 60,000 IU|Capsule|v|5.16|u|1|0
Ketoconazole cream 2%, 30 g|Cream|k|40.80|p|1|0
Fusidic acid cream 2%, 10 g|Cream|k|51.60|p|1|0
Luliconazole cream 1%, 30 g|Cream|k|51.60|p|1|0
Mometasone cream 0.1%, 15 g|Cream|k|16.95|p|1|0
Permethrin cream 5%, 30 g|Cream|k|22.50|p|1|0
Terbinafine cream 1%, 10 g|Cream|k|25.80|p|1|0
Carboxymethylcellulose eye drops 0.5%, 10 ml|Eye drops|e|27.20|p|0|1
Moxifloxacin eye drops 0.5%, 5 ml|Eye drops|e|14.75|p|1|0
Sodium hyaluronate eye drops 0.1%, 10 ml|Eye drops|e|46.90|p|1|1
`.trim().split('\n').map((l,i)=>{const[n,f,g,p,k,rx,rf]=l.split('|');
  return [n,f,G[g],Math.round(parseFloat(p)*100),k,+rx,+rf,k==='u'?600+(i*37)%900:20+(i*13)%60];});

const services = [
 ['Blood tests',[['Complete blood count (CBC)',300],['Blood sugar, fasting and after food',150],['HbA1c (3-month sugar average)',450],['Lipid profile',600],['Liver function test',650],['Kidney function test',650],['Thyroid profile (T3, T4, TSH)',550],['Vitamin D',1200],['Vitamin B12',900],['Dengue NS1 antigen',700],['Malaria antigen',350],['Urine routine',150]],'Home collection ₹100 extra'],
 ['Scans and heart tests',[['X-ray, one view',400],['Ultrasound, whole abdomen',1100],['Pregnancy ultrasound',1200],['ECG',300],['2D echo',1800],['Treadmill test (TMT)',1600],['CT scan, head',2800],['MRI, one region',6500]],'Contrast charged separately'],
 ['Health packages',[['Basic check-up: 32 tests and doctor review',999],['Diabetes check-up: sugar, HbA1c, kidney, eye',1799],['Heart check-up: lipid, ECG, echo, cardiologist',3499],['Women’s check-up: CBC, thyroid, ultrasound, gynaecologist',2999],['Senior citizen check-up, 60 years and above',2499]],'Doctor review included'],
 ['Procedures',[['Dressing, small',200],['Injection or IV line',150],['Nebulisation',150],['Stitches, up to 5 cm',900],['Plaster, forearm',1800],['Normal delivery package',32000],['Caesarean delivery package',62000],['Cataract surgery, one eye',24000],['Appendix surgery, laparoscopic',55000],['Total knee replacement, one side',165000]],'Medicines and implants as per final bill'],
 ['Rooms, per day',[['General ward bed',1200],['Twin-sharing room',2500],['Private room',4200],['ICU bed',8500],['Newborn ICU',9000]],'Includes nursing and bed charges'],
 ['Emergency and transport',[['Emergency consultation',600],['Ambulance within 10 km',800],['Ambulance, each extra km',25],['ICU ambulance with doctor, within 10 km',3500]],'Open 24 hours']
];
module.exports={doctors,med,services};

}};
// Runs the hospital server inside the browser, as a service worker. Each visitor has a private copy in their own browser.
const BASE=self.BASE_PATH,ORIGIN=self.location.origin;const enc=new TextEncoder(),dec=new TextDecoder();
class Buf extends Uint8Array{static from(v,e){if(typeof v==='string'){if(e==='base64'){const b=atob(v.replace(/\s/g,'')),o=new Buf(b.length);for(let i=0;i<b.length;i++)o[i]=b.charCodeAt(i);return o}const u=enc.encode(v),o=new Buf(u.length);o.set(u);return o}const u=new Uint8Array(v),o=new Buf(u.length);o.set(u);return o}
 static concat(a){const o=new Buf(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o}
 toString(e){if(e==='hex')return Array.from(this,b=>b.toString(16).padStart(2,'0')).join('');if(e==='base64url'||e==='base64'){let s='';for(const b of this)s+=String.fromCharCode(b);s=btoa(s);return e==='base64'?s:s.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}return dec.decode(this)}}
// Small storage: the database and the bill pictures
const mem=new Map(),memStore={put:(v,k)=>{mem.set(k,v)},get:k=>({result:mem.get(k)}),delete:k=>{mem.delete(k)},clear:()=>mem.clear()};let noIdb=false;
const disk=(mode,fn)=>new Promise((ok,no)=>{const r=indexedDB.open('hospital-demo',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onerror=()=>no(r.error);r.onsuccess=()=>{try{const t=r.result.transaction('f',mode),q=fn(t.objectStore('f'));t.oncomplete=()=>{r.result.close();ok(q?.result)};t.onerror=()=>{r.result.close();no(t.error)}}catch(e){r.result.close();no(e)}}});
const idb=async(mode,fn)=>{if(!noIdb)try{return await disk(mode,fn)}catch{noIdb=true}return fn(memStore)?.result};
const files=new Map(),kept=p=>/^\/app\/data\/(bills|prescriptions)\//.test(p);
const fs={existsSync:p=>p==='/app/.env'||files.has(p),mkdirSync(){},readFileSync:p=>files.get(p)??'',
 writeFileSync(p,v){const job=v?.canvas?v.canvas.convertToBlob({type:'image/jpeg',quality:.9}).then(b=>b.arrayBuffer()).then(b=>new Uint8Array(b)):Promise.resolve(v);files.set(p,job);if(kept(p))fs.jobs.push(job.then(b=>idb('readwrite',s=>s.put(b,p))))},jobs:[],
 readFile(p,cb){(async()=>{let v=files.get(p);if(v===undefined&&kept(p))v=await idb('readonly',s=>s.get(p));v=await v;return v})().then(v=>v===undefined?cb(new Error('missing')):cb(null,v),cb)}};
const path={join:(...a)=>{const o=[];for(const x of a.join('/').split('/'))if(x==='..')o.pop();else if(x&&x!=='.')o.push(x);return'/'+o.join('/')},extname:p=>/\.[^./]*$/.exec(p)?.[0]||'',basename:p=>p.split('/').pop(),normalize:p=>path.join(p),sep:'/'};
const crypto_={randomBytes:n=>Buf.from(self.crypto.getRandomValues(new Uint8Array(n))),createHash:()=>({v:'',update(s){this.v+=s;return this},digest(){return this.v}}),timingSafeEqual:(a,b)=>a===b};
let SQL,db;
class DatabaseSync{constructor(){db=this.d=new SQL.Database(self.savedDb||undefined)}exec(s){this.d.exec(s)}prepare(s){const d=this.d,rows=a=>{const q=d.prepare(s);try{q.bind(a);const o=[];while(q.step())o.push(q.getAsObject());return o}finally{q.free()}};return{all:(...a)=>rows(a),get:(...a)=>rows(a)[0],run:(...a)=>{d.run(s,a);return{changes:d.getRowsModified(),lastInsertRowid:d.exec('SELECT last_insert_rowid()')[0].values[0][0]}}}}}
const canvas={GlobalFonts:{registerFromPath(){}},createCanvas:(w,h)=>{const c=self.OffscreenCanvas?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});c.convertToBlob??=o=>new Promise(r=>c.toBlob(r,o.type,o.quality));return{getContext:t=>c.getContext(t,{willReadFrequently:true}),toBuffer:()=>({canvas:c})}}};
let handler;const http={createServer:f=>{handler=f;return{listen(){}}}};
const process={env:{PUBLIC_URL:ORIGIN+BASE,STAFF_PASSWORD:'demo',DEMO_MODE:'on',PORT:'80'},exit(){}};
const NODE={fs,path,http,crypto:crypto_,'node:sqlite':{DatabaseSync},'@napi-rs/canvas':canvas},cache={};
function requireFrom(dir){return n=>{if(NODE[n])return NODE[n];let p=path.join(dir,n);if(!MODULES[p])p+='.js';if(cache[p])return cache[p].exports;const m=cache[p]={exports:{}};MODULES[p](m,m.exports,requireFrom(p.replace(/\/[^/]*$/,'')),p.replace(/\/[^/]*$/,''),process,Buf,()=>({unref(){}}));return m.exports}}
let cookie='';
function ask(method,url,body,headers={}){return new Promise(ok=>{const on={};const q={method,url,headers:{host:'demo','content-type':headers['content-type']||'',cookie},socket:{remoteAddress:'you'},destroy(){},on(e,f){on[e]=f;if(e==='error')queueMicrotask(()=>{if(body?.length)on.data?.(body);on.end?.()})}};
 const h=new Headers(),r={headersSent:false,setHeader:(k,v)=>h.set(k,v),writeHead(c,x={}){r.headersSent=true;r.c=c;for(const k in x)if(k==='Set-Cookie')cookie=x[k].split(';')[0];else h.set(k,x[k])},end:b=>ok({status:r.c||200,headers:h,body:b})};handler(q,r)})}
const pictures=()=>Promise.all(fs.jobs.splice(0));const save=()=>idb('readwrite',s=>s.put(db.export(),'db'));
let ready;const start=()=>ready??=(async()=>{SQL=await initSqlJs({locateFile:f=>BASE+'/vendor/'+f});self.savedDb=await idb('readonly',s=>s.get('db'));
 for(const[k,v]of Object.entries(TEXT))files.set(k,v);
 const FS=self.fonts||self.document?.fonts;if(FS)await Promise.all([['400','400Regular'],['600','600SemiBold'],['700','700Bold']].map(([w,f])=>new FontFace('Bill'+w,`url(${BASE}/billfonts/PublicSans_${f}.ttf)`).load().then(x=>FS.add(x)).catch(()=>{})));
 const req=requireFrom('/app');req('./server.js');if(!self.savedDb){req('./demo.js');await save()}
 if(await idb('readonly',s=>s.get('staff')))await ask('POST','/api/staff/login',Buf.from('{"password":"demo"}'),{'content-type':'application/json'})})().catch(e=>{ready=null;throw e});
const BAR=`<div style="background:#f6e3bd;color:#2b1d00;font:500 14px/1.4 'PS',system-ui,sans-serif;padding:7px 16px;text-align:center">Live demo. The hospital is not real, and what you type stays in this browser. <a style="color:#2b1d00" href="${BASE}/staff">Staff area</a> &nbsp; <a style="color:#2b1d00" href="${BASE}/__reset">Start again</a></div>`;
const page=t=>t.replace(/\b(href|action|src|data-share)="\/(?!\/)/g,`$1="${BASE}/`).replace(/<body([^>]*)>/,`<body$1>${BAR}`).replace(/<head>/,'<head><meta name="robots" content="noindex">').replace('<p class="err" hidden role="alert"></p><button class="btn">Log in</button>','<p class="q" style="margin-top:12px">Demo password: <b>demo</b></p>$&');
const STATIC=/\.(css|js|svg|woff2|ttf|wasm|ico)$|^\/img\//;
async function respond(method,p,search,b,type){try{
  if(p==='/__reset'){await idb('readwrite',s=>s.clear());files.clear();for(const k in cache)delete cache[k];ready=null;cookie='';self.savedDb=null;return new Response(null,{status:302,headers:{Location:BASE+'/'}})}
  await start();const r=await ask(method,p+search,b,{'content-type':type||''});let body=r.body;const t=r.headers.get('Content-Type')||'';
  if(/html/.test(t))body=page(typeof body==='string'?body:String(body));else if(/json/.test(t)&&b){const j=JSON.parse(body);if(j.url)j.url=BASE+j.url;body=JSON.stringify(j);
   if(p==='/api/staff/login'&&r.status===200)await idb('readwrite',s=>s.put(1,'staff'));if(p==='/api/staff/logout')await idb('readwrite',s=>s.delete('staff'));await save()}
  const l=r.headers.get('Location');if(l)return new Response(null,{status:302,headers:{Location:BASE+l}});return new Response(body||null,{status:r.status,headers:r.headers})
 }catch(x){return new Response('<!doctype html><html><head><meta charset="utf-8"></head><body style="font:18px system-ui;padding:40px">The demo could not start in this browser. <a href="'+BASE+'/__reset">Start again</a><p style="color:#666">'+String(x&&x.message||x).replace(/</g,'&lt;')+'</p></body></html>',{status:500,headers:{'Content-Type':'text/html; charset=utf-8'}})}}
if(!self.document){
self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==ORIGIN)return;const p=u.pathname.startsWith(BASE+'/')||u.pathname===BASE?u.pathname.slice(BASE.length)||'/':u.pathname;
 if(STATIC.test(p)){if(u.pathname!==BASE+p)e.respondWith(fetch(BASE+p+u.search));return}
 e.respondWith((async()=>{const b=e.request.method==='POST'?Buf.from(await e.request.arrayBuffer()):null,r=await respond(e.request.method,p,u.search,b,e.request.headers.get('content-type'));e.waitUntil(pictures());return r.status===302?Response.redirect(ORIGIN+r.headers.get('Location'),302):r})())})}
