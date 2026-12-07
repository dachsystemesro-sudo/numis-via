import sharp from 'sharp';
import {verifyAssets} from './asset-integrity.mjs';
import {loadFont,renderText} from './font-render.mjs';

// Generated pixels only. No private photograph, transcript or crop is a fixture.
export async function makeStressFixture(kind){
 const width=1600,height=['checkerboard','dense-islands'].includes(kind)?1600:1200;
 const gray=Buffer.alloc(width*height,255);
 const rect=(x,y,w,h)=>{for(let yy=y;yy<y+h;yy++)gray.fill(0,yy*width+x,yy*width+x+w);};
 if(['speckled-text','candidate-bars'].includes(kind)){
  const png=await renderText('SLOVENSKO\n2020\n1 CENT',loadFont(verifyAssets()['NotoSans-Regular.ttf']),{padding:40});
  const {data,info}=await sharp(png).greyscale().raw().toBuffer({resolveWithObject:true});
  for(let y=0;y<info.height;y++)data.copy(gray,y*width, y*info.width,(y+1)*info.width);
 }
 if(kind==='speckled-text')for(let y=450;y<height-10;y+=8)for(let x=10;x<width-10;x+=8)rect(x,y,3,3);
 else if(kind==='candidate-bars')for(let y=600;y<820;y+=20)for(let x=10;x<width-10;x+=5)rect(x,y,2,10);
 else if(kind==='dense-islands')for(let y=2;y<height-3;y+=5)for(let x=2;x<width-3;x+=5)rect(x,y,3,3);
 else if(kind==='checkerboard')for(let y=0;y<height;y++)for(let x=0;x<width;x++)gray[y*width+x]=(x+y)%2?255:0;
 else if(kind==='random-noise'){let seed=0x5eeda123;for(let i=0;i<gray.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;gray[i]=seed&255;}}
 else if(kind!=='speckled-text'&&kind!=='candidate-bars')throw Error('stress_fixture_invalid');
 return sharp(gray,{raw:{width,height,channels:1}}).png().toBuffer();
}
