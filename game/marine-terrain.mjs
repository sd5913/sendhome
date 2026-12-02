// Hand-inked silhouettes for existing rectangular colliders. This painter has
// no gameplay dependencies and never adds a standing surface above the rim.
const PALETTES={
  jellyfish:['#ffe1f3','#efa1ce','#b667a5','#57336c','#6a477f','#c879bc'],
  shoal:['#d8fff0','#61d8d1','#369ba9','#25465f','#367792','#f5c594'],
  coral:['#ffe4d9','#f7a392','#d26e78','#703c5e','#be7b98','#f1bd8c'],
  shell:['#fff2d1','#f1c098','#cc8a98','#674459','#aa6d87','#efb7bc'],
};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function paperGradient(c,x,y,h,light,mid,shade){
  const g=c.createLinearGradient(x,y,x,y+h);
  g.addColorStop(0,light);g.addColorStop(.43,mid);g.addColorStop(1,shade);
  return g;
}
function dot(c,x,y,r,fill){c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function ink(c,fill,stroke,width=1.65){
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function cap(c,x,y,w,h,p){
  const [light,mid,shade,outline,inner,reflection]=p;
  const vm=y+h;
  c.beginPath();c.moveTo(x+2,y+h*.36);
  c.bezierCurveTo(x+w*.07,y+h*.08,x+w*.15,y,x+w*.29,y);
  c.quadraticCurveTo(x+w*.57,y-1,x+w*.76,y+1);
  c.bezierCurveTo(x+w*.89,y+2,x+w*.97,y+h*.20,x+w-1,y+h*.55);
  c.bezierCurveTo(x+w*.99,y+h*.96,x+w*.89,vm,x+w*.78,y+h*.82);
  c.quadraticCurveTo(x+w*.67,vm+1,x+w*.56,y+h*.85);
  c.quadraticCurveTo(x+w*.46,vm+1,x+w*.35,y+h*.85);
  c.quadraticCurveTo(x+w*.22,vm,x+w*.15,y+h*.78);
  c.quadraticCurveTo(x,y+h*.88,x+2,y+h*.36);c.closePath();
  ink(c,paperGradient(c,x,y,h,light,mid,shade),outline);
  c.beginPath();c.moveTo(x+w*.13,y+h*.36);
  c.quadraticCurveTo(x+w*.34,y+h*.02,x+w*.62,y+h*.15);
  ink(c,null,light,2.2);
  c.beginPath();c.moveTo(x+w*.19,y+h*.71);
  c.quadraticCurveTo(x+w*.50,y+h*.75,x+w*.83,y+h*.65);
  ink(c,null,reflection,1.1);
  for(const [f,fy,r] of [[.29,.45,.8],[.40,.28,.63],[.76,.44,1.15],[.69,.53,.75]])
    dot(c,x+w*f,y+h*fy,clamp(w*r*.022,.55,2),light);
  c.beginPath();c.moveTo(x+w*.39,y+h*.86);c.quadraticCurveTo(x+w*.54,y+h*.96,x+w*.72,y+h*.83);
  ink(c,null,inner,.8);
}
function jellyfish(c,w,h,p){
  const [light,,shade,outline,,reflection]=p;
  const count= Math.max(1,Math.ceil(w/114));
  const dx=w/count, capH=clamp(h*.48,13,40);
  for(let i=0;i<count;i++){
    const x=i*dx-1.3, ww=dx+2.6;
    for(let j=0;j<5;j++){
      const px=x+ww*(.19+j*.155);
      const top=capH*.69, end=top+(h-top)*[.57,.88,.97,.74,.59][(j+i)%5];
      const s=ww*(j%2?-.13:.13);
      c.beginPath();c.moveTo(px,top);
      c.bezierCurveTo(px+s,top+(end-top)*.30,px-s,end-(end-top)*.32,px+s*.4,end-2);
      c.quadraticCurveTo(px+s*.85,end+1,px+s*1.03,end-3);
      ink(c,null,outline,clamp(ww*.031,1.7,3.4));
      ink(c,null,j%2?shade:reflection,clamp(ww*.018,1.1,2));
      if(j%2===0)dot(c,px+s*.53,end-1.5,1,light);
    }
    cap(c,x,0,ww,capH,p);
  }
}
function fish(c,x,y,w,h,p,flip=false){
  const [light,mid,shade,outline,inner,reflection]=p;
  c.save();c.translate(x+(flip?w:0),y);if(flip)c.scale(-1,1);
  c.beginPath();
  c.moveTo(w*.25,h*.5);c.quadraticCurveTo(w*.13,h*.30,w*.025,h*.24);
  c.quadraticCurveTo(w*.056,h*.48,w*.02,h*.76);
  c.quadraticCurveTo(w*.12,h*.73,w*.25,h*.56);c.closePath();
  ink(c,shade,outline,1.3);
  c.beginPath();c.moveTo(w*.25,h*.51);
  c.bezierCurveTo(w*.36,h*.29,w*.41,h*.22,w*.51,h*.14);
  c.quadraticCurveTo(w*.56,h*.03,w*.62,h*.06);
  c.quadraticCurveTo(w*.65,h*.16,w*.72,h*.15);
  c.bezierCurveTo(w*.85,h*.13,w*.95,h*.32,w*.98,h*.48);
  c.quadraticCurveTo(w*1.014,h*.58,w*.97,h*.65);
  c.bezierCurveTo(w*.87,h*.88,w*.76,h*.91,w*.62,h*.90);
  c.quadraticCurveTo(w*.55,h*.99,w*.49,h*.92);
  c.bezierCurveTo(w*.43,h*.86,w*.33,h*.65,w*.25,h*.56);c.closePath();
  ink(c,paperGradient(c,0,0,h,light,mid,shade),outline,1.65);
  c.beginPath();c.moveTo(w*.66,h*.56);
  c.quadraticCurveTo(w*.58,h*.61,w*.57,h*.78);
  c.quadraticCurveTo(w*.66,h*.76,w*.72,h*.64);
  ink(c,reflection,inner,1);
  c.beginPath();c.moveTo(w*.37,h*.48);c.quadraticCurveTo(w*.55,h*.26,w*.75,h*.25);
  ink(c,null,light,1.3);
  c.beginPath();c.moveTo(w*.81,h*.53);c.quadraticCurveTo(w*.81,h*.62,w*.85,h*.68);
  ink(c,null,inner,1);
  const eye=clamp(h*.102,1.1,3.6);
  dot(c,w*.87,h*.40,eye+1.05,'#fff4d9');dot(c,w*.885,h*.40,eye*.7,outline);
  c.beginPath();c.moveTo(w*.95,h*.58);c.lineTo(w*.987,h*.59);ink(c,null,outline,.8);
  c.restore();
}
function shoal(c,w,h,p){
  const count=Math.max(1,Math.ceil(w/92)),dx=w/count;
  const big=clamp(h*.62,17,52);
  const small=clamp(h*.45,12,36);
  for(let i=0;i<count;i++){
    const x=i*dx;
    if(h>28&&dx>33)fish(c,x+dx*.11,big*.65+(i%2)*1.5,dx*.79,small,p,i%3===2);
    fish(c,x,0,dx+1,big,p,false);
  }
  if(h>95)for(let i=0;i<count;i++)fish(c,i*dx+dx*.26,big+small*.6,dx*.63,small*.82,p,true);
}
function branch(c,pts,inkColor,glint,stroke){
  c.beginPath();c.moveTo(...pts[0]);c.quadraticCurveTo(...pts[1],...pts[2]);
  c.strokeStyle=inkColor;c.lineWidth=stroke+2.7;c.stroke();
  c.strokeStyle=glint;c.lineWidth=stroke;c.stroke();
}
function coral(c,w,h,p){
  const [light,mid,shade,outline,inner,reflection]=p;
  const count=Math.max(1,Math.ceil(w/100)),dx=w/count;
  for(let i=0;i<count;i++){
    c.save();c.translate(i*dx,0);
    const s=Math.min(dx*.095,11), top=clamp(h*.38,11,29), end=clamp(h*.95,23,123);
    // Inverted fans cling to the ledge: their branch tips are safely below it.
    const origin=[dx*.51,top-4];
    branch(c,[origin,[dx*.57,end*.55],[dx*.40,end-2]],outline,shade,s);
    branch(c,[[dx*.49,end*.59],[dx*.68,end*.75],[dx*.79,end*.72]],outline,mid,s*.64);
    branch(c,[[dx*.64,end*.68],[dx*.73,end*.82],[dx*.7,end*.9]],outline,reflection,s*.43);
    branch(c,[[dx*.49,end*.49],[dx*.31,end*.61],[dx*.15,end*.54]],outline,mid,s*.69);
    branch(c,[[dx*.33,end*.55],[dx*.27,end*.72],[dx*.24,end*.75]],outline,reflection,s*.46);
    c.beginPath();c.moveTo(-1,top*.47);
    c.quadraticCurveTo(dx*.04,0,dx*.20,1);c.lineTo(dx*.77,1);
    c.quadraticCurveTo(dx*.94,0,dx+1,top*.46);
    c.quadraticCurveTo(dx*.88,top,dx*.74,top*.74);
    c.quadraticCurveTo(dx*.60,top*1.20,dx*.48,top*.88);
    c.quadraticCurveTo(dx*.36,top*1.12,dx*.23,top*.78);
    c.quadraticCurveTo(dx*.04,top,-1,top*.47);c.closePath();
    ink(c,paperGradient(c,0,0,top,light,mid,shade),outline);
    for(const [fx,fy] of [[.13,.38],[.21,.58],[.37,.45],[.54,.67],[.69,.44],[.79,.57],[.86,.38]])
      dot(c,dx*fx,top*fy,clamp(s*.14,1,2),fx>.5?inner:light);
    c.restore();
  }
}
function shell(c,w,h,p){
  const [light,mid,shade,outline,inner,reflection]=p;
  const count=Math.max(1,Math.ceil(w/105)),dx=w/count;
  for(let i=0;i<count;i++){
    c.save();c.translate(i*dx-1,0);
    const ww=dx+2, foot=clamp(h*.94,22,103), top=clamp(foot*.14,3,10);
    c.beginPath();c.moveTo(1,top*1.2);
    c.quadraticCurveTo(ww*.08,-1,ww*.20,3);
    c.quadraticCurveTo(ww*.27,-1,ww*.38,2);
    c.quadraticCurveTo(ww*.51,-1,ww*.60,2);
    c.quadraticCurveTo(ww*.74,-1,ww*.81,3);
    c.quadraticCurveTo(ww*.97,1,ww-1,top*1.17);
    c.bezierCurveTo(ww+1,foot*.33,ww*.72,foot*.89,ww*.56,foot);
    c.quadraticCurveTo(ww*.48,foot+1,ww*.43,foot*.94);
    c.bezierCurveTo(ww*.22,foot*.73,ww*.03,foot*.40,1,top*1.2);c.closePath();
    ink(c,paperGradient(c,0,0,foot,light,mid,shade),outline,1.8);
    for(const n of [.14,.30,.48,.66,.84]){
      c.beginPath();c.moveTo(ww*n,top*1.2);
      c.quadraticCurveTo(ww*(n*.78+.11),foot*.53,ww*(n*.33+.33),foot*.84);
      ink(c,null,n<.5?light:inner,1.35);
    }
    c.beginPath();c.moveTo(ww*.05,top*1.12);
    c.quadraticCurveTo(ww*.48,top*.85,ww*.94,top*1.17);
    ink(c,null,reflection,2);
    c.restore();
  }
}
const PAINTERS={jellyfish,shoal,coral,shell};

// Options: lightRim=false lets the integrating renderer paint only exposed
// collision edges; depth='deep' brightens the landing glint on dark levels.
export function drawMarinePlatform(ctx,{x,y,width,height},kind,options={}){
  if(!PAINTERS[kind]||width<12||height<12)return false;
  const p=PALETTES[kind];
  ctx.save();ctx.translate(x,y);
  ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
  ctx.lineCap='round';ctx.lineJoin='round';
  PAINTERS[kind](ctx,width,height,p);
  if(options.lightRim!==false){
    // This thin contour is the reliable collision cue; creature detail stays below it.
    ctx.beginPath();ctx.moveTo(.8,1.4);ctx.lineTo(width-.8,1.4);
    ink(ctx,null,p[3],2.35);
    ctx.beginPath();ctx.moveTo(1,2.2);ctx.lineTo(width-1,2.2);
    ink(ctx,null,options.depth==='deep'?'#fff2d5':p[0],1.15);
  }
  ctx.restore();
  return true;
}
