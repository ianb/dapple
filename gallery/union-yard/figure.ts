// Union Yard. The same block is projected three ways. World axes run down-right,
// down-left and up. One world unit is one horizontal art pixel.
import type { AcceptsDecl, DrawTools, ParamValues } from "@ianb/dapple";
import { paint, slide, roadStrip, type Mark, type Point } from "./surface-tea.js";

export const size = {width:1152,height:768};
export const accepts = {params:{
  finish:{type:"select",label:"Rendering",options:["Projection","Pixel","Gouache"],default:"Pixel"},
  light:{type:"select",label:"Light",options:["Morning","Golden hour","Blue hour"],default:"Golden hour"},
  roof:{type:"select",label:"Roof",options:["Sawtooth","Gable","Flat"],default:"Sawtooth"},
  siding:{type:"select",label:"Walls",options:["Brick","Enamel","Concrete"],default:"Brick"},
  bays:{type:"number",label:"Loading bays",min:1,max:4,step:1,default:3},
  tower:{type:"boolean",label:"Water tower",default:true},
  position:{type:"number",label:"Truck position",min:-74,max:52,default:0,step:.001},
  motion:{type:"select",label:"Pixel motion",options:["Smooth","Stepped","Redrawn"],default:"Smooth"},
  truck:{type:"boolean",label:"Delivery truck",default:true},
  wires:{type:"boolean",label:"Power lines",default:true},
  study:{type:"select",label:"Study",options:["Finished","Values","Silhouettes"],default:"Finished"},
}} as const satisfies AcceptsDecl;
export type Settings=ParamValues<typeof accepts.params>;
type V=[number,number,number];

// Columns are morning, late sun and after sunset. Separate paints for
// differently oriented faces allow deliberate changes of value at dusk.
const colors={
  paper:["d6e8e5","ffdfae","39365e"],edge:["21364a","382b40","13142f"],
  shadow:["92afb7","d79c80","2c274e"],base:["5e7888","805666","232244"],
  road:["738995","827782","373858"],patch:["647a89","716471","30314f"],
  walk:["cdd0bf","edbf8e","696080"],yard:["a7b3b0","be8f78","524768"],
  chalk:["fcf6d1","ffe8aa","aea1ae"],cream:["f4e3b9","ffcd83","8d7890"],
  brick:["c56246","ea7140","85445c"],brickSide:["893f37","963c37","472846"],
  enamel:["61b2ab","73b9a2","446389"],enamelSide:["336775","37636a","213655"],
  concrete:["d6cfb4","efbc8a","827d95"],concreteSide:["819098","976e69","454563"],
  metal:["638590","72667a","37375b"],steel:["a5bfc1","aea1a0","565679"],
  zinc:["deece5","ffd591","9491b6"],roof:["57768a","59607a","303056"],
  dark:["34495a","47374c","202043"],glass:["386379","43506b","1b254c"],
  sky:["8cced4","a5cdc0","557cac"],lamp:["fae4a3","ffed99","fff59e"],
  amber:["efa634","ffad31","fc843e"],red:["dc3b23","ff4825","ca3046"],
  leaf:["5d925c","84853d","2b4960"],deep:["2c5f51","424a3c","17253c"],
  lime:["abbe58","d6b242","627367"],wood:["925b41","9b4a30","493146"],
  board:["deae6d","fba651","bf6450"],tire:["192836","292032","10132c"],
};
type Ink=keyof typeof colors;
const poles=[12,47,173];
export function lampStrength(travel:number){
  const distance=Math.min(...poles.map(x=>Math.abs(x-93-travel)));
  return Math.max(0,Math.min(1,(20-distance)/12));
}

// eslint-disable-next-line complexity -- draw the projected block and its optional street furniture in depth order
export function yard(p:Settings){
  const pixel=p.finish==="Pixel";
  const time=p.light==="Morning"?0:p.light==="Golden hour"?1:2;
  const night=time===2;
  const marks:Mark[]=[];
  const travel=p.position;
  // For a sprite, rasterize at rest. Translate the finished
  // pixels along the road. Redrawn samples each face at its new position.
  const sprite=pixel&&p.motion!=="Redrawn";
  const dx=sprite?0:travel;
  const dy=dx/2;
  let seed=79;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647;}
  let moving=false;
  const project=([x,y,z]:V):Point=>[180+x-y+(moving?dx:0),53+(x+y)/2-z+(moving?dy:0)];
  let ground=true;
  function ink(c:Ink){
    const h=colors[c][time]!;
    if(p.study==="Finished") return "#"+h;
    const n=p.study==="Silhouettes"?(ground?239:39):
      Math.round(parseInt(h.slice(0,2),16)*.3+parseInt(h.slice(2,4),16)*.59+parseInt(h.slice(4),16)*.11);
    return "#"+n.toString(16).padStart(2,"0").repeat(3);
  }
  function mark(c:Ink,points:Point[],width=0){marks.push({color:ink(c),points,width});}
  function face(c:Ink,...v:V[]){mark(c,v.map(project));}
  function line(c:Ink,w:number,...v:V[]){mark(c,v.map(project),w);}
  function slab(c:Ink,x:number,y:number,z:number,a:number,b:number){
    face(c,[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]);
  }
  function front(c:Ink,x:number,y:number,z:number,w:number,h:number){
    face(c,[x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h]);
  }
  function side(c:Ink,x:number,y:number,z:number,w:number,h:number){
    face(c,[x,y,z],[x,y+w,z],[x,y+w,z+h],[x,y,z+h]);
  }
  function box(x:number,y:number,z:number,w:number,b:number,h:number,a:Ink,s:Ink,t:Ink){
    front(a,x,y+b,z,w,h);side(s,x+w,y,z,b,h);slab(t,x,y,z+h,w,b);
  }
  function disc(c:Ink,pt:V,rx:number,ry:number){
    const [x,y]=project(pt);
    mark(c,Array.from({length:20},(_,i)=>[x+rx*Math.cos(i*Math.PI/10),y+ry*Math.sin(i*Math.PI/10)]));
  }
  // Each contour contributes a little more light toward the center.
  // Projection foreshortens the pools on the pavement with the road.
  function light(points:Point[],power:number){
    if(p.study==="Silhouettes")return;
    marks.push({points,width:0,color:p.study==="Values"?"#bcbcbc":"#ffac43",power});
  }
  function pool(x:number,y:number,beam:boolean){
    for(let i=0;i<16;i++){
      const r=1-i/16;
      const contour:Point[]=Array.from({length:32},(_,j)=>{
        const angle=j*Math.PI/16;
        const u=Math.cos(angle),v=Math.sin(angle);
        // Slide the wider, dimmer rings forward. The spot is brightest
        // a short distance beyond the bumper, where the beam meets the road.
        const along=beam?10+10*r*r+19*r*u:10*r*u;
        const across=beam?9*r*v*(1+.35*r*u):9*r*v;
        return project([Math.max(0,Math.min(184,x+along)),y+across,0]);
      });
      light(contour,(beam ? .085 : .04)*(1-r*r));
    }
  }
  function pole(x:number,y:number,z:number,h:number,w=2){
    line("edge",w,[x,y,z],[x,y,z+h]);
  }
  function shrub(x:number,y:number,h:number){
    disc("deep",[x,y,1],h*.9,2);
    for(let i=0;i<13;i++){
      const a=x+(rand()-.5)*h,b=y+(rand()-.5)*h;
      const z=rand()*h*.75;
      disc(i<7?"deep":i<11?"leaf":"lime",[a,b,z+1],h*.38,h*.31);
    }
  }
  // A cutaway street block, with the late sun falling across the side lot.
  mark("paper",[[0,0],[384,0],[384,256],[0,256]]);
  slab("shadow",time===0?-7:9,4,-9,184,160);
  box(0,0,-8,184,160,8,"base","dark","yard");
  slab("road",0,118,0,184,36);
  for(let i=0;i<160;i++){
    const x=rand()*178,y=120+rand()*31;
    slab("patch",x,y,0,rand()*6,.25+rand());
  }
  for(let i=0;i<184;i+=16)slab("chalk",i,136,0,8,1);
  for(const y of [110,154]){
    box(0,y,0,184,y===110?8:6,1.5,"base","metal","walk");
    for(let i=8;i<184;i+=12)slab("yard",i,y,1.5,.7,6);
  }
  for(const x of [9,159]){
    disc("dark",[x,145,0],5,2.5);disc("metal",[x,145,0],4,1.8);
    for(let j=-2;j<=2;j+=2)line("patch",.7,[x+j-1,144,0],[x+j+1,146,0]);
  }
  // Sweep each roof down the sun vector. The ground is a finite lot.
  function cast(x:number,y:number,w:number,b:number,h:number){
    const east=time===1,reach=h*(east ? .96:-.62),south=h*(east ? .22:.56);
    const end=(u:number)=>Math.min(184,Math.max(0,u+reach));
    const a=east?x+w:x;
    const Y=Math.min(160,y+b+south);
    face("patch",[a,y,0],[end(a),y+south,0],[end(a),Y,0],[a,y+b,0]);
    face("patch",[x,y+b,0],[x+w,y+b,0],[end(x+w),Y,0],[end(x),Y,0]);
  }
  if(!night){
    cast(24,28,108,68,46);
    cast(132,68,35,30,23);
    if(p.wires)for(const x of poles){
      const u=Math.max(0,Math.min(184,x+(time===0?-43:67)));
      const v=time===0?154:130;
      line("base",1.5,[x,115,0],[u,v,0]);
      line("base",1,[u,v-5,0],[u,v+5,0]);
    }
  }else{
    if(p.wires)for(const x of poles)pool(x,126,false);
  }
  if(night&&p.truck&&!sprite)slab("dark",78+dx,118,0,50,15);
  const streetEnd=marks.length;
  if(p.truck){
    if(!night){
      cast(77+dx,117,32,16,28);
      cast(110+dx,118,12,14,23);
      slab("dark",78+dx,118,0,50,15);
    }else for(const y of [119,131])pool(128+dx,y,true);
  }
  const shadowEnd=marks.length;
  ground=false;
  for(let i=0;i<16;i++)shrub(4+i*10,6,8+rand()*12);
  for(let i=0;i<9;i++)shrub(7,15+i*10,7+rand()*12);

  function waterTower(){
    for(const y of [20,40]){
      for(const x of [136,156])pole(x,y,0,57,2.5);
      for(const z of [3,29]){
        line("metal",1.5,[136,y,z],[156,y,z+25],[136,y,z+25],[156,y,z]);
        line("metal",1.5,[156,20,z],[156,40,z+25],[156,20,z+25],[156,40,z]);
      }
    }
    disc("edge",[146,30,55],21,8);
    const [x,y]=project([146,30,55]);
    for(let i=-18;i<18;i++){
      const drop=Math.sqrt(1-i*i/324)*7;
      mark(i<-11?"steel":i<1?"zinc":i<8?"metal":"roof",[[x+i,y+drop],[x+i,y-26+drop],[x+i+1.2,y-26+drop],[x+i+1.2,y+drop]]);
    }
    for(const z of [58,76]) {
      const band:Point[]=[];
      for(let i=-18;i<=18;i++)band.push([x+i,y+55-z+7*Math.sqrt(1-i*i/324)]);
      mark("dark",band,1.4);
    }
    disc("dark",[146,30,81],20,7);
    mark("metal",[[x-20,y-26],[x,y-38],[x+20,y-26],[x,y-20]]);
    mark("steel",[[x-20,y-26],[x,y-38],[x-4,y-21]]);
    pole(146,30,93,5,1);disc("red",[146,30,98],1.5,1.5);
    letters("07",x-10,y-14,1.4,"brickSide");
  }
  // Lettering is cut from the same cells as the rest of the drawing.
  function letters(text:string,x:number,y:number,k:number,c:Ink,slope=0){
    const glyphs:Record<string,number[]>={
      U:[17,17,17,17,17,17,14],N:[17,25,25,21,19,19,17],
      I:[31,4,4,4,4,4,31],O:[14,17,17,17,17,17,14],
      "0":[14,17,17,17,17,17,14],"7":[31,1,2,4,4,8,8],
    };
    for(const ch of text){
      for(let j=0;j<7;j++)for(let i=0;i<5;i++){
        if(!(glyphs[ch]![j]!&(16>>i)))continue;
        const u=x+i*k,v=y+j*k+i*k*slope;
        mark(c,[[u,v],[u+k,v+k*slope],[u+k,v+k+k*slope],[u,v+k]]);
      }
      x+=6*k;y+=6*k*slope;
    }
  }
  if(p.tower)waterTower();
  const wall:Ink=p.siding==="Brick"?"brick":p.siding==="Enamel"?"enamel":"concrete";
  const flank:Ink=p.siding==="Brick"?"brickSide":p.siding==="Enamel"?"enamelSide":"concreteSide";
  box(24,28,0,108,68,46,wall,flank,"roof");
  for(let i=0;i<115;i++){
    const x=25+rand()*102,z=rand()*44;
    if(p.siding==="Brick")front("brickSide",x,96,z,1+rand()*3,.7);
    else if(i<35)front(flank,26+i%35*3,96,0,.45,46);
  }
  function roof(){
    const count=p.roof==="Sawtooth"?3:1, span=108/count;
    for(let i=0;i<count;i++){
      const a=24+span*i,b=a+span,m=p.roof==="Gable"?a+54:a+4;
      const h=p.roof==="Flat"?46:p.roof==="Gable"?66:61;
      face(wall,[a,96,46],[m,96,h],[b,96,46]);
      face("dark",[a,27,46],[m,27,h],[m,97,h],[a,97,46]);
      face("metal",[m,27,h],[b,27,46],[b,97,46],[m,97,h]);
      for(let j=29;j<97;j+=5)line("steel",.8,[m,j,h],[b,j,46]);
      line("zinc",1.4,[m,97,h],[m,27,h],[b,27,46]);
      line("edge",2.4,[a,97,46],[m,97,h],[b,97,46],[b,27,46]);
      line("zinc",1,[a,97,47],[m,97,h+1],[b,97,47]);
    }
    if(p.roof==="Flat")for(const x of [44,84,105]){
      box(x,46,46,13,10,6,"steel","dark","zinc");
      for(let i=1;i<5;i++)front("metal",x+1,56,46+i,10,.5);
    }
  }
  roof();
  // A six-unit bay advances exactly three scanlines on either wall.
  // Keep the whole ribbon in perspective, including the horizontal rails.
  function windows(x:number,y:number,z:number,n:number,sideWall=false){
    const pane=sideWall?side:front;
    const strip=(c:Ink,u:number,v:number,w:number,h:number)=>
      pane(c,x+(sideWall?0:u),y+(sideWall?u:0),z+v,w,h);
    strip("edge",0,0,n*6,9);
    for(let i=0;i<n;i++){
      const u=6*i+1;
      const lit=night&&(i*7+n)%5<3;
      strip(lit?"amber":"glass",u,1,5,7);
      strip(lit?"lamp":sideWall?"metal":"sky",u,5,5,2);
      strip(lit?"lamp":"steel",u,1,1,3);
      if(!pixel)strip("edge",u+2.4,1,.45,6);
    }
    strip("edge",0,4,n*6,pixel?1:.6);
    strip(sideWall?"steel":"zinc",0,-1,n*6,1);
    strip("dark",0,8,n*6,1);
  }
  for(let i=0;i<3;i++)windows(27+36*i,96,33,5);
  windows(132,32,33,10,true);
  for(const y of [30,49,68,88])side("dark",132,y,0,1,32);
  for(const x of [25,129])front(flank,x,96,0,2,46);
  // Dock, numbered shutters and a shallow projecting rain canopy.
  box(28,96,0,98,10,5,"dark","edge","walk");
  for(let i=0;i<p.bays;i++){
    const x=Math.round(77+(i-(p.bays-1)/2)*94/p.bays)-9;
    front("edge",x-1,96,5,20,21);
    front("steel",x,96,5,18,19);
    for(let j=7;j<24;j+=2)front("metal",x,96,j,18,.8);
    front("glass",x+1,96,16,16,3);
    for(let j=1;j<17;j+=4)front("sky",x+j,96,17,3,2);
    for(const a of [x-1,x+19]){pole(a,105,5,6);line("amber",2,[a,105,7],[a,105,11]);}
    front("edge",x,106,1,18,3);
    for(let j=0;j<16;j+=4)line("amber",2,[x+j,106,1],[x+j+2,106,4]);
    front("lamp",x+5,96,26,8,1.6);
  }
  box(26,95,28,104,13,2,"edge","dark","roof");
  for(let i=28;i<129;i+=6)line("steel",.7,[i,96,30],[i,108,30]);
  front("amber",26,108,29,104,1);
  // Sign over the loading apron.
  front("edge",48,108,27,48,15);
  front("red",49,108,28,46,13);
  const [sx,sy]=project([57,108,38]);
  letters("UNION",sx,sy,1,"chalk",.5);
  // Dispatch office.
  box(132,68,0,35,30,23,"cream","enamelSide","metal");
  windows(135,98,9,3);windows(167,71,9,4,true);
  front("dark",155,98,0,9,18);front("enamel",156,98,0,7,17);
  front(night?"lamp":"glass",157,98,9,5,6);
  box(131,67,22,37,33,2,"enamelSide","dark","steel");
  box(141,77,24,10,8,5,"metal","dark","zinc");
  for(let j=1;j<5;j++)front("dark",142,85,24+j,8,.6);
  for(let i=0;i<6;i++)shrub(173,60+i*8,5+i%3*2);
  function fence(a:number,b:number){
    for(let x=a;x<b;x+=4){
      line("metal",.65,[x,109,0],[Math.min(b,x+6),109,10]);
      line("metal",.65,[x,109,10],[Math.min(b,x+6),109,0]);
    }
    line("dark",1,[a,109,10],[b,109,10]);
    for(let x=a;x<=b;x+=10)pole(x,109,0,11,1.6);
  }
  for(let i=0;i<3;i++){
    const x=6+8*i;
    for(let z=0;z<(i===1?14:7);z+=7){
      box(x,94,z,7,8,7,"board","wood","cream");
      line("wood",1,[x,102,z],[x+7,102,z+7]);
    }
  }
  fence(2,32);fence(122,152);
  for(const x of [4,9,20,25,126,142,149,177])shrub(x,110,3+rand()*3);
  if(p.wires){

    for(const x of poles){
      pole(x,115,1,69,2.6);
      line("wood",1,[x-1,115,2],[x-1,115,70]);
      line("dark",2,[x,108,67],[x,122,67]);
      for(const y of [109,115,121])pole(x,y,67,3,1.5);
      line("edge",1.6,[x,115,42],[x,119,47],[x,126,47]);
      disc("dark",[x,126,47],3.5,1.6);disc("lamp",[x,126,46],2.6,1);
    }
    for(let i=1;i<poles.length;i++)for(const y of [109,115,121]){
      const a=poles[i-1]!,b=poles[i]!;
      const path:V[]=Array.from({length:25},(_,j)=>{
        const u=j/24;return [a+(b-a)*u,y,70-(b-a)*.25*u*(1-u)];
      });
      line("edge",.8,...path);
    }
  }
  const yardEnd=marks.length;
  const underLamp=night&&p.wires&&lampStrength(travel)>.5;
  if(p.truck){
    moving=true;
    if(night&&sprite)slab("dark",78,118,0,50,15);
    for(const x of [88,118]){
      disc("tire",[x,132,5],5,5.4);disc("steel",[x,132,5],2.5,2.8);disc("dark",[x,132,5],1.1,1.5);
    }
    box(78,118,7,48,14,3,"dark","edge","metal");
    box(77,117,10,32,16,18,underLamp?"board":"cream","wood",underLamp?"lamp":"chalk");
    front("red",77,133,11,32,4);front("brick",77,133,16,32,1);
    for(const x of [77,108])front("metal",x,133,10,1,18);
    for(let i=0;i<3;i++)line("brickSide",1.6,[88+i*4,133,19],[92+i*4,133,25]);
    box(110,118,9,12,14,14,"red","brickSide","amber");
    front("glass",112,132,15,9,7);front("sky",112,132,20,6,2);
    side("glass",122,119,15,12,7);side("sky",122,119,20,12,2);
    box(122,118,8,6,14,6,"brick","red","amber");
    side("dark",128,121,9,8,4);
    for(const y of [118,130])side("lamp",128,y,10,2,2);
    box(126,117,6,3,16,2,"metal","edge","zinc");
    if(night)for(const y of [119,131]){
      const [u,v]=project([128,y,11]);
      for(let r=5;r>0;r--){
        light(Array.from({length:16},(_,j)=>[u+r*Math.cos(j*Math.PI/8),v+r*Math.sin(j*Math.PI/8)]),.55/r);
      }
    }
    moving=false;
  }
  const truckEnd=marks.length;
  for(let i=0;i<22;i++)shrub(4+rand()*36,155+rand()*4,2+rand()*5);
  const lot:Point[]=([[0,0,0],[184,0,0],[184,160,0],[0,160,0]] as const)
    .map(([a,b,z]):Point=>{const [u,v]=project([a,b,z]);return [u*3,v*3];});
  return {marks,pixel,sprite,travel,streetEnd,shadowEnd,yardEnd,truckEnd,underLamp,lot};
}

export function draw(d:DrawTools<typeof accepts>,_model:undefined,p:Settings){
  const {marks,pixel,sprite,travel,streetEnd,shadowEnd,yardEnd,truckEnd,underLamp,lot}=yard(p);
  if(p.finish==="Projection")return d.group({scale:3},marks.map(m=>m.width?
    d.polyline(m.points,{stroke:m.color,strokeWidth:m.width}):
    d.polygon(m.points,m.power===undefined?{fill:m.color}:{fill:m.color,blend:"screen",opacity:m.power})));
  const deps=[p.light,p.roof,p.siding,p.bays,p.tower,p.wires,p.study];
  if(!sprite||!p.truck){
    return d.use(d.pixels({key:"yard",...size,deps:[...deps,p.finish,p.truck,travel]},({data})=>paint(marks,{data,pixel})),0,0);
  }
  const scale=3;
  const x=scale*(p.motion==="Stepped"?Math.round(travel):travel);
  const y=scale*(p.motion==="Stepped"?Math.round(travel/2):travel/2);
  function layer(key:string,start:number,end:number){
    return d.use(d.pixels({key,...size,deps},({data})=>
      paint(marks.slice(start,end),{data,pixel:true})),0,0);
  }
  function movingLayer(key:string,start:number,end:number){
    const {width,height}=roadStrip;
    const picture=d.pixels({key,width,height,deps:[p.light,p.study,underLamp,x,y]},({data})=>
      slide(marks.slice(start,end),{data,x,y}));
    const beam=key==="roadLights"&&p.light==="Blue hour";
    return d.use(picture,roadStrip.x,roadStrip.y,{blend:beam?"screen":"normal"});
  }
  return [
    layer("street",0,streetEnd),
    ...(shadowEnd>streetEnd?[d.clip([lot],movingLayer("roadLights",streetEnd,shadowEnd))]:[]),
    layer("buildings",shadowEnd,yardEnd),
    movingLayer("truck",yardEnd,truckEnd),
    layer("verge",truckEnd,marks.length),
  ];
}
