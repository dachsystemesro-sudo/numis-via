import sharp from 'sharp';
export const IDS=['face','offset','small','blur','dim','relief','edge','detail','clipped','two','blank','line'];
export async function scene(id){if(!IDS.includes(id))throw Error('fixture_required');const w=480,h=400,b=Buffer.alloc(w*h,30),cx=id==='offset'?155:240,cy=200,r=id==='small'?65:130;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=30;const disk=Math.hypot(x-cx,y-cy)<r;if(['face','offset','small','blur','dim','relief'].includes(id)&&disk)v=190;if(id==='edge'&&x>70&&x<410&&y>180&&y<220)v=190;if(id==='detail'&&Math.hypot(x-240,y-200)<280)v=190;if(id==='clipped'&&Math.hypot(x-25,y-200)<130)v=190;if(id==='two'&&(Math.hypot(x-120,y-200)<75||Math.hypot(x-360,y-200)<75))v=190;if(id==='line'&&Math.abs(x-240)<3)v=210;if(id==='relief'&&disk&&x>210&&x<270&&y>160&&y<240)v+=((x+y)%11<4?35:-25);b[y*w+x]=id==='dim'?Math.round(v*.35):v;}
 let p=sharp(b,{raw:{width:w,height:h,channels:1}});if(id==='blur')p=p.blur(5);return p.png().toBuffer();}
