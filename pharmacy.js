const rows=$$('.med'),dlg=$('#add'),form=$('#addf');let cur;
// Closest name first: a search for Metformin 500 shows plain Metformin before combinations that contain it.
const list=$('.meds');const rank=()=>{const q=$('#f [name=q]').value.toLowerCase().trim();list.append(...(q?[...rows].sort((a,b)=>b.dataset.text.startsWith(q)-a.dataset.text.startsWith(q)||(b.dataset.text.startsWith(q)?a.dataset.text.length-b.dataset.text.length:0)):rows))};
$('#f').addEventListener('input',rank);$('#f').addEventListener('reset',()=>setTimeout(rank));
filter(rows,(r,v)=>words(r,v.q)&&(!v.g||r.dataset.g===v.g)&&(!v.rx||r.dataset.rx===v.rx),['medicine','medicines'])();rank();
const mark=()=>{const c=cart.get();rows.forEach(r=>{const b=$('[data-add]',r);if(b){const i=c.some(x=>x.id==r.dataset.id);b.textContent=i?'Change':'Add';b.classList.toggle('in',i);b.setAttribute('aria-label',(i?'Change ':'Add ')+$('h2',r).textContent)}});
  const b=$('.bar');b.hidden=!c.length;$('.bar span').textContent=c.length+(c.length===1?' medicine':' medicines')+' in your basket'};
const read=()=>{const v=Object.fromEntries(new FormData(form)),days=v.days==='x'?Math.floor(+v.other||0):+v.days,u=cur.dataset.kind==='u',dose=+v.dose,qty=u?Math.ceil(dose*days):Math.floor(+v.qty||0);return{id:+cur.dataset.id,days,dose:u?dose:null,qty,u}};
const calc=()=>{const v=read();$('.other').hidden=form.days.value!=='x';$('.calc').textContent=v.qty>0&&v.days>0?(v.u?`${v.qty} tablets or capsules for ${v.days} days: `:`${v.qty} ${v.qty===1?'pack':'packs'} for ${v.days} days: `)+rs(v.qty*cur.dataset.price):'Choose the number of days.';fail(form,'')};
$('.meds').onclick=e=>{const b=e.target.closest('[data-add]');if(!b)return;cur=b.closest('.med');form.reset();const u=cur.dataset.kind==='u',o=cart.get().find(x=>x.id==cur.dataset.id);$('h2',form).textContent=$('h2',cur).textContent;$('.u',form).hidden=!u;$('.p',form).hidden=u;
  if(o){if(o.dose)form.dose.value=o.dose;if(!u)form.qty.value=o.qty;if([7,15,30,60].includes(o.days))form.days.value=o.days;else{form.days.value='x';form.other.value=o.days}}calc();dlg.showModal()};
form.oninput=calc;form.onsubmit=e=>{if(e.submitter?.value==='cancel')return;e.preventDefault();const v=read();if(!(v.days>=1&&v.days<=180))return fail(form,'Days must be between 1 and 180.');if(!(v.qty>=1&&(v.u||v.qty<=50)))return fail(form,'Packs must be between 1 and 50.');
  const c=cart.get().filter(x=>x.id!==v.id);c.push({id:v.id,dose:v.dose,days:v.days,qty:v.qty});cart.set(c);mark();dlg.close();toast('Added to basket')};
addEventListener('pageshow',mark);mark();
