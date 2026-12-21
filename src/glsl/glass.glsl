uniform sampler2D landscape;
uniform sampler2D moisture;
uniform sampler2D trails;
uniform float wet;

vec3 diffuseView(vec2 v,float level){
  return textureLod(landscape,v,level).rgb;
}
vec3 scatter(vec2 uv,float blur){
 // A fine diffusion disk in front of the city. Near point lights have a
 // bright bloom ring at the edge of the circle of confusion.
 vec3 sum=vec3(0.);
 vec2 radius=vec2(1./aspect,1.)*(.005+blur*.008);
 float level=log2(max(2.,size.y*radius.y*.74));
 vec2 arm=vec2(.81,0.);
 for(int i=0;i<9;i++){
   vec3 tap=diffuseView(uv+arm*radius,level);
   sum+=tap*tap;
   arm=mat2(.766,.6428,-.6428,.766)*arm;
 }
 return sqrt(sum/9.);
}
vec3 water(vec2 uv,vec3 c,float wipe,vec3 base){
 vec2 stepSize=1./vec2(textureSize(moisture,0));
 vec2 h=texture(moisture,uv).rg;
 vec2 normal=vec2(
   texture(moisture,uv-vec2(stepSize.x,0.)).r-texture(moisture,uv+vec2(stepSize.x,0.)).r,
   texture(moisture,uv-vec2(0.,stepSize.y)).r-texture(moisture,uv+vec2(0.,stepSize.y)).r);
 float coverage=smoothstep(.003,.147,h.g);
 vec2 xy=normal*4.26;
 float k=clamp(length(xy),0.,1.);
 vec3 n=normalize(vec3(xy,1.-k*.81));
 vec2 lens=uv-vec2(n.x/aspect,n.y)*(.062+.135*h.r);
 lens.y-=.012;
 vec3 scene=diffuseView(lens,.53);
 vec3 reflection=diffuseView(vec2(.48-n.x*.39,.55-n.y*.52),2.);
 float ref=sq(abs(1.-n.z));
 vec3 light=mix(scene,reflection,.23+ref*.34);
 // The bottom half of a bead collects the bright sky. A crisp reflection
 // catches the crown of the drop, with a second light at its lower rim.
 vec3 env=mix(vec3(.669,.818,1.),vec3(.88,.95,1.),day)+flash*.5;
 vec3 sun=normalize(vec3(sunPos().x-.5,-.64,.7));
 float spec=pow(max(0.,dot(n,sun)),25.);
 float echo=pow(max(0.,dot(n,normalize(vec3(-.26,.75,.6)))),9.);
 float caustic=pow(max(n.y,0.),3.);
 light*=.95-.31*smoothstep(.58,.91,k);
 light+=night*env*(.089+.18*max(n.y,0.));
 light+=env*(spec*1.29+echo*.69+caustic*.39+.206*ref);
 c=mix(c,light,coverage*(1.-wipe*.48-.205*fog));
 // Condensation seeds below the size of independently simulated beads.
 vec2 grit=uv*vec2(aspect,1.)*119.;
 vec3 r=hash3(floor(grit));
 vec2 d=(fract(grit)-.2-r.xy*.6);
 float distance=length(d);
 float m=curve(.16,.075,distance)*smoothstep(.26,.82,r.z)*(1.-wipe)*(.85*rain+.44*fog);
 c+=m*(.085+clamp(d.y*8.,-1.,1.)*.52+base*.028);
 return c;
}
void main(){
 vec2 uv=p;
 vec3 c=diffuseView(uv,0.);
 float edge=min(min(p.x,1.-p.x)*aspect,min(p.y,1.-p.y));
 float grain=hash(gl_FragCoord.xy);
 if(wet>0.||fog>0.){
   vec3 base=c;
   vec2 st=uv*vec2(aspect,1.);
   float noisy=.40*noise(st*8.)+.28*noise(st*36.)+.21*noise(st*91.)+.11*grain;
   float wipe=texture(trails,uv+vec2(noisy-.5,0.)*.005).r;
   float edges=exp(-edge*11.);
   float radius=length((uv-vec2(.99,1.))*vec2(.745,.73));
   float breath=smoothstep(.0,1.,(fog*1.48-radius*.97+noisy*.091)*2.);
   float frost=saturate(breath*(.76+.35*noisy+.18*edges)+rain*(.114+.39*edges))*(1.-wipe);
   float focus=smoothstep(.18,.995,rain)*(1.-wipe);
   c=mix(c,diffuseView(uv,clamp(log2(size.y*.0061),1.,3.2)),focus*.55);
   vec3 clouded=scatter(uv+(noisy-.5)*.008,frost);
   vec3 dew=mix(vec3(.398,.535,.692),vec3(.88,.929,.972),day)+vec3(.19,.237,.31)*flash;
   float reflectance=clamp(.52+.265*(noisy-.5)+.06*(grain-.5),0.,1.);
   clouded=mix(clouded,dew,reflectance);
   clouded+=.045*(grain-.5);
   c=mix(c,clouded,frost);
   c=water(uv,c,wipe,base);
 }
 float streak=sin((uv.x+uv.y*.41)*11.+.1);
 c+=.011*max(streak,0.)*day;
 c*=1.-.24*exp(-edge*92.);
 c+=.015*(grain-.5);
 color=vec4(c,1.);
}
