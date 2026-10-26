import * as THREE from 'three';

// Periodic multiscale height fields keep the surface seamless under free rotation.
const size = 512;
function hash(x,y,seed){let n=Math.imul(x+seed,374761393)^Math.imul(y+seed,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;}
function noise(u,v,cells,seed){const x=u*cells,y=v*cells,ix=Math.floor(x),iy=Math.floor(y);const sx=x-ix,sy=y-iy,a=sx*sx*(3-2*sx),b=sy*sy*(3-2*sy);const h=(dx,dy)=>hash((ix+dx)%cells,(iy+dy)%cells,seed);return THREE.MathUtils.lerp(THREE.MathUtils.lerp(h(0,0),h(1,0),a),THREE.MathUtils.lerp(h(0,1),h(1,1),a),b);}
function dataTexture(data,color=false){const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.repeat.set(.9,.9);if(color)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;}
export function createSurfaceTextures(kind){
 const heights=new Float32Array(size*size),color=new Uint8Array(size*size*4),normal=new Uint8Array(size*size*4),roughness=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const u=x/size,v=y/size,i=y*size+x;const fine=noise(u,v,128,43),mid=noise(u,v,48,17),broad=noise(u,v,16,71);let height;
  if(kind==='cast')height=.30*broad+.36*mid+.24*fine+.10*hash(x,y,13);
  else if(kind==='blast')height=.24*noise(u,v,80,97)+.52*fine+.24*hash(x,y,71);
  else height=.42*Math.sin(v*Math.PI*2*160+.25*Math.sin(u*Math.PI*2*5))+.18*noise(u,v,96,32)+.10*hash(x,y,14);
  heights[i]=height;const shade=kind==='brushed'?192+height*20:137+height*105;const rough=kind==='cast'?160+height*85:kind==='blast'?190+height*55:130+height*45;
  for(let c=0;c<3;c++){color[i*4+c]=shade;roughness[i*4+c]=rough;}color[i*4+3]=roughness[i*4+3]=255;
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;const at=(a,b)=>heights[((b+size)%size)*size+(a+size)%size];const scale=kind==='cast'?7:kind==='blast'?3.5:1.4;const dx=(at(x-1,y)-at(x+1,y))*scale,dy=(at(x,y-1)-at(x,y+1))*scale;const n=new THREE.Vector3(dx,dy,1).normalize();normal[i]=(n.x*.5+.5)*255;normal[i+1]=(n.y*.5+.5)*255;normal[i+2]=(n.z*.5+.5)*255;normal[i+3]=255;}
 return{map:dataTexture(color,true),normalMap:dataTexture(normal),roughnessMap:dataTexture(roughness)};
}
