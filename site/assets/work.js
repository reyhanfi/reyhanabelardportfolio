(() => {
  const $=s=>document.querySelector(s);
  const params=new URLSearchParams(location.search);
  const {items,filter,reduce}=window.folio;
  const aliases={postcard:'postcards',stage:'concert',events:'event'};
  const n=params.get('n');
  const key=params.has('p')?'p:'+params.get('p'):'n:'+(aliases[n]||n);
  const item=items.find(i=>i.key===key);
  if(!item){location.replace('portfolio.html');return}
  const source=params.get('filter');
  const group=source==='all'||source===item.type ? source : 'all';
  const collection=filter(group);
  const next=collection[(collection.indexOf(item)+1)%collection.length];
  const state=new URLSearchParams({view:params.get('view')==='grid'?'grid':'strip',filter:group,item:item.id,y:Number(params.get('y'))||0});
  $('.back').href='portfolio.html?'+state;
  $('.top nav a').href=$('.back').href;
  state.set('item',next.id);state.set('y',0);
  $('.following').href=next.url+'&'+state;
  $('.following').textContent='Next project \u2198 '+next.title;
  document.title=item.title+' \u2014 Reyhan Abelard';
  document.body.style.setProperty('--paper',item.paper);
  document.body.style.setProperty('--ink',item.ink);
  $('h1').textContent=item.title;
  $('.description h2').textContent=item.detail;
  const files=item.files;
  const chapters=[...new Set(files.map(f=>f.label).filter(name=>!/^REY[-_]/i.test(name)))];
  const display=s=>s.replace(/^Dddolan$/i,'DDDOLAN').replace(/^Pionir Faculty$/i,'PIONIR Faculty');
  function row(k,v) {
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=k;dd.textContent=v;$('dl').append(dt,dd);
  }
  row('Collection',group==='all'?(item.type==='experience'?'Experience':'Category'):group==='category'?'Category':'Experience');
  if(item.title.includes('2026'))row('Year','2026');
  if(files.length)row('Works',String(files.length).padStart(2,'0'));
  if(chapters.length===1)row('Chapter',display(chapters[0]));
  const media=$('.media'), viewer=$('.viewer'),stage=$('.stage');
  const [prev,after]=document.querySelectorAll('.controls button');
  let shown=files,active=0,origin,version=0,touch;
  function show(i) {
    if(i<0||i>=shown.length)return;
    const v=++version, m=shown[i], dir=Math.sign(i-active);
    active=i;
    stage.querySelector('video')?.pause();
    $('.controls span').textContent=(i+1)+' / '+shown.length;
    prev.disabled=i===0;after.disabled=i===shown.length-1;
    const el=document.createElement(m.kind==='video'?'video':'img');
    function reveal(){
      if(v!==version)return;
      const before=stage.lastElementChild;
      stage.replaceChildren(...(before?[before,el]:[el]));
      if(!reduce.matches && el.animate){
        const a=el.animate([{opacity:0,transform:'translateX('+dir*16+'px)'},{opacity:1,transform:'none'}],{duration:310,easing:'ease-out'});
        a.onfinish=()=>before?.remove();
      } else before?.remove();
    }
    if(m.kind==='video'){
      el.controls=true;el.playsInline=true;if(m.thumb)el.poster=m.thumb;
      el.src=m.full;reveal();return;
    }
    el.alt=item.title+' / '+display(m.label)+' / '+(i+1);el.src=m.full;
    if(!stage.firstChild){const small=new Image();small.src=m.thumb;small.alt='';stage.append(small)}
    el.decode().catch(()=>{el.src=m.thumb}).then(reveal);
  }
  prev.onclick=()=>show(active-1);after.onclick=()=>show(active+1);
  $('.viewer .dismiss').onclick=()=>viewer.close();
  viewer.onclose=()=>{version++;stage.querySelector('video')?.pause();stage.replaceChildren();origin?.focus({preventScroll:true})};
  viewer.onkeydown=e=>{
    if(e.target.tagName==='VIDEO')return;
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();show(active+(e.key==='ArrowRight'?1:-1))}
  };
  stage.ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null};
  stage.ontouchend=e=>{
    if(!touch||e.target.tagName==='VIDEO')return;
    const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
    if(Math.abs(dx)>Math.max(40,Math.abs(dy)*1.4))show(active-Math.sign(dx));
    touch=null;
  };
  let timer,recap,recapButton;
  function end(){
    clearTimeout(timer);
    recap?.remove();recap=null;
    if(recapButton)recapButton.textContent='Replay recap';
  }
  function play(){
    end();
    const targets=item.covers.filter(src=>shown.some(m=>m.thumb===src && m.kind==='photo'));
    if(targets.length<2) return;
    const tile=media.querySelector('.picture');
    recap=document.createElement('span');recap.className='recap';
    recap.setAttribute('aria-hidden','true');
    tile.append(recap);
    const shots=targets.map(src=>{const img=new Image();img.src=src;img.alt='';recap.append(img);return img});
    let i=0;
    function frame(){
      if(i>=shots.length){end();return}
      shots.forEach((img,j)=>img.classList.toggle('visible',i===j));
      i++;
      recapButton.textContent=reduce.matches ? (i===shots.length?'End recap':'Next frame'):'Skip recap';
      if(!reduce.matches)timer=setTimeout(frame,1700/shots.length);
    }
    recapButton.onclick=()=>{if(!recap)play();else if(reduce.matches)frame();else end()};
    frame();
  }
  function render(chapter){
    end();
    shown=chapter?files.filter(f=>f.label===chapter):files;
    media.replaceChildren();
    for(const b of document.querySelectorAll('.chapters [data-chapter]'))b.setAttribute('aria-pressed',b.dataset.chapter===chapter);
    if(recapButton)recapButton.hidden=!!chapter;
    if(!shown.length){
      const img=new Image();img.src=item.covers[0];img.alt=item.title+' / cover study';
      const p=document.createElement('p');p.textContent='Collection coming soon.';
      media.append(img,p);return;
    }
    shown.forEach((m,i)=>{
      const b=document.createElement('button');b.className='picture';
      b.setAttribute('aria-label','Open '+item.title+' / '+display(m.label)+' / '+(i+1));
      const img=new Image();img.alt='';img.loading=i<3?'eager':'lazy';
      img.src=m.thumb||item.covers[0];
      img.onerror=()=>{img.onerror=null;img.remove();b.textContent='Preview unavailable'};
      b.append(img);
      if(m.kind==='video')b.classList.add('video');
      b.onclick=()=>{end();origin=b;viewer.showModal();show(i)};
      media.append(b);
    });
  }
  if(chapters.length>1){
    for(const chapter of ['',...chapters]){
      const b=document.createElement('button');b.dataset.chapter=chapter;b.textContent=display(chapter)||'All';
      b.onclick=()=>render(chapter);$('.chapters').append(b);
    }
  }
  if(files.filter(m=>m.kind==='photo').length>1){
    recapButton=document.createElement('button');recapButton.className='replay';recapButton.textContent='Replay recap';
    recapButton.onclick=play;$('.chapters').append(recapButton);
  }
  render('');
  if(recapButton&&!reduce.matches)play();
  reduce.addEventListener('change',end);
  window.addEventListener('pagehide',end);
})();
