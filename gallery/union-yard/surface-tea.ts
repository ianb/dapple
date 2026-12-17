// Both raster finishes start with the same ordered list of projected faces.
export type Point=[number,number];
export interface Mark {points:Point[];width:number;color:string}
export function paint(marks:Mark[],opts:{data:Uint8ClampedArray;pixel:boolean}){
  const {data,pixel}=opts;
  const scale=pixel?1:3,W=384*scale,H=256*scale;
  const src=new Uint32Array(W*H);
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
      if(left<right)src.fill(color,y*W+left,y*W+right);
    }
  }
  function put(i:number,c:number,tone:number,warm:number){
    data[i*4]=(c>>16)+tone+warm;
    data[i*4+1]=((c>>8)&255)+tone;
    data[i*4+2]=(c&255)+tone-warm;
    data[i*4+3]=255;
  }
  if(pixel){
    for(let y=0;y<768;y++)for(let x=0;x<1152;x++)put(y*1152+x,src[Math.floor(y/3)*384+Math.floor(x/3)]!,0,0);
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
