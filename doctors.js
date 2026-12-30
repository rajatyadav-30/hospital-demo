const go=filter($$('.doc'),(r,v)=>{const ok=words(r,v.q)&&(!v.dept||r.dataset.dept===v.dept)&&(!v.mode||r.dataset.modes.split(' ').includes(v.mode))&&(!v.day||r.dataset.days.split(' ').includes(v.day));
  const a=$('[data-book]',r);a.href=a.href.replace(/&mode=.*/,'')+(v.mode?'&mode='+v.mode:'');return ok},['doctor','doctors']);go();
