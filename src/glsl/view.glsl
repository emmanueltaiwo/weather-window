uniform sampler2D daylight;
uniform sampler2D lamplight;
uniform sampler2D vapor;
uniform sampler2D outside;
uniform float shore;
uniform float place;
uniform sampler2D actors;
float stars(vec2 uv, float freq) {
 vec2 s=uv*freq;
 vec2 id=floor(s);
 vec3 h=hash3(id);
 vec2 r=(fract(s)-h.xy*.84-.08)*16.;
 float lum=pow(h.z,15.)*(.75+.25*cos(t*1.7+h.x*30.));
 return (1.-smoothstep(.01,.93+.63*h.x,dot(r,r)))*lum;
}
vec3 sky(vec2 uv) {
 vec2 s=sunPos(),m=moonPos();
 vec2 ds=distanceTo(uv,s),dm=distanceTo(uv,m);
 float r=length(ds),mr=length(dm);
 float y=saturate((uv.y-eye.y)/horizon);
 float warmth=saturate(sunset+dusk*.56);
 vec3 blueTop=mix(vec3(.085,.391,.787),vec3(.18,.492,.843),day);
 vec3 blue=mix(blueTop,vec3(.924,.963,.975),pow(y,1.47));
 vec3 dark=mix(vec3(.025,.054,.144),vec3(.075,.224,.396),sq(y));
 vec3 glow=mix(vec3(.139,.167,.396),vec3(.93,.382,.462),pow(y,1.52));
 glow=mix(glow,vec3(1.,.702,.357),smoothstep(.41,1.,y)*day);
 float towardSun=exp(-abs(ds.x)*1.54);
 vec3 c=mix(dark,blue,day);
 c=mix(c,glow,clamp(dusk*.79+sunset*.29,0.,1.));
 c+=warmth*vec3(.31,.093,.035)*towardSun*sqrt(y);
 c+=vec3(1.,.62,.3)*(.78*sunset+.11)*exp(-r*4.)*day;
 float sunlit=smoothstep(-.095,.012,altitude);
 float moonlit=curve(.01,-.19,altitude);
 float star=(stars((uv-eye)*vec2(aspect,1.),54.)+.6*stars((uv-eye)*vec2(aspect,1.),102.));
 c+=night*star*(1.-y*.84)*vec3(.94,.941,1.)*.98;
 vec3 ambience=mix(vec3(.017,.047,.086),vec3(.178,.267,.369),day);
 c=mix(c,ambience+vec3(.351,.36,.367)*y*(.25+.75*day),overcast);
 float sunSize=.032+.003*sunset;
 vec3 sunColor=mix(vec3(1.,.765,.492),vec3(1.,.58,.32),sunset);
 float glare=.06*exp(-r*3.)+.142*exp(-r*8.)+.39*exp(-r*21.);
 c+=glare*sunColor*sunlit*(1.-overcast);
 vec3 moonColor=vec3(.82,.92,1.);
 float moonSize=.034;
 float rim=1.-smoothstep(moonSize-.0015,moonSize+.001,mr);
 float moonSurface=noise(dm*210.)*.12+noise(dm*420.)*.05+noise(dm*80.)*.13;
 float penumbra=smoothstep(.025,.039,length(dm-vec2(-.024,-.009)));
 c+=moonlit*(1.-overcast)*(moonColor*exp(-mr*11.)*.48+vec3(.7,.71,.86)*exp(-mr*3.6)*.08);
 c=mix(c,moonColor*(.55+.57*penumbra-moonSurface*.84),rim*moonlit*(1.-overcast));

 // Color the cloud volume according to direct, scattered and reflected light.
 vec4 q=texture(vapor,vec2(uv.x,uv.y/.81));
 // Approaching the horizon, the slant path disappears into haze before
 // hitting the volume marcher’s distance limit.
 float haze=smoothstep(.082,.196,horizon-uv.y+eye.y);
 float opacity=q.a*haze*saturate(cloud*4.32+overcast*1.46);
 float l=saturate(q.r/max(q.a,.01)*1.29);
 float elev=q.g/max(q.a,.005);
 vec3 shade=mix(vec3(.569,.705,.853),vec3(1.,.996,.97),l);
 vec3 ember=mix(vec3(.40,.285,.424),vec3(1.,.616,.411),l);
 ember+=vec3(.36,.21,.04)*towardSun;
 shade=mix(shade,ember,warmth);
 vec3 cloudNight=mix(vec3(.065,.109,.203),vec3(.175,.231,.359),l);
 cloudNight+=moonColor*exp(-mr*4.)*l*.27;
 cloudNight+=vec3(.5,.226,.159)*dusk*(.35+l);
 vec3 cloudDay=mix(shade,vec3(.20,.275,.37)+vec3(l*.48+elev*.11),overcast);
 vec3 clouds=mix(cloudNight,cloudDay,day);
 clouds+=.24*sunColor*sunlit*exp(-r*6.)*(1.-overcast);
 clouds+=.047*sunlit*sunColor*l*(1.-overcast);
 clouds=mix(clouds,c,.27*pow(y,4.));
 c=mix(c,clouds,opacity*.98);
 // Soft highlight roll-off preserves detail around the solar disc.
 vec3 excess=max(vec3(0.),c-.78);
 c=min(vec3(.78),c)+.22*(1.-exp(-excess*4.55));
 float corona=exp(-max(0.,r-sunSize)*22.);
 float shine=sunlit*(1.-overcast)*(1.-.74*opacity)*(1.-smoothstep(.65,.96,cloud));
 float radial=pow(.5+.5*cos(atan(ds.y,ds.x)*12.),6.)*exp(-r*18.);
 c=mix(c,vec3(1.08,.894,.605),corona*shine*.84);
 c+=vec3(.88,.661,.414)*shine*radial*.12;
 c=mix(c,vec3(1.12,1.07,.932),shine*(1.-smoothstep(sunSize-.004,sunSize+.004,r)));
 c+=max(vec3(0.),vec3(.084,.055,.023)*sunlit*exp(-r*4.)*(1.-overcast));
 c+=vec3(.59,.695,1.)*flash*(1.17-y*.55)*(1.-opacity*.44);
 return c;
}

// Specular returns from a field of wind-driven waves. The land and the
// little boats stay outside this water surface, even as the view moves.
vec3 waterLight(vec2 uv,vec2 st,vec3 original) {
 float mask=0.;
 if(shore<2.5){
  bool lagos=shore<1.5;
  float river=lagos?.758+.08*(1.-smoothstep(.1,.6,st.x)):.828+.08*smoothstep(.34,1.,st.x);
  mask=smoothstep(river,river+.018,st.y);
  if(lagos)mask*=smoothstep(.2,.291,st.x);
 } else if(shore<3.5){
  // Makoko. The fairway opens out between two rows of houses on stilts.
  float bank=.655+.245*pow(abs(st.x-.525)*1.85,1.65);
  mask=smoothstep(bank,bank+.026,st.y);
  mask*=smoothstep(.86,1.08,length((st-vec2(.263,.745))*vec2(9.7,26.)));
  mask*=smoothstep(.86,1.12,length((st-vec2(.127,.808))*vec2(7.1,10.3)));
 } else {
  // Tarkwa Bay. Keep the rocks, boat and bathers outside the wave field.
  mask=smoothstep(.607,.623,st.y)*curve(.772-.03*st.x,.722-.03*st.x,st.y);
  mask*=smoothstep(.083,.145,st.x)*curve(.895,.778,st.x);
  mask*=smoothstep(.92,1.14,length((st-vec2(.154,.616))*vec2(28.,43.)));
  mask*=1.-smoothstep(.693,.75,st.x)*curve(.653,.63,st.y);
 }
 if(shore>3.5&&st.y>.635&&st.y<.792&&st.x>.105&&st.x<.786){
  // Rolling breakers. The leading foam front slows as the seabed shoals.
  float depth=(st.y-.64+.043*st.x)/.158;
  float k=saturate(depth);
  float reef=noise(vec2(st.x*14.+.042*t,st.y*34.));
  float eddy=noise(st*vec2(177.,605.)-vec2(.16*t,2.8*t));
  float travel=k*(2.74-k*.786)-t*(.28+.026*wind)+reef*.084+.036*eddy;
  float wave=.5+.5*cos(6.283*travel);
  float white=smoothstep(.63,.958,wave+.22*(eddy-.52));
  float surf=smoothstep(.03,.43,depth)*curve(1.075,.939,depth)*smoothstep(.112,.18,st.x)*curve(.788,.70,st.x);
  original*=1.+surf*(wave-.5)*.252;
  vec3 foam=mix(vec3(.52,.633,.78),vec3(.98,.974,.918),day);
  foam*=vec3(1.,1.-.193*sunset,1.-.314*sunset)*(1.-.35*overcast);
  original=mix(original,foam,white*surf*(.224+.388*eddy));
 }
 if(mask<.001)return original;
 vec2 v=vec2(st.x,st.y-.56);
 vec2 q=vec2(v.x*120.,v.y*624.)/(.81+v.y);
 float u=t*(1.2+wind*.55);
 float small=noise(q*vec2(1.56,.98)+vec2(u,-u*.85));
 float low=noise(q*vec2(.72,.437)-vec2(u*.36,u*.7));
 float normal=.52*small+.48*low;
 float glimmer=smoothstep(.685,.84,normal)*(.45+.55*small);
 float x=uv.x-mix(moonPos().x,sunPos().x,day);
 float path=exp(-sq(x/(.077+.022*small)));
 vec3 color=mix(vec3(.48,.658,1.),vec3(1.,.892,.58),day);
 color=mix(color,vec3(1.,.458,.145),sunset);
 float lum=dot(original,vec3(.28,.53,.19));
 vec3 waves=original*(.89+normal*.22+(normal-.5)*night*.78);
 waves+=vec3(.09,.15,.21)*glimmer*(day+.17);
 waves+=color*(path*(glimmer*.67+.112*normal)+glimmer*lum*night)*(1.-overcast)*(.34+day*.6);
 return mix(original,waves,mask);
}
vec3 cityLights(vec2 uv) {
 vec2 coord=(uv-vec2(.5,1.)-eye*.48)*vec2(scaleX,scaleX*1.5/aspect)+vec2(.5,1.);
 vec2 sunDelta=distanceTo(uv,sunPos());
 vec3 bg=sky(uv);
 vec4 layer=texture(outside,p);
 bg=bg*(1.-layer.a)+layer.rgb;
 vec4 a=texture(daylight,coord,-.455), b=texture(lamplight,coord,-.41);
 float weight=saturate(night+.42*overcast*(1.-day*.6));
 vec3 diffuse=a.rgb/max(.002,a.a);
 vec3 emissive=b.rgb/max(.002,b.a);
 float lightLevel=dot(diffuse,vec3(.299,.587,.114));
 float gold=sunset*(1.-overcast);
 vec3 indirect=mix(vec3(.37,.46,.633),vec3(1.),day);
 diffuse*=indirect;
 diffuse=mix(diffuse,diffuse*vec3(1.16,.733,.61)+vec3(.045,.004,.047),gold);
 diffuse=mix(diffuse,vec3(.155,.198,.265)*.64+mix(diffuse,vec3(lightLevel),.56)*vec3(.38,.54,.66),overcast*.89);
 diffuse*=1.-.27*overcast;
 diffuse+=vec3(.419,.496,.696)*(.17+lightLevel)*flash;
 float twinkle=smoothstep(.6,1.,emissive.r)*sin(t*2.5+coord.x*398.+coord.y*117.);
 emissive*=1.+.072*twinkle;
 vec3 cityColor=mix(diffuse,emissive,weight);
 cityColor+=vec3(.25,.31,.45)*flash*weight;
 cityColor+=vec3(1.,.616,.218)*exp(-4.7*length(sunDelta))*day*(.21+.46*gold)*(1.-overcast);
 cityColor=mix(cityColor,mix(vec3(.08,.142,.206),vec3(.56,.674,.762),day),(.19*overcast+.64*mist)*curve(1.,.52,coord.y));
 if(shore>.5&&coord.y>.6)cityColor=waterLight(uv,coord,cityColor);
 float alpha=mix(a.a,b.a,weight)*step(0.,coord.y);
 vec3 scene=mix(bg,cityColor,alpha);
 // Moving objects are composited in front of the static architecture, then
 // lit by the same sky, floodlights, passing storms and lightning.
 if(coord.y>.3125){
   vec2 sheet=vec2(coord.x,(coord.y-.3125)/.6875);
   vec4 actor=texture(actors,sheet);
   if(shore==3. && actor.a<.66 && coord.y>.65){
     float d=noise(sheet*vec2(38.,217.)+vec2(-.18,1.45)*t);
     float q=noise(sheet*vec2(12.,66.)-vec2(.32,.693)*t);
     vec4 reflected=texture(actors,sheet+vec2(.024*(d-.48),.017*(q-.5)));
     if(reflected.a<.78) actor=reflected*smoothstep(.12,.65,d);
   }
   if(actor.a>.002){
     vec3 material=actor.rgb/actor.a;
     float pitch=1.-step(.1,abs(place-2.));
     vec3 lamp=mix(vec3(.38,.402,.49),vec3(.84,.71,.645),pitch);
     float glow=smoothstep(.87,1.,material.r)*smoothstep(.57,.86,material.g);
     vec3 col=material*mix(lamp,vec3(1.),day);
     col=mix(col,col*vec3(1.18,.74,.6)+vec3(.036,.004,.035),gold);
     col=mix(col,col*vec3(.53,.61,.74)+vec3(.055,.073,.11),overcast*.83);
     col=mix(col,material,(night+.4*overcast)*glow);
     col+=vec3(.38,.46,.68)*flash*(.29+material);
     col=mix(col,vec3(.64,.69,.73),mist*.46);
     col+=.051*(hash(floor(coord*vec2(1177.,857.)))-.5);
     scene=mix(scene,col,actor.a);
   }
 }
 return scene;
}
float rainfall(vec2 uv,float rate,float length,float offset) {
 vec2 q=uv*vec2(aspect,1.);
 q.x+=q.y*(.055+.047*wind)*crosswind;
 q*=vec2(rate,rate/6.);
 q.y-=t*(rate*.207)*length;
 q.x+=offset;
 vec2 id=floor(q);
 vec3 h=hash3(id);
 vec2 d=fract(q)-(.16+h.xy*.68);
 d.y*=1./(.66+h.y);
 return curve(.054,.0,abs(d.x))*(1.-smoothstep(.01,.192,abs(d.y)))*smoothstep(1.-rain*.87,1.,h.z);
}
float snowfall(vec2 uv,float depth) {
 vec2 q=uv*vec2(aspect,1.)*depth;
 q.y-=t*1.88;
 q.x+=t*.59*crosswind+sin(q.y*.64+t*1.2)*.18;
 vec3 h=hash3(floor(q));
 vec2 d=fract(q)-(.19+h.xy*.62);
 return curve(.104,.018,length(d))*(1.-smoothstep(.38,.96,h.z))*snow;
}
void main(){
 vec3 c=cityLights(p);
 if(rain>.01){
  float v=rainfall(p,53.,1.13,5.)*.40+rainfall(p,80.,.87,19.)*.21+rainfall(p,35.,1.96,0.)*.34;
  c=mix(c,vec3(.853,.924,1.)*(.68+.32*day),saturate(v));
 }
 if(snow>.01){
  float a=snowfall(p,18.)*.94+snowfall(p,36.)*.72+snowfall(p,53.)*.42;
  c=mix(c,vec3(.967,.994,1.),saturate(a));
 }
 color=vec4(clamp(c,0.,1.),1.);
}
