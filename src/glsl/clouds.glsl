// March a slab of humid air along each camera ray. The low frequencies describe
// the weather front. Small, increasingly rough octaves erode the cloud edges.
float field(vec3 v) {
 return textureLod(volume,v*(1./64.),0.).r;
}
float density(vec3 v, float detail) {
 float h=v.y;
 vec3 s=v*vec3(1.6,1.56,1.6);
 s.x+=seed+.024*t*wind*crosswind;
 s.z+=seed*3.791;
 float a=field(s)*.56;
 s=s*2.03+vec3(1.7,3.2,2.7);
 a+=field(s)*.276;
 s=s*2.09+vec3(4.,5.,.016*t);
 a+=field(s)*.138;
 s=s*2.05+vec3(.005*t,12.,16.);
 a+=field(s)*.07;
 if(detail>0.5) a+=(field(s*2.06)*.044+field(s*4.17)*.027-.035);
 float layer=smoothstep(0.,.18,h)*curve(1.0,.45,h);
 return saturate((a-.833+cloud*.365+overcast*.22+layer*.12)*4.8)*layer;
}
void main() {
 vec2 st=vec2(p.x,p.y*.81);
 vec2 camera=vec2((st.x-.5-eye.x)*aspect,horizon-st.y+eye.y);
 if(camera.y<-.03){color=vec4(0.);return;}
 vec3 ray=normalize(vec3(camera.x,max(.081,camera.y),1.26));
 vec3 light=normalize(vec3(sunPos().x-.5,max(.12,altitude),.98));
 float travel=1.0/ray.y;
 float stride=min(.145,(1./ray.y)/32.);
 float shade=0., trans=1., elev=0.;
 travel+=stride*hash(floor(gl_FragCoord.xy));
 for(int i=0;i<40;i++){
   vec3 pt=travel*ray-vec3(0.,1.,0.);
   if(pt.y>1.||trans<.008||travel>15.)break;
   float d=density(pt,1.);
   if(d>.0001){
    float shadow=density(pt+light*.13,0.)*.85+density(pt+light*.37,0.)*.55;
    float lighting=exp(-3.4*shadow)+.28*pt.y;
    float a=1.-exp(-d*stride*9.);
    shade+=trans*a*lighting;
    elev+=trans*a*pt.y;
    trans*=1.-a;
   }
   travel+=stride;
 }
 float opacity=(1.-trans);
 color=vec4(saturate(shade),elev,0.,opacity);
}
