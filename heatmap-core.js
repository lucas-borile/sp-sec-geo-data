/* Continuous point-density raster; three separable box passes approximate a Gaussian. */
window.SPHeatmap = function () {
  const palette=[[49,91,112],[56,161,145],[229,213,101],[250,143,56],[245,63,76]];
  function create(width,height,radiusPx){
    const step=2,radius=radiusPx/step,sigma=Math.max(.5,radius/3),pad=Math.ceil(radius)+4,outWidth=Math.ceil(width/step),outHeight=Math.ceil(height/step),w=outWidth+pad*2,h=outHeight+pad*2;
    let source=new Float32Array(w*h),scratch=new Float32Array(w*h),contributors=0;
    function add(x,y){
      if(x< -radiusPx||y< -radiusPx||x>width+radiusPx||y>height+radiusPx)return;
      const px=x/step+pad,py=y/step+pad,ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy;
      for(let dy=0;dy<=1;dy++)for(let dx=0;dx<=1;dx++){const xx=ix+dx,yy=iy+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h)source[yy*w+xx]+=(dx?fx:1-fx)*(dy?fy:1-fy);}
      contributors++;
    }
    function horizontal(input,output,r){const divisor=2*r+1;for(let y=0;y<h;y++){const row=y*w;let sum=0;for(let i=0;i<=r&&i<w;i++)sum+=input[row+i];for(let x=0;x<w;x++){output[row+x]=Math.max(0,sum/divisor);const leave=x-r,enter=x+r+1;if(leave>=0)sum-=input[row+leave];if(enter<w)sum+=input[row+enter];}}}
    function vertical(input,output,r){const divisor=2*r+1;for(let x=0;x<w;x++){let sum=0;for(let i=0;i<=r&&i<h;i++)sum+=input[i*w+x];for(let y=0;y<h;y++){output[y*w+x]=Math.max(0,sum/divisor);const leave=y-r,enter=y+r+1;if(leave>=0)sum-=input[leave*w+x];if(enter<h)sum+=input[enter*w+x];}}}
    function render(){
      let lower=Math.floor(Math.sqrt(4*sigma*sigma+1));if(lower%2===0)lower--;lower=Math.max(1,lower);const upper=lower+2,m=Math.round((12*sigma*sigma-3*lower*lower-12*lower-9)/(-4*lower-4));
      for(let i=0;i<3;i++){const r=((i<m?lower:upper)-1)/2;horizontal(source,scratch,r);vertical(scratch,source,r);}
      const pixels=new Uint8ClampedArray(outWidth*outHeight*4),normalizer=2*Math.PI*sigma*sigma;
      for(let y=0;y<outHeight;y++)for(let x=0;x<outWidth;x++){
        const value=source[(y+pad)*w+x+pad]*normalizer;if(value<.003)continue;
        const intensity=Math.min(1,Math.log1p(value)/Math.log(51)),position=intensity*(palette.length-1),a=Math.min(palette.length-2,Math.floor(position)),mix=position-a,index=(y*outWidth+x)*4;
        for(let c=0;c<3;c++)pixels[index+c]=palette[a][c]*(1-mix)+palette[a+1][c]*mix;
        pixels[index+3]=Math.round(255*.68*Math.pow(intensity,.6));
      }
      return {width:outWidth,height:outHeight,pixels:pixels.buffer,contributors,radiusPx};
    }
    return {add,render};
  }
  return {create,palette};
};
