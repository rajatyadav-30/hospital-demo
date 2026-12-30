const f=$('#co');let meds;
const lines=()=>cart.get().map(c=>({...c,m:meds.find(m=>m.id===c.id)})).filter(x=>x.m).map(x=>{const qty=x.m.kind==='u'?Math.ceil(x.dose*x.days):x.qty;return{...x,qty,line:qty*x.m.price}});
function draw(){const L=lines();$('#empty').hidden=L.length>0;f.hidden=!L.length;if(!L.length)return;
  $('#lines').replaceChildren(...L.map(x=>{const rm=el('button',{type:'button',textContent:'Remove'});rm.setAttribute('aria-label','Remove '+x.m.name);rm.onclick=()=>{cart.set(cart.get().filter(c=>c.id!==x.id));draw()};
    return el('div',{className:'item'},el('div',{},el('h2',{textContent:x.m.name}),el('p',{className:'q',textContent:(x.dose?x.dose+' a day for ':'For ')+x.days+' days, '+x.qty+' × '+rs(x.m.price)})),el('b',{textContent:rs(x.line)}),rm)}));
  const rx=L.filter(x=>x.m.rx);$('#rxbox').hidden=!rx.length;$('#rxwhy').textContent='A doctor’s prescription is needed for '+rx.map(x=>x.m.name).join(', ')+'. Add a photo now, or show it at the counter or at delivery. A pharmacist checks it before your bill is made.';
  const home=f.delivery.value==='home',sub=L.reduce((a,x)=>a+x.line,0),D=window.DELIVERY,fee=home&&sub<D.free?D.fee:0,tot=Math.round((sub+fee)/100)*100;$('#addr').hidden=!home;
  const row=(k,v,c='')=>el('p',{className:'sum '+c},el('span',{textContent:k}),el('b',{textContent:v}));
  const ref=L.filter(x=>x.m.refill);$('#sum').replaceChildren(el('h2',{textContent:'Total'}),row('Medicines',rs(sub)),row('Delivery',home?(fee?rs(fee):'Free'):'None'),row('To pay',rs(tot)),el('p',{className:'q',textContent:'Rounded to the nearest rupee. Prices include GST.'}),ref.length?el('p',{className:'calc',textContent:'Refill reminders start when 3 days are left of '+ref.map(x=>x.m.name).join(', ')+'.'}):null)}
f.oninput=e=>{if(e.target.name==='delivery')draw()};
f.rx.onchange=()=>{const x=f.rx.files[0];$('#rxname').textContent=x?'Added: '+x.name:''};
const b64=x=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error('That file could not be read.'));r.readAsDataURL(x)});
f.onsubmit=async e=>{e.preventDefault();const b=$('.big',f);fail(f,'');b.disabled=true;b.textContent='Placing order';try{const v=Object.fromEntries(new FormData(f)),need=lines().some(x=>x.m.rx),x=f.rx.files[0];
    if(need&&x&&x.size>5*1048576)throw new Error('The prescription file is over 5 MB.');
    const r=await api('/api/orders',{name:v.name,phone:v.phone,address:v.address,delivery:v.delivery,pay:v.pay,whatsapp:v.whatsapp,items:cart.get(),prescription:need&&x?await b64(x):null});cart.set([]);sessionStorage.removeItem('who');(self.LOC||location).href=r.url
  }catch(e){fail(f,e.message);b.disabled=false;b.textContent='Place order'}};
(async()=>{try{[meds,window.DELIVERY]=await Promise.all([api('/api/medicines'),api('/api/delivery')]);const w=JSON.parse(sessionStorage.who||'null');if(w){f.elements.name.value=w.name;f.elements.phone.value=w.phone};draw()}catch(e){$('#empty').hidden=false;$('#empty p').textContent=e.message}})();
