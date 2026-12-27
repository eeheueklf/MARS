// 로드맵의 입체 아이콘 — 도자기(어두운 테마에서는 어두운 유리) 같은 덩어리 안에 이룬 만큼 빛이 찬다 (GoalOrb.tsx 가 그린다).
// T 시간(초), L 찬 만큼(0 ~ 1), K 모양(types/goal.ts 의 SHAPES 차례), C 색(0 돈, 1 나, 2 사람), H 눌렀을 때의 출렁임(1 → 0), M 마우스 쪽으로 기울기, R 그림의 폭(px), N 어두운 테마(0, 1)
// 하트(heart), 별(star), 부드럽게 잇기(sm)는 Inigo Quilez 가 공개한 수식을 따랐다 (THIRD_PARTY_LICENSES.txt)
export const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'
export const FRAGMENT = `precision highp float;uniform float T,L,K,C,H,R,N;uniform vec2 M;
mat2 r(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sm(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
vec3 loc(vec3 p){float s=1.+H*.16*sin(T*13.);p.y*=s;p.xz/=sqrt(s);p.y-=.04*sin(T*1.1+K);p.xy*=r(M.x*.25+.07*sin(T*.7+K));return p;}
float puff(float d,float z,float k){return length(vec2(max(d+k,0.),z))-k;}
float heart(vec2 p){p.x=abs(p.x);if(p.y+p.x>1.)return length(p-vec2(.25,.75))-.35355;vec2 a=p-vec2(0,1),b=p-.5*max(p.x+p.y,0.);return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y);}
float star(vec2 p){vec2 a=vec2(.809,-.588),b=vec2(-.809,-.588);p.x=abs(p.x);p-=2.*max(dot(a,p),0.)*a;p-=2.*max(dot(b,p),0.)*b;p.x=abs(p.x);p.y-=.78;vec2 e=.52*vec2(.588,.809)-vec2(0,1);float g=clamp(dot(p,e)/dot(e,e),0.,.78);return length(p-e*g)*sign(p.y*e.x-p.x*e.y);}
float map(vec3 q){vec3 p=loc(q);
 if(K>2.5){p.xz*=r(.35*sin(T*.5));
  if(K<3.5)return puff(heart((p.xy+vec2(0,.74))/1.3)*1.3,p.z,.3)*.8;
  if(K<4.5)return (puff(star(p.xy)-.1,p.z,.26)-.03)*.7;
  if(K<5.5){float a=mod(atan(p.x,p.y)+.6283,1.2566)-.6283,l=length(p.xy);vec3 e=vec3(l*sin(a),l*cos(a),p.z);return sm(length((e-vec3(0,.46,0))*vec3(1,1,1.2))-.31,length(p-vec3(0,0,.1))-.27,.06)*.75;}
  if(K<6.5){float d=sm(length(p-vec3(-.42,-.14,0))-.34,length(p-vec3(.44,-.16,0))-.32,.12);d=sm(d,length(p-vec3(-.08,.16,0))-.44,.1);return sm(d,length(p-vec3(.08,-.2,.06))-.32,.14);}
  if(K<7.5){p.yz*=r(.5);return length(vec2(length(p.xy)-.52,p.z))-.25;}
  if(K>8.5){p.xy*=r(.38);p.yz*=r(-.42);float d=length(vec2(max(abs(length(p.xz)-.8)-.1,0.),p.y))-.035;return min(length(p)-.52,d)*.9;}
  p.xy*=r(-.4);return puff(-sm(-(length(p.xy)-.78),length(p.xy-vec2(.36,.1))-.52,.08),p.z,.24)*.8;}
 if(K<.5){p.xz*=r(.62+.28*sin(T*.5));vec2 d=abs(vec2(length(p.xy),p.z))-vec2(.62,.06);float c=min(max(d.x,d.y),0.)+length(max(d,0.))-.2;float i=length(vec2(length(p.xy)-.5,abs(p.z)-.27))-.035;return -sm(-c,i,.07);}
 if(K<1.5){float t=clamp((p.y+.78)/1.5,0.,1.);p.x+=.13*(1.-t)*(1.-t)*sin(T*.6+.6);float R=.09+.62*pow(t,.62);vec3 e=vec3(p.x,p.y-.14,p.z);float b=length(e)-.66;float c=length(p-vec3(0,clamp(p.y,-.72,.1),0))-R*.93;return sm(b,c,.16)*.7;}
 float a=T*.45;vec3 o=vec3(.36*cos(a*.0+.35),.2+.03*sin(T),.16*sin(a));return sm(length(p-o)-.5,length(p+o)-.42,.2);}
vec3 nor(vec3 p){vec2 e=vec2(.004,0);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
void main(){vec2 u=(gl_FragCoord.xy/R-.5)*2.2;vec3 ro=vec3(u*.9,3.2),rd=normalize(vec3(u*.1,-3.2));float t=1.8,d,m=9.;
 for(int i=0;i<72;i++){d=map(ro+rd*t);m=min(m,d);if(d<.002||t>5.)break;t+=d*.85;}
 if(d>.02){float a=smoothstep(.012,0.,m);gl_FragColor=vec4(mix(vec3(.86,.85,.9),vec3(.30,.30,.36),N)*a,a);if(t>5.||a<.01)gl_FragColor=vec4(0);return;}
 vec3 p=ro+rd*t,n=nor(p),l=normalize(vec3(-.55,.8,.62)),q=loc(p);float df=dot(n,l),f=pow(1.-max(n.z,0.),2.6);
 vec3 base=mix(mix(vec3(.70,.68,.80),vec3(.09,.09,.12),N),mix(vec3(.995,.985,1.),vec3(.30,.29,.35),N),smoothstep(-.75,.8,df));base=mix(base,mix(vec3(1.,.93,.93),vec3(.20,.17,.20),N),.5*smoothstep(.1,-.9,n.y));
 vec2 w=q.xy*1.7+vec2(q.z*.6,0);for(int i=0;i<4;i++){float k=float(i)+1.;w+=vec2(sin(w.y*1.6*k*.6+T*.5),cos(w.x*1.5*k*.6-T*.4))*.42/k*1.6;}
 float a=.5+.5*sin(w.x*1.5),b=.5+.5*sin(w.y*1.4+1.);vec3 c1,c2,c3;
 if(C<.5){c1=vec3(.08,.26,.95);c2=vec3(.15,.75,1.);c3=vec3(.35,1.,.86);}else if(C<1.5){c1=vec3(1.,.42,.12);c2=vec3(1.,.80,.42);c3=vec3(.93,.20,.45);}else{c1=vec3(.36,.18,.95);c2=vec3(.80,.40,1.);c3=vec3(.30,.62,1.);}
 vec3 g=mix(mix(c1,c2,a),c3,b*b*.8);g*=.82+.35*max(df,0.);g+=.10*c2;
 vec2 sp=q.xy*9.,id=floor(sp);float rr=h(id);vec2 o=fract(sp)-.5;float tw=step(.84,rr)*pow(.5+.5*sin(T*2.+rr*90.),3.);g+=tw*(.012/(dot(o,o)+.012)*.8+.0016/(abs(o.x*o.y)+.0016)*smoothstep(.45,.0,length(o))*.7);
 float lo=K<.5?-.82:K<1.5?-.78:K<2.5?-.62:K<5.5?-.76:K<6.5?-.52:K<8.5?-.76:-.54,hi=K<.5?.82:K<1.5?.8:K<2.5?.74:K<3.5?.72:K<5.5?.8:K<6.5?.6:K<8.5?.76:.56;float lv=lo+(hi-lo)*(L+H*.22)+.035*sin(q.x*5.+T*1.6)+.02*sin(q.z*7.-T*1.3);float e=smoothstep(lv+.13,lv-.05,q.y);
 vec3 glow=mix(c2,vec3(1),.45);vec3 col=mix(base,g,e);col=mix(col,glow,.55*exp(-pow((q.y-lv)*9.,2.)));col=mix(col,glow,.42*(1.-e)*exp(-(q.y-lv)*1.9));
 vec3 hv=normalize(l+vec3(0,0,1));col+=mix(.55,.38,N)*pow(max(dot(n,hv),0.),70.)+mix(.16,.08,N)*pow(max(dot(n,hv),0.),12.);col=mix(col,mix(vec3(1),mix(vec3(.62,.62,.72),c2,.4),N),f*mix(.38,.30,N));col*=1.-.16*smoothstep(-.2,-1.,df);
 gl_FragColor=vec4(col,1.);}`
