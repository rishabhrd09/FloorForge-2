// Villa Tirumala. Keyframes in scene metres followed by compass angle, tilt, landscape and portrait FOV.
export function timeline(short){
 const cuts=[];
 let floor=0;
 function shot(id,long,quick,label,path,props={}){
   const sec=short?quick:long;
   if(!sec)return;
   cuts.push({id,sec,label,floor,...props,path:path.map(([t,x,y,z,h,p,w=61,v=88])=>[t,x,y,z,h,p,short?v:w])});
 }
 const gate={'north-vehicle-gate':1};
 const enter={...gate,main:1};
 const care={...enter,icu_west_slider:1};
 const open={...care,icu_north_slider:1};
 const upstairs={...open,ff_master_terrace_door:1};
 const study={...upstairs,ff_study_north_slider:1};
 const studio={...study,sf_hall_north_slider:1};
 const roof={...studio,sf_hall_west_slider:1,sf_lobby_west_slider:1};
 const hero=[0,25.1,-6.77,6.4,142,-2.2,39,80];
 shot('facade',5,3,'Villa Tirumala',short?[hero,[.52,23.86,-4.22,4.2,146,2,42,82],[1,22.2,-1.54,2.27,152,9.3,48,84]]:[
   [0,26.2,-8.94,7.37,143,-9.3,39],[.45,26.18,-4.6,5.46,150,-3.7,41],[1,24.7,.7,3.2,161,2.2,46]
 ],{ease:.23,mobile:true});
 shot('front',3,0,'',[[0,23.86,8.85,5.53,185,-4,51],[1,24.81,4.66,3.25,168,3,49]]);
 shot('gate',4,2.5,'',[[0,16.8,-.37,1.49,153,2,52,76],[.54,14.36,1.12,1.38,158,-2,59,83],[1,11.68,1.6,1.28,116,-5,61,86]],{doors:{'north-vehicle-gate':[.015,.65]},walk:3,lightAt:[10.25,8.55,1.52]});
 shot('walk',4,2,'The verandah',[[0,11.06,4.55,1.54,102,-11,63,87],[.54,10.44,5.87,1.52,100,-7,63,88],[1,10.16,7.33,1.54,114,-4,63,86]],{doors:gate,walk:2,mobile:true,ease:.17,lightAt:[10.33,8.81,1.53]});
 shot('entrance',5,3,'',[[0,10.16,7.33,1.54,114,-4,63,86],[.33,10.34,8.44,1.54,153,-4,65,88],[.55,10.09,8.88,1.54,176,-3,65,89],[.79,9.1,8.97,1.54,168,-5,65,89],[1,8.35,9.2,1.53,146,-7,64,88]],{doors:{...gate,main:[.1,.58]},walk:2,from:'walk',ease:.12});
 shot('drawing',3,1.5,'Drawing room',[[0,6.78,9.4,1.53,36,-9,56,84],[1,8.44,10.06,1.43,52,-11,58,87]],{doors:gate});
 shot('hall',3,1.5,'',[[0,9.62,11.95,1.61,185,-8,63,82],[1,8.46,10.29,1.57,164,-9,60,87]],{doors:enter});
 // One walk from the living area through both sets of glass panels, ending beside the swing.
 const west=[1,5.91,7.32,1.5,-63,-7,63,87],north=[1,7.48,6.54,1.47,-19,-7,62,89];
 const icuLight=[6.26,6.72,1.5];
 shot('care',5,3,'',[[0,6.92,10.12,1.56,short?-115:-110,-6,61,88],[.37,6.36,9.1,1.53,-107,-5,63,89],[.72,5.93,8.09,1.51,-87,-4,65,91],west],{doors:{...enter,icu_west_slider:[.04,.6]},walk:2,ease:.12,lightAt:icuLight});
 shot('room',6,3.5,'Home ICU',[[0,...west.slice(1)],[.32,5.98,6.68,1.47,-48,-11,61,85],[.65,6.65,6.5,1.44,-39,-10,61,87],north],{doors:care,walk:1,ease:.06,from:'care',mobile:true,lightAt:icuLight});
 shot('outside',7,4.5,'',[[0,...north.slice(1)],[.26,8.18,6.47,1.5,-12,-7,63,89],[.54,9.39,6.13,1.51,-15,-9,65,90],[.77,10.33,5.98,1.48,-54,-13,62,88],[1,10.96,5.61,1.43,-104,-16,61,88]],{doors:{...care,icu_north_slider:[.035,.485]},walk:2,ease:.13,from:'room',lightAt:icuLight});
 shot('lotus',3,1.5,'Lotus inlay',[[0,10.09,6.36,1.39,-47,-55,50,69],[1,10.61,5.61,1.21,-85,-48,54,74]],{doors:open});
 shot('dining',6,3,'Dining atrium',[[0,2.63,8.51,1.4,-49,-7,62,89],[.45,2.47,7.44,1.5,-24,4,63,92],[1,2.64,6.95,1.66,16,54,69,95]],{doors:open,mobile:true,walk:1});
 shot('kitchen',4.5,2,'The kitchen',[[0,2.74,5.34,1.57,-63,-8,63,88],[.45,2.46,4.42,1.51,-61,-10,62,87],[1,2.16,3.23,1.41,-58,-11,61,85]],{doors:open,walk:1.5});
 shot('groundbed',4.5,2,'Bedroom suite',[[0,3.18,10.59,1.5,142,-8,65,90],[.57,3.07,11.84,1.48,167,-10,63,89],[1,3.14,12.95,1.45,196,-11,63,89]],{doors:open});
 const landing=[1,1.31,9.51,3.97,2,-3,66,91];
 shot('climb',4.5,2.5,'Jaisalmer gold',[[0,.55,5.45,1.73,84,3,66,93],[.46,.56,7.51,2.72,68,6,69,97],[.73,.59,8.99,3.5,23,2,68,93],landing],{doors:open,walk:3,ease:.13});
 floor=1;
 shot('gallery',4.5,2.5,'Atrium gallery',[[0,...landing.slice(1)],[.24,2.47,9.55,4.65,-24,-5,65,91],[.6,3.89,9.58,4.7,-92,-15,66,96],[1,5.47,9.56,4.72,-130,-25,66,97]],{doors:open,walk:3,mobile:true,from:'climb',ease:.14});
 shot('guest',3,1.5,'Guest suite',[[0,.61,13.83,4.58,-59,-8,60,86],[1,2.19,14.02,4.49,-98,-7,57,82]],{doors:upstairs});
 shot('master',5,2.5,'Principal suite',[[0,7.72,14.36,4.64,-59,-6,63,89],[.57,9.56,14.3,4.58,-94,-7,60,86],[1,10.55,13.3,4.59,-116,-7,62,88]],{doors:upstairs,mobile:true,walk:2});
 shot('exit',4,0,'',[[0,10.55,13.3,4.59,-116,-7,62,88],[.35,10.91,11.86,4.62,-92,-5,63,88],[.7,10.99,9.66,4.68,-90,-4,66,90],[1,10.95,8.46,4.65,-113,-7,62,88]],{doors:upstairs,walk:3,from:'master',ease:.12});
 shot('zen',4.5,2,'Meditation room',[[0,7.13,6.75,4.45,-42,-17,64,90],[1,8.5,6.27,4.55,-17,-9,63,89]],{doors:{...upstairs,ff_study_north_slider:[.1,.74]},mobile:true});
 shot('balcony',4.5,2,'',[[0,8.5,6.27,4.55,-17,-9,63,89],[.41,9.35,6.13,4.64,-24,-8,64,91],[.72,10.04,6,4.67,-68,-8,63,90],[1,10.24,5.03,4.62,-89,-7,60,85]],{doors:study,walk:2,from:'zen',ease:.16});
 floor=2;
 shot('pavilion',3,1.5,'Rooftop lounge',[[0,2.61,10.4,7.8,0,-4,61,85],[1,5.71,10.22,7.82,-9,-6,62,87]],{doors:studio,walk:2});
 const desk=[1,7.92,5.83,7.83,-194,-13,64,92];
 shot('office',6,3,'Home office',[[0,7.06,9.64,7.82,-86,-6,61,87],[.45,7.36,7.91,7.85,-113,-9,63,90],[.8,7.87,6.27,7.82,-165,-13,64,92],desk],{doors:studio,walk:2,ease:.18,meter:.76,mobile:true});
 shot('terrace',9,5,'West terrace',[[0,...desk.slice(1)],[.23,7.58,6.77,7.85,-251,-7,64,90],[.46,7.16,8.87,7.85,-278,-6,63,87],[.67,7.21,10.88,7.82,-271,-6,63,87],[.8,7.34,11.99,7.81,-246,-7,64,91],[1,6.7,12.4,7.78,-188,-8,60,87]],{doors:{...studio,sf_hall_west_slider:[.31,.65]},walk:5,ease:.11,from:'office',delay:short?3.1:6.1,mobile:true});
 shot('pergola',3,1.5,'',[[0,1.88,12.26,7.8,12,-6,60,85],[1,5.18,12.32,7.66,14,-6,61,84]],{doors:roof,grade:'golden',walk:2});
 shot('lanterns',2,0,'',[[0,16.5,2.05,2.18,132,4,45],[1,16.56,4.79,2.36,153,3,41]],{grade:'dusk',doors:roof});
 shot('twilight',4,3,'Villa Tirumala',short?[[0,22.2,-1.54,2.27,152,9.3,48,84],[1,...hero.slice(1)]]:[[0,23.84,2.12,2.46,162,6,48],[1,26.8,-7.31,7.22,146,-8,42]],{grade:'dusk',doors:roof,mobile:true});
 return cuts;
}
