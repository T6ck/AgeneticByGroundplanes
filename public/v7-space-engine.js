/* The V7 graph renderer, from the approved Groundplanes V7 specification
   (GroundplanesSite public/preview/v7/space.js), made into a factory so it
   draws this workspace instead of the specification's fixed vault:
     SpaceEngine.make(G, S).create(canvas, options)
   G: { N: records [{ id, name, kind, area, deg, hub, t, status }], L: links [{ a, b, kind, t }], AREAS: [{ id, name, hue, hueL }] }
   S: { areas: [area ids], p3, p2: positions (x, y, z per record), c3, c2: area centres }
   One WebGL program for records and one for links; positions are computed
   once by v7-space.js and kept. Everything else is unchanged from the
   specification. */
/* Agenetic spatial graph, V6.
   Records are point sprites shaded in the fragment shader: at a distance a flat disc, closer up
   a lit form whose shape says what the record is (a shallow lens for notes, a ring for sources,
   a faceted diamond for claims, a bevelled hexagon for agents). Light comes from one direction,
   colour moves from silver near to graphite far, so depth is read from shading, not from glow.
   Links are screen-space ribbons with analytic antialiasing, a fraction of a pixel to a pixel
   and a half wide, thinner and dimmer with distance. Links inside an area bow gently toward the
   area; links between areas lean toward both area centres without collapsing into one cable.
   The camera is a critically damped spring: direct while dragging, continuous after. */
(function(){
function make(G,S){const N=G.N,L=G.L,NN=N.length;
const idx=new Map(N.map((n,i)=>[n.id,i]));const AI=new Map(S.areas.map((a,i)=>[a,i]));
const adj=N.map(()=>[]);L.forEach((l,k)=>{const a=idx.get(l.a),b=idx.get(l.b);adj[a].push([b,k]);adj[b].push([a,k])});
const SHAPE={file:0,source:1,claim:2,agent:3,task:4,model:5,passage:6};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const QUALITY={low:{dpr:1,shade:99,seg:[1,4]},standard:{dpr:1.5,shade:5,seg:[3,8]},high:{dpr:2,shade:4,seg:[4,12]}};
const M={persp(f,a,n,fa){const t=1/Math.tan(f/2);return [t/a,0,0,0,0,t,0,0,0,0,(fa+n)/(n-fa),-1,0,0,2*fa*n/(n-fa),0]},
 ortho(l,r,b,t,n,f){return [2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]},
 look(e,c,u){let z=[e[0]-c[0],e[1]-c[1],e[2]-c[2]];let l=Math.hypot(...z);z=z.map(v=>v/l);let x=[u[1]*z[2]-u[2]*z[1],u[2]*z[0]-u[0]*z[2],u[0]*z[1]-u[1]*z[0]];l=Math.hypot(...x);x=x.map(v=>v/l);const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];
  return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-(x[0]*e[0]+x[1]*e[1]+x[2]*e[2]),-(y[0]*e[0]+y[1]*e[1]+y[2]*e[2]),-(z[0]*e[0]+z[1]*e[1]+z[2]*e[2]),1]},
 mul(a,b){const o=new Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o}};

const VSN=`attribute vec3 aP;attribute float aS;attribute float aK;attribute vec3 aC;attribute float aT;attribute float aH;
uniform mat4 uM;uniform float uPx;uniform float uPersp;uniform float uT;uniform float uT0;uniform float uSel;uniform vec2 uFog;
varying float vK;varying vec3 vC;varying float vA;varying float vSz;varying float vNew;varying float vH;varying float vD;
void main(){vec4 c=uM*vec4(aP,1.);gl_Position=c;float w=mix(1.,c.w,uPersp);
 float vis=uT<0.?1.:clamp((uT-aT+1.)/2.,0.,1.);float nw=uT<0.?0.:step(0.,uT-aT)*(1.-clamp((uT-aT)/7.,0.,1.));
 float ctx=(uT0>=0.&&aT<uT0)?.32:1.;
 float d=uPersp>.5?smoothstep(uFog.x,uFog.y,c.w):0.;vD=d;
 float hl=aH>1.5?1.:aH>.5?1.:(uSel>.5?.42:1.);
 vSz=max(1.5,aS*uPx/w*(1.+.3*nw)*(aH>1.5?1.45:1.)*mix(1.,.82,d));gl_PointSize=vSz+3.;
 vK=aK;vC=aC*mix(1.,.55,d);vA=vis*hl*ctx*mix(1.,.7,d);vNew=nw;vH=aH;}`;
const FSN=`precision mediump float;varying float vK;varying vec3 vC;varying float vA;varying float vSz;varying float vNew;varying float vH;varying float vD;
uniform vec3 uRing;uniform float uShade;uniform float uLight;uniform vec3 uBg;
float sdHex(vec2 p){p=abs(p);return max(p.x*.866+p.y*.5,p.y)-.8;}
float sdBox(vec2 p,float b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
/* V7 marks: flat machined chips. No spherical shading: a matte face, a lit bevel on the edge
   facing the light, an inset line that gives each kind its own silhouette up close. */
void main(){vec2 p=(gl_PointCoord*2.-1.)*(vSz+3.)/vSz;p.y=-p.y;float r=length(p);float aa=2.2/vSz;float k=floor(vK+.5);float d;float inset=1.;
 if(k<.5){d=r-.86;inset=abs(r-.5)-.035;}                                   /* note: plate with one inner ring */
 else if(k<1.5){d=abs(r-.66)-.2;inset=1.;}                                 /* source: open ring */
 else if(k<2.5){d=abs(p.x)+abs(p.y)-.92;inset=1.;}                         /* passage: small diamond */
 else if(k<3.5){d=sdHex(p);inset=abs(sdHex(p*1.55))-.05;}                  /* claim: hexagon with inner hexagon */
 else if(k<4.5){d=abs(sdBox(p,.74,.22))-.13;inset=1.;}                     /* agent: rounded open frame */
 else if(k<5.5){d=sdBox(p,.76,.2);inset=abs(p.y+.02)-.04+step(.42,abs(p.x));}/* task: tile with a rule */
 else if(k<6.5){d=min(abs(r-.78)-.1,r-.34);inset=1.;}                      /* model: ring and core */
 else{d=r-.6;}
 float a=1.-smoothstep(-aa,aa,d);
 float detail=smoothstep(uShade,uShade*2.2,vSz);
 vec2 g=p/max(r,.001);float lit=dot(g,normalize(vec2(-.6,.8)));
 float bevel=smoothstep(-.24,-.02,d)*detail;
 vec3 col=vC*(.9+.06*p.y*detail);
 col+=bevel*max(lit,0.)*.34*uLight;col*=1.-bevel*max(-lit,0.)*.42;
 float ins=(1.-smoothstep(-aa,aa,inset))*detail*step(d,-.08);col=mix(col,uBg,ins*.62);
 float ring=vH>1.5?(1.-smoothstep(-aa,aa,abs(r-1.12)-.05)):0.;float glow=vNew*(1.-smoothstep(-aa,aa,abs(r-1.1)-.06));
 float A=max(a,max(ring,glow)*.95)*vA;if(A<.008)discard;col=mix(col,uRing,max(ring,glow)*(1.-a));gl_FragColor=vec4(col*A,A);}`;
/* ribbons: each segment is two triangles extruded in screen space */
const VSE=`attribute vec3 aP;attribute vec3 aQ;attribute float aSide;attribute float aI;attribute float aT;attribute float aH;
uniform mat4 uM;uniform float uPersp;uniform float uT;uniform float uT0;uniform float uSel;uniform vec2 uFog;uniform float uAll;uniform vec2 uView;uniform float uW;
varying float vA;varying float vD;varying float vHW;
void main(){vec4 a=uM*vec4(aP,1.),b=uM*vec4(aQ,1.);vec2 sa=a.xy/a.w*uView*.5,sb=b.xy/b.w*uView*.5;vec2 dir=normalize(sb-sa+1e-6);vec2 nrm=vec2(-dir.y,dir.x);
 float d=uPersp>.5?smoothstep(uFog.x,uFog.y,a.w):0.;float hl=aH>.5?1.:0.;
 float hw=(uW*mix(1.,.55,d)+hl*.8)*.5;float ext=hw+1.;vHW=hw;vD=aSide*ext;
 vec2 off=nrm*aSide*ext/(uView*.5)*a.w;gl_Position=vec4(a.xy+off,a.z,a.w);
 float vis=uT<0.?1.:step(aT,uT);float ctx=(uT0>=0.&&aT<uT0)?.35:1.;
 vA=aI*uAll*vis*ctx*mix(1.,.4,d)*(hl>.5?4.:(uSel>.5?.45:1.));}`;
const FSE=`precision mediump float;varying float vA;varying float vD;varying float vHW;uniform vec3 uE;
void main(){float cov=clamp(vHW+.5-abs(vD),0.,1.)*min(1.,vHW*2.+.25);float a=min(vA*cov,.92);if(a<.003)discard;gl_FragColor=vec4(uE*a,a);}`;

function create(cv,opt={}){
 const gl=cv.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true});if(!gl)return null;
 const lab=opt.labels;const lx=lab?lab.getContext('2d'):null;
 let mode=opt.mode||'3d',sel=opt.select??null,hover=null,semantic=!!opt.semantic,T=opt.time??-1,T0=-1,dirty=true,raf=0,alive=true,W=0,H=0;
 let quality=opt.quality||'standard',dpr=Math.min(QUALITY[quality].dpr,devicePixelRatio||1),scaleRes=1;
 const light=()=>opt.light?opt.light():document.documentElement.dataset.theme==='light';
 const cam={yaw:opt.yaw??.6,pitch:opt.pitch??-.28,dist:opt.dist??2.6,tx:0,ty:0,tz:0,k:opt.home?.k??1,px:opt.home?.px??0,py:opt.home?.py??0};const vel={};for(const k in cam)vel[k]=0;
 const goal={...cam};let spin=mode==='3d'&&!RM&&opt.spin!==false;
 function prog(vs,fs){const p=gl.createProgram();[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].forEach(([t,s])=>{const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(sh);gl.attachShader(p,sh)});gl.linkProgram(p);return p}
 const PN=prog(VSN,FSN),PE=prog(VSE,FSE);
 const buf=d=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.DYNAMIC_DRAW);return b};
 let nb={},eb={},evc=0,eOf=[];
 function build(){const P=mode==='3d'?S.p3:S.p2,C=mode==='3d'?S.c3:S.c2;const LT=light();
  const pos=new Float32Array(NN*3),sz=new Float32Array(NN),kd=new Float32Array(NN),col=new Float32Array(NN*3),tt=new Float32Array(NN);
  const base=LT?[.2,.23,.27]:[.8,.83,.87];
  N.forEach((n,i)=>{pos.set([P[i*3],-P[i*3+1],P[i*3+2]],i*3);
   sz[i]=n.hub?5.6:n.kind==='passage'?2.2:n.kind==='claim'?4.6:n.kind==='agent'?5.2:n.kind==='model'?4.3:n.kind==='task'?3.8:n.kind==='source'?3.8:2.6+Math.min(1.9,Math.log2(1+n.deg)*.45);
   kd[i]=n.hub?7:SHAPE[n.kind]??0;
   let c=base;if(n.kind==='passage')c=base.map(v=>LT?v+.18:v*.82);
   if(semantic){const A=G.AREAS[AI.get(n.area)];const h=hex(LT?A.hueL:A.hue);c=h.map((v,j)=>v*.72+base[j]*.28)}
   if(n.kind==='claim'&&semantic)c=hex(n.status==='supported'?(LT?'#1e8a63':'#6fd0a7'):n.status==='provisional'?(LT?'#9a6510':'#e3b45b'):(LT?'#b23b2c':'#ea7462'));
   col.set(c,i*3);tt[i]=n.t});
  nb={p:buf(pos),s:buf(sz),k:buf(kd),c:buf(col),t:buf(tt),h:buf(new Float32Array(NN))};
  const vp=[],vq=[],vs=[],vi=[],vt=[];eOf=[];const cen=a=>{const c=C[AI.get(a)];return [c[0],-c[1],c[2]]};
  const seg=(a,b,i,t)=>{for(const [x,y,s] of [[a,b,1],[a,b,-1],[b,a,-1],[a,b,-1],[b,a,1],[b,a,-1]]){vp.push(...x);vq.push(...y);vs.push(s);vi.push(i);vt.push(t)}};
  L.forEach((l,k)=>{const a=idx.get(l.a),b=idx.get(l.b);const A=N[a],B=N[b];const pa=[P[a*3],-P[a*3+1],P[a*3+2]],pb=[P[b*3],-P[b*3+1],P[b*3+2]];
   const inten=(l.kind==='evidence'?.46:l.kind==='provisional'?.38:l.kind==='model'||l.kind==='assignment'?.4:A.hub||B.hub?.11:.26);
   const start=vp.length/3;let q1,q2;
   if(A.area===B.area){const c=cen(A.area),m=pa.map((v,j)=>(v+pb[j])/2);q1=q2=m.map((v,j)=>v+(c[j]-v)*.16)}
   else{const c1=cen(A.area),c2=cen(B.area);const h1=Math.abs(Math.sin(k*12.9898)*43758.5453)%1,h2=Math.abs(Math.sin(k*78.233)*12543.21)%1;const beta=.1+.26*h1;const len=Math.hypot(pb[0]-pa[0],pb[1]-pa[1],pb[2]-pa[2]);const j3=[(h2-.5),(h1-.5),(((h1+h2)%1)-.5)].map(v=>v*len*.22);q1=c1.map((v,j)=>beta*v+(1-beta)*(pa[j]+(pb[j]-pa[j])/3)+j3[j]);q2=c2.map((v,j)=>beta*v+(1-beta)*(pa[j]+(pb[j]-pa[j])*2/3)+j3[j])}
   const SG=QUALITY[quality].seg;const n=A.area===B.area?SG[0]:SG[1];const pt=t=>{const u=1-t;return [0,1,2].map(j=>u*u*u*pa[j]+3*u*u*t*q1[j]+3*u*t*t*q2[j]+t*t*t*pb[j])};let prev=pa;
   for(let s=1;s<=n;s++){const q=pt(s/n);const w=A.area===B.area?inten:inten*.62*(.45+.55*Math.sin(Math.PI*s/n));seg(prev,q,w,l.t);prev=q}
   eOf[k]=[start,vp.length/3-start]});
  evc=vp.length/3;eb={p:buf(new Float32Array(vp)),q:buf(new Float32Array(vq)),s:buf(new Float32Array(vs)),i:buf(new Float32Array(vi)),t:buf(new Float32Array(vt)),h:buf(new Float32Array(evc))};
  applySel()}
 function applySel(){const h=new Float32Array(NN),eh=new Float32Array(evc);
  if(sel!=null){h[sel]=2;adj[sel].forEach(([j,k])=>{h[j]=Math.max(h[j],1);const [s,c]=eOf[k];eh.fill(1,s,s+c)})}
  if(hover!=null&&hover!==sel)h[hover]=Math.max(h[hover],1);
  gl.bindBuffer(gl.ARRAY_BUFFER,nb.h);gl.bufferData(gl.ARRAY_BUFFER,h,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,eb.h);gl.bufferData(gl.ARRAY_BUFFER,eh,gl.DYNAMIC_DRAW);dirty=true}
 const att=(p,name,b,n)=>{const l=gl.getAttribLocation(p,name);if(l<0)return;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,0,0)};
 let MVP=null;
 /* opt.inset() gives the px covered by panels at each side; the scene is centred in what is left */
 function shift(m){const r=opt.inset?opt.inset():null;if(!r||!W)return m;const sx=((r.left||0)-(r.right||0))/W;if(!sx)return m;m=m.slice?m.slice():Float32Array.from(m);m[0]+=sx*m[3];m[4]+=sx*m[7];m[8]+=sx*m[11];m[12]+=sx*m[15];return m}
 function matrix(){const a=W/H;
  if(mode==='3d'){const e=[cam.tx+cam.dist*Math.cos(cam.pitch)*Math.sin(cam.yaw),cam.ty+cam.dist*Math.sin(-cam.pitch),cam.tz+cam.dist*Math.cos(cam.pitch)*Math.cos(cam.yaw)];
   return shift(M.mul(M.persp(.68,a,.05,20),M.look(e,[cam.tx,cam.ty,cam.tz],[0,1,0])))}
  const h=1.12/cam.k;return shift(M.ortho(-h*a+cam.px,h*a+cam.px,-h+cam.py,h+cam.py,-5,5))}
 function resize(){const r=cv.getBoundingClientRect();W=Math.max(2,r.width);H=Math.max(2,r.height);const d=dpr*scaleRes;cv.width=Math.round(W*d);cv.height=Math.round(H*d);if(lab){lab.width=Math.round(W*dpr);lab.height=Math.round(H*dpr)}dirty=true}
 let pr=[];
 function draw(){const t0=performance.now();MVP=matrix();const LT=light();const d=dpr*scaleRes;
  gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const fog=[cam.dist-.55,cam.dist+1.5];const u=(p,n)=>gl.getUniformLocation(p,n);
  gl.disable(gl.DEPTH_TEST);gl.useProgram(PE);att(PE,'aP',eb.p,3);att(PE,'aQ',eb.q,3);att(PE,'aSide',eb.s,1);att(PE,'aI',eb.i,1);att(PE,'aT',eb.t,1);att(PE,'aH',eb.h,1);
  gl.uniformMatrix4fv(u(PE,'uM'),false,MVP);gl.uniform1f(u(PE,'uPersp'),mode==='3d'?1:0);gl.uniform1f(u(PE,'uT'),T);gl.uniform1f(u(PE,'uT0'),T0);gl.uniform1f(u(PE,'uSel'),sel!=null?1:0);gl.uniform2f(u(PE,'uFog'),fog[0],fog[1]);
  gl.uniform2f(u(PE,'uView'),cv.width,cv.height);gl.uniform1f(u(PE,'uW'),(mode==='3d'?1.05:.95+Math.min(.6,cam.k*.06))*d);
  // At overview scale, many links overlap into a dark mass. Keep all records and links;
  // dim the crowded lines until the user zooms in or selects a record.
  const density=Math.max(.25,Math.min(1,Math.sqrt(320/Math.max(320,L.length))));
  const detail=mode==='3d'?Math.max(.6,Math.min(1,1.8/cam.dist)):Math.max(.6,Math.min(1,cam.k/2));
  gl.uniform1f(u(PE,'uAll'),(LT?1.1:1)*(mode==='3d'?1:Math.min(1.25,.85+cam.k*.08))*density*detail);gl.uniform3fv(u(PE,'uE'),LT?[.14,.16,.2]:[.82,.85,.89]);gl.drawArrays(gl.TRIANGLES,0,evc);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.useProgram(PN);att(PN,'aP',nb.p,3);att(PN,'aS',nb.s,1);att(PN,'aK',nb.k,1);att(PN,'aC',nb.c,3);att(PN,'aT',nb.t,1);att(PN,'aH',nb.h,1);
  gl.uniformMatrix4fv(u(PN,'uM'),false,MVP);gl.uniform1f(u(PN,'uPx'),mode==='3d'?H*d*.0072:d*1.9*Math.pow(cam.k,.62));gl.uniform1f(u(PN,'uPersp'),mode==='3d'?1:0);gl.uniform1f(u(PN,'uT'),T);gl.uniform1f(u(PN,'uT0'),T0);gl.uniform1f(u(PN,'uSel'),sel!=null?1:0);gl.uniform2f(u(PN,'uFog'),fog[0],fog[1]);
  gl.uniform3fv(u(PN,'uRing'),LT?[.06,.07,.09]:[.96,.97,.98]);gl.uniform3fv(u(PN,'uBg'),LT?[.95,.955,.95]:[.05,.055,.065]);gl.uniform1f(u(PN,'uShade'),QUALITY[quality].shade*d);gl.uniform1f(u(PN,'uLight'),LT?.7:1);
  gl.drawArrays(gl.POINTS,0,NN);
  const P=mode==='3d'?S.p3:S.p2;pr=N.map((_,i)=>project(i,P));labels();dirty=false;return performance.now()-t0}
 function project(i,P){const x=P[i*3],y=-P[i*3+1],z=P[i*3+2];const m=MVP;const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13],cw=m[3]*x+m[7]*y+m[11]*z+m[15];return [(cx/cw*.5+.5)*W,(1-(cy/cw*.5+.5))*H,cw]}
 /* labels: areas always; records fade in with zoom in order of how well linked they are; the
    selection, its neighbours and the hovered record are always named. No overlaps. */
 const ramp=(x,a,b)=>Math.max(0,Math.min(1,(x-a)/(b-a)));
 function labels(){if(!lx)return;const LT=light();lx.setTransform(dpr,0,0,dpr,0,0);lx.clearRect(0,0,W,H);const boxes=(opt.avoid?opt.avoid():[]).map(r=>[r.x,r.y,r.w,r.h]);
  const fits=(x,y,w,h)=>{if(x<4||y<4||x+w>W-4||y+h>H-4)return false;for(const b of boxes)if(x<b[0]+b[2]&&x+w>b[0]&&y<b[1]+b[3]&&y+h>b[1])return false;boxes.push([x,y,w,h]);return true};
  const C=mode==='3d'?S.c3:S.c2;const vis=i=>T<0||N[i].t<=T;const zoom=mode==='3d'?2.6/cam.dist:cam.k;
  const ink=a=>LT?`rgba(20,23,28,${a})`:`rgba(232,235,238,${a})`;const halo=a=>LT?`rgba(248,248,246,${a})`:`rgba(10,11,13,${a})`;
  const txt=(t,x,y,font,a)=>{lx.font=font;lx.lineJoin='round';lx.lineWidth=3;lx.strokeStyle=halo(.75*a);lx.strokeText(t,x,y);lx.fillStyle=ink(a);lx.fillText(t,x,y)};
  lx.textBaseline='middle';const areaA=1-ramp(zoom,3.2,5.5)*.55;
  S.areas.forEach((a,k)=>{const c=C[k];const x=c[0],y=-c[1],z=c[2];const m=MVP;const cw=m[3]*x+m[7]*y+m[11]*z+m[15];const sx=((m[0]*x+m[4]*y+m[8]*z+m[12])/cw*.5+.5)*W,sy=(1-((m[1]*x+m[5]*y+m[9]*z+m[13])/cw*.5+.5))*H;
   const t=G.AREAS[k].name.toUpperCase();lx.font='600 11px Inter,system-ui,sans-serif';if('letterSpacing' in lx)lx.letterSpacing='1.5px';const w=lx.measureText(t).width;const fa=mode==='3d'?Math.max(.35,Math.min(1,1.7-(cw-cam.dist+1)*.6)):1;
   if(cw>0&&fits(sx-w/2-10,sy-44,w+20,24)){
    const a=.62*fa*areaA;
    lx.fillStyle=LT?'rgba(251,250,246,.88)':'rgba(16,18,22,.89)';
    lx.beginPath();lx.roundRect(sx-w/2-10,sy-44,w+20,24,7);lx.fill();
    txt(t,sx-w/2,sy-31,'600 11px Inter,system-ui,sans-serif',Math.min(1,a*1.2));
   }if('letterSpacing' in lx)lx.letterSpacing='0px'});
  const want=[];if(sel!=null){want.push([sel,3,1]);adj[sel].forEach(([j])=>want.push([j,2,1]))}if(hover!=null)want.push([hover,3,1]);
  const cand=N.map((n,i)=>[i,n.deg]).filter(([i])=>pr[i][0]>0&&pr[i][0]<W&&pr[i][1]>0&&pr[i][1]<H&&pr[i][2]>0).sort((a,b)=>b[1]-a[1]);
  cand.slice(0,mode==='3d'?40:70).forEach(([i],r)=>{const need=1.3+r*.06;const a=ramp(zoom,need,need*1.35);if(a>.02)want.push([i,1,a])});
  const seen=new Set();want.forEach(([i,lvl,a])=>{if(seen.has(i)||!vis(i))return;seen.add(i);const p=pr[i];if(!p||p[2]<=0)return;let t=N[i].name;if(t.length>46)t=t.slice(0,44)+'…';
   const font=(lvl===3?'600 12.5px ':lvl===2?'500 12px ':'500 11.5px ')+'Inter,system-ui,sans-serif';lx.font=font;const w=lx.measureText(t).width;const x=p[0]+9,y=p[1];
   if(!fits(x-2,y-8,w+6,16))return;if(lvl>=2){lx.fillStyle=LT?'rgba(252,252,251,.92)':'rgba(16,17,20,.86)';lx.beginPath();lx.roundRect(x-5,y-9,w+12,18,6);lx.fill();lx.fillStyle=ink(lvl===3?1:.9);lx.fillText(t,x+1,y)}else txt(t,x,y,font,a*.85)})}
 /* interaction: direct while dragging, a spring afterwards */
 let drag=null,moved=0,last=performance.now(),dragV={};
 const onDown=e=>{if(e.button===2)return;drag={x:e.clientX,y:e.clientY,t:performance.now()};moved=0;cv.setPointerCapture(e.pointerId);spin=false;dragV={}};
 const onMove=e=>{const r=cv.getBoundingClientRect();const mx=e.clientX-r.left,my=e.clientY-r.top;
  if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y,dt=Math.max(8,performance.now()-drag.t);moved+=Math.abs(dx)+Math.abs(dy);drag={x:e.clientX,y:e.clientY,t:performance.now()};
   if(mode==='3d'){const a=-dx*.006,b=-dy*.006;goal.yaw+=a;cam.yaw+=a;goal.pitch=cam.pitch=Math.max(-1.35,Math.min(1.35,cam.pitch+b));dragV={yaw:a/dt*1000,pitch:b/dt*1000}}
   else{const h=2.24/cam.k/H;const a=-dx*h,b=dy*h;goal.px=cam.px=Math.max(-1.8,Math.min(1.8,cam.px+a));goal.py=cam.py=Math.max(-1.8,Math.min(1.8,cam.py+b));dragV={px:a/dt*1000,py:b/dt*1000}}
   for(const k in vel)vel[k]=0;dirty=true;return}
  let best=null,bd=150;pr.forEach((p,i)=>{if(T>=0&&N[i].t>T)return;const d=(p[0]-mx)**2+(p[1]-my)**2;if(d<bd){bd=d;best=i}});if(best!==hover){hover=best;cv.style.cursor=best!=null?'pointer':'grab';applySel();opt.onHover&&opt.onHover(best,pr[best])}};
 const onUp=()=>{if(drag&&moved>3&&!RM){for(const k in dragV){goal[k]+=dragV[k]*.09}if('pitch' in dragV)goal.pitch=Math.max(-1.35,Math.min(1.35,goal.pitch))}const wasDrag=moved>=4;drag=null;if(!wasDrag)api.select(hover)};
 const onWheel=e=>{e.preventDefault();const f=Math.exp(-e.deltaY*.0015);
  if(mode==='3d')goal.dist=Math.max(.85,Math.min(6,goal.dist/f));
  else{const r=cv.getBoundingClientRect();const mx=(e.clientX-r.left)/W*2-1,my=1-(e.clientY-r.top)/H*2;const a=W/H,h=1.12/goal.k;const wx=goal.px+mx*h*a,wy=goal.py+my*h;
   goal.k=Math.max(.6,Math.min(16,goal.k*f));const h2=1.12/goal.k;goal.px=wx-mx*h2*a;goal.py=wy-my*h2}};
 const onDbl=()=>{if(hover!=null)api.focus(hover)};
 const onCtx=e=>{e.preventDefault();if(opt.onContext)opt.onContext(hover,e)};
 const EV=[['pointerdown',onDown],['pointermove',onMove],['pointerup',onUp],['dblclick',onDbl],['contextmenu',onCtx]];
 EV.forEach(([n,f])=>cv.addEventListener(n,f));cv.addEventListener('wheel',onWheel,{passive:false});
 const ro=new ResizeObserver(resize);ro.observe(cv);resize();build();
 /* critically damped spring per camera parameter, frame-rate independent */
 let slow=0;
 function loop(now){if(!alive)return;const dt=Math.min(.05,(now-last)/1000);last=now;
  if(spin)goal.yaw+=dt*.045;
  if(RM){for(const k in cam)if(cam[k]!==goal[k]){cam[k]=goal[k];dirty=true}}
  else{const w=8.5;const steps=Math.max(1,Math.ceil(dt/.008));const h=dt/steps;for(let s=0;s<steps;s++)for(const k in cam){const x=cam[k],g=goal[k];if(Math.abs(g-x)<1e-5&&Math.abs(vel[k])<1e-5){if(x!==g){cam[k]=g;dirty=true}vel[k]=0;continue}vel[k]+=(w*w*(g-x)-2*w*vel[k])*h;cam[k]+=vel[k]*h;dirty=true}}
  if(dirty){const ft=draw();/* adaptive resolution: drop while moving if frames are slow, restore when still */
   const moving=Object.keys(vel).some(k=>Math.abs(vel[k])>1e-3)||!!drag||spin;slow=ft>24&&moving?slow+1:Math.max(0,slow-1);
   if(opt.adaptive!==false){if(slow>8&&scaleRes>.7){scaleRes=.7;resize()}else if(!moving&&scaleRes<1){scaleRes=1;resize()}}}
  raf=requestAnimationFrame(loop)}
 raf=requestAnimationFrame(loop);
 const api={
  select(i){sel=i==null?null:i;applySel();opt.onSelect&&opt.onSelect(sel)},
  focus(i){const P=mode==='3d'?S.p3:S.p2;if(mode==='3d'){goal.tx=P[i*3];goal.ty=-P[i*3+1];goal.tz=P[i*3+2];goal.dist=1.1}else{goal.px=P[i*3];goal.py=-P[i*3+1];goal.k=5.5}spin=false;api.select(i)},
  focusArea(a){const k=AI.get(a);const C=mode==='3d'?S.c3:S.c2;const c=C[k];if(mode==='3d'){goal.tx=c[0];goal.ty=-c[1];goal.tz=c[2];goal.dist=1.55}else{goal.px=c[0];goal.py=-c[1];goal.k=2.7}spin=false},
  reset(){Object.assign(goal,{tx:0,ty:0,tz:0,dist:opt.dist??2.6,k:opt.home?.k??1,px:opt.home?.px??0,py:opt.home?.py??0})},
  zoom(f){if(mode==='3d')goal.dist=Math.max(.85,Math.min(6,goal.dist/f));else goal.k=Math.max(.6,Math.min(16,goal.k*f))},
  camera(o){if('spin' in o)spin=o.spin;const c={...o};delete c.spin;delete c.jump;Object.assign(goal,c);if(o.jump)Object.assign(cam,c);dirty=true},
  cameraState(){return {...goal,spin}},
  setMode(m){mode=m;spin=m==='3d'&&!RM;build()},setTime(t){T=t;applySel()},setWindow(t0){T0=t0;dirty=true},setSemantic(v){semantic=v;build()},
  setQuality(q){const re=QUALITY[q].seg!==QUALITY[quality].seg;quality=q;dpr=Math.min(QUALITY[q].dpr,devicePixelRatio||1);if(re)build();resize()},get quality(){return quality},rebuild(){build()},
  measure(n=40){const px=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const a=performance.now();for(let i=0;i<n;i++){draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)}return {msPerFrame:+((performance.now()-a)/n).toFixed(2),records:NN,ribbonSegments:evc/6,pixels:cv.width+'×'+cv.height}},
  get sel(){return sel},neighbours:i=>adj[i].map(([j])=>j),project:i=>pr[i],
  destroy(){alive=false;cancelAnimationFrame(raf);ro.disconnect();EV.forEach(([n,f])=>cv.removeEventListener(n,f));cv.removeEventListener('wheel',onWheel)}};
 if(sel!=null)setTimeout(()=>api.select(sel),0);
 return api}
return {create,idx,adj,QUALITY};}
window.SpaceEngine={make};
})();
