precision highp float;
precision highp sampler3D;
in vec2 p;
out vec4 color;
uniform float t; // Seconds on the simulation clock
uniform float aspect;
uniform vec2 size;
uniform float city;
uniform float seed;
uniform float day;
uniform float night;
uniform float dusk;
uniform float sunset;
uniform float altitude;
uniform float angle;
uniform float rain;
uniform float overcast;
uniform float cloud;
uniform float wind;
uniform float crosswind;
uniform float snow;
uniform float mist;
uniform float flash;
uniform float fog;
uniform vec2 eye;
uniform float scaleX;
uniform float horizon;
uniform sampler2D randomTex;
uniform sampler3D volume;
const float PI=3.141592654;
const vec3 white=vec3(1.);
float saturate(float n){return clamp(n,0.,1.);}
float sq(float n){return n*n;}
float curve(float a,float b,float x){return smoothstep(0.,1.,saturate((x-a)/(b-a)));}
float hash(vec2 uv){
 vec3 r=fract(uv.xyx*vec3(.1031,.11369,.13787));
 r+=dot(r,r.yzx+19.19);
 return fract((r.x+r.y)*r.z);
}
vec3 hash3(vec2 v){
 vec3 a=fract(v.xyx*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yxz+33.33);
 return fract((a.xxy+a.yzz)*a.zyx);
}
float noise(vec2 xy){
 vec2 f=fract(xy);
 vec2 u=f*f*(3.-2.*f);
 return textureLod(randomTex,(floor(xy)+u+0.5)/256.,0.).r;
}
vec2 sunPos(){
 float h=pow(abs(altitude),0.69)*sign(altitude);
 return vec2(0.52-.304*cos(angle*PI), horizon-h*(horizon-.073))+eye;
}
vec2 moonPos(){
 float h=pow(max(-altitude,0.),.54);
 return vec2(0.53+.291*cos(angle*PI),horizon-h*(horizon-.155))+eye;
}
vec2 distanceTo(vec2 point,vec2 target){ return (point-target)*vec2(aspect,1.); }
