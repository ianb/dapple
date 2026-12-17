import {mountFigure} from "../../src/browser/mount.js";
import * as figure from "./figure.js";

const app=document.querySelector<HTMLElement>("#app")!;
app.innerHTML=`
<header><div><small>Dapple &nbsp; / &nbsp; Rendering study &nbsp; 01</small><h1>Union Yard</h1></div>
<button id="reset">Reset view</button></header>
<main>
<section>
<div id="bar"><div id="treatments"></div><label><input id="compare" type="checkbox"> Compare</label></div>
<div id="drive"><button id="play">Drive</button><input id="position" type="range" aria-label="Truck position" min="-74" max="52" value="0" step="0.25"><label><input type="checkbox" id="slow"> Slow</label></div>
<div id="stage">
  <div id="under"></div><div id="over"></div>
  <div id="divider"><b>↔</b></div>
  <input type="range" aria-label="Comparison divider" min="0" max="100" value="50" id="split">
</div>
<label id="reference" hidden>Left side <select aria-label="Left side"></select></label>
<p id="caption" aria-live="polite"></p><p role="alert"></p>
</section>
<aside><div id="controls"></div></aside>
</main>`;
const el=(id:string)=>document.getElementById(id)!;
const compare=app.querySelector<HTMLInputElement>("#compare")!;
const referencePicker=app.querySelector("select")!;
const split=app.querySelector<HTMLInputElement>("#split")!;
const report=(error:unknown)=>{app.querySelector("[role=alert]")!.textContent=String(error);};
const mount=(id:string,finish:string)=>mountFigure(el(id),{module:figure,panel:false,initialParams:{finish},onError:report});
const main=mount("under","Pixel");
const other=mount("over","Projection");
const settings=figure.accepts.params;
const position=app.querySelector<HTMLInputElement>("#position")!;
const play=app.querySelector<HTMLButtonElement>("#play")!;
const slow=app.querySelector<HTMLInputElement>("#slow")!;
let frame=0,last=0,distance=0;
function place(){
  main.setParam("position",position.valueAsNumber);
  if(compare.checked)other.setParam("position",position.valueAsNumber);
}
function stop(){
  cancelAnimationFrame(frame);
  frame=0; last=0; play.textContent="Drive";
}
function drive(now:number){
  if(last)distance+=Math.min(100,now-last)*(slow.checked ? .003 : .022);
  last=now;
  if(distance>52)distance=-74;
  const next=Math.round(distance*4)/4;
  if(next!==position.valueAsNumber){position.valueAsNumber=next;place();}
  frame=requestAnimationFrame(drive);
}
play.onclick=()=>{
  if(frame){stop();return;}
  distance=position.valueAsNumber;
  play.textContent="Pause";
  frame=requestAnimationFrame(drive);
};
position.oninput=()=>{stop();place();};
let locked=true;
let finish:string=settings.finish.default;
function show(){
  const choices:string[]=finish==="Pixel"?[...settings.finish.options,"Pixel motion"]:[...settings.finish.options];
  const reference=choices.includes(referencePicker.value) && referencePicker.value!==finish ?
    referencePicker.value : finish==="Projection"?"Pixel":"Projection";
  el("reference").hidden=!compare.checked;
  referencePicker.replaceChildren(...choices.filter(v=>v!==finish).map(v=>new Option(v,v,false,v===reference)));
  const notes:Record<string,string>={
    Pixel:"Try Slow and Drive. Watch the wheel rims and stripes with “Move as one sprite” on and off.",
    Projection:"The original projected shapes. Look for the fine window frames and angled panes.",
    Gouache:"Broad strokes lay in the colors. Smaller marks pick out the edges of the roof and wires.",
  };
  el("stage").classList.toggle("compare",compare.checked);
  split.disabled=!compare.checked;
  el("over").style.visibility=compare.checked?"visible":"hidden";
  el("stage").style.setProperty("--cut",split.value+"%");
  el("caption").textContent=compare.checked?reference+" on the left, "+finish+" on the right. Drag across the scene to compare.":notes[finish]!;
  const pair=reference==="Pixel motion";
  other.setParam("finish",pair?"Pixel":reference);
  other.setParam("snap",pair?!locked:locked);
  if(pair&&compare.checked)el("caption").textContent=(locked?"Redrawn on the left, locked on the right.":"Locked on the left, redrawn on the right.")+" Drag the divider over the truck.";
  if(compare.checked)place();
}
for(const [name,setting] of Object.entries(settings)){
  if(name==="position")continue;
  const group=document.createElement("fieldset");
  const legend=document.createElement("legend");
  legend.textContent=setting.label;
  group.append(legend);
  const update=(value:string|number|boolean)=>{
    main.setParam(name,value);
    if(name==="finish"){finish=String(value);show();}
    else if(name==="snap"){locked=Boolean(value);show();}
    else {
      other.setParam(name,value);
      if(name==="truck"){stop();play.disabled=position.disabled=!value;}
    }
  };
  if(setting.type==="boolean"){
    const label=document.createElement("label");
    const check=document.createElement("input");
    check.type="checkbox";check.checked=setting.default;
    check.onchange=()=>update(check.checked);
    label.append(check,setting.label);
    el("controls").append(label);
    continue;
  }
  const values=setting.type==="number"?[1,2,3,4]:setting.options;
  const buttons=document.createElement("div");
  buttons.className="buttons";
  for(const value of values){
    const button=document.createElement("button");
    button.textContent=String(value);
    button.setAttribute("aria-pressed",String(value===setting.default));
    button.onclick=()=>{
      for(const b of buttons.children)b.setAttribute("aria-pressed",String(b===button));
      update(value);
    };
    buttons.append(button);
  }
  group.append(buttons);
  el(name==="finish"?"treatments":"controls").append(group);
}
el("reset").onclick=()=>location.reload();
compare.onchange=show;
referencePicker.onchange=show;
split.oninput=()=>el("stage").style.setProperty("--cut",split.value+"%");
show();
