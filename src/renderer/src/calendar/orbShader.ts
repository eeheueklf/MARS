// 로드맵의 입체 아이콘 — 도자기 같은 덩어리 안에 이룬 만큼 빛이 찬다 (GoalOrb.tsx 가 그린다).
// T 시간(초), L 찬 만큼(0 ~ 1), K 모양(0 돈 — 동전, 1 나 — 물방울, 2 사람 — 붙은 두 공), H 눌렀을 때의 출렁임(1 → 0), M 마우스 쪽으로 기울기, R 그림의 폭(px)
export const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'
export const FRAGMENT = `precision highp float;uniform float T,L,K,H,R;uniform vec2 M;
mat2 r(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sm(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
vec3 loc(vec3 p){float s=1.+H*.16*sin(T*13.);p.y*=s;p.xz/=sqrt(s);p.y-=.04*sin(T*1.1+K);p.xy*=r(M.x*.25+.07*sin(T*.7+K));return p;}
float map(vec3 q){vec3 p=loc(q);
 if(K<.5){p.xz*=r(.62+.28*sin(T*.5));vec2 d=abs(vec2(length(p.xy),p.z))-vec2(.62,.06);float c=min(max(d.x,d.y),0.)+length(max(d,0.))-.2;float i=length(vec2(length(p.xy)-.5,abs(p.z)-.27))-.035;return -sm(-c,i,.07);}
 if(K<1.5){float t=clamp((p.y+.78)/1.5,0.,1.);p.x+=.13*(1.-t)*(1.-t)*sin(T*.6+.6);float R=.09+.62*pow(t,.62);vec3 e=vec3(p.x,p.y-.14,p.z);float b=length(e)-.66;float c=length(p-vec3(0,clamp(p.y,-.72,.1),0))-R*.93;return sm(b,c,.16)*.7;}
 float a=T*.45;vec3 o=vec3(.36*cos(a*.0+.35),.2+.03*sin(T),.16*sin(a));return sm(length(p-o)-.5,length(p+o)-.42,.2);}
vec3 nor(vec3 p){vec2 e=vec2(.004,0);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
void main(){vec2 u=(gl_FragCoord.xy/R-.5)*2.2;vec3 ro=vec3(u*.9,3.2),rd=normalize(vec3(u*.1,-3.2));float t=1.8,d,m=9.;
 for(int i=0;i<72;i++){d=map(ro+rd*t);m=min(m,d);if(d<.002||t>5.)break;t+=d*.85;}
 if(d>.02){float a=smoothstep(.012,0.,m);gl_FragColor=vec4(vec3(.86,.85,.9)*a,a);if(t>5.||a<.01)gl_FragColor=vec4(0);return;}
 vec3 p=ro+rd*t,n=nor(p),l=normalize(vec3(-.55,.8,.62)),q=loc(p);float df=dot(n,l),f=pow(1.-max(n.z,0.),2.6);
 vec3 base=mix(vec3(.70,.68,.80),vec3(.995,.985,1.),smoothstep(-.75,.8,df));base=mix(base,vec3(1.,.93,.93),.5*smoothstep(.1,-.9,n.y));
 vec2 w=q.xy*1.7+vec2(q.z*.6,0);for(int i=0;i<4;i++){float k=float(i)+1.;w+=vec2(sin(w.y*1.6*k*.6+T*.5),cos(w.x*1.5*k*.6-T*.4))*.42/k*1.6;}
 float a=.5+.5*sin(w.x*1.5),b=.5+.5*sin(w.y*1.4+1.);vec3 c1,c2,c3;
 if(K<.5){c1=vec3(.08,.26,.95);c2=vec3(.15,.75,1.);c3=vec3(.35,1.,.86);}else if(K<1.5){c1=vec3(1.,.42,.12);c2=vec3(1.,.80,.42);c3=vec3(.93,.20,.45);}else{c1=vec3(.36,.18,.95);c2=vec3(.80,.40,1.);c3=vec3(.30,.62,1.);}
 vec3 g=mix(mix(c1,c2,a),c3,b*b*.8);g*=.82+.35*max(df,0.);g+=.10*c2;
 vec2 sp=q.xy*9.,id=floor(sp);float rr=h(id);vec2 o=fract(sp)-.5;float tw=step(.84,rr)*pow(.5+.5*sin(T*2.+rr*90.),3.);g+=tw*(.012/(dot(o,o)+.012)*.8+.0016/(abs(o.x*o.y)+.0016)*smoothstep(.45,.0,length(o))*.7);
 float lo=K<.5?-.82:K<1.5?-.78:-.62,hi=K<.5?.82:K<1.5?.8:.74;float lv=lo+(hi-lo)*(L+H*.22)+.035*sin(q.x*5.+T*1.6)+.02*sin(q.z*7.-T*1.3);float e=smoothstep(lv+.13,lv-.05,q.y);
 vec3 glow=mix(c2,vec3(1),.45);vec3 col=mix(base,g,e);col=mix(col,glow,.55*exp(-pow((q.y-lv)*9.,2.)));col=mix(col,glow,.42*(1.-e)*exp(-(q.y-lv)*1.9));
 vec3 hv=normalize(l+vec3(0,0,1));col+=.55*pow(max(dot(n,hv),0.),70.)+.16*pow(max(dot(n,hv),0.),12.);col=mix(col,vec3(1),f*.38);col*=1.-.16*smoothstep(-.2,-1.,df);
 gl_FragColor=vec4(col,1.);}`
