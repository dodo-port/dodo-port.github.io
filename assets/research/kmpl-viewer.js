(() => {
  const data = window.KMPL_RUN;
  if (!data) { document.querySelector('#source').textContent = '궤적 데이터를 읽지 못했습니다.'; return; }
  const get = id => document.getElementById(id);
  const canvas = get('scene'), ctx = canvas.getContext('2d');
  const run = get('run'), vehicle = get('vehicle'), step = get('step'), play = get('play');
  const maxStep = data.runs[0].frames.length - 1;
  const n = data.goals.length;
  const colors = ['#8db6ff', '#65e2ac', '#ff8288', '#ffb35c'];
  const center = data.size.map(x => x / 2);
  let yaw = -0.66, pitch = 0.58, zoom = 1, timer = null, pointer = null;
  let width, height, fullWidth, fullHeight, scale;
  step.max = maxStep;
  step.value = maxStep;
  for (let i = 0; i < n; i++) vehicle.add(new Option('UAV ' + (i + 1), i));

  function project([x,y,z]) {
    const dx = x-center[0], dy = y-center[1], dz = z-center[2];
    const across = Math.cos(yaw)*dx - Math.sin(yaw)*dy;
    const away = Math.sin(yaw)*dx + Math.cos(yaw)*dy;
    return [width/2 + across*scale, height/2 + (away*Math.sin(pitch)-dz*Math.cos(pitch))*scale,
      away*Math.cos(pitch)+dz*Math.sin(pitch)];
  }

  function line(points, color, weight) {
    ctx.beginPath();
    points.forEach((p,i) => { const [x,y] = project(p); if(i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
    ctx.strokeStyle = color; ctx.lineWidth = weight; ctx.stroke();
  }

  function dot(point, radius, color, outline) {
    const [x,y] = project(point);
    ctx.beginPath(); ctx.arc(x,y,radius,0,Math.PI*2);
    ctx.fillStyle = color; ctx.fill();
    if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = 1; ctx.stroke(); }
  }

  function drawRun(k) {
    const chosen = +vehicle.value, t = +step.value;
    const {name,frames,state} = data.runs[k];
    const [sx,sy,sz] = data.size;
    scale = Math.min(width,height*1.6) * zoom / (Math.hypot(sx,sy,sz)*1.07);
    for(let i=0;i<=8;i++) {
      line([[sx*i/8,0,0],[sx*i/8,sy,0]], '#23344c', 1);
      line([[0,sy*i/8,0],[sx,sy*i/8,0]], '#23344c', 1);
    }
    if(get('obstacles').checked) {
      const sorted = data.obstacles.slice().sort((a,b) => project(a)[2]-project(b)[2]);
      for(const p of sorted) dot(p, Math.max(1,data.obstacleRadius*scale), '#a5b7cf18', '#99aacc28');
    }
    for(let i=0;i<n;i++){
      if(chosen>=0 && i!==chosen) continue;
      const path = frames.slice(0,t+1).map(frame=>frame[i]);
      const color = colors[state[t][i]];
      line(path, chosen>=0 ? color : color+'d0', chosen>=0?2.6:1.8);
      dot(data.goals[i],4,'#0a111e','#f9dd8e');
      dot(frames[t][i],chosen>=0?6:4,color,'#0a111e');
    }
    const arrived = state[t].filter(x=>x===1).length;
    ctx.textAlign='left';
    ctx.fillStyle='#eff4ff';ctx.font='700 17px system-ui,"Malgun Gothic",sans-serif';ctx.fillText(name,14,28);
    ctx.fillStyle='#65e2ac';ctx.font='700 15px system-ui,"Malgun Gothic",sans-serif';
    ctx.fillText('도달 '+arrived+' / '+n,14,50);
  }

  function draw() {
    if (!fullWidth || !fullHeight) return;
    const t = +step.value, chosen = +vehicle.value;
    const shown = run.value==='all' ? data.runs.map((_,k)=>k) : [+run.value];
    const across = fullWidth>=720, cols = across?shown.length:1, rows = across?1:shown.length;
    width = fullWidth/cols; height = fullHeight/rows;
    ctx.clearRect(0,0,fullWidth,fullHeight);
    shown.forEach((k,j) => {
      const x = across?j*width:0, y = across?0:j*height;
      ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
      drawRun(k);ctx.restore();
      if(j){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(across?x:fullWidth,across?fullHeight:y);ctx.strokeStyle='#344259';ctx.lineWidth=1;ctx.stroke();}
    });
    get('stepText').value = (t*data.dt).toFixed(1) + ' / ' + (maxStep*data.dt).toFixed(1) + '초';
    const label = ['비행 중','도달','장애물 접촉','공간 이탈'];
    get('stats').textContent = shown.map(k => {
      const {name,state} = data.runs[k], s = state[t];
      if(chosen>=0) return name+': UAV '+(chosen+1)+' '+label[s[chosen]];
      const c = q => s.filter(x=>x===q).length;
      return name+': 도달 '+c(1)+', 접촉 '+c(2)+', 이탈 '+c(3)+', 비행 중 '+c(0);
    }).join('  |  ');
  }

  function resize(){
    const bounds = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio,2);
    fullWidth = bounds.width; fullHeight = bounds.height;
    canvas.width = Math.round(fullWidth*dpr);canvas.height = Math.round(fullHeight*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);draw();
  }
  function rotate(dx,dy){
    yaw += dx; pitch = Math.max(-1.52,Math.min(1.57,pitch+dy)); draw();
  }
  function magnify(factor){zoom=Math.max(.6,Math.min(3.8,zoom*factor));draw();}
  function stop(){if(timer!==null) clearInterval(timer);timer=null;play.textContent='재생';}
  canvas.addEventListener('pointerdown', e=>{
    if(pointer || e.button!==0) return;
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e=>{
    if(pointer?.id!==e.pointerId) return;
    rotate((e.clientX-pointer.x)*.008,(e.clientY-pointer.y)*.008);
    pointer.x=e.clientX;pointer.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture', e=>{if(pointer?.id===e.pointerId)pointer=null;});
  canvas.addEventListener('wheel', e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.001));},{passive:false});
  canvas.addEventListener('keydown', e=>{
    if(e.key==='ArrowLeft') rotate(-.15,0);
    else if(e.key==='ArrowRight') rotate(.15,0);
    else if(e.key==='ArrowUp') rotate(0,-.15);
    else if(e.key==='ArrowDown') rotate(0,.15);
    else if(e.key==='+') magnify(1.15);
    else if(e.key==='-') magnify(1/1.15);
    else return;
    e.preventDefault();
  });
  get('zoomIn').onclick=()=>magnify(1.15);
  get('zoomOut').onclick=()=>magnify(1/1.15);
  get('top').onclick=()=>{yaw=0;pitch=Math.PI/2;draw();};
  get('reset').onclick=()=>{yaw=-.66;pitch=.58;zoom=1;draw();};
  play.onclick=()=>{
    if(timer!==null){stop();return;}
    if(+step.value>=maxStep)step.value=0;
    play.textContent='일시정지';
    timer=setInterval(()=>{step.value=Math.min(+step.value+2,maxStep);draw();if(+step.value===maxStep)stop();},40);
  };
  run.addEventListener('input',()=>canvas.classList.toggle('stack',run.value==='all'));
  for(const id of ['run','vehicle','obstacles','step']) get(id).addEventListener('input',draw);
  new ResizeObserver(resize).observe(canvas);
  resize();
})();
