(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const { reduce, filter } = window.folio;
  const root=$('main'), strip=$('.strip'), grid=$('.grid'), list=$('.list');
  const canvas=$('canvas'), ctx=canvas.getContext('2d'), frame=$('.cursor-frame');
  const current=$('.current'), query=new URLSearchParams(location.search);
  let group=['experience','category'].includes(query.get('filter')) ? query.get('filter') : 'all';
  let mode=query.get('view')==='grid'?'grid':'strip';
  let items=filter(group);
  let position=Math.max(0,items.findIndex(i=>i.id===query.get('item')));
  let target=position, active=-1, energy=0, lastTime=0, raf=0, wheelTimer, wheelActive=false;
  let changing=false, previewFrom=0;
  let W,H,cw,ch,gap,dpr, drag, previewTimer, previewIndex=0, previewStart=0;
  const cache=new Map(), colors=new WeakMap();
  const wrap=n=>((n%items.length)+items.length)%items.length;
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  const ease='cubic-bezier(.22,1,.36,1)';
  const validImage=img=>img.complete && img.naturalWidth;
  function animate(el,frames,duration,delay=0) {
    if(reduce.matches || !el.animate) return;
    return el.animate(frames,{duration,delay,easing:ease,fill:'backwards'});
  }
  function schedule(){
    if(!raf && !changing && mode==='strip' && !document.hidden) raf=requestAnimationFrame(tick);
  }
  function picture(src) {
    if(!cache.has(src)){
      const img=new Image();
      img.decoding='async';
      img.onload=schedule;
      img.src=src;
      cache.set(src,img);
    }
    return cache.get(src);
  }
  // Static grain never needs to run in the frame loop.
  const grain=document.createElement('div'), tile=document.createElement('canvas');
  tile.width=tile.height=160;
  const noise=tile.getContext('2d'), pixels=noise.createImageData(160,160);
  for(let n=0;n<pixels.data.length;n+=4) {
    pixels.data[n]=pixels.data[n+1]=pixels.data[n+2]=Math.random()*255;
    pixels.data[n+3]=255;
  }
  noise.putImageData(pixels,0,0);
  grain.className='grain';
  grain.style.backgroundImage='url('+tile.toDataURL()+')';
  document.body.append(grain);

  function resize() {
    W=root.clientWidth;
    const css=getComputedStyle(frame);
    cw=parseFloat(css.width)-12;
    ch=parseFloat(css.height)-12;
    gap=parseFloat(getComputedStyle(strip).getPropertyValue('--gap'));
    if(!matchMedia('(max-width:767px)').matches) gap=innerWidth*.0188;
    dpr=Math.min(devicePixelRatio,2);
    H=Math.ceil(ch*1.84);
    canvas.width=Math.round(W*dpr);
    canvas.height=Math.round(H*dpr);
    canvas.style.height=H+'px';
    ctx.setTransform(dpr,0,0,dpr,0,0);
    schedule();
  }
  // Color planes are generated from local images without reading back their pixels.
  function separate(img) {
    if(colors.has(img)) return colors.get(img);
    const channels=['#f00','#0f0','#00f'].map(tint=>{
      const layer=document.createElement('canvas');
      layer.width=img.naturalWidth;
      layer.height=img.naturalHeight;
      const c=layer.getContext('2d');
      c.drawImage(img,0,0);
      c.globalCompositeOperation='multiply';
      c.fillStyle=tint;c.fillRect(0,0,layer.width,layer.height);
      return layer;
    });
    colors.set(img,channels);
    return channels;
  }
  // A screen-space lens keeps straight edges in the middle and curves the ends.
  function panel(img,left,width,height,opacity=1) {
    const ready=validImage(img);
    ctx.globalAlpha=opacity;
    if(!ready) {
      ctx.fillStyle='#33271f';ctx.fillRect(left,(H-height)/2,width,height);
      ctx.globalAlpha=1;return;
    }
    const iw=img.naturalWidth, ih=img.naturalHeight;
    const sw=Math.min(iw,ih*width/height), sh=Math.min(ih,iw*height/width);
    const sx=(iw-sw)/2, sy=(ih-sh)/2;
    const right=left+width;
    const bend=x=>reduce.matches ? 0 : Math.pow(Math.max(0,(Math.abs(x/W-.5)*2-.65)/.35),3.6);
    const centerStart=reduce.matches?0:W*.175,centerEnd=W-centerStart;
    function draw(a,b,amount) {
      if(b<=a) return;
      const h=height*(1+.54*amount), y=(H-h)/2;
      const x0=sx+(a-left)/width*sw, crop=(b-a)/width*sw;
      if(amount<.035){
        ctx.drawImage(img,x0,sy,crop,sh,a,y,b-a,h);
        return;
      }
      const planes=separate(img);
      const delta=(W<768?3:5+energy*3)*Math.sqrt(amount)*sw/width*Math.sign(a-W/2);
      for(let j=0;j<3;j++){
        ctx.globalCompositeOperation=j?'lighter':'source-over';
        const from=clamp(x0+delta*(j-1),0,iw-crop);
        ctx.drawImage(planes[j],from,sy,crop,sh,a,y,b-a,h);
      }
      ctx.globalCompositeOperation='source-over';
    }
    const x0=Math.max(0,left),x1=Math.min(W,right);
    draw(Math.max(x0,centerStart),Math.min(x1,centerEnd),0);

    function edge(a,b) {
      for(let x=a;x<b;){
        const end=Math.min(b,Math.floor(x*dpr+1.01)/dpr);
        draw(x,end,bend((x+end)/2));x=end;
      }
    }
    if(x0<centerStart) edge(x0,Math.min(x1,centerStart));
    if(x1>centerEnd) edge(Math.max(x0,centerEnd),x1);
    ctx.globalAlpha=1;
  }
  function render(now){
    ctx.clearRect(0,0,W,H);
    const scale=1-.19*energy, width=cw*scale,height=ch*scale,step=(cw+gap)*scale;
    const slots=Math.ceil(W/(2*step)+.5);
    for(let n=Math.round(position)-slots;n<=Math.round(position)+slots;n++){
      const left=W/2+(n-position)*step-width/2;
      if(left>=W || left+width<=0 || (items.length===1 && n!==0))continue;
      const item=items[wrap(n)], covers=item.covers;
      const focused=wrap(n)===active && !strip.classList.contains('moving');
      const cover=picture(covers[focused?previewFrom:0]);
      panel(cover,left,width,height);
      if(focused && previewIndex!==previewFrom){
        const preview=picture(covers[previewIndex]);
        if(validImage(preview)){
          const alpha=clamp((now-previewStart)/380,0,1);
          panel(preview,left,width,height,alpha);
          if(alpha<1)schedule();
          else previewFrom=previewIndex;
        }
      }
    }
  }
  function stopPreview(){
    clearTimeout(previewTimer);previewIndex=previewFrom=0;
  }
  function startPreview() {
    stopPreview();
    if(reduce.matches || mode!=='strip' || document.hidden || active<0)return;
    const covers=items[active].covers;
    if(covers.length<=1) return;
    let next=1;
    function cycle(){
      if(mode!=='strip'||document.hidden||strip.classList.contains('moving'))return;
      previewIndex=next;
      previewStart=performance.now();
      next=(next+1)%covers.length;
      picture(covers[next]);schedule();
      previewTimer=setTimeout(cycle,2600);
    }
    picture(covers[next]);
    previewTimer=setTimeout(cycle,3200);
  }
  function state(item) {
    return new URLSearchParams({filter:group,view:mode,item:item.id,y:Math.round(grid.scrollTop)});
  }
  function href(item){return item.url+'&'+state(item)}
  function save(item){
    try{history.replaceState(null,'','?'+state(item))}catch{}
  }
  function settle() {
    const index=wrap(Math.round(position));
    position=target=index;
    const changed=active!==index;
    const moving=strip.classList.contains('moving');
    active=index;
    strip.classList.remove('moving');
    const item=items[active];
    current.href=href(item);
    current.querySelector('strong').textContent=item.title;
    current.querySelector('span').textContent=item.detail;
    if(changed||moving){save(item);startPreview()}
  }
  function tick(now){
    raf=0;
    const dt=clamp(now-lastTime,1,48);lastTime=now;
    const distance=target-position;
    const held=drag && drag.moved;
    const moving=held||wheelActive||Math.abs(distance)>.002;
    if(reduce.matches) {
      energy=0;position=target=Math.round(target);
    }else{
      const desired=moving ? Math.min(1,Math.abs(distance)*1.6+(held ? .65 : wheelActive ? .35 : 0)) : 0;
      energy+=(desired-energy)*(1-Math.exp(-dt/(desired>energy?72:110)));
      position+=distance*(held ? 1 : 1-Math.exp(-dt/84));
    }
    if(!moving || reduce.matches) {
      if(active!==wrap(Math.round(position)) || strip.classList.contains('moving') || !Number.isInteger(position)) settle();
    }
    if(energy<.001)energy=0;
    strip.style.setProperty('--spread',(energy*(W<768?11:20)).toFixed(2)+'px');
    render(now);
    if((!held && Math.abs(position-target)>.0001)||energy>.001 && !held)schedule();
  }
  function move(to) {
    if(changing || items.length<2 || mode!=='strip')return;
    if(!strip.classList.contains('moving')){
      stopPreview();
      if(!reduce.matches)strip.classList.add('moving');
    }
    target=to;schedule();
  }
  function step(dir){
    clearTimeout(wheelTimer);wheelActive=false;move(Math.round(target)+dir);
  }
  function wheel(e) {
    if(changing||mode!=='strip'||e.ctrlKey||e.metaKey||$('dialog[open]')||drag)return;
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(!delta)return;
    e.preventDefault();
    const unit=[1,18,innerHeight][e.deltaMode]||1;
    const pixels=delta*unit;
    if(reduce.matches){
      if(!wheelActive)move(target+Math.sign(delta));
    }else{
      if((target-position)*delta<0)target=position;
      move(target+clamp(pixels/clamp(cw*.51,125,175),-2.3,2.3));
    }
    wheelActive=true;
    clearTimeout(wheelTimer);
    wheelTimer=setTimeout(()=>{wheelActive=false;move(Math.round(target))},105);
  }
  function openItem(item){
    save(item);location.href=href(item);
  }
  root.addEventListener('wheel',wheel,{passive:false});
  strip.onpointerdown=e=>{
    if(changing || !e.isPrimary || e.button!==0 || e.target.closest('a,button'))return;
    clearTimeout(wheelTimer);wheelActive=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,at:position,last:e.clientX,v:0,moved:false};
    strip.setPointerCapture(e.pointerId);
  };
  strip.onpointermove=e=>{
    if(!drag){
      const d=Math.abs(e.clientX-W/2);
      strip.style.cursor=Math.abs(e.clientY-frame.getBoundingClientRect().top-ch/2-6)<ch/2 && d<cw/2?'pointer':'grab';
      return;
    }
    if(drag.id!==e.pointerId)return;
    const delta=drag.x-e.clientX;
    if(!drag.moved && Math.abs(delta)<6)return;
    drag.moved=true;
    strip.style.cursor='grabbing';
    const dt=Math.max(8,e.timeStamp-drag.t);
    drag.v=.5*drag.v+.5*(drag.last-e.clientX)/dt;
    drag.t=e.timeStamp;drag.last=e.clientX;
    move(drag.at+delta/(cw+gap));
  };
  strip.onpointerup=e=>{
    if(!drag || e.pointerId!==drag.id)return;
    const start=drag;drag=null;strip.style.cursor='grab';
    if(start.moved){
      const v=e.timeStamp-start.t>90?0:start.v;
      move(Math.round(target+clamp(v*145/(cw+gap),-2,2)));return;
    }
    const box=frame.getBoundingClientRect();
    if(Math.abs(e.clientY-(box.top+box.height/2))>ch*.63)return;
    const off=Math.round((e.clientX-W/2)/(cw+gap));
    if(off)step(off);
    else if(!strip.classList.contains('moving'))openItem(items[active]);
  };
  strip.onpointercancel=()=>{drag=null;move(Math.round(target))};
  $('.prev').onclick=()=>step(-1);
  $('.next').onclick=()=>step(1);
  document.addEventListener('keydown',e=>{
    if(mode!=='strip'||$('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey)return;
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();step(e.key==='ArrowRight'?1:-1);
    }else if(e.key==='Enter' && e.target===document.body && active>=0)openItem(items[active]);
  });
  function buildGrid(){
    list.replaceChildren();
    for(const item of items){
      const a=document.createElement('a');
      a.className='card';a.href=href(item);
      a.innerHTML='<span class="cover"><img alt="" loading="lazy"><span class="cursor-frame"><i></i><i></i><i></i><i></i></span></span><span class="label"><strong></strong><small></small></span>';
      const img=a.querySelector('img');
      img.src=item.covers[0];
      a.querySelector('strong').textContent=item.title;
      a.querySelector('small').textContent=item.detail;
      let clock,alt;
      function start(){
        if(item.covers.length<2||reduce.matches||clock)return;
        let i=1;
        alt=new Image();alt.alt='';alt.className='alternate';
        img.after(alt);
        alt.onload=()=>{if(alt)alt.style.opacity='1'};
        alt.src=item.covers[i];
        clock=setInterval(()=>{i=(i+1)%item.covers.length;alt.src=item.covers[i]},1800);
      }
      function stop(){clearInterval(clock);clock=null;alt?.remove();alt=null}
      a.onpointerenter=e=>{if(e.pointerType==='mouse')start()};
      a.onfocus=start;
      a.onpointerleave=a.onblur=stop;
      a.onclick=()=>{stop();save(item);a.href=href(item)};
      a.stop=stop;list.append(a);
    }
  }
  function controls(){
    for(const el of document.querySelectorAll('[data-mode]'))el.setAttribute('aria-pressed',el.dataset.mode===mode);
    for(const el of document.querySelectorAll('[data-filter]'))el.setAttribute('aria-pressed',el.dataset.filter===group);
    root.dataset.view=mode;
  }
  let revision=0;
  async function change(toMode,toGroup,initial=false){
    const rev=++revision;
    const from=strip.hidden?grid:strip;
    changing=true;
    if(!initial)root.classList.add('ready');
    const keep=group===toGroup && !initial;
    const index=initial?position:keep?wrap(Math.round(position)):0;
    clearTimeout(wheelTimer);wheelActive=false;drag=null;
    cancelAnimationFrame(raf);raf=0;stopPreview();
    for(const card of list.children)card.stop();
    mode=toMode;group=toGroup;controls();
    if(!initial&&!reduce.matches){
      const leaving=animate(from,[{opacity:1,transform:'none',filter:'blur(0)'},{opacity:0,transform:from===grid?'translateY(-60px)':'scale(.81)',filter:'blur(6px)'}],280);
      if(leaving)await leaving.finished.catch(()=>{});
      if(rev!==revision)return;
    }
    changing=false;
    items=filter(group);
    active=-1;position=target=wrap(index);energy=0;
    strip.hidden=mode!=='strip';grid.hidden=mode!=='grid';
    strip.classList.remove('moving');
    if(mode==='strip'){
      resize();settle();render(performance.now());
      animate(strip,[{opacity:0,transform:'scale(.86)'},{opacity:1,transform:'none'}],560);
    }else{
      active=position;
      buildGrid();
      grid.scrollTop=initial?Number(query.get('y'))||0:0;
      save(items[active]);
      [...list.children].forEach((card,i)=>animate(card,[{opacity:0,transform:'translateY(38px)'},{opacity:1,transform:'none'}],480,Math.floor(i/2)*42));
    }
  }
  for(const btn of document.querySelectorAll('[data-filter]'))btn.onclick=()=>{if(group!==btn.dataset.filter)change(mode,btn.dataset.filter)};
  for(const btn of document.querySelectorAll('[data-mode]'))btn.onclick=()=>{if(mode!==btn.dataset.mode)change(btn.dataset.mode,group)};
  let scrolling;
  grid.onscroll=()=>{
    if(scrolling||reduce.matches)return;
    scrolling=requestAnimationFrame(()=>{
      scrolling=0;
      const amount=Math.min(.04,Math.abs(grid.scrollTop-(grid.lastY||0))*.001);
      grid.lastY=grid.scrollTop;
      list.style.transform='scale('+(1-amount)+')';
      clearTimeout(grid.rest);
      grid.rest=setTimeout(()=>list.style.transform='',100);
    });
  };
  window.addEventListener('resize',()=>{if(mode==='strip')resize()});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stopPreview();cancelAnimationFrame(raf);raf=0;for(const a of list.children)a.stop()}
    else {schedule();startPreview()}
  });
  reduce.addEventListener('change',()=>{stopPreview();schedule();startPreview()});
  change(mode,group,true);
})();
