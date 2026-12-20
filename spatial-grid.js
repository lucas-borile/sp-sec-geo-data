/* Spherical Lambert azimuthal equal-area grid, centred on São Paulo. */
window.SPSpatialGrid = function () {
  const R=6371007.1809,rad=Math.PI/180,lat0=-22.5*rad,lon0=-48.5*rad,s0=Math.sin(lat0),c0=Math.cos(lat0);
  const palette=['#493e34','#745535','#a37038','#c58a3c','#e5a34d','#ffd078'];
  const thresholds=[5,20,100,500,2500];
  const labels=['1–4','5–19','20–99','100–499','500–2.499','2.500+'];
  function project(lat,lon){const p=lat*rad,l=lon*rad-lon0,sp=Math.sin(p),cp=Math.cos(p),k=Math.sqrt(2/(1+s0*sp+c0*cp*Math.cos(l)));return [R*k*cp*Math.sin(l),R*k*(c0*sp-s0*cp*Math.cos(l))];}
  function unproject(x,y){const rho=Math.hypot(x,y);if(rho<1e-8)return [lat0/rad,lon0/rad];const c=2*Math.asin(Math.min(1,rho/(2*R))),sc=Math.sin(c),cc=Math.cos(c);return [Math.asin(Math.max(-1,Math.min(1,cc*s0+y*sc*c0/rho)))/rad,(lon0+Math.atan2(x*sc,rho*c0*cc-y*s0*sc))/rad];}
  function cell(lat,lon,size){const p=project(lat,lon);return [Math.floor(p[0]/size),Math.floor(p[1]/size)];}
  function polygon(x,y,size){return [[x,y],[x+1,y],[x+1,y+1],[x,y+1]].map(([a,b])=>unproject(a*size,b*size));}
  function intersects(x,y,size,bbox){const p=polygon(x,y,size),lats=p.map(p=>p[0]),lons=p.map(p=>p[1]);return Math.min(...lons)<=bbox[2]&&Math.max(...lons)>=bbox[0]&&Math.min(...lats)<=bbox[3]&&Math.max(...lats)>=bbox[1];}
  function candidate(lat,lon,size,bbox){return lon>=bbox[0]-2*size/97000&&lon<=bbox[2]+2*size/97000&&lat>=bbox[1]-2*size/110000&&lat<=bbox[3]+2*size/110000;}
  function bin(count){let i=0;while(i<thresholds.length&&count>=thresholds[i])i++;return i;}
  return {project,unproject,cell,polygon,intersects,candidate,bin,palette,labels};
};
