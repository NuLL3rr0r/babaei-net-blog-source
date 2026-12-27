(() => {
  const field = byId('field');
  if (!field) return;
  const levels = {
    low:   {fps:15, ratio:0.75, step:28, grid:18},
    high:  {fps:30, ratio:1.25, step:20, grid:36},
    ultra: {fps:50, ratio:2, step:16, grid:56}
  };
  let visible = true, frame = 0, previous = 0, slow = 0, autoLow = false;
  let canvas, renderer, lost = false, pointer = 0, drift = 0;
  let width, height, level;
  const glyphs = Array.from('01100110ABCDEF∑∫πλΔΩ±×≠÷∞');
  // Draw rain once per frame to a bounded texture. The mesh itself is displaced on the GPU.
  function gpu(surface, ink) {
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
      out vec2 uv;
      void main(){
        vec2 p=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
        uv=vec2(p.x,1.-p.y);
        gl_Position=vec4(p*2.-1.,0.,1.);
      }`,`uniform sampler2D ink; in vec2 uv; out vec4 color;
      void main(){color=texture(ink,uv);}`);
    const mesh = program(`
      uniform float t,xShift,n;
      out float intensity;
      void main(){
        // Two edges per lattice point. Project a pair of travelling waves toward a low horizon.
        float i=float(gl_VertexID/4);
        vec2 p=vec2(mod(i,n),floor(i/n));
        if(gl_VertexID%4==1)p.x++;
        if(gl_VertexID%4==3)p.y++;
        float x=p.x/n*2.-1., z=p.y/n;
        float y=.18*sin(x*6.+t)*cos(z*5.+t*.4)+.09*sin(z*9.-t);
        gl_Position=vec4(x*1.9+xShift*z,-1.13+z*.8+y,0.,1.+z*.65);
        intensity=.38*(1.-z);
      }`,`in float intensity; out vec4 color;
      void main(){color=vec4(.15,1.,.61,intensity);}`);
    const time = gl.getUniformLocation(mesh,'t'), shift = gl.getUniformLocation(mesh,'xShift');
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.viewport(0,0,surface.width,surface.height);
    gl.useProgram(mesh);
    gl.uniform1f(gl.getUniformLocation(mesh,'n'),level.grid);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    function contextLost() { lost=true; refresh(); }
    surface.addEventListener('webglcontextlost',contextLost);
    return {
      draw(t) {
        gl.disable(gl.BLEND);
        gl.useProgram(rain);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,ink);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.BLEND);
        gl.useProgram(mesh);
        gl.uniform1f(time,t*.45);
        gl.uniform1f(shift,drift*.1);
        gl.drawArrays(gl.LINES,0,level.grid*level.grid*4);
      },
      release() {
        surface.removeEventListener('webglcontextlost',contextLost);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }
  function refresh() {
    cancelAnimationFrame(frame);
    renderer?.release();
    renderer = null;
    field.replaceChildren();
    previous = slow = 0;
    field.parentElement.classList.toggle('paused', !visible || document.hidden);
    if (!visible || document.hidden || state.theme !== 'matrix' ||
        document.documentElement.dataset.animate !== 'yes') return;
    width = field.clientWidth;
    height = field.clientHeight;
    if (!width || !height) return;
    level = levels[state.quality] || (autoLow || width<760 || navigator.connection?.saveData ? levels.low : levels.high);
    const ratio = Math.min(level.ratio,devicePixelRatio,2048/width,900/height);
    const ink = document.createElement('canvas');
    ink.width = Math.ceil(width*ratio);
    ink.height = Math.ceil(height*ratio);
    const context = ink.getContext('2d');
    if (!context) return;
    context.scale(ratio,ratio);
    context.font = '14px monospace';
    canvas = ink.cloneNode();
    if (!lost && level !== levels.low) {
      try { renderer = gpu(canvas,ink); } catch { lost=true; }
    }
    field.append(renderer ? canvas : ink);
    const tail = level===levels.low ? 7 : 13;
    function draw(now) {
      const elapsed = now-previous;
      if (previous && elapsed < 1000/level.fps-1) {
        frame = requestAnimationFrame(draw);
        return;
      }
      if (previous && state.quality==='auto' && level!==levels.low) {
        slow = elapsed>70 ? slow+1 : Math.max(0,slow-1);
        if (slow>10) { autoLow=true; refresh(); return; }
      }
      previous=now;
      const t=now*.001;
      drift+=(pointer-drift)*.08;
      context.clearRect(0,0,width,height);
      for (let i=0;i<width/level.step;i++) {
        const y=(i*173+t*(25+i%7*5))%(height+tail*17);
        for (let j=0;j<tail;j++) {
          context.fillStyle=j?'#27dd85':'#acffcd';
          context.globalAlpha=(1-j/tail)*.55;
          context.fillText(glyphs[(i*17+j*7+Math.floor(t*1.5))%glyphs.length],i*level.step+drift*6,y-j*17);
        }
      }
      renderer?.draw(t);
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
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
