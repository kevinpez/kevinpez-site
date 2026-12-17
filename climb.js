(function(){
'use strict';
var T=window.THREE, canvas=document.getElementById('scene'), root=document.documentElement;
if(!T||!canvas) return;
var small=matchMedia('(max-width:820px)').matches, calm=matchMedia('(prefers-reduced-motion:reduce)').matches, R;
try{ R=new T.WebGLRenderer({canvas:canvas,antialias:true,powerPreference:'high-performance'}); }catch(e){ return; }
root.classList.add('gl');
R.setPixelRatio(Math.min(devicePixelRatio||1, small?1.6:1.75));
R.toneMapping=T.ACESFilmicToneMapping; R.toneMappingExposure=1.02; R.shadowMap.enabled=!small; R.shadowMap.type=T.PCFSoftShadowMap;
var scene=new T.Scene(), cam=new T.PerspectiveCamera(38,1,.5,6000), V=function(x,y,z){return new T.Vector3(x,y,z)};
scene.fog=new T.FogExp2(0x6f93c0,.00042);

/* repeatable random and terrain noise */
var seed=930; function rnd(){ seed=(seed*16807)%2147483647; return seed/2147483647; }
function gauss(){ return Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(6.2832*rnd()); }
function hash(x,y){ var s=Math.sin(x*127.1+y*311.7)*43758.5453; return s-Math.floor(s); }
function noise(x,y){ var i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j; f=f*f*(3-2*f); g=g*g*(3-2*g);
  return (hash(i,j)*(1-f)+hash(i+1,j)*f)*(1-g)+(hash(i,j+1)*(1-f)+hash(i+1,j+1)*f)*g; }
function ridge(x,y){ var a=.5,s=0,w=1; for(var k=0;k<6;k++){ var n=1-Math.abs(2*noise(x,y)-1); n*=n; s+=n*a*w; w=Math.min(1,n*1.6); a*=.5; x=x*2.03+17.1; y=y*2.03+9.2; } return s; }
function ss(a,b,x){ x=Math.max(0,Math.min(1,(x-a)/(b-a))); return x*x*(3-2*x); }
function mix(a,b,t){ return a+(b-a)*t; }
function height(x,z){ var r=Math.hypot(x,z), hill=-175*ss(26,430,r), rough=(noise(x*.02,z*.02)-.5)*26*ss(20,160,r)*(1-ss(380,700,r));
  var wall=ss(1250,2300,r+noise(x*.0016,z*.0016)*500-150);
  return hill+rough+(noise(x*.008,z*.008)-.5)*7*ss(30,400,r)+wall*(40+Math.pow(ridge(x*.00135+4,z*.00135),1.25)*640+(noise(x*.02,z*.02)-.5)*30); }

/* sky */
var skyU={top:{value:new T.Color()},low:{value:new T.Color()},glow:{value:new T.Color()},sun:{value:V(0,1,0)},night:{value:0}};
var sky=new T.Mesh(new T.SphereGeometry(5000,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:skyU,
  vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec3 d;uniform vec3 top,low,glow,sun;uniform float night;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}void main(){vec3 n=normalize(d);float y=max(n.y,0.);vec3 c=mix(low,top,1.-pow(1.-min(y*1.55,1.),2.6));float s=max(dot(n,normalize(sun)),0.);c+=glow*(pow(s,7.)*.42+pow(s,260.)*.9);c+=(h(gl_FragCoord.xy)-.5)/190.;gl_FragColor=vec4(c,1.);}'}));
scene.add(sky);
var starP=[],starS=[]; for(var i=0;i<1700;i++){ var u=rnd()*6.2832,v=Math.pow(rnd(),.8)*.98+.02,q=Math.sqrt(1-v*v); starP.push(4600*q*Math.cos(u),4600*v,4600*q*Math.sin(u)); starS.push(1+Math.pow(rnd(),7)*2.6); }
function dots(pos,size,color,att){ var g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('s',new T.Float32BufferAttribute(size,1));
  var m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,uniforms:{c:{value:new T.Color().setHex(color,T.LinearSRGBColorSpace)},o:{value:0},t:{value:0},k:{value:1}},
    vertexShader:'attribute float s;uniform float k,t;varying float f;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;f=.8+.2*sin(t*(1.+fract(s*91.7))+s*700.);gl_PointSize=k*s'+(att?'*clamp(760./-p.z,.6,2.4)':'')+';}',
    fragmentShader:'uniform vec3 c;uniform float o;varying float f;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,o*f*pow(max(1.-r,0.),1.4));}'});
  var p=new T.Points(g,m); p.frustumCulled=false; scene.add(p); return m; }
var stars=dots(starP,starS,0xdfe8ff,false);

function landMat(){ var m=new T.MeshLambertMaterial(); m.onBeforeCompile=function(p){
  p.vertexShader=p.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 wP;varying vec3 wN;').replace('#include <begin_vertex>','#include <begin_vertex>\nwP=position;wN=normal;');
  p.fragmentShader=p.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 wP;varying vec3 wN;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
float f2(vec2 p){return n2(p)*.5+n2(p*2.1+7.)*.27+n2(p*4.3+3.)*.15+n2(p*9.1)*.08;}`)
  .replace('#include <color_fragment>',`vec2 q=wP.xz;float far=smoothstep(900.,1500.,length(q)),near=1.-smoothstep(60.,420.,length(vViewPosition));
float a=f2(q*.012),b=f2(q*.06+vec2(wP.y*.05)),g=f2(q*.9);float slope=1.-normalize(wN).y;
vec3 land=mix(vec3(.235,.205,.125),vec3(.145,.125,.075),smoothstep(.35,.7,b));land=mix(land,vec3(.036,.058,.032),smoothstep(.5,.62,a)*smoothstep(.34,.56,b)*.85);
land*=mix(1.,.62+g*.8,near);
vec3 forest=mix(vec3(.026,.046,.03),vec3(.05,.07,.042),b);vec3 rock=mix(vec3(.12,.115,.115),vec3(.25,.235,.225),b);
vec3 m=mix(land,forest,smoothstep(-165.,-120.,wP.y+b*40.));m=mix(m,rock,smoothstep(0.,60.,wP.y+(b-.5)*90.));
float sn=smoothstep(.42,.62,(wP.y+(a-.5)*130.)/260.+b*.55-slope*.95);m=mix(m,vec3(.78,.83,.92),sn);
diffuseColor.rgb=mix(land,m,far);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{float e=mix(2.5,9.,far),k=mix(.055,.03,far),z0=f2(wP.xz*k);vec3 d=vec3(f2((wP.xz+vec2(e,0.))*k)-z0,0.,f2((wP.xz+vec2(0.,e))*k)-z0);normal=normalize(normal-(viewMatrix*vec4(d,0.)).xyz*mix(1.6,2.6,far));}`); }; return m; }

/* land: rings that get wider with distance */
(function(){ var rings=small?150:220,seg=small?420:680,pos=[],idx=[];
  for(var a=0;a<=rings;a++){ var f=a/rings,r=f<.5?Math.pow(f*2,2)*520:520+Math.pow((f-.5)*2,1.15)*2700;
    for(var b=0;b<seg;b++){ var t=b/seg*6.28319,x=Math.cos(t)*r,z=Math.sin(t)*r,y=height(x,z); pos.push(x,y,z);
      if(a<rings){ var n=a*seg+b,m=a*seg+(b+1)%seg; idx.push(n,m,n+seg,m,m+seg,n+seg); } } }
  var g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setIndex(idx); g.computeVertexNormals();
  var m=new T.Mesh(g,landMat()); m.receiveShadow=true; scene.add(m); })();

/* 4,500 customer lights and 100 tower lights in the valley */
var lp=[],ls=[],towns=[],tp=[],ts=[]; 
while(towns.length<30){ var ta=-1.5708+(rnd()-.5)*(rnd()<.8?2.3:6.2),tr=330+rnd()*800; towns.push([Math.cos(ta)*tr,Math.sin(ta)*tr,16+rnd()*62]); }
while(ls.length<4500){ var w=towns[Math.floor(Math.pow(rnd(),1.5)*30)],x=rnd()<.16?gauss()*560:w[0]+gauss()*w[2]*1.5,z=lpz(w,x); function lpz(w,x){ return Math.abs(x-w[0])>w[2]*5?gauss()*560:w[1]+gauss()*w[2]; }
  var rr=Math.hypot(x,z); if(rr<300||rr>1250) continue; var ly=height(x,z); if(ly>-100) continue; lp.push(x,ly+2,z); ls.push(2.6+Math.pow(rnd(),3)*4.2); }
var lights=dots(lp,ls,0xffc98a,true);
while(ts.length<100){ var a2=-1.5708+(rnd()-.5)*(rnd()<.75?2.5:6.28),r2=340+Math.sqrt(rnd())*1150,x2=Math.cos(a2)*r2,z2=Math.sin(a2)*r2; tp.push(x2,height(x2,z2)+14,z2); ts.push(10+rnd()*3); }
var beacons=dots(tp,ts,0xff5040,true);
/* radio links: each tower to its nearest neighbour closer to home */
var kp=[],ku=[]; for(i=0;i<100;i++){ var ax=tp[i*3],ay=tp[i*3+1],az=tp[i*3+2],best=null,bd=1e9,hr=Math.hypot(ax,az);
  for(var j=0;j<100;j++){ var bx=tp[j*3],bz=tp[j*3+2]; if(Math.hypot(bx,bz)<hr-1){ var dd=Math.hypot(ax-bx,az-bz); if(dd<bd){bd=dd;best=j;} } }
  var e=(best===null||bd>hr)?[0,82,0]:[tp[best*3],tp[best*3+1],tp[best*3+2]],o=rnd(); kp.push(e[0],e[1],e[2],ax,ay,az); ku.push(o,o+1); }
var kg=new T.BufferGeometry(); kg.setAttribute('position',new T.Float32BufferAttribute(kp,3)); kg.setAttribute('u',new T.Float32BufferAttribute(ku,1));
var links=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,uniforms:{o:{value:0},t:{value:0}},
  vertexShader:'attribute float u;varying float f;void main(){f=u;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying float f;uniform float o,t;void main(){float p=fract(f-t*.28);gl_FragColor=vec4(mix(vec3(.45,.65,1.),vec3(.91,1.,.12),p*p),o*(.16+.84*pow(p,9.)));}'});
var lk=new T.LineSegments(kg,links); lk.frustumCulled=false; scene.add(lk);

/* tower */
var H=100, steel=new T.MeshStandardMaterial({color:0xaab2ba,metalness:.35,roughness:.5}), white=new T.MeshStandardMaterial({color:0xf1f3f4,roughness:.55,side:T.DoubleSide}), black=new T.MeshStandardMaterial({color:0x15181d,roughness:.8});
function hw(y){ return mix(4.4,1.15,y/H); }
var bars=[]; function bar(a,b,r){ bars.push([a,b,r]); }
function corner(k,y){ var w=hw(y); return V((k===0||k===3)?w:-w,y,(k<2)?w:-w); }
for(var y=0,step;y<H-.01;y+=step){ step=Math.min(hw(y)*1.35+.9,H-y); if(H-y-step<1.4) step=H-y; for(var k=0;k<4;k++){ var n2=(k+1)%4,a=corner(k,y),b=corner(n2,y),c=corner(k,y+step),d=corner(n2,y+step);
  bar(a,c,.15); bar(c,d,.07); bar(a,d,.06); bar(b,c,.06); } }
/* ladder on the front face, top to bottom */
function front(y,x,out){ return V(x,y,hw(y)+out); }
bar(front(0,-.5,.25),front(H,-.5,.25),.05); bar(front(0,.5,.25),front(H,.5,.25),.05);
for(y=.5;y<H;y+=.5) bar(front(y,-.5,.25),front(y,.5,.25),.03);
var cyl=new T.CylinderGeometry(1,1,1,8,1), im=new T.InstancedMesh(cyl,steel,bars.length), dm=new T.Object3D(), UP=V(0,1,0), tmp=V(0,0,0);
function lay(o,a,b,r){ tmp.subVectors(b,a); var L=tmp.length(); o.position.addVectors(a,b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(UP,tmp.divideScalar(L)); o.scale.set(r,L,r); }
bars.forEach(function(q,i){ lay(dm,q[0],q[1],q[2]); dm.updateMatrix(); im.setMatrixAt(i,dm.matrix); });
im.castShadow=im.receiveShadow=true; im.frustumCulled=false; scene.add(im);
function mesh(g,m,p){ var o=new T.Mesh(g,m); o.castShadow=o.receiveShadow=true; (p||scene).add(o); return o; }
function rod(a,b,r,m,p){ var o=mesh(cyl,m,p); lay(o,a,b,r); return o; }
for(k=0;k<5;k++) rod(V(hw(0)-.5-k*.2,0,hw(0)-.05),V(hw(H)-.15-k*.09,H-3,hw(H)-.05),.06,black);
/* antennas. each looks along +y in its own space, then is aimed */
function aim(g,at,dir,arm){ g.position.copy(at).addScaledVector(dir,arm); g.quaternion.setFromUnitVectors(UP,dir.clone().normalize()); scene.add(g); rod(at,g.position,.11,steel); }
function dish(r){ var g=new T.Group(),p=[]; for(var i=0;i<=26;i++){ var t=i/26*r; p.push(new T.Vector2(t,t*t/(r*2.7))); } p.push(new T.Vector2(r*1.015,r/2.7-.02),new T.Vector2(r*1.0,r/2.7-.14));
  mesh(new T.LatheGeometry(p,64),white,g); var f=V(0,r*.86,0); for(i=0;i<4;i++){ var t2=i*1.5708+.6; rod(V(Math.cos(t2)*r*.82,r*.25,Math.sin(t2)*r*.82),f,.035,steel,g); }
  var c=mesh(new T.CylinderGeometry(.16*r/2,.2*r/2,.5,18),steel,g); c.position.copy(f); var hub=mesh(new T.CylinderGeometry(.42,.3,.7,18),steel,g); hub.position.y=-.3; return g; }
function drum(r){ var g=new T.Group(); mesh(new T.LatheGeometry([[0,0],[r*.35,.02],[r*.8,r*.2],[r,r*.34],[r,r*.95],[r*.985,r*1.0],[0,r*1.04]].map(function(q){return new T.Vector2(q[0],q[1])}),56),white,g); var b=mesh(new T.TorusGeometry(r*1.003,.05,8,56),black,g); b.rotation.x=1.5708; b.position.y=r*.97; return g; }
aim(dish(4.1),V(-.2,H+.4,0),V(-.22,1,.34).normalize(),.9);
aim(drum(2.1),V(hw(95),95,0),V(1,.05,.32).normalize(),1.5);
aim(drum(1.6),V(-hw(91),91.4,0),V(-1,0,.5).normalize(),1.2);
aim(dish(1.8),V(hw(84),83.5,-.4),V(1,0,-.35).normalize(),1.3);
aim(drum(1.35),V(-hw(74),74,0),V(-1,-.04,.25).normalize(),1.2);
aim(drum(1.9),V(hw(60),61,0),V(1,-.05,.55).normalize(),1.5);
aim(dish(2.4),V(-hw(47),47,0),V(-1,0,.1).normalize(),1.5);
aim(drum(1.5),V(hw(33),34,0),V(1,0,.7).normalize(),1.2);
for(k=0;k<3;k++){ var an=k*2.094+.9,q3=V(Math.cos(an)*(hw(68)+1.5),68,Math.sin(an)*(hw(68)+1.5)); if(q3.z>1.2){ q3.x*=1.7; q3.z=1; } var bx3=mesh(new T.BoxGeometry(.7,4,.35),white); bx3.position.copy(q3); bx3.lookAt(q3.x*3,66,q3.z*3); rod(V(q3.x*.45,69,q3.z*.45),V(q3.x,69,q3.z),.07,steel); rod(V(q3.x*.45,67,q3.z*.45),V(q3.x,67,q3.z),.07,steel); }
var lamp=new T.MeshBasicMaterial({color:0x551510}); var lm=mesh(new T.SphereGeometry(.28,14,10),lamp); lm.position.set(hw(H),H+.5,-hw(H)); lm.castShadow=false;
/* site at the base: slab, equipment shed, solar panels */
var conc=new T.MeshStandardMaterial({color:0x9b9a94,roughness:.95}),wood=new T.MeshStandardMaterial({color:0x5b4130,roughness:.9}),pv=new T.MeshStandardMaterial({color:0x14234a,metalness:.5,roughness:.22});
var slab=mesh(new T.BoxGeometry(12,1,12),conc); slab.position.y=-.35;
var shed=new T.Group(); scene.add(shed); shed.position.set(12.5,0,3); shed.rotation.y=-.35;
mesh(new T.BoxGeometry(5,5,4.4),wood,shed).position.y=2.3; var rf=mesh(new T.CylinderGeometry(.2,3.9,1.7,4),black,shed); rf.position.y=5.6; rf.rotation.y=.7854; rf.scale.set(1,1,.92);
mesh(new T.BoxGeometry(1.7,3.5,.1),black,shed).position.set(-.6,1.9,2.23);
var glow=new T.MeshBasicMaterial({color:0xffcf8f}); mesh(new T.BoxGeometry(.5,.28,.12),glow,shed).position.set(-.6,4.1,2.28);
var pl=new T.PointLight(0xffb868,0,26,1.6); pl.position.set(10.6,4.6,8.6); scene.add(pl);
for(k=0;k<3;k++){ var pn=mesh(new T.BoxGeometry(4.4,.14,3),pv); pn.position.set(-10.5-k*4.9,2.7,4-k*.9); pn.rotation.set(.78,.12,0); rod(V(pn.position.x,-1.2,pn.position.z),V(pn.position.x,2.6,pn.position.z),.13,steel); }

/* pines on the hill */
(function(){ var n=small?420:1100,g=new T.BufferGeometry(),p=[],ix=[],o=0; [[0,.34,1],[.3,.27,.95],[.58,.19,.85]].forEach(function(q){ for(var i=0;i<8;i++){ var t=i/8*6.2832; p.push(Math.cos(t)*q[1]*(i%2?1:.78),q[0]*.62+.1,Math.sin(t)*q[1]*(i%2?1:.78)); } p.push(0,q[0]*.62+.52,0); for(i=0;i<8;i++) ix.push(o+i,o+8,o+(i+1)%8); o+=9; });
  g.setAttribute('position',new T.Float32BufferAttribute(p,3)); g.setIndex(ix); g=g.toNonIndexed(); g.computeVertexNormals(); var t=new T.InstancedMesh(g,new T.MeshLambertMaterial({color:0x26382a,side:T.DoubleSide}),n),c=new T.Color(),k=0;
  while(k<n){ var an=rnd()*6.2832,rr=34+Math.pow(rnd(),1.6)*460,x=Math.cos(an)*rr,z=Math.sin(an)*rr; if(noise(x*.016+3,z*.016)<.5||(z>0&&rr<75&&Math.abs(x)<40)) continue; var h=2.6+rnd()*4.6; dm.position.set(x,height(x,z)-.5,z); dm.rotation.set(0,rnd()*6,0); dm.scale.set(h*.8,h,h*.8); dm.updateMatrix(); t.setMatrixAt(k,dm.matrix); t.setColorAt(k,c.setScalar(.7+rnd()*.6)); k++; }
  t.castShadow=true; t.frustumCulled=false; scene.add(t); })();

/* climber */
function mat(c,r){ return new T.MeshStandardMaterial({color:c,roughness:r||.85}); }
var man=new T.Group(); scene.add(man); var coat=mat(0x5d646d),pant=mat(0x8a7351),boot=mat(0x2a2420),skin=mat(0xc9926f),hair=mat(0x4a2f1d),red=mat(0xd0281e,.6),hv=new T.MeshStandardMaterial({color:0xe8ff1f,roughness:.35,emissive:0x6f7a00,emissiveIntensity:.35}),yel=mat(0xf0b400,.6);
var tor=mesh(new T.CylinderGeometry(.34,.27,.95,14),coat,man); tor.position.set(0,.15,.08); tor.scale.z=.72;
var shd=mesh(new T.SphereGeometry(.35,16,12),coat,man); shd.position.set(0,.6,.08); shd.scale.set(1.08,.5,.72);
var hip=mesh(new T.SphereGeometry(.3,14,10),pant,man); hip.position.set(0,-.36,.08); hip.scale.set(1,.75,.8);
var head=new T.Group(); man.add(head); head.position.set(0,1,.06); mesh(new T.SphereGeometry(.21,18,14),skin,head); var hr2=mesh(new T.SphereGeometry(.225,18,14),hair,head); hr2.position.set(0,-.07,.05); hr2.scale.set(1,1.05,.9);
var hel=mesh(new T.SphereGeometry(.285,24,12,0,6.2832,0,1.62),hv,head); hel.position.y=.05; hel.scale.set(1,.98,1.12); var brim=mesh(new T.CylinderGeometry(.3,.315,.05,24),hv,head); brim.position.y=.04; brim.scale.z=1.14;
[-.17,.17].forEach(function(x){ rod(V(x,.66,.33),V(-x*.4,-.18,.32),.045,red,man); }); var blt=mesh(new T.TorusGeometry(.29,.05,8,22),red,man); blt.rotation.x=1.5708; blt.position.set(0,-.2,.08); blt.scale.y=.8;
[-1,1].forEach(function(s){ var l=mesh(new T.TorusGeometry(.19,.035,8,18),red,man); l.position.set(s*.19,-.55,.1); l.rotation.x=1.35; });
function limb(m1,m2,m3,r){ return {a:mesh(cyl,m1,man),b:mesh(cyl,m1,man),j:mesh(new T.SphereGeometry(r*1.04,10,8),m1,man),e:mesh(new T.SphereGeometry(r*1.18,10,8),m3,man),r:r}; }
var arms=[limb(coat,0,black,.105),limb(coat,0,black,.105)],legs=[limb(pant,0,boot,.14),limb(pant,0,boot,.14)];
var A=V(0,0,0),B=V(0,0,0),J=V(0,0,0);
function bend(l,s,t,len,out){ var D=Math.min(s.distanceTo(t),len*1.98),h=Math.sqrt(Math.max(0,len*len-D*D/4)); J.addVectors(s,t).multiplyScalar(.5).addScaledVector(out,h); lay(l.a,s,J,l.r); lay(l.b,J,t,l.r*.86); l.j.position.copy(J); l.e.position.copy(t); }
var rope=rod(V(0,0,0),V(0,1,0),.03,yel,man);
function grip(y,off){ var u=y+off,f=Math.floor(u),e=ss(.5,1,u-f); return f+e-y; }
function pose(y){ man.position.copy(front(y,0,.95)); man.rotation.x=-.03; var z=-.68;
  [0,1].forEach(function(k){ var s=k?1:-1, hy=grip(y,.5*k)+.62, fy=grip(y,.5*(1-k))-1.95;
    A.set(s*.33,.56,.06); B.set(s*.34,hy,z); bend(arms[k],A,B,.62,tmpOut(s*.75,-.55,.35)); A.set(s*.16,-.42,.06); B.set(s*.26,fy,z+.1); bend(legs[k],A,B,.83,tmpOut(s*.62,.15,.55)); });
  lay(rope,V(.05,-.15,.36),V(.5,1.7,-.66),.028); head.rotation.set(-.1,Math.sin(y*.7)*.5,0); }
var OUT=V(0,0,0); function tmpOut(x,y,z){ return OUT.set(x,y,z).normalize(); }

/* light */
var hemi=new T.HemisphereLight(0xffffff,0x777777,1), sun=new T.DirectionalLight(0xffffff,2), fill=new T.DirectionalLight(0xbfd2ff,.3); scene.add(hemi,sun,sun.target,fill,fill.target);
if(!small){ sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); var sc=sun.shadow.camera; sc.left=sc.bottom=-24; sc.right=sc.top=24; sc.near=1; sc.far=260; sun.shadow.bias=-.0006; sun.shadow.normalBias=.05; }
function S(h){ return new T.Color().setHex(h,T.LinearSRGBColorSpace); }
/* time of day: 0 noon, 1 late light, 2 dusk, 3 night */
var day=[{top:S(0x24406f),low:S(0x6d93c2),glow:S(0x2a3038),sun:V(-.55,.72,.62),sc:0xfff3df,si:2.6,hi:.75,hc:0xa9c4ea,gc:0x8c7f66},
 {top:S(0x2a3f6e),low:S(0xc79a86),glow:S(0x7a4a20),sun:V(-.8,.3,.35),sc:0xffcf98,si:2.7,hi:.62,hc:0x9fb3df,gc:0x80664f},
 {top:S(0x1b2750),low:S(0xc9704f),glow:S(0x9a4416),sun:V(-.5,.045,-.95),sc:0xff9a5c,si:1.5,hi:.55,hc:0x8194cf,gc:0x57435a},
 {top:S(0x060b1a),low:S(0x1b2d52),glow:S(0x000000),sun:V(.5,.6,.55),sc:0x9db8ff,si:.75,hi:.42,hc:0x6d86c4,gc:0x1a2236}];
day.forEach(function(d){ d.sun.normalize(); d.sc=new T.Color(d.sc); d.hc=new T.Color(d.hc); d.gc=new T.Color(d.gc); });

/* what each part of the page shows. h climber height, d distance, e eye height above climber, l look height above climber, a angle, t time, x sideways, v veil on phones */
var shots={top:{h:93.4,d:31,e:-9,l:1.6,a:-.34,t:0,x:.2,v:0,yr:2026},about:{h:88,d:17,e:-1,l:.6,a:.42,t:.2,x:.25,v:.74,yr:2026},now:{h:80,d:24,e:1.5,l:.6,a:.62,t:.75,x:.24,v:.76,yr:2024},
 tools:{h:71,d:27,e:1,l:.5,a:.2,t:1.15,x:.24,v:.76,yr:2022},telecom:{h:60,d:36,e:5,l:0,a:-.28,t:1.8,x:.24,v:.76,yr:2016},valley:{h:52,d:70,e:24,l:11.5,a:.1,t:2.72,x:.22,v:0,yr:2011},
 early:{h:32,d:36,e:4,l:1,a:-.4,t:2.85,x:.24,v:.72,yr:2006},skills:{h:14,d:33,e:3,l:1,a:.18,t:3,x:.24,v:.74,yr:2004},end:{h:2.4,d:47,e:7,l:7,a:.3,t:3,x:.17,v:0,yr:2004}};
var marks=[],els=[].slice.call(document.querySelectorAll('[data-shot]')),year=document.getElementById('year'),veil=document.getElementById('veil'),W=1,Hh=1;
function measure(){ W=innerWidth; Hh=innerHeight; small=W<=820; R.setSize(W,Hh,false); cam.aspect=W/Hh; var max=root.scrollHeight-Hh;
  marks=els.map(function(e){ var r=e.getBoundingClientRect(),t=r.top+scrollY,c=t+r.height/2-Hh/2; return {s:shots[e.dataset.shot],a:Math.max(0,Math.min(max,r.height>Hh?t-Hh*.1:c)),b:Math.max(0,Math.min(max,r.height>Hh?t+r.height-Hh*.9:c))}; });
  marks[0].a=marks[0].b=0; marks[marks.length-1].a=marks[marks.length-1].b=max; dirty=true; }
var P={},cur=null,dirty=true;
function at(y){ var i=0; while(i<marks.length-1&&y>=marks[i+1].a) i++; var m=marks[i],n=marks[i+1],o={}; if(!n) n=m;
  var f=n.a>m.b?Math.max(0,Math.min(1,(y-m.b)/(n.a-m.b))):1; if(n===m) f=0; f=f*f*(3-2*f);
  var held=m.b>m.a?Math.max(0,Math.min(1,(y-m.a)/(m.b-m.a))):0; for(var k in m.s) o[k]=mix(m.s[k],n.s[k],f); if(n!==m) o.h-=Math.min(5,(m.s.h-n.s.h)*.4)*held*(1-f); return o; }
var tc=new T.Color();
function draw(now){ var want=at(scrollY),q=calm||!cur?1:.11; if(!cur) cur=Object.assign({},want); var mv=0; for(var k in want){ var dl=(want[k]-cur[k])*q; cur[k]+=dl; mv+=Math.abs(dl); }
  var s=cur,t=Math.max(0,Math.min(2.999,s.t)),i=Math.floor(t),f=t-i,a=day[i],b=day[i+1],time=calm?3:now/1000;
  skyU.top.value.lerpColors(a.top,b.top,f); skyU.low.value.lerpColors(a.low,b.low,f); skyU.glow.value.lerpColors(a.glow,b.glow,f); skyU.sun.value.copy(a.sun).lerp(b.sun,f).normalize();
  tc.copy(skyU.low.value); scene.fog.color.setRGB(tc.r*.92,tc.g*.94,tc.b,T.SRGBColorSpace);
  sun.color.lerpColors(a.sc,b.sc,f); sun.intensity=mix(a.si,b.si,f); hemi.intensity=mix(a.hi,b.hi,f); hemi.color.lerpColors(a.hc,b.hc,f); hemi.groundColor.lerpColors(a.gc,b.gc,f);
  var nt=ss(1.6,2.7,s.t); stars.uniforms.o.value=ss(2.1,3,s.t)*.95; lights.uniforms.o.value=nt; beacons.uniforms.o.value=nt*(.65+.35*Math.sin(time*2.2)); links.uniforms.o.value=nt; links.uniforms.t.value=time; lights.uniforms.t.value=stars.uniforms.t.value=time; pl.intensity=nt*7;
  var pr=R.getPixelRatio(); lights.uniforms.k.value=beacons.uniforms.k.value=pr*2.15; stars.uniforms.k.value=pr*1.5;
  lamp.color.setRGB(.2+nt*(.6+.4*Math.sin(time*2.2)),.06,.05);
  pose(s.h);
  var mob=small&&cam.aspect<1, dist=s.d*(mob?1.28:1), drift=calm?0:Math.sin(time*.16)*.035, an=s.a+drift, ey=s.h+s.e;
  cam.position.set(Math.sin(an)*dist,Math.max(ey,4.2),Math.cos(an)*dist); cam.lookAt(0,s.h+s.l,0);
  var sx=mob?s.x*-.28:-s.x, sy=mob?.17*(1-Math.min(1,s.v*1.6)):0; cam.setViewOffset(W,Hh,W*sx,Hh*sy,W,Hh); cam.updateProjectionMatrix();
  sky.position.copy(cam.position); sun.target.position.set(0,s.h,0); sun.position.copy(skyU.sun.value).multiplyScalar(120).add(sun.target.position); fill.target.position.set(0,s.h,0); fill.position.set(cam.position.x+10,s.h+12,cam.position.z); fill.intensity=mix(.25,.55,nt);
  if(veil) veil.style.opacity=small?s.v:1; if(year){ year.parentNode.style.opacity=small?1-Math.min(1,s.v*2):1; var yy=String(Math.round(s.yr)); if(year.textContent!==yy) year.textContent=yy; }
  R.render(scene,cam); return mv; }
function loop(now){ requestAnimationFrame(loop); if(document.hidden) return; if(calm&&!dirty) return; draw(now); dirty=false; }
addEventListener('resize',measure); addEventListener('scroll',function(){dirty=true},{passive:true}); addEventListener('load',measure); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(measure);
canvas.addEventListener('webglcontextlost',function(e){ e.preventDefault(); root.classList.remove('gl'); });
measure(); draw(0); requestAnimationFrame(loop);
})();
