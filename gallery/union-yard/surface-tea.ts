// Both raster finishes start with the same ordered list of projected faces.
export type Point=[number,number];
export interface Mark {points:Point[];width:number;color:string;power?:number}

// Screen preserves the surface color below a lamp. On an empty layer
// this produces the light alone for the browser to screen over the street.
function screen(base:number,source:number,power:number){
  let out=0;
  for(const shift of [16,8,0]){
    const value=(base>>shift)&255;
    out|=Math.round(value+(255-value)*((source>>shift)&255)*power/255)<<shift;
  }
  return out;
}
function raster(marks:Mark[],pixel:boolean){
  const scale=pixel?1:3,W=384*scale,H=256*scale;
  const src=new Uint32Array(W*H);
  const lightOnly=marks[0]?.power!==undefined;
  for(const m of marks){
    const color=parseInt(m.color.slice(1),16);
    const pts=m.points.map(([x,y]):Point=>[x*scale,y*scale]);
    if(m.width){
      const size=Math.max(1,Math.round(m.width*scale)),off=Math.floor(size/2);
      for(let i=1;i<pts.length;i++){
        const [a,b]=pts[i-1]!,[x,y]=pts[i]!;
        const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-a),Math.abs(y-b))));
        for(let j=0;j<=n;j++){
          const u=Math.floor(a+(x-a)*j/n)-off,v=Math.floor(b+(y-b)*j/n)-off;
          for(let k=0;k<size;k++)src.fill(color,(v+k)*W+u,(v+k)*W+u+size);
        }
      }
      continue;
    }
    // Intersect each scanline with the face using pixel centers.
    const ys=pts.map(p=>p[1]);
    for(let y=Math.floor(Math.min(...ys));y<Math.max(...ys);y++){
      let left=W,right=0;
      for(let i=0;i<pts.length;i++){
        const [a,b]=pts[i]!,[x,v]=pts[(i+1)%pts.length]!;
        if((b>y+.5)===(v>y+.5))continue;
        const u=Math.ceil(a+(y+.5-b)*(x-a)/(v-b)-.5);
        left=Math.min(left,u);right=Math.max(right,u);
      }
      if(left>=right)continue;
      if(m.power===undefined)src.fill(color,y*W+left,y*W+right);
      else for(let i=y*W+left;i<y*W+right;i++){
        // On a normal sprite the glow can only brighten painted cells.
        if(lightOnly||src[i])src[i]=screen(src[i]!,color,m.power);
      }
    }
  }
  return src;
}

// Both moving layers stay anchored to the same strip of output pixels.
// A Dapple symbol placement itself always snaps to a device pixel.
export const roadStrip={width:780,height:480,x:90,y:216};
export function slide(marks:Mark[],options:{data:Uint8ClampedArray;x:number;y:number}){
  const {data,x,y}=options;
  const src=raster(marks,true);
  const fx=x-Math.floor(x),fy=y-Math.floor(y);
  const left=roadStrip.x-Math.floor(x),top=roadStrip.y-Math.floor(y);
  // A 3x3 art cell covers whole output pixels except along its edges.
  // Only these boundary pixels need contributions from neighboring cells.
  // Only sample the sprite's footprint, leaving the rest transparent.
  const points=marks.flatMap(m=>m.points);
  const xs=points.map(pt=>pt[0]),ys=points.map(pt=>pt[1]);
  const x0=Math.max(0,3*Math.floor(Math.min(...xs))-left-3);
  const x1=Math.min(roadStrip.width,3*Math.ceil(Math.max(...xs))-left+4);
  const y0=Math.max(0,3*Math.floor(Math.min(...ys))-top-3);
  const y1=Math.min(roadStrip.height,3*Math.ceil(Math.max(...ys))-top+4);
  for(let j=y0;j<y1;j++){
    const v=j+top;
    const ay=v%3===0?fy:0;
    const row=Math.floor(v/3)*384;
    for(let i=x0;i<x1;i++){
      const u=i+left;
      const ax=u%3===0?fx:0;
      const index=row+Math.floor(u/3);
      const a=src[index]!,b=src[index-1]!,c=src[index-384]!,e=src[index-385]!;
      if(!(a|b|c|e))continue;
      // Exclude transparent cells from the color average, retaining coverage.
      const wa=a?(1-ax)*(1-ay):0,wb=b?ax*(1-ay):0;
      const wc=c?(1-ax)*ay:0,we=e?ax*ay:0;
      const alpha=wa+wb+wc+we;
      if(!alpha)continue;
      const dst=(j*roadStrip.width+i)*4;
      for(let k=0;k<3;k++){
        const shift=16-8*k;
        data[dst+k]=(((a>>shift)&255)*wa+((b>>shift)&255)*wb+
          ((c>>shift)&255)*wc+((e>>shift)&255)*we)/alpha;
      }
      data[dst+3]=255*alpha;
    }
  }
}

export function paint(marks:Mark[],opts:{data:Uint8ClampedArray;pixel:boolean}){
  const {data,pixel}=opts;
  const src=raster(marks,pixel);
  function put(i:number,c:number,tone:number,warm:number){
    data[i*4]=(c>>16)+tone+warm;
    data[i*4+1]=((c>>8)&255)+tone;
    data[i*4+2]=(c&255)+tone-warm;
    data[i*4+3]=255;
  }
  if(pixel){
    // Unpainted cells stay transparent between layers. No palette entry
    // uses the zero sentinel.
    for(let y=0;y<768;y++)for(let x=0;x<1152;x++){
      const color=src[Math.floor(y/3)*384+Math.floor(x/3)]!;
      if(color)put(y*1152+x,color,0,0);
    }
    return;
  }
  gouache(src,{data,put});
}

function gouache(src:Uint32Array,{data,put}:{data:Uint8ClampedArray;put:(i:number,c:number,tone:number,warm:number)=>void}){
  const W=1152,H=768;
  // Broken opaque strokes. Broad daubs establish the planes, smaller
  // ones pick up paint near boundaries without tracing every contour.
  let seed=214;
  function random(){seed=seed*16807%2147483647;return seed/2147483647;}
  for(let i=0;i<src.length;i++)put(i,src[i]!,0,0);
  for(const k of [10,5,2]){
    for(let n=0;n<W*H/(k*k);n++){
      seed=1+(n*7919+k*2000000)%2147483646;
      const x=Math.floor(random()*W),y=Math.floor(random()*H);
      // Changing one patch of the scene must not reseed later brush marks.
      const c=src[y*W+x]!;
      seed=1+(n*3571+k*1000000)%2147483646;
      if(k<10&&src[y*W+x+k]===c&&src[(y+k)*W+x]===c&&random()<.88)continue;
      const slope=(random()-.5)*1.5-.3;
      const strength=c===src[0]?0.25:1;
      const value=(random()-.5)*23*strength,warm=(random()-.5)*17*strength;
      for(let j=-k;j<=k;j++){
        const v=value+(random()-.5)*9;
        const span=Math.floor((.95+random()*.6)*Math.sqrt(k*k-j*j));
        for(let a=-span;a<=span;a++){
          const ix=x+a,iy=y+j+Math.round(a*slope);
          if(ix>=0&&ix<W&&iy>=0&&iy<H)put(iy*W+ix,c,v,warm);
        }
      }
    }
  }
  seed=214;
  // Restore a thin layer of the underdrawing. Features narrower than a
  // brush tip (letter strokes, wires, window frames) need a stronger line.
  for(let i=0;i<src.length;i++){
    const c=src[i]!;
    const narrow=(src[i-4]!==c&&src[i+4]!==c)||(src[i-4*W]!==c&&src[i+4*W]!==c);
    const mix=narrow ? .69 : .28;
    const grain=(random()-.5)*11;
    for(let j=0;j<3;j++){
      const channel=(c>>(16-8*j))&255;
      data[i*4+j]=data[i*4+j]!*(1-mix)+channel*mix+grain;
    }
  }
}
