import {low,high,alphabet} from "./memorize-tea.js";
import type { AcceptsDecl, Drawing, DrawTools, Msg, ParamValues } from "@ianb/dapple";

const WORK = { width: 1000, height: 750 };
export const size = WORK;
export const accepts = {
  time: "always",
  params: {
    // The gallery can draw a still directly without replaying the whole drive.
    stillTime: {type:"number",min:0,max:196,default:0,panel:false},
    scene: {type:"select",options:["Backlots","Ride home","Neon valley"],default:"Backlots",label:"Scene"},
    color: {type:"select",options:["On cue","Tape","Full"],default:"On cue",label:"Backlots color",hint:"Color follows the sections of Memorize."},
    music: {type:"boolean",default:true,label:"Follow song cues",hint:"Sync Backlots to Memorize. Use the volume slider to silence the track."},
    bpm: {type:"number",min:60,max:160,default:120,step:1,label:"Tempo (BPM)",hint:"Memorize locks Backlots to 120 BPM. Adjust this for other rides."},
    demo: {type:"boolean", default:true, label:"Automatic levels", hint:"Turn off for direct control of the three levels."},
    bass: {type:"number",min:0,max:1,step:0.01,default:0.8,label:"Bass · reflections or ridges"},
    beat: {type:"number",min:0,max:1,step:0.01,default:0.85,label:"Beat · glow"},
    treble: {type:"number",min:0,max:1,step:0.01,default:0.7,label:"Treble · distant lights"},
  },
} as const satisfies AcceptsDecl;

export function init() { return {t:0,tick:0}; }
export function update(m: {t:number,tick:number}, msg: Msg<typeof accepts>) {
  return msg.type === "tick" ? {t:msg.t,tick:msg.tick} : m;
}

type Point = [number, number];
// eslint-disable-next-line complexity -- map the song cues to the three available scenes
export function draw(d: DrawTools<typeof accepts>, {t}: {t:number}, p: ParamValues<typeof accepts.params>) {
  t+=p.stillTime;
  const track=p.scene==="Backlots" && p.music;
  const seconds=t%196.0751;
  // Offset the route by four beats to put the apex at section starts.
  const phase=track ? seconds*2+4 : t*p.bpm/60;
  function level(values:string){
    const frame=Math.max(0,seconds*25-0.5);
    const n=Math.floor(frame);
    const read=(i:number)=>alphabet.indexOf(values[i]??"A")/63;
    return read(n)+(frame-n)*(read(n+1)-read(n));
  }
  const strength=track?Math.min(1,level(low)*2.4):1;
  const beat=p.beat*(p.demo?strength*Math.exp(-5*(phase%1)):1);
  const bass=p.bass*(p.demo?(track?level(low):0.5+0.5*Math.cos(Math.PI*phase)):1);
  const treble=p.treble*(p.demo?(track?level(high):Math.exp(-3*((phase*2+0.5)%1))):1);

  if(p.scene==="Backlots") {
    // Each pair marks a drop and the start of a two-second color release.
    let cue=(phase%32-12)/2;
    let release=6;
    if(track){
      cue=-1;
      for(const [start,end] of [[16,30],[48,62],[64,94],[128,142],[144,158],[176,190]] as const){
        if(seconds>=start && seconds<end+2){
          cue=seconds-start;
          release=end-start;
        }
      }
    }
    const rate=track?2:p.bpm/60;
    if(!track) cue*=2/rate;
    const fade=Math.min(1,Math.max(0,(cue*rate-release*2)/4));
    const amount=p.color==="Full"?1:p.color==="Tape" || cue<0?0:1-fade*fade*(3-2*fade);
    const scene=backlots(d,t,phase,bass,beat,treble,amount);
    if(p.color!=="On cue" || cue<0 || cue*rate>=0.5) return scene;

    const slip=Math.floor(cue*rate*12);
    const dx=[29,-17,22,-9,6,-3][slip] ?? 0;
    const bands:Point[][]=[];
    for(let i=0;i<6;i++){
      const y=70+i*115+((slip*67+i*39)%87)-40;
      const h=(i%2===0?64:13)*(6-slip)/6;
      bands.push([[0,y],[1000,y],[1000,y+h],[0,y+h]]);
      scene.push(d.rect(0,y-2,1000,2,{fill:i%2?"#ff4488":"#67fffd",opacity:0.48}));
    }
    const delayed=backlots(d,t,phase,bass,beat,treble,slip/6);
    scene.push(d.clip(bands,d.group({translate:[dx,0]},delayed)));
    return scene;
  }
  const art: Drawing[] = [];
  function halo(x:number,y:number,w:number,h:number,color:string,opacity:number) {
    art.push(d.ellipse(x,y,w,h,{fill:d.radialGradient(x,y,w,h,[[0,color],[1,color+"00"]]),opacity}));
  }
  art.push(d.background(d.linearGradient(0,0,0,400,[
    [0,"#191444"],[0.45,"#773dab"],[0.8,"#ff659f"],[1,"#ffbe87"],
  ])));
  halo(500,286,410,310,"#ff7450",0.8);
  for(let i=1;i<=105;i++){
    const x = i*417.37%1000, y = i*i*13.73%275;
    const r = (i%7===0 ? 2 : 0.85)*(1+treble);
    art.push(d.circle(x,y,r,{fill:"#fff3ed",opacity:0.55+0.35*Math.sin(i+t*1.5)}));
    if(i%7===0) halo(x,y,r*5,r*5,"#55fff1",0.5);
  }
  const sunset = d.symbol({key:"sunset"}, () => {
    const strips: Drawing[] = [];
    const sun = d.linearGradient(0,134,0,380,[[0,"#fffac2"],[0.5,"#ffba67"],[1,"#ff387c"]]);
    // Sample each exposed strip along the circular rim.
    for(let i=0;i<10;i++){
      const top = i===0 ? -132 : -42+(i-1)*18;
      const bottom = i===0 ? -44 : top+16-i*1.3;
      const edge = Array.from({length:41},(_,j)=>Math.asin(top/132)+(Math.asin(bottom/132)-Math.asin(top/132))*j/40);
      const side = (s:number) => edge.map((a):Point=>[500+s*132*Math.cos(a),266+132*Math.sin(a)]);
      strips.push(d.polygon([...side(1),...side(-1).reverse()],{fill:sun}));
    }
    return strips;
  });
  art.push(d.use(sunset,0,0));
  for(let k=0;k<3;k++){
    const ridge:Point[] = [[0,410]];
    for(let i=0;i<=100;i++){
      const x=i*10, u=x*0.016+k*6+t*0.08*(k+1);
      ridge.push([x,365+k*14-Math.abs(x-500)*0.25*(1+0.32*Math.sin(u)+0.16*Math.cos(u*3.4)+0.09*Math.sin(u*8))]);
    }
    art.push(d.polygon([...ridge,[1000,410]],{fill:["#bc5099","#773c96","#462776"][k]!}));
  }
  art.push(d.rect(0,390,1000,360,{fill:d.linearGradient(0,390,0,750,[[0,"#ff759c"],[0.12,"#632aa1"],[0.52,"#251453"],[1,"#110d31"]])}));
  if(p.scene==="Ride home") {
    street(d,art,t,bass,beat);
  } else {
    // Fixed world rows approach the camera. Connect matching columns across depth.
    const travel=t*3.3;
    let previous:Point[]=[];
    for(let j=54;j>=1;j--){
      const world = Math.floor(travel)+j;
      const scale = 230/(world-travel+0.8);
      const row:Point[]=[];
      for(let i=-20;i<=20;i++){
        const a = Math.abs(i);
        const h = Math.max(0,a-3)*0.42*(1+0.25*bass)*
          (1+0.25*Math.sin(world*0.48+i*0.67)+0.12*Math.cos(i*1.7+world*0.28));
        row.push([500+i*scale,390+(4-h)*scale]);
      }
      const opacity=Math.min(1,(54-j)/20);
      if(previous.length > 0){
        art.push(d.polygon([...previous,...row.slice().reverse()],{fill:"#281052",opacity:0.32*opacity}));
        for(const [i,[x,y]] of row.entries()){
          const [px,py]=previous[i]!;
          if(Math.max(x,px)<0 || Math.min(x,px)>1000) continue;
          art.push(d.line(px,py,x,y,{stroke:Math.abs(i-20)===3?"#55fff1":"#ae79ff",strokeWidth:1+scale/120,opacity:0.7*opacity}));
        }
      }
      art.push(d.polyline(row,{stroke:"#ff59b9",strokeWidth:1+scale/95,opacity:0.88*opacity}));
      previous=row;
    }
    const x=500+68*Math.sin(t*0.55), y=520+8*Math.sin(t*1.8);
    halo(x,614,94,19,"#09031e",1);
    halo(x,604,83+beat*40,12+beat*14,"#55fff1",0.5+0.5*beat);
    halo(x,y,89+beat*34,89+beat*34,"#ff419f",0.55);
    art.push(d.circle(x,y,45,{fill:d.linearGradient(0,y-45,0,y+45,[
      [0,"#fffaff"],[0.12,"#83eeff"],[0.34,"#9463ed"],[0.49,"#ff95c4"],[0.52,"#fff5bc"],
      [0.54,"#180c40"],[0.75,"#391080"],[0.94,"#ff50af"],[1,"#ffe5ff"],
    ]),stroke:"#ffe2ff",strokeWidth:1.6}));
    halo(x-17,y-29,16,11,"#ffffff",1);
    art.push(d.ellipse(x-17,y-29,6,3,{fill:"#ffffff"}));
  }
  const scanlines = d.symbol({key:"scanlines"}, () =>
    Array.from({length:188},(_,i)=>d.rect(0,i*4,1000,1,{fill:"#160934",opacity:0.11})));
  art.push(d.use(scanlines,0,0));
  return art;
}

// Project the street, buildings and wires from the same moving viewpoint.
function street(d:DrawTools<typeof accepts>, art:Drawing[], t:number, bass:number, beat:number) {
  const travel=6*t+8;
  const ink="#302052";
  const eye=2.65;
  const point=(x:number,h:number,z:number):Point=>[500+480*x/z,390+480*(eye-h)/z];
  const face=(fill:string,...points:Point[])=>art.push(d.polygon(points,{fill}));
  const line=(stroke:string,strokeWidth:number,...points:Point[])=>art.push(d.polyline(points,{stroke,strokeWidth}));
  const ground=(a:number,b:number,z:number,end:number,c:string,h=0)=>
    face(c,point(a,h,z),point(b,h,z),point(b,h,end),point(a,h,end));
  art.push(d.rect(0,390,1000,360,{fill:d.linearGradient(0,390,0,750,[
    [0,"#ffb28f"],[0.12,"#af558e"],[0.42,"#503579"],[1,"#211a4c"]])}),
    d.ellipse(500,438,95+50*bass,300,{fill:d.radialGradient(500,438,95+50*bass,300,[[0,"#ff968574"],[1,"#ff659f00"]])}));
  for(const s of [-1,1]){
    ground(s*3.6,s*30,3,200,"#433476");
    ground(s*3.6,s*5.1,3,200,"#90649d",0.1);
    ground(s*3.56,s*3.64,3,200,"#ff8cbe");
    ground(s*3.28,s*3.32,3,200,"#6cf5ed");
    for(let i=0;i<30;i++){
      const z=2+i*2.5-travel%2.5;
      if(z<1) continue;
      ground(s*3.66,s*5.1,z,z+0.055,"#4e387e",0.1);
      line("#ff97cf44",1,point(0,0,z),point(s*3.56,0,z));
    }
    for(let i=0;i<25;i++){
      const z=3+i*5-travel%5;
      if(z+2.4>3) ground(s*0.035,s*0.09,Math.max(2,z),z+2.4,"#ffe0a6");
    }
    for(let j=10;j>=-2;j--){
      const block=Math.floor(travel/14)+j;
      const z=block*14-travel+(s===1?4:0);
      const variant=block*13+s*7;
      const front=7.1+0.55*Math.sin(variant);
      const height=3.6+(variant%3===0?1.85:0);
      const P=(x:number,h:number,u:number)=>point(s*x,h,Math.max(1,z+u));
      const wall=(u:number,v:number,lo:number,hi:number,c:string,x=front)=>
        face(c,P(x,lo,u),P(x,lo,v),P(x,hi,v),P(x,hi,u));
      if(z+11>5){
        const siding=["#bb739b","#7d80ba","#c2819e","#6992b1"][Math.abs(variant)%4]!;
        const h=height;
        ground(5.1*s,front*s,Math.max(1,z+6),z+7.5,"#b088aa",0.08);
        face("#55366f",P(front,0,2),P(15,0,2),P(15,h,2),P(front,h,2));
        wall(2,11,0,h,siding);
        face(siding,P(front,h-0.05,2),P(front,h+2.35,6.5),P(front,h-0.05,11));
        face(ink,P(front-0.35,h,1.45),P(15,h,1.45),P(15,h+2.6,6.5),P(front-0.35,h+2.6,6.5));
        const roofScale=480/Math.max(5,z+6);
        const roof=[P(front-0.35,h,1.45),P(front-0.35,h+2.6,6.5),P(front-0.35,h,11.55)];
        line(ink,roofScale*0.33,...roof);
        line("#ffaeaf",roofScale*0.13,...roof);
        wall(5.8,7.2,0,2.6,ink);
        wall(6,7,0,2.4,"#76508c");
        wall(6.1,6.9,1.4,2.2,"#ffcf91");
        for(const y of h>5?[0.8,3.35]:[0.8]){
          for(const u of [2.85,8.25]){
            wall(u,u+1.95,y,y+1.65,ink);
            wall(u+0.13,u+1.82,y+0.14,y+1.52,Math.sin(variant+u+y)>-0.45?"#ffd293":"#655490");
            wall(u+0.93,u+1.02,y,y+1.6,ink);
            wall(u,u+1.9,y+0.88,y+0.96,ink);
            wall(u-0.1,u+2,y-0.08,y+0.04,"#ff9cac");
          }
        }
        for(const u of [3,4,9,10]){
          const [x,y]=P(6.65,0.45,u);
          art.push(d.circle(x,y,360/Math.max(1,z+u),{fill:"#333666"}));
        }
      }
      if(z+1>2.5){
        const k=480/(z+1);
        const h=4.8+Math.cos(variant)*0.9;
        line(ink,k*0.24,P(5.65,0,1),P(5.65,h,1));
        for(const [dx,dy,r] of [[0,0,1.35],[-0.82,-0.82,0.87],[0.92,-0.61,1.04]] as const){
          const [x,y]=P(5.65+dx,h+dy,1);
          art.push(d.circle(x,y,k*r,{fill:"#393065"}),d.circle(x-s*k*0.08,y-k*0.23,k*r*0.88,{fill:"#655090"}));
        }
      }
      if(block%2===0 && z+28>2){
        for(const a of [3.95,4.95]){
          const wires:Point[]=[];
          for(let n=0;n<=20;n++) wires.push(P(a,7.35-1.45*Math.sin(n*Math.PI/20),n*1.4));
          line(ink,Math.max(0.7,21/Math.max(6,z+9)),...wires);
        }
        if(z>2){
          const k=480/z;
          line(ink,k*0.15,P(4.45,0,0),P(4.45,7.65,0));
          line(ink,k*0.13,P(3.8,7.3,0),P(5.1,7.3,0));
          line(ink,k*0.085,P(4.45,5,0),P(3.55,5.6,0),P(3.03,5.6,0));
          const [x,y]=P(3.03,5.55,0);
          art.push(d.circle(x,y,k*1.25,{fill:d.radialGradient(x,y,k*1.25,[[0,"#ffdfa9"],[1,"#ff668800"]]),opacity:0.5+beat*0.5}),
            d.ellipse(x,y,k*0.27,k*0.095,{fill:"#ffedbc"}));
        }
      }
    }
  }
  art.push(d.circle(500,390,100,{fill:d.radialGradient(500,390,100,[[0,"#ffbfa0"],[1,"#ff91aa00"]])}));
}

// eslint-disable-next-line complexity -- draw the route in depth order as scenery enters and leaves the frame
function backlots(d:DrawTools<typeof accepts>,t:number,phase:number,bass:number,beat:number,treble:number,amount:number){
  const art:Drawing[]=[];
  // Interpolate every channel, including the road reflection's alpha.
  const palette=new Map<string,string>();
  const color=(tape:string,on:string)=>{
    if(amount===0) return tape;
    if(amount===1) return on;
    const key=tape+on;
    const cached=palette.get(key);
    if(cached) return cached;
    let mixed="#";
    for(let i=1;i<tape.length;i+=2){
      const a=parseInt(tape.slice(i,i+2),16), b=parseInt(on.slice(i,i+2),16);
      mixed+=Math.round(a+(b-a)*amount).toString(16).padStart(2,"0");
    }
    palette.set(key,mixed);
    return mixed;
  };
  const dark=color("#263139","#150c3d"), shade=color("#404954","#362378");
  const light=color("#ffcb84","#ffec48"), trim=color("#b35e42","#ff325d");
  const glass=color("#92b6ad","#11ffe2"), sky=color("#f6c694","#ff9a32");
  const poly=(fill:string,...pts:Point[])=>art.push(d.polygon(pts,{fill}));
  const stroke=(paint:string,strokeWidth:number,...pts:Point[])=>art.push(d.polyline(pts,{stroke:paint,strokeWidth}));
  // Four metres per beat. The camera looks along the tangent, so the
  // next bend appears before the steering peaks on beats 4, 12, 20, 28.
  const travel=phase*4;
  const bendRate=Math.PI/32;
  // After the last blocks the tight corners open into a long sweeping road.
  const open=(u:number)=>{
    const f=Math.min(1,Math.max(0,(u-1168)/112));
    return f*f*(3-2*f);
  };
  const desert=open(travel);
  const road=(u:number)=>(1-open(u))*(8*Math.sin(bendRate*u)-0.56*Math.sin(3*bendRate*u))
    +open(u)*7*Math.sin((u-1280)/66);
  const yaw=(road(travel+0.01)-road(travel-0.01))/0.02;
  const origin=road(travel);
  const pitch=(center:number)=>Math.exp(-(((travel-center)/14)**2));
  const rise=travel>1010?Math.min(5,Math.max(0,1059-travel)*0.23):0;
  const H=365-94*pitch(905)+73*pitch(1046);
  const project=(x:number,h:number,u:number):Point=>{
    const k=430/Math.max(1,u-travel);
    return [500+ (x-origin)*k-430*yaw,H+(2.35-h-(u>=1060?rise:0))*k];
  };
  const ground=(x:number,u:number)=>project(road(u)+x,0,u);
  const sunX=620-yaw*390;
  art.push(d.rect(0,0,1000,750,{fill:d.linearGradient(0,0,0,H,[[0,color("#496476","#1918a8")],[0.6,color("#a6aeaa","#ff39af")],[1,sky]])}),
    d.circle(sunX,266,205,{fill:d.radialGradient(sunX,266,205,[[0,"#ffdd90"],[1,"#ffa35400"]])}),
    d.circle(sunX,266,39,{fill:"#fff0bd"}));
  // Lose the skyline while the foreground blocks still frame the view.
  const fade=Math.min(1,Math.max(0,(travel-1120)/56));
  if(fade<1){
    const skyline:Drawing[]=[];
    for(let i=0;i<45;i++){
      const x=i*41-390-yaw*410, y=315+24*Math.sin(i*7.8);
      skyline.push(d.rect(x,y,44,100,{fill:color("#8a8180","#ab368e")}),
        d.rect(x+7,y-9,18,10,{fill:color("#8a8180","#ab368e")}));
    }
    art.push(d.group({translate:[0,0],opacity:1-fade*fade*(3-2*fade)},skyline));
  }
  art.push(d.rect(0,H,1000,750-H,{fill:color("#777372","#562d80")}));
  if(desert>0){
    const horizon:Drawing[]=[];
    const sun=sunX-11*desert;
    const rock=color("#874b50","#762561");
    const cliff=color("#bd6846","#ef494c");
    const sand=color("#da9561","#ff7156");
    const skyGlow=color("#ffb860","#ff9854");
    horizon.push(d.rect(0,0,1000,H,{fill:d.linearGradient(0,0,0,H,[
      [0,color("#283950","#29155e")],[0.45,color("#99727b","#a42c83")],[0.82,skyGlow],[1,"#ffe4aa"]])}),
      d.circle(sun,292,240,{fill:d.radialGradient(sun,292,240,[[0,"#ffda79"],[1,"#ff904000"]])}),
      d.circle(sun,266+26*desert,39+13*desert,{fill:"#fff1be"}));
    for(let i=0;i<3;i++){
      const ridge:Point[]=[[0,H]];
      for(let x=0;x<=1000;x+=10){
        const v=x+yaw*400+i*141;
        ridge.push([x,H-(3-i)*(10+4*Math.sin(v/57)+3*Math.sin(v/21)+1.3*Math.sin(v/6))]);
      }
      horizon.push(d.polygon([...ridge,[1000,H]],{fill:[cliff,rock,shade][i]!,opacity:0.46}));
    }
    // Sunlit sandstone faces slide outward more slowly than the scrub.
    for(const [x0,y,wide,height] of [[95,372,176,116],[243,369,60,78],[792,367,52,70],[930,376,136,135]] as const){
      const x=500+(x0-500)*(1+(travel-1400)*0.00056)-yaw*420;
      const pt=(a:number,b:number):Point=>[x+a*wide,y-b*height];
      horizon.push(d.polygon([pt(-1,0),pt(-0.55,0.32),pt(-0.39,0.44),pt(-0.34,0.91),pt(-0.27,1),
        pt(0.28,0.98),pt(0.31,0.78),pt(0.41,0.73),pt(0.46,0.35),pt(1,0)],{fill:rock}),
        d.polygon([pt(-0.27,1),pt(0.28,0.98),pt(0.31,0.78),pt(0.41,0.73),pt(0.46,0.35),
          pt(1,0),pt(0.18,0),pt(-0.04,0.34),pt(-0.06,0.78),pt(-0.27,0.81)],{fill:cliff}),
        d.polygon([pt(-1,0),pt(-0.34,0.24),pt(-0.04,0.34),pt(0.46,0.35),pt(1,0)],{fill:"#572b534d"}));
    }
    horizon.push(d.rect(0,H,1000,750-H,{fill:d.linearGradient(0,H,0,750,[[0,sand],[0.44,cliff],[1,rock]])}));
    for(let i=0;i<38;i++){
      const y=H+4+(i*11.17%13)**2;
      const x=(i*367%1400)-200-yaw*376;
      horizon.push(d.polygon([[x-195,y],[x+74,y-3],[x+205,y+2]],{fill:"#63234230"}));
    }
    art.push(d.group({translate:[0,0],opacity:desert},horizon));
  }
  // Project the two sides of each ribbon along the actual road. Sample
  // more closely near the eye, where a chord across a bend is conspicuous.
  const edge=(offset:number,from:number,to:number,h=0)=>{
    const points:Point[]=[];
    for(let z=from;z<to;z+=Math.min(0.8,0.11+0.011*(z-travel))){
      points.push(project(road(z)+offset,h,z));
    }
    points.push(project(road(to)+offset,h,to));
    return points;
  };
  const ribbon=(a:number,b:number,from:number,to:number,h=0)=>
    [...edge(a,from,to,h),...edge(b,from,to,h).reverse()];
  const nearRoad=travel+2, farRoad=travel+98;
  const asphalt=color("#41464e","#201352"), curb=color("#b6a088","#ff4569");
  if(desert>0){
    const vanishing:Point=[500-430*yaw,H];
    art.push(d.polygon([ground(-3.6,farRoad),vanishing,ground(3.6,farRoad)],{fill:asphalt,opacity:desert}));
    art.push(d.polygon(ribbon(-4.1,4.1,nearRoad,farRoad),{fill:"#c99a78",opacity:desert}));
  }
  poly(asphalt,...ribbon(-3.6,3.6,nearRoad,farRoad));
  for(const s of [-1,1]){
    poly(curb,...ribbon(3.5*s,3.63*s,nearRoad,farRoad));
    poly(glass,...ribbon(3.15*s,3.2*s,nearRoad,farRoad));
  }
  for(let u=Math.floor(travel/4.5)*4.5;u<farRoad;u+=4.5){
    if(u+1.5>nearRoad && !(u>=528 && u<784))
      poly(light,...ribbon(-0.065,0.065,Math.max(nearRoad,u),u+1.5));
  }
  art.push(d.ellipse(500,455,200,370,{fill:d.radialGradient(500,455,200,370,[[0,color("#ffb57861","#ff388799")],[1,"#ff806600"]]),opacity:0.46+0.54*bass}));
  // The roadside thins out from bollards to scattered saguaros and brush.
  for(let j=17;j>=0;j--){
    const id=Math.floor(travel/7)+j;
    const u=id*7;
    if(u<1236 || u-travel<2) continue;
    const k=430/(u-travel);
    for(const side of [-1,1]){
      // Reflectors stay in view after the more distant scrub leaves the frame.
      const ink=color("#422f3d","#2b174f");
      if(id%3===0){
        const post=(h:number)=>project(road(u)+side*4.25,h,u);
        stroke(ink,0.105*k,post(0),post(0.8));
        stroke(light,0.109*k,post(0.59),post(0.74));
      }
      const n=id*37+side*11;
      const x=side*(5.3+5*(1+Math.sin(n*1.7)));
      const P=(a:number,h:number)=>project(road(u)+x+a,h,u);
      const [bx,by]=P(0,0);
      if(bx < -3*k || bx>1000+3*k) continue;
      art.push(d.ellipse(bx,by,k*1.15,k*0.092,{fill:"#54234072"}));
      if((id+side)%5===0){
        const h=2.8+Math.cos(n);
        stroke(ink,k*0.29,P(0,0),P(0,h));
        art.push(d.circle(bx,by-k*h,k*0.145,{fill:ink}));
        for(const dir of [-1,1]){
          const a=h*(0.39+0.11*dir);
          stroke(ink,k*0.19,P(0,a),P(dir*0.39,a),P(dir*0.56,a+0.19),P(dir*0.56,a+0.83));
          art.push(d.circle(bx+dir*0.56*k,by-(a+0.83)*k,k*0.095,{fill:ink}));
        }
      } else {
        for(let q=0;q<7;q++){
          const a=q/6-0.5;
          poly(ink,P(-0.12,0),P(a,0.18+0.15*Math.cos(n+q)),P(0.15,0));
        }
      }

    }
  }
  // The garage occupies the loud 64–96 second phrase. All distances share
  // the street's world coordinates so the ramp follows the same steering.
  const entry=528, exit=784;
  // eslint-disable-next-line complexity -- draw the garage interior and its two openings in painter order
  function garage(){
    const start=Math.max(entry,travel+1);
    if(start>=exit || entry-travel>96) return;
    const layers:Drawing[]=[];
    const P=(x:number,h:number,u:number)=>project(road(u)+x,h,u);
    const face=(fill:string,...pts:Point[])=>layers.push(d.polygon(pts,{fill}));
    const line=(paint:string,width:number,...pts:Point[])=>layers.push(d.polyline(pts,{stroke:paint,strokeWidth:width}));
    const glow=(p:Point,w:number,h:number,c:string,opacity:number)=>{
      layers.push(d.ellipse(p[0],p[1],w,h,{fill:d.radialGradient(p[0],p[1],w,h,[[0,c],[1,c+"00"]]),opacity}));
    };
    const panel=(u:number,a:number,b:number,lo:number,hi:number,c:string)=>
      face(c,P(a,lo,u),P(b,lo,u),P(b,hi,u),P(a,hi,u));
    const far=Math.min(exit,Math.floor(start/4)*4+48);
    const night="#0b1026";
    if(far<exit) panel(far,-10,10,0,5,night);
    else {
      // The last bay opens through a thick, softly arched concrete reveal.
      // A second rim sits inside the first so the edge moves in parallax.
      for(const z of [exit,exit-1.25]){
        if(z<=start) continue;
        const k=430/(z-travel);
        const rim:Point[]=[];
        for(let i=0;i<=32;i++){
          const angle=i*Math.PI/32;
          rim.push(P(-4.14*Math.cos(angle),3.02+1.52*Math.sin(angle),z));
        }
        const material=z===exit?"#aa8976":"#45435a";
        face(material,P(-9,5,z),P(9,5,z),P(9,3.02,z),...rim.slice().reverse(),P(-9,3.02,z));
        for(const s of [-1,1]){
          panel(z,s*4.14,s*9,0,3.03,material);
          panel(z,s*4.14,s*9,0.3,0.76,"#25243c");
          panel(z,s*4.14,s*9,0.76,0.91,light);
        }
        const arch=[P(-4.14,0,z),...rim,P(4.14,0,z)];
        line("#ffc48638",k*0.34,...arch);
        line(z===exit?"#fff4ca":"#ffcb8b",k*0.055,...arch);
      }
    }
    // Let the street surface show through the last twelve metres. Its
    // paint and the tunnel paint share the same projected coordinates.
    const pavement=d.linearGradient(0,ground(0,exit)[1],0,ground(0,Math.max(start,exit-12))[1]+0.1,
      [[0,"#23223c00"],[0.35,"#29263ea0"],[1,"#23223c"]]);
    for(let end=far;end>start;end-=4){
      const u=Math.max(end-4,start), k=430/(u-travel);
      const index=(end-entry)/4;
      const lamp=color("#ffcb89",["#61fff3","#ff518f","#967aff","#ffb441"][Math.floor(index/4)%4]!);
      const cool=color("#9fdfdc","#63f8ff");
      // Cross-section of a bay, including the black recess behind its pillars.
      const strip=(x:number,h:number,y:number,g:number,c:string)=>
        face(c,P(x,h,u),P(y,g,u),P(y,g,end),P(x,h,end));
      layers.push(d.polygon(ribbon(-9,9,u,end),{fill:end>exit-12?pavement:"#23223c"}));
      strip(-9,5,9,5,"#171832");
      for(const s of [-1,1]){
        strip(9*s,0,9*s,5,night);
        strip(8.96*s,1.4,8.96*s,1.55,lamp);
        strip(8.96*s,3,8.96*s,3.07,cool);
        face(cool,...ribbon(3.15*s,3.2*s,u,end));
        face(lamp,...ribbon(3.5*s,3.63*s,u,end));
        face(dark,...ribbon(1.9*s,2.12*s,u,end,5));
        face(cool,...ribbon(2.1*s,2.17*s,u,end,5));
        if(end-4>=start){
          panel(u,3.7*s,8.94*s,0,0.035,"#afa8c7");
          // Occasional parked hatchbacks seen between the columns.
          if((index+s*2)%5===0){
            const z=u+1;
            const body=(a:number,b:number,l:number,h:number,c:string)=>panel(z,s*a,s*b,l,h,c);
            body(5.2,7.6,0.15,1.12,"#121328");
            body(5.35,5.72,0,0.3,night);
            body(7.1,7.47,0,0.3,night);
            face("#292d50",P(5.2*s,1.12,z),P(5.62*s,1.72,z),P(7.18*s,1.72,z),P(7.6*s,1.12,z));
            line(cool,k*0.042,P(5.62*s,1.72,z),P(7.18*s,1.72,z));
            for(const a of [5.34,6.92]){
              body(a,a+0.54,0.73,0.89,"#ff605a");
              glow(P(s*(a+0.27),0.81,z),k*0.56,k*0.28,"#ff244c",0.62);
            }
            body(6.13,6.67,0.52,0.7,"#cbc2a1");
          }
          const x=4.25*s;
          panel(u,x-0.38,x+0.38,0,5,"#525374");
          panel(u,x-0.38,x+0.38,0,0.55,night);
          panel(u,x-0.38,x+0.38,1.25,1.96,lamp);
          panel(u,x-0.31,x+0.31,1.43,1.55,night);
          panel(u,x-0.08,x+0.08,2.3,4.45,cool);
          glow(P(x,3.3,u),k*0.72,k*1.8,cool,0.44);
          glow(P(x,0,u),k*1.7,k*0.31,lamp,0.53);
        }
      }
      if(end-4<start) continue;
      panel(u,-9,9,4.55,5,"#343658");
      panel(u,-4.5,4.5,4.53,4.59,lamp);
      // Floating octagonal light gates and their broken reflections.
      const gate=[P(-3.82,0,u),P(-3.82,3.36,u),P(-2.73,4.44,u),P(2.73,4.44,u),P(3.82,3.36,u),P(3.82,0,u)];
      if(index%2===0){
        line(lamp+"26",0.48*k,...gate);
        line(lamp+"64",0.22*k,...gate);
        line(lamp,0.088*k,...gate);
        line("#fff9e8",0.027*k,...gate);
      }
      glow(P(0,4.26,u),k*3.3,k*0.84,lamp,0.35+0.45*beat);
      glow(P(0,0,u),k*(2.5+bass),k*0.41,lamp,0.38+0.25*bass);
      for(const s of [-1,1]){
        line(lamp+"82",k*0.044,P(s*2.9,0,u),P(s*1.45,0,u));
        line("#ffe9bb",k*0.08,P(s*0.46,0,u),P(0,0,u+0.7));
      }
      if(index%4===0){
        panel(u,-0.85,0.85,3.6,4.5,night);
        line(cool,k*0.095,P(-0.32,4.19,u),P(0,3.88,u),P(0.32,4.19,u));
      }
    }
    if(far===exit){
      const distance=exit-travel, k=430/distance;
      // Light falls across the sill and the leading edge of the concrete.
      const reach=Math.min(1,(48-distance)/12,Math.max(0,(distance-1)/5));
      if(reach>0){
        glow(P(0,1.75,exit),6*k,4.4*k,"#fff4d1",0.42*reach);
        glow(P(0,0,exit),5.4*k,1.35*k,"#ffce83",0.41*reach);
        for(const s of [-1,1]) glow(P(4.1*s,1.7,exit),1.1*k,2.9*k,"#ffdfab",0.35*reach);
      }
    }
    if(travel<entry-1){
      const k=430/(entry-travel);
      const opening=[P(-4,0,entry),P(4,0,entry),P(4,4.55,entry),P(-4,4.55,entry)];
      art.push(d.clip([opening],d.group({translate:[0,0]},layers)));
      const facade=(a:number,b:number,l:number,h:number,c:string)=>poly(c,P(a,l,entry),P(b,l,entry),P(b,h,entry),P(a,h,entry));
      for(const s of [-1,1]) facade(4*s,19*s,0,4.6,shade);
      facade(-19,19,4.55,13,shade);
      for(const h of [6.7,9.5,12.3]){
        facade(-19,19,h,h+0.2,glass);
        for(let i=-5;i<5;i++){
          facade(i*3.8+0.18,i*3.8+3.6,h-1.65,h-0.24,dark);
          facade(i*3.8+1,i*3.8+2.8,h-0.56,h-0.48,light);
        }
      }
      facade(-4.2,4.2,4.55,4.78,light);
      for(const s of [-1,1]){
        facade(4*s,4.2*s,0,4.55,light);
        facade(4.6*s,7.3*s,1.1,3.8,"#185679");
        const sign=(x:number,h:number)=>P(5.95*s+x,h,entry);
        stroke("#fffae2",k*0.23,sign(-0.45,1.55),sign(-0.45,3.3),sign(0.35,3.3),sign(0.54,3.1),sign(0.54,2.58),sign(0.35,2.4),sign(-0.45,2.4));
      }
    } else art.push(...layers);
  }
  // Launch at the bend, then climb back out on the next drop.
  // eslint-disable-next-line complexity -- layer the ramp, boats and piers across the moving waterline
  function harbor(){
    const near=travel+1, quay=880, shore=1060;
    if(near>=shore || travel<quay-96) return;
    const ease=(x:number)=>{
      const a=Math.max(0,Math.min(1,x));
      return a*a*(3-2*a);
    };
    const down=Math.min(travel-912,1040-travel);
    const depth=ease((down+5)/10);
    const waterY=800-915*depth;
    const swell=(x:number)=>waterY+8*Math.sin(x*0.026+t*4)+3*Math.sin(x*0.07-t*7);
    const edgeWater=Array.from({length:101},(_,i):Point=>[10*i,swell(i*10)]);
    const floor=Math.max(near,quay);
    const Q=(x:number,h:number,z:number)=>project(road(z)+x,h,z);
    const farY=ground(0,shore)[1];
    const closeY=ground(0,floor)[1];
    const sea=d.linearGradient(0,H,0,765,[[0,"#80acaa"],[0.32,"#427782"],[1,"#193e52"]]);
    art.push(d.rect(0,farY,1000,closeY-farY,{fill:sea}));
    for(let i=0;i<100;i++){
      const y=H+8+(i*17.3%20)**2;
      if(y<farY || y>closeY) continue;
      const x=(i*397)%1100-55+12*Math.sin(t*2+i);
      art.push(d.ellipse(x,y,6+(y-H)*0.14,0.5+(y-H)*0.004,{fill:Math.abs(x-sunX)<115?"#ffe5b7":"#c5eddd",opacity:0.24+0.19*Math.sin(t*3+i)}));
    }
    // The dry apron pitches down to a submerged toe. Keep its edges,
    // grooves and bollards on the same grade as the moving viewpoint.
    const drop=(z:number)=>Math.min(6,Math.max(0,Math.min(z-889,1059-z)*0.23));
    const eyeDrop=drop(travel);
    const ramp=(x:number,h:number,z:number)=>Q(x,h+(z>=shore?0:eyeDrop)-drop(z),z);
    const slab=(x:number,y:number,a:number,b:number)=>{
      const left:Point[]=[],right:Point[]=[];
      for(let z=a;z<b;z+=0.24){
        left.push(ramp(x,0,z));
        right.push(ramp(y,0,z));
      }
      return [...left,ramp(x,0,b),ramp(y,0,b),...right.reverse()];
    };
    for(const [a,b] of [[quay,914],[1038,shore]] as const){
      const from=Math.max(a,near);
      if(from>=b) continue;
      poly("#888482",...slab(-3.55,3.55,from,b));
      for(let u=b-0.4;u>from;u-=0.55)
        poly("#4b565c",...slab(-3.17,3.17,u,u+0.085));
      for(const s of [-1,1]){
        poly("#d9c395",...slab(s*3.1,s*3.56,from,b));
        poly("#49434b",...slab(s*3.23,s*3.39,from,b));
        for(let u=b-2;u>=from;u-=4){
          if(drop(u)>3.9) continue;
          const k=430/(u-travel);
          stroke("#323942",k*0.23,ramp(s*3.4,0,u),ramp(s*3.4,1.15,u));
          stroke("#ffae61",k*0.24,ramp(s*3.4,0.7,u),ramp(s*3.4,1.02,u));
          // Clip the span independently of the nearer post, tapering in perspective.
          if(u-4>=a && drop(u-4)<=3.9){
            const v=Math.max(u-4,near);
            const rail=(z:number,h:number)=>ramp(s*3.4,h,z);
            poly("#e3cbae",rail(u,1.02),rail(u,1.12),rail(v,1.12),rail(v,1.02));
          }
          stroke("#41414a",k*0.26,ramp(s*3.4,1.12,u),ramp(s*3.4,1.19,u));
        }
      }
    }
    // Quayside fingers flank the ramp. The submerged view replaces them
    // from the waterline down as the camera crosses the surface.
    for(let z=1044;z>=904;z-=10){
      if(z<near || z>travel+72) continue;
      const k=430/(z-travel);
      for(const s of [-1,1]){
        poly("#574545",Q(s*4,0,z),Q(s*28,0,z),Q(s*28,0.55,z),Q(s*4,0.55,z));
        // Slatted decks and a low handrail above the surface.
        const dock=(x:number,h:number,dz=0)=>project(road(z)+s*x,h,z+dz);
        poly("#a38365",dock(4,0.55),dock(28,0.55),dock(28,0.55,2),dock(4,0.55,2));
        for(let x=4;x<19;x+=0.65) stroke("#634c45",0.022*k,dock(x,0.55),dock(x,0.55,2));
        stroke("#443e3a",k*0.066,dock(4.4,1.45),dock(16,1.45));
        for(const x of [4.4,8,12,16]){
          stroke("#343b40",k*0.42,Q(s*x,0,z),Q(s*x,1.75,z));
          stroke("#f2ce8a",k*0.44,Q(s*x,1.5,z),Q(s*x,1.78,z));
        }
        if((z+6)%30===0){
          stroke("#343b40",0.11*k,Q(s*8,1,z),Q(s*8,6.7,z));
          poly("#fff1d6",Q(s*8,6.6,z),Q(s*8,2,z),Q(s*11,2,z));
          poly("#c26343",Q(s*5,1.9,z),Q(s*11.7,1.9,z),Q(s*11,0.62,z),Q(s*6,0.62,z));
        }
      }
    }
    // Water spreads across the concrete at both ends of the channel.
    const toe=travel<976?903:1045;
    if(travel>830 && (toe>near || (toe===903 && near<914))){
      const y=ramp(0,0,Math.max(near,toe))[1];
      const entering=toe===903;
      const span=Math.max(12,Math.min(110,1600/Math.max(1,toe-travel)));
      const a=entering?Math.max(near,899):Math.max(near,1038);
      const b=entering?914:1049;
      if(a<b){
        art.push(d.polygon(slab(-3.57,3.57,a,b),{fill:d.linearGradient(0,y-span,0,y+span,[
          [0,entering?"#477f89":"#548a9400"],[0.5,"#5fc6bf99"],[1,entering?"#548a9400":"#548a94"]])}));
        for(let i=0;i<27;i++){
          const x=3.4*Math.sin(i*16.3+t*0.5);
          const z=toe+2*Math.sin(i+2*t);
          if(z<=near) continue;
          const [px,py]=ramp(x,0,z);
          wetRipple(px,py,430/(z-travel));
        }
      }
    }
    function wetRipple(x:number,y:number,k:number){
      art.push(d.ellipse(x,y,k*0.32,k*0.015,{fill:"#e7fff0",opacity:0.57}));
    }
    if(down<=-5) return;
    const wet:Drawing[]=[];
    const alpha=ease((down+5)/1.6);
    wet.push(d.rect(0,-120,1000,900,{fill:d.linearGradient(0,0,0,750,[
      [0,"#6adacb"],[0.23,"#158b99"],[0.54,"#07506a"],[0.76,"#113950"],[1,"#092035"]])}));
    const shine=(x:number,y:number,w:number,h:number,c:string,opacity:number)=>
      wet.push(d.ellipse(x,y,w,h,{fill:d.radialGradient(x,y,w,h,[[0,c],[1,c+"00"]]),opacity}));
    const fill=(paint:string,...pts:Point[])=>wet.push(d.polygon(pts,{fill:paint}));
    const line=(paint:string,strokeWidth:number,...pts:Point[])=>wet.push(d.polyline(pts,{stroke:paint,strokeWidth}));
    shine(600-yaw*200,16,450,450,"#affece",0.65);
    // The underside of the surface, with a broken mirror of sunlight.
    for(let i=0;i<90;i++){
      const x=(i*361.9)%1130-70+26*Math.sin(t+i);
      const y=135-((i*31)%136)+8*Math.cos(i+t*3);
      wet.push(d.ellipse(x,y,16+24*(1+Math.sin(i*7+t)),1+1.8*(1+Math.sin(t*3+i)),{fill:"#bffff0",opacity:0.28*(1-y/160)}));
    }
    for(let i=0;i<10;i++){
      const x=70+i*108+25*Math.sin(i+t);
      const drift=(x-700)*0.62+70*Math.sin(t*0.6);
      wet.push(d.polygon([[x,0],[x+12+i%3*18,0],[x+drift+100,610],[x+drift,610]],{
        fill:d.linearGradient(0,0,0,610,[[0,"#bbffee4a"],[1,"#80eac500"]])}));
    }
    // Passing pier decks, cross-braces and growth on the timbers.
    for(let z=1056;z>=908;z-=6){
      if(z<=travel+1.8 || z>travel+55) continue;
      const k=430/(z-travel), row=(z-906)/6;
      const dim=ease((55-z+travel)/40);
      const timber=dim<0.3?"#155264":dim<0.68?"#0c3c50":"#092339";
      const center=road(z);
      const B=(x:number,h:number)=>project(center+x,h,z);
      const span=3.7+Math.cos(row*1.2)*0.65;
      const top=6.7+Math.sin(row*2)*0.5;
      if(row%4!==1){
        // Sunlight slips between the foreshortened planks overhead.
        const plank=(x:number,dz:number)=>project(center+x,top+0.48,z+dz);
        for(let i=0;i<8;i++){
          const a=0.32*i;
          fill("#10384ba6",plank(-55,a),plank(55,a),plank(55,a+0.27),plank(-55,a+0.27));
        }
        for(const x of [-span,span]){
          line("#0f4150ab",k*0.17,plank(x,0),plank(x,2.56));
          const rail=(dx:number,h:number)=>B(x+dx,top+h+0.045*Math.sin(t*3+x+dx));
          for(const dx of [0,Math.sign(x)*5]) line("#16485a87",k*0.12,rail(dx,0.4),rail(dx,1.5));
          line("#1549608a",k*0.055,rail(0,1.4),rail(Math.sign(x)*5,1.4));
        }
        fill(timber,B(-60,top),B(60,top),B(60,top+0.49),B(-60,top+0.49));
        line("#337885",0.055*k,B(-60,top),B(60,top));
      }
      for(const s of [-1,1]){
        for(const a of [span+5,span]){
          const x=s*a;
          line(timber,k*0.48,B(x,0),B(x,top+0.5));
          line("#21606a",k*0.065,B(x-s*0.19,0),B(x-s*0.19,top));
          if(row%4!==1) line(timber,k*0.26,B(x,top-1.68),B(x-s*1.5,top));
          for(const h of [1.1,4.7,4.85]) line("#417177",0.07*k,B(x-0.27,h),B(x+0.27,h));
        }
        line(timber,k*0.21,B(span*s,0.6),B((span+5)*s,5.6));
        if(k<12) continue;
        const [bx,by]=B(s*span,0);
        shine(bx,by,2.6*k,0.35*k,"#04172d",0.85);
        for(let j=0;j<12;j++){
          const x=span*s+0.14*(j-6);
          const h=0.45+0.68*(1+Math.sin(row+j*8));
          const bend=Math.sin(t*1.7+j*0.31+z)*0.32;
          fill(j%3?"#105055":"#23776c",B(x-0.09,-0.12),B(x-0.08+bend,h*0.56),B(x+bend*0.45,h),B(x+0.08+bend,h*0.56),B(x+0.09,-0.12));
        }
        if(row%3===0){
          const [x,y]=B(s*span,2.7);
          shine(x,y,k*1.3,k*1.35,"#ffb557",0.45+beat*0.3);
          wet.push(d.circle(x,y,k*0.092,{fill:"#ffdb95"}));
        }
      }
      // A sailboat rides just in front of the pier, bow toward the channel.
      if(row%4!==1 && z-travel>3){
        const side=row%4===2?-1:1;
        const bob=0.09*Math.sin(t*1.8+row);
        const hull=(x:number,y:number,dz=0)=>project(center+side*(span-1.55+x),
          top+0.38+bob-y+x*0.025*Math.sin(t+row),z-1.65+dz);
        const ink=dim<0.32?"#14475a":"#081e34";
        for(const x of [0.45,6.3]){
          const post=x<1?span:span+5;
          line(ink,0.037*k,B(side*post,top+0.53),hull(x,0.42,0.84),hull(x,0));
        }
        // Above the waterline the moving surface scatters the image.
        for(let j=-4;j<=4;j++){
          const ghost=(x:number,h:number)=>hull(x+j*0.048+0.12*Math.sin(6*h+t*2+row)*h,
            -h+j*0.027+0.035*Math.sin(t*3+x+row));
          fill("#75334c18",ghost(0,0),ghost(-0.52,1.08),ghost(2,0.87),ghost(7.1,0.96),
            ghost(6.85,0),ghost(4,-0.14),ghost(2,-0.12));
          fill("#fff9cd22",ghost(1.6,0.88),ghost(2.35,1.68),ghost(4.95,1.68),ghost(5.64,0.9));
          fill("#103e541c",ghost(2.22,1.05),ghost(2.54,1.48),ghost(4.73,1.48),ghost(5.06,1.05));
          line("#0e39461e",k*0.1,ghost(3.1,1.6),ghost(3.1,2.25),ghost(3.1,3.27),ghost(3.1,4.7));
          if(row%3!==0) fill("#ffffe413",ghost(2.96,1.75),ghost(2.96,4.57),ghost(0.1,1.42));
        }
        for(let i=0;i<11;i++){
          const x=i*0.71+0.16*Math.cos(i+t*2);
          const h=0.13*Math.sin(i+t*3);
          line("#c2fff997",0.032*k,hull(x-0.33,h),hull(x+0.43,h+0.02));
        }
        fill(ink,hull(2.4,0.85),hull(3.3,2.24),hull(4.42,2.24),hull(4.27,0.8));
        fill("#216174",hull(2.4,0.85),hull(3.3,2.24),hull(3.54,2.24),hull(2.82,0.85));
        fill(ink,hull(5.96,0.5),hull(6.2,1.64),hull(6.6,1.59),hull(6.52,0.45));
        fill(ink,hull(0,0),hull(6.85,0),hull(6.52,0.62),hull(5.15,1.04),
          hull(3.8,1.2),hull(2.3,1.12),hull(1.16,0.82));
        fill(dim<0.32?"#325569":row%3===0?"#287788":row%3===1?"#984355":"#ac6950",hull(0,0),hull(6.85,0),hull(6.59,0.42),hull(4,0.72),hull(1.16,0.58));
        line("#7bc9ba",k*0.055,hull(0,0),hull(2,0.12),hull(5,0.15),hull(6.85,0));
        line("#33647a",k*0.045,hull(1.16,0.82),hull(2.3,1.12),hull(3.8,1.2),hull(5.15,1.04));
      }
      // Thin shafts of refracted light cross the sandy bottom.
      for(let j=0;j<6;j++){
        const x=Math.sin(8*j+row)*4.8;
        const [px,py]=B(x,0.04*Math.sin(j+t*3));
        shine(px,py,1.6*k,k*0.076,"#66f4d0",0.23+0.1*Math.sin(j+t));
      }
    }
    // Air rising past the pilings.
    for(let i=0;i<90;i++){
      const f=((t*(0.11+0.04*Math.sin(i))+i*0.618)%1);
      const x=500+(i%2?1:-1)*(120+(i*73)%355)+12*Math.sin(t*3+i);
      const y=800-850*f;
      const r=1+5*(i%7===0?1:0.28)*(1+Math.cos(i*7))*f;
      wet.push(d.circle(x,y,r,{stroke:"#b2f5eb",strokeWidth:0.8,opacity:0.5}),
        d.circle(x-r*0.27,y-r*0.4,r*0.24,{fill:"#edfffb",opacity:0.78}));
    }
    if(depth<1){
      wet.push(d.polyline(edgeWater,{stroke:"#afffec",strokeWidth:9}),
        d.polyline(edgeWater,{stroke:"#ffffff",strokeWidth:2}));
    }
    const submerged=d.group({translate:[0,0],opacity:alpha},wet);
    art.push(depth===1?submerged:d.clip([[...edgeWater,[1000,760],[0,760]]],submerged));
  }
  for(let j=8;j>=-2;j--) for(const s of [-1,1]){
    const id=Math.floor(travel/12)+j;
    if(id>=103 || (id>=100 && s===1)) continue;
    if(id===72 && s===-1 && travel<880) harbor();
    if(id>=73 && id<88) continue;
    if(id===43 && s===-1 && travel<entry) garage();
    if(id>=44 && id<65) continue;
    const start=id*12+(id>=65?4:0)+(s===1?3:0);
    const seed=id*7+3*s;
    const yard=(seed%4===0 || seed%5===0);
    const set=yard?13:5.9;
    const h=yard?4.6:5.2+1.45*Math.sin(seed*2.3);
    const base=road(start), slope=(road(start+12)-base)/12;
    const P=(x:number,y:number,z:number)=>{
      const depth=Math.max(id===43?Math.min(z,entry-start):z,travel+1-start);
      return project(base+depth*slope+s*x,y,start+depth);
    };
    const wall=(x:number,a:number,b:number,lo:number,hi:number,c:string)=>
      poly(c,P(x,lo,a),P(x,lo,b),P(x,hi,b),P(x,hi,a));
    const end=(z:number,a:number,b:number,lo:number,hi:number,c:string)=>
      poly(c,P(a,lo,z),P(b,lo,z),P(b,hi,z),P(a,hi,z));
    const scale=(z:number)=>430/Math.max(1,start+z-travel);
    const near=start-travel;
    if(near+12>=2 && (id!==43 || travel<entry)){
      const siding=[color("#a08270","#ea5274"),color("#627c7b","#036eae"),color("#a39985","#fd853e")][Math.abs(seed)%3]!;
      const accent=seed%2===0?trim:glass;
      if(yard){
        end(11.9,5.8,14,0,5.2,shade);
        for(let k=0;k<6;k++) end(11.8,6.3+k,7.1+k,3,4.1,k%3===0?light:glass);
        end(11.8,6.2,12.8,4.8,5,trim);
      }
      end(0,set,21,0,h,shade);
      wall(set,0,12,0,h,siding);
      wall(set,0,12,0,0.55,shade);
      wall(set,0,12,h-0.32,h,dark);
      wall(set,0,12,h-0.39,h-0.32,accent);
      end(0,set,21,h-0.32,h,dark);
      // Rooftop vent, clerestory, ribbed shutter and pedestrian door.
      wall(set+0.8,3,6,h,h+0.85,shade);
      end(3,set+0.8,set+3,h,h+0.85,dark);
      wall(set+0.8,3,6,h+0.77,h+0.85,glass);
      if(h>4.3){
        wall(set,0.4,11.6,h-1.35,h-0.6,dark);
        for(let k=0;k<10;k++) wall(set,0.54+1.1*k,1.49+1.1*k,h-1.24,h-0.71,(k+seed)%4===0?light:glass);
      }
      const top=Math.min(3.15,h-1.47);
      wall(set,1,6.8,0,top,dark);
      wall(set,1.2,6.6,0.14,top-0.12,shade);
      for(let k=1;k<10;k++) wall(set,1.2,6.6,k*top/10,k*top/10+0.034,color("#77817f","#8a74cf"));
      wall(set,7.8,9.3,0,2.28,dark);
      wall(set,8,9.1,1.12,2.1,light);
      wall(set,9.9,11.6,1,2.26,dark);
      wall(set,10,11.5,1.1,2.16,glass);
      wall(set,10.7,10.81,1,2.26,dark);
      wall(set-0.32,0.65,7.1,top,top+0.15,accent);
      poly(dark,P(set,top,0.65),P(set,top,7.1),P(set-0.32,top,7.1),P(set-0.32,top,0.65));
      if(yard){
        // A container and a half-open rail gate in the recessed lot.
        wall(8,2,7,0,2.1,trim);
        end(2,8,10.4,0,2.1,dark);
        for(let k=0;k<10;k++) wall(8,2.2+k*0.48,2.33+k*0.48,0.1,2,shade);
        for(let k=0;k<=10;k++) wall(5.2,0.47*k,0.47*k+0.06,0,1.9,dark);
        for(const y of [0.28,1.65]) wall(5.2,0,4.8,y,y+0.08,dark);
      }
      for(const z of [0.75,7.25]){
        wall(set-0.7,z,z+0.19,0,1,light);
        wall(set-0.7,z,z+0.19,0.62,0.8,dark);
      }
    }
    // Keep the span until its far anchor passes the near plane.
    if(near+21>1){
      if(near+9>=2){
        const k=scale(9);
        stroke(dark,k*0.135,P(4.36,0,9),P(4.36,6.85,9));
        stroke(dark,k*0.105,P(3.67,6.4,9),P(5.05,6.4,9));
        stroke(dark,k*0.075,P(4.36,4.7,9),P(3.5,5.3,9),P(2.87,5.3,9));
      }
      if(id!==43 && id!==72 && id!==(s===1?99:102)) for(const x of [3.8,4.9]){
        const wire:Point[]=[];
        for(let i=0;i<=10;i++){
          const f=Math.max(i/10,(1-near-9)/12);
          const a=base+9*slope, b=road(start+12)*0.25+road(start+24)*0.75;
          wire.push(project(a+(b-a)*f+s*x,6.4-2.8*f*(1-f),start+9+12*f));
        }
        stroke(dark,Math.max(0.6,9/Math.max(4,near+9)),...wire);
      }
      if(near+9<2) continue;
      const k=scale(9);
      const [x,y]=P(2.87,5.3,9);
      art.push(d.circle(x,y,k*1.5,{fill:d.radialGradient(x,y,k*1.5,[[0,light],[1,light+"00"]]),opacity:0.3+0.65*beat}),
        d.ellipse(x,y,k*0.31,k*0.09,{fill:"#fff6c5"}));
    }
  }
  const vx=500-430*yaw;
  art.push(d.ellipse(vx,H,310,157,{fill:d.radialGradient(vx,H,310,157,[[0,sky],[1,sky+"00"]]),opacity:0.73+0.2*treble}));
  if(travel>=entry && travel<exit) garage();
  if(travel>=880 && travel<1060) harbor();
  const tape=d.pixels({key:"tape",width:1080,height:820},({data})=>{
    let r=5321;
    for(let i=0;i<data.length;i+=4){
      r=(r*16807)%2147483647;
      data[i]=data[i+1]=data[i+2]=r%2?255:0;
      data[i+3]=r%23;
    }
  });
  const frame=Math.floor(t*15);
  art.push(d.use(tape,-(frame*37%80),-(frame*19%70)));
  return art;
}
