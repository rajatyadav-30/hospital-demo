const f=$('#book'),doc=f.dataset.kind==='doctor';let n=0;
const fee=()=>{const m=$('[name=mode]:checked',f);$('#fee').textContent=rs(m.dataset.fee*100);$('#addr').hidden=m.value!=='home'};
async function times(){if(!doc)return;const k=++n,box=$('#times'),date=f.date.value;box.replaceChildren(el('p',{className:'q',textContent:'Loading times'}));try{const s=await api(`/api/slots?doctor=${f.dataset.id}&date=${date}`);if(k!==n)return;
    if(!s.some(x=>x.free))return box.replaceChildren(el('p',{textContent:'No times are left on this day. Please choose another date.'}));
    box.replaceChildren(...s.map(x=>el('label',{},el('input',{type:'radio',name:'slot',value:x.t,disabled:!x.free}),el('span',{textContent:x.label}))))}catch(e){box.replaceChildren(el('p',{className:'err',textContent:e.message}))}}
f.onchange=e=>{if(e.target.name==='mode')fee();if(e.target.name==='date')times()};
f.onsubmit=async e=>{e.preventDefault();const b=$('.big',f),v=Object.fromEntries(new FormData(f));fail(f,'');if(!v.slot)return fail(f,'Please choose a time.');if(!v.age)return fail(f,'Please enter the patient’s age.');b.disabled=true;b.textContent='Booking';
  try{(self.LOC||location).href=(await api('/api/visits',{...v,kind:f.dataset.kind,doctor:f.dataset.id,service:f.dataset.id})).url}catch(e){fail(f,e.message);if(e.code===409)times();b.disabled=false;b.textContent='Confirm booking'}};
fee();times();
