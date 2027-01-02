(() => {
  const field = byId('field');
  if (!field) return;
  const levels = {
    low:   {fps:15, ratio:1.5, step:19, grid:0},
    high:  {fps:30, ratio:2, step:16, grid:36},
    ultra: {fps:50, ratio:2, step:14, grid:56}
  };
  const random = (min,max) => min + Math.random()*(max-min);
  const alphabet = '0123456789ABCDEFHKMNRSTXYZ+=<>:*/';
  // Half-width katakana strokes on an 8 × 12 grid. Keep the narrow silhouettes
  // even on systems without a Japanese font.
  const kana = {
    ｱ:'M0 1H8L5 5M4 4V7L1 11', ｲ:'M8 0L4 5L0 7M5 4V12',
    ｳ:'M4 0V2M0 6V2H8L7 8L3 12', ｴ:'M1 2H7M4 2V10M0 10H8',
    ｵ:'M0 3H8M5 0V11H3M5 3L0 9', ｶ:'M0 3H8L7 11H5M4 0L3 7L0 11',
    ｷ:'M0 3L7 2M0 8L8 6M3 0L5 12', ｸ:'M3 0L0 5M2 2H8L6 8L2 12',
    ｹ:'M2 0L0 6M1 3H8M6 3L5 9L2 12', ｺ:'M0 2H8V10H0',
    ｻ:'M0 3H8M2 0V7M6 0V8L3 12', ｼ:'M1 0L4 2M0 4L3 6M1 11L5 9L8 4',
    ｽ:'M0 1H7L4 7L0 11M4 7L8 11', ﾀ:'M3 0L0 5M2 2H8L6 8L1 12M2 5L6 8',
    ﾁ:'M1 2L7 0M0 5H8M5 1V8L2 12', ﾂ:'M0 3L1 6M3 2L4 5M8 2L6 9L2 12',
    ﾃ:'M1 1H7M0 5H8M5 5L4 9L1 12', ﾅ:'M0 4H8M5 0V7L2 12',
    ﾇ:'M0 1H7L5 7L0 12M1 4L8 11', ﾊ:'M2 2L0 10M5 2L8 10',
    ﾎ:'M0 3H8M4 0V11H2M2 6L0 10M6 6L8 10', ﾏ:'M0 2H8L4 8M1 5L6 11',
    ﾐ:'M1 1L7 3M1 5L6 7M0 9L7 12', ﾒ:'M7 0L4 7L0 11M1 3L8 10',
    ﾓ:'M1 1H7M0 5H8M3 1V10L4 11H8', ﾖ:'M0 1H8V11H0M1 6H8',
    ﾗ:'M1 1H7M0 4H8L6 9L2 12', ﾘ:'M1 0V7M7 0V8L3 12',
    ﾜ:'M0 6V1H8L7 8L3 12', ﾝ:'M0 1L3 4M0 11L5 8L8 3'
  };
  const strokes = Object.values(kana).map(path => new Path2D(path));
  const count = alphabet.length + strokes.length;
  const pick = () => Math.floor(Math.random()*count);
  const maxLength = 21;

  // Rasterize once at backing resolution. Both renderers copy whole pixels
  // from the same three rows (tail, luminous tip, occasional white tip).
  function makeAtlas(size) {
    const sheet = document.createElement('canvas');
    sheet.width = count*size;
    sheet.height = 3*size;
    const ctx = sheet.getContext('2d');
    if (!ctx) return;
    const scale = size/18;
    ctx.font = 'bold '+Math.round(15*scale)+'px monospace';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#24ff74';
    ['#29ee74','#67ff96','#e1ffed'].forEach((color,row) => {
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.shadowBlur = row ? 3*scale : 0;
      for (let i=0;i<alphabet.length;i++)
        ctx.fillText(alphabet[i],(i+.5)*size,row*size+Math.round(14*scale));
      strokes.forEach((path,i) => {
        ctx.save();
        ctx.translate((alphabet.length+i+.5)*size+4*scale,row*size+3*scale);
        ctx.scale(-scale,scale);
        ctx.lineWidth = 1.45;
        ctx.stroke(path);
        ctx.restore();
      });
    });
    return sheet;
  }

  function spawn(stream) {
    stream.length = Math.floor(random(8,maxLength+1));
    stream.speed = random(34,80);
    stream.light = random(.56,1);
    stream.tip = Math.random()<.32 ? 2 : 1;
    stream.mutation = random(.7,2.8);
    for (let j=0;j<stream.length;j++) {
      stream.glyph[j] = pick();
      stream.alpha[j] = j === 0 ? .7+.3*stream.light :
        stream.light * random(.83,1) * Math.pow(1-j/stream.length,1.12);
    }
  }

  function advance(stream,dt,height) {
    stream.y += stream.speed*dt;
    if (stream.y > height+stream.length*18) {
      spawn(stream);
      stream.y = -random(10,95);
    }
    stream.mutation -= dt;
    if (stream.mutation <= 0) {
      stream.glyph[Math.floor(random(0,stream.length))] = pick();
      stream.mutation = random(1.2,3.8);
    }
  }

  function paint2D(ctx,sheet,size,batch,used) {
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    for (let i=0;i<used;i+=4) {
      const tile = batch[i+2];
      ctx.globalAlpha = batch[i+3];
      ctx.drawImage(sheet,(tile%count)*size,Math.floor(tile/count)*size,size,size,
        batch[i],batch[i+1],size,size);
    }
  }

  // Upload the atlas once. Each instance needs only x, y, tile and opacity.
  function gpu(surface) {
    const gl = surface.getContext('webgl2',{alpha:true,antialias:false,depth:false});
    if (!gl) return;
    function program(vertex,fragment) {
      const p = gl.createProgram();
      for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+source);
        gl.compileShader(shader);
        gl.attachShader(p,shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      return p;
    }
    const rain = program(`
      layout(location=0) in vec4 glyph;
      uniform vec2 resolution;
      uniform float size, columns;
      out vec2 uv;
      out float alpha;
      void main(){
        vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2);
        vec2 tile=vec2(mod(glyph.z,columns),floor(glyph.z/columns));
        uv=(tile+corner)/vec2(columns,3.);
        alpha=glyph.w;
        vec2 p=(glyph.xy+corner*size)/resolution;
        gl_Position=vec4(p*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      }`,`uniform sampler2D ink; in vec2 uv; in float alpha; out vec4 color;
      void main(){color=texture(ink,uv)*alpha;}`);
    const mesh = program(`
      uniform float t,xShift,n;
      out float intensity;
      void main(){
        float i=float(gl_VertexID/4);
        vec2 p=vec2(mod(i,n),floor(i/n));
        // Connect opposite diagonals rather than drawing horizontal scanlines.
        if(gl_VertexID%4==1 || gl_VertexID%4==2)p.x++;
        if(gl_VertexID%2==1)p.y++;
        // Space rows monotonically in screen space. A shared travelling
        // wave bends them without folding adjacent rows onto each other.
        float z=p.y/(n*.5);
        float x=((p.x/n*2.-1.)*1.9+xShift*z)/(1.+z*.65);
        float y=-1.05+z*.82+.08*sin(x*6.+t)+.04*sin(x*10.-t+z*2.);
        gl_Position=vec4(x,y,0.,1.);
        intensity=.38*(1.-z);
      }`,`in float intensity; out vec4 color;
      void main(){color=vec4(.15,1.,.61,1.)*intensity;}`);
    const time = gl.getUniformLocation(mesh,'t'), shift = gl.getUniformLocation(mesh,'xShift');
    const density = gl.getUniformLocation(mesh,'n');
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
    gl.vertexAttribDivisor(0,1);
    gl.bindVertexArray(null);
    function contextLost() { lost=true; refresh(); }
    surface.addEventListener('webglcontextlost',contextLost);
    return {
      resize(sheet,size,batch) {
        gl.viewport(0,0,surface.width,surface.height);
        gl.bufferData(gl.ARRAY_BUFFER,batch.byteLength,gl.DYNAMIC_DRAW);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
        gl.useProgram(rain);
        gl.uniform2f(gl.getUniformLocation(rain,'resolution'),surface.width,surface.height);
        gl.uniform1f(gl.getUniformLocation(rain,'columns'),count);
        gl.uniform1f(gl.getUniformLocation(rain,'size'),size);
      },
      draw(batch,used) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.BLEND);
        gl.useProgram(mesh);
        gl.uniform1f(time,phase);
        gl.uniform1f(shift,drift*.1);
        gl.uniform1f(density,level.grid);
        gl.drawArrays(gl.LINES,0,level.grid*level.grid*2);
        if (!used) return;
        gl.enable(gl.BLEND);
        gl.useProgram(rain);
        gl.bindVertexArray(vao);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,batch,0,used);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,used/4);
        gl.bindVertexArray(null);
      },
      release() {
        surface.removeEventListener('webglcontextlost',contextLost);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }

  let visible = true, lost = false, autoLow = false;
  let frame, previous, deadline, slow, phase = 0, pointer = 0, drift = 0;
  let canvas, renderer, ctx, sheet, size, batch, level, width, height, dpr;
  const streams = [];

  function draw(now) {
    if (devicePixelRatio !== dpr) { refresh(); return; }
    frame = requestAnimationFrame(draw);
    if (now < deadline-.5) return;
    const elapsed = Math.max(0,now-previous);
    const interval = 1000/level.fps;
    // Carry fractional frame time across refreshes, but never replay missed frames.
    deadline = Math.max(deadline+interval,now+interval*.5);
    const dt = Math.min(elapsed,100)*.001;
    previous = now;
    if (state.quality==='auto' && level!==levels.low) {
      slow = elapsed>70 ? slow+1 : Math.max(0,slow-1);
      if (slow>10) { autoLow=true; refresh(); return; }
    }
    phase = (phase+dt*.45)%(2*Math.PI);
    drift += (pointer-drift)*(1-Math.exp(-dt*3));
    let used = 0;
    for (const stream of streams) {
      advance(stream,dt,height);
      const x = Math.round((stream.x+drift*4)*canvas.width/width-size/2);
      const head = Math.round(stream.y*canvas.height/height-size/2);
      for (let j=0;j<stream.length;j++) {
        const y = head-j*size;
        if (y <= -size) break;
        if (y >= canvas.height) continue;
        batch[used++] = x;
        batch[used++] = y;
        batch[used++] = stream.glyph[j]+(j===0 ? stream.tip*count : 0);
        batch[used++] = stream.alpha[j];
      }
    }
    if (renderer) renderer.draw(batch,used);
    else paint2D(ctx,sheet,size,batch,used);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    const paused = !visible || document.hidden;
    field.parentElement.classList.toggle('paused',paused);
    if (state.theme !== 'matrix' || document.documentElement.dataset.animate !== 'yes') {
      renderer?.release();
      renderer = canvas = ctx = null;
      field.replaceChildren();
      return;
    }
    if (paused) return;
    width = field.clientWidth;
    height = field.clientHeight;
    if (!width || !height) return;
    level = levels[state.quality] || (autoLow || width<760 || navigator.connection?.saveData ? levels.low : levels.high);
    dpr = devicePixelRatio;
    const ratio = Math.min(level.ratio,dpr,3072/width,900/height);
    const nextSize = Math.max(1,Math.round(18*ratio));
    if (nextSize!==size) {
      size = nextSize;
      sheet = makeAtlas(size);
    }
    if (!sheet) return;
    const columns = Math.max(1,Math.floor(width/level.step));
    // Keep existing streams on resize and tab restoration. New columns start
    // partway through independent falls, so there is no initial curtain.
    const resized = streams.length!==columns;
    if (resized) {
      streams.length = Math.min(columns,streams.length);
      while (streams.length<columns) {
        const stream = {glyph:new Uint8Array(maxLength),alpha:new Float32Array(maxLength)};
        spawn(stream);
        stream.y = random(0,height+stream.length*18);
        streams.push(stream);
      }
      batch = new Float32Array(columns*maxLength*4);
    }
    streams.forEach((s,i) => { s.x = (i+.5)*width/columns; });
    const useGPU = !lost && level!==levels.low;
    const w = Math.round(width*ratio), h = Math.round(height*ratio);
    const replace = !canvas || !!renderer !== useGPU;
    if (replace) {
      renderer?.release();
      renderer = null;
      canvas = document.createElement('canvas');
      if (useGPU) {
        try { renderer = gpu(canvas); } catch { lost=true; }
        if (!renderer) {
          lost = true;
          canvas = document.createElement('canvas');
        }
      }
      ctx = renderer ? null : canvas.getContext('2d');
      field.replaceChildren(canvas);
    }
    if (!ctx && !renderer) return;
    if (replace || resized || canvas.width!==w || canvas.height!==h) {
      canvas.width = w;
      canvas.height = h;
      renderer?.resize(sheet,size,batch);
    }
    slow = 0;
    previous = deadline = performance.now();
    frame = requestAnimationFrame(draw);
  }
  field.parentElement.onpointermove = event => { pointer=event.clientX/innerWidth*2-1; };
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => {
    if (visible !== entry.isIntersecting) { visible=entry.isIntersecting; refresh(); }
  }).observe(field);
  else window.addEventListener('scroll', () => {
    const shown=field.getBoundingClientRect().bottom>0;
    if (shown!==visible) { visible=shown; refresh(); }
  },{passive:true});
  if ('ResizeObserver' in window) new ResizeObserver(refresh).observe(field);
  else window.addEventListener('resize',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('displaychange',refresh);
  refresh();
})();
