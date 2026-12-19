// The browser can slide two already-painted layers on the compositor.
// Both views share the document clock, including while a slider is dragged.
import { size, yard, lampStrength, accepts, type Settings } from "./figure.js";
import { paint, type Mark } from "./surface-tea.js";

const {min,max}=accepts.params.position;
const span=max-min;
const transform=(x:number)=>`translate3d(${x*100/384}%,${x*50/256}%,0)`;
export interface Drive { start:number; speed:number }

export function locationAt(drive:Drive,now:number){
  return min+((now-drive.start)*drive.speed%span+span)%span;
}

function canvas(marks:Mark[]){
  const layer=document.createElement("canvas");
  layer.width=size.width;
  layer.height=size.height;
  const context=layer.getContext("2d")!;
  const image=context.createImageData(size.width,size.height);
  paint(marks,{data:image.data,pixel:true});
  context.putImageData(image,0,0);
  return layer;
}

export function roadView(host:HTMLElement,p:Settings){
  // A second paint of the truck lets it cross the pool of lamplight
  // without replacing the moving layers in the middle of the drive.
  const {marks,streetEnd,shadowEnd,yardEnd,truckEnd,lot}=yard({...p,position:0});
  const street=canvas(marks.slice(0,streetEnd));
  const lights=canvas(marks.slice(streetEnd,shadowEnd));
  const buildings=canvas(marks.slice(shadowEnd,yardEnd));
  const truck=canvas(marks.slice(yardEnd,truckEnd));
  const lit=p.light==="Blue hour"&&p.wires?yard({...p,position:-46}):undefined;
  const warm=lit?canvas(lit.marks.slice(lit.yardEnd,lit.truckEnd)):undefined;
  const verge=canvas(marks.slice(truckEnd));
  const clip=document.createElement("div");
  clip.style.clipPath="polygon("+lot.map(([x,y])=>`${100*x/size.width}% ${100*y/size.height}%`).join(",")+")";
  if(p.light==="Blue hour")clip.style.mixBlendMode="screen";
  clip.append(lights);
  host.replaceChildren(street,clip,buildings,truck,verge);
  const layers=[truck,lights];
  if(warm){
    truck.after(warm);
    layers.push(warm);
  }
  for(const layer of layers)layer.style.willChange="transform";
  let active:Drive|undefined;
  function position(x:number,drive?:Drive){
    if(warm)warm.style.opacity=lampStrength(x)>.5?"1":"0";
    if(active===drive&&drive)return;
    active=drive;
    for(const layer of layers){
      for(const animation of layer.getAnimations())animation.cancel();
      if(drive){
        const animation=layer.animate([{transform:transform(min)},{transform:transform(max)}],
          {duration:span/drive.speed,iterations:Infinity});
        animation.startTime=drive.start;
      }else layer.style.transform=transform(x);
    }
  }
  return position;
}
