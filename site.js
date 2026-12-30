const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c.filter(x=>x!=null));return e};
const rs=p=>'₹'+(p/100).toLocaleString('en-IN',p%100?{minimumFractionDigits:2,maximumFractionDigits:2}:{});
const toast=t=>{const x=$('#toast');x.textContent=t;x.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>x.classList.remove('on'),3000)};
async function api(u,b){let r;try{r=await fetch(u,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{})}catch{throw new Error('No connection. Check your internet and try again.')}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'Something went wrong. Please try again.'),{code:r.status});return j}
const cart={get(){try{const c=JSON.parse(localStorage.cart||'[]');return Array.isArray(c)?c:[]}catch{return[]}},set(c){localStorage.cart=JSON.stringify(c);cart.show()},show(){$$('[data-count]').forEach(b=>b.textContent=cart.get().length)}};
const fail=(f,m)=>{const e=$('.err',f);e.textContent=m;e.hidden=!m;if(m)e.scrollIntoView({block:'center'})};
cart.show();addEventListener('storage',cart.show);
$('.menu').onclick=e=>{const o=$('#nav').classList.toggle('open');e.target.setAttribute('aria-expanded',o)};
// Filters shared by the doctors, pharmacy and price pages. Choices stay in the address so a link can be shared.
function filter(rows,test,word){const f=$('#f'),q=new URLSearchParams((self.LOC||location).search);for(const[k,v]of q)if(f.elements[k])f.elements[k].value=v;
  const go=()=>{const v=Object.fromEntries(new FormData(f));let n=0;rows.forEach(r=>{r.hidden=!test(r,v);n+=!r.hidden});$('#none').hidden=n>0;if($('#n'))$('#n').textContent=`${n} ${n===1?word[0]:word[1]}`;
    const p=new URLSearchParams(Object.entries(v).filter(x=>x[1]));(self.HIST||history).replaceState(0,'',p.size?'?'+p:(self.LOC||location).pathname);return v};
  f.oninput=go;f.onsubmit=e=>{e.preventDefault();go()};f.onreset=()=>setTimeout(go);return go}
const words=(r,q)=>!q||q.toLowerCase().trim().split(/\s+/).every(w=>r.dataset.text.includes(w));

addEventListener('click',async e=>{const a=e.target.closest('a[download]');if(!a||a.href.startsWith('blob:'))return;e.preventDefault();const b=await(await fetch(a.href)).blob(),u=URL.createObjectURL(b),x=el('a',{href:u,download:a.download});document.body.append(x);x.click();x.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4)});
