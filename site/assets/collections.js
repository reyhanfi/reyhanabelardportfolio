(() => {
  const entries = [
    ['p:pionir','Pionir 2026','Event documentation',[34,17,6,10],'#d3dde2','#243750'],
    ['p:porsenigama','Porsenigama 2026','Sports photography',[7,4,2,0],'#271914','#ffd1a4'],
    ['p:farmasi','Farmasi Cup 2026','Photo & film',[],'#e4e9ac','#164132'],
    ['p:gamaband','Gamaband','Concert photography',[],'#e53e20','#240b11'],
    ['n:event','Events','Event photography',[],'#d1dce6','#153780'],
    ['n:concert','Stage','Live performances',[],'#291834','#fa9689'],
    ['n:sports','Sports','Sports photography',[],'#f9a527','#482921'],
    ['n:portrait','Portrait','Portrait photography',[],'#e7bfb8','#3d1618'],
    ['n:postcards','Postcards','Up to 50 seconds',[],'#6b8fb3','#fbf0d5'],
    ['n:film','Film','Over 50 seconds',[],'#e7d2b3','#ac351b']
  ];
  const media = window.PORTFOLIO_MEDIA || {};
  const items = entries.map(([key,title,detail,order,paper,ink],index)=>{
    const [param,id] = key.split(':');
    const files = media[key] || [];
    const photos = files.filter(m => m.thumb);
    const picks = [...new Set([...order.map(i=>photos[i]),...photos].filter(Boolean))].slice(0,4);
    return {key,id,title,detail,index,paper,ink,files,
      type:param==='p'?'experience':'category',
      url:'work.html?'+param+'='+id,
      covers:picks.length ? picks.map(m=>m.thumb) : ['assets/plates/'+id+'.svg']};
  });
  window.folio = {
    items, reduce:matchMedia('(prefers-reduced-motion: reduce)'),
    filter:f=>items.filter(item=>f==='all'||item.type===f)
  };
  const info = document.querySelector('.info');
  for (const button of document.querySelectorAll('[data-info]')) {
    button.onclick=()=>{
      const about=button.dataset.info==='about';
      info.querySelector('h2').textContent=about?'Reyhan Abelard':'Contacts';
      info.querySelector('p').textContent=about?'Photography & film in Yogyakarta, Indonesia. Events, sports, live performances and portraits.':'Bookings and collaborations';
      info.showModal();
    };
  }
  info.querySelector('.dismiss').onclick=()=>info.close();
  info.onclick=e=>{ if(e.target===info && !e.target.matches(':hover')) info.close(); };
})();
