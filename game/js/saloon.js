// Кают-компания. Размеры в метрах относительно ватерлинии.
// Помещение собирается один раз, при первом открытии люка.
'use strict';
class Saloon {
  constructor(game) {
    this.b = game.boat;
    this.root = new THREE.Group();
    this.b.g.add(this.root);
    this.targets = [];
    const timber = canvasTex(768, 384, (c, w, h) => {
      const r = rng(527);
      c.fillStyle = '#e3b58a'; c.fillRect(0,0,w,h);
      for (let i=0; i<1900; i++) {
        const y = r()*h, a = 2.8*Math.sin(y*.08);
        c.strokeStyle = r()>.52 ? '#63260424' : '#fff3d31f';
        c.lineWidth = r()*1.7+.3;
        c.beginPath(); c.moveTo(0,y);
        c.bezierCurveTo(w*.38,y+a,w*.46,y-a-2,w,y);
        c.stroke();
      }
    }, true);
    const mat = (color, roughness=.68, map=null, metalness=0) =>
      new THREE.MeshStandardMaterial({ color, roughness, map, metalness, envMapIntensity:.5, side:THREE.DoubleSide });
    const fabric = (base, stripe) => mat(0xffffff,.93,canvasTex(512,512,(c,w,h)=>{
      c.fillStyle=base; c.fillRect(0,0,w,h);
      if (stripe) for(let j=0;j<512;j+=128) {
        c.fillStyle=stripe; c.fillRect(j,0,49,h); c.fillRect(j+59,0,5,h);
      }
      const r = rng(145);
      for(let j=0;j<512;j+=2) {
        c.fillStyle=j%4?'#ffffff19':'#06192715';
        c.fillRect(0,j,w,1); c.fillRect(j,0,1,h);
      }
      for(let i=0;i<27000;i++) {
        c.fillStyle=r()>.5?'#ffffff1a':'#0013211a'; c.fillRect(r()*w,r()*h,1+r()*3,1);
      }
    },true));
    this.m = {
      wood:mat(0xc38356,.41,timber), dark:mat(0x895337,.4,timber), light:mat(0xedbc83,.43,timber),
      panel:mat(0xeee7d4), hull:mat(0xdacdb2), shadow:mat(0x231815), metal:mat(0xe4b374,.27,null,.68),
      steel:mat(0xa6b2b5,.24,null,.77), rubber:mat(0x131e25), cup:mat(0xf8f2dc,.28),
      blue:fabric('#1a465c'), denim:fabric('#275876'), ivory:fabric('#f3e5c7'),
      stripe:fabric('#f4e3bf','#1b5165'), rust:fabric('#bc522f'),
      trim:mat(0xe3c193), lamp:new THREE.MeshBasicMaterial({color:new THREE.Color(3.2,2.1,1.05)})
    };
    this.shade = new THREE.MeshBasicMaterial({ color:0x170d09, transparent:true, depthWrite:false,
      alphaMap:canvasTex(128,128,c=>{
        const f=c.createRadialGradient(64,64,0,64,64,64);
        f.addColorStop(0,'#e3e3e3'); f.addColorStop(.4,'#989898'); f.addColorStop(1,'#000');
        c.fillStyle=f; c.fillRect(0,0,128,128);
      })
    });
    this.lining();
    this.berth();
    this.benches();
    this.table(game);
    this.galley();
    this.companion();
    // Группируем неподвижные детали. Предметы с собственным действием
    // остаются раздельными для выбора мышью.
    Deck.batch(this.root);
    this.root.traverse(o => {
      o.layers.set(1);
      if (o.isMesh) { o.receiveShadow = true; o.castShadow = o.material.colorWrite && !o.material.transparent; }
    });
    this.lights = [];
    for (const [x,y,z,color,intensity,reach] of [
      [0,1.16,-.37,0xffddb0,1.04,2.25], [0,1.06,.62,0xc0e5ff,.78,1.76],
      [0,.68,-1.64,0xffbf79,.56,1.46]
    ]) {
      const l = new THREE.PointLight(color,intensity,reach,1.7);
      l.position.set(x,y,z); l.layers.set(1);
      this.root.add(l); this.lights.push(l);
    }
  }
  box(w,h,d,x,y,z,mat) { return this.b.box(w,h,d,x,y,z,mat,this.root); }
  rod(a,b,r,mat) { return this.b.rod(a,b,r,mat,this.root,16); }
  rail(pts,r,mat,closed=false) { return this.b.tube(pts,r,mat,this.root,closed); }
  mesh(geo,mat,x,y,z) {
    if (!geo.index) geo.setIndex(Array.from({length:geo.attributes.position.count}, (_,i)=>i));
    const o = this.b.add(geo,mat,this.root);
    o.position.set(x,y,z);
    return o;
  }
  board(w,d,h,x,y,z,mat,r=.015) { return this.mesh(Deck.board(w,d,h,r),mat,x,y,z); }
  target(mesh,action) {
    mesh.userData.noCast = true;
    mesh.userData.action = action;
    this.targets.push(mesh);
    return mesh;
  }
  contact(x,y,z,w,d) {
    this.mesh(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),this.shade,x,y,z);
  }
  // Набивка округляет края и немного выпирает между швами.
  padded(w,h,d,x,y,z,r,mat) {
    const geo = new THREE.BoxGeometry(w,h,d,16,12,16), pos = geo.attributes.position;
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    const half = new THREE.Vector3(w,h,d).multiplyScalar(.5).addScalar(-r), lo=half.clone().negate();
    for(let i=0;i<pos.count;i++) {
      p.fromBufferAttribute(pos,i); q.copy(p).clamp(lo,half);
      const bulge = 1 - Math.min(1, Math.abs(p.x*p.y*4/(w*h)) + Math.abs(p.z*p.y*4/(d*h)));
      p.sub(q).setLength(r+.008*bulge).add(q);
      pos.setXYZ(i,p.x,p.y,p.z);
    }
    geo.computeVertexNormals();
    return this.mesh(geo,mat,x,y,z);
  }
  lining() {
    const m=this.m;
    // Подволок, продольные рейки и вырез над трапом.
    const top = x => 1.275-.20*x*x;
    for(const side of [-1,1]) {
      const x = t=>side*t;
      for(let i=0;i<12;i++) {
        const u=(i+.5)*.060, end=i<5?HATCH.z:.93;
        const batten=this.box(.061,.026,end+1.24,x(u),top(u), (end-1.24)/2, m.panel);
        batten.rotation.z=-.4*x(u);
        this.box(.003,.004,end+1.24,x(u-.03),top(u-.03)-.014,(end-1.24)/2,m.hull);
      }
      for(const u of [.289,.545,.704]) {
        this.box(.035,.05,2.13,x(u),top(u)-.018,-.14,m.wood);
        this.box(.006,.007,2.13,x(u),top(u)-.045,-.14,m.light);
      }
      for(const z of [-.886,-.1,.658]) {
        const u=x(.414), y=top(u)-.016;
        this.rod([u,y,z],[u,y-.018,z],.05,m.metal);
        this.rod([u,y-.018,z],[u,y-.02,z],.039,m.lamp);
      }
      // Сквозные бортовые окна. Через них видны волны, берег и леера.
      this.box(.054,.177,2.14,x(.71),.841,-.14,m.panel);
      this.box(.054,.115,2.14,x(.71),1.165,-.14,m.panel);
      for (const [z,d] of [[-1.095,.24],[.725,.41]]) this.box(.054,.21,d,x(.71),1.02,z,m.panel);
      for(const y of [.927,1.112]) {
        this.box(.062,.023,1.545,x(.707),y,-.227,m.rubber);
        this.rod([x(.671),y,-.995],[x(.671),y,.544],.009,m.steel);
      }
      for (const z of [-.978,-.49,.045,.522]) {
        this.box(.06,.19,.021,x(.705),1.021,z,m.rubber);
        this.box(.018,.19,.014,x(.671),1.021,z,m.steel);
      }
      this.box(.504,.04,2.12,x(.88),.764,-.13,m.panel);
      this.box(.064,.061,2.14,x(.632),.805,-.135,m.wood);
      this.box(.052,.062,2.12,x(.681),.75,-.13,m.wood);
      this.box(.013,.012,2.12,x(.65),.768,-.13,m.light);
      this.box(.08,.034,1.86,x(.657),.819,-.116,m.wood);
      for (const z of [-.90,-.33,.26,.7])
        this.rod([x(.609),.821,z],[x(.609),.891,z],.009,m.metal);
      this.rod([x(.609),.89,-.90],[x(.609),.89,.7],.009,m.metal);
      // Обшивка за спинками и рундуками.
      this.box(.032,1.01,2.13,x(1.055),.262,-.13,m.dark);
      for (let i=0;i<10;i++) this.box(.033,.087,2.1,x(1.028),-.159+i*.09,-.13,m.wood);
      for(const z of [-1.065,-.596,.023,.82])
        this.box(.052,.65,.031,x(.996),.42,z,m.dark);
    }
    // Рамка изнутри ограничивает тот же проём, что и крышка с палубы.
    const {x: half, z: front} = HATCH, back = .93;
    this.box(2 * half + .108, .076, .073, 0, 1.274, front - .0365, m.wood);
    for (const s of [-1, 1]) {
      this.box(.054, .055, back - front, s * (half + .027), 1.287, (back + front) / 2, m.light);
      this.box(.71 - half, .042, .971, s * (.71 + half) / 2, 1.277, .44, m.panel);
    }
    this.box(1.38,.074,.092,0,1.235,-.55,m.wood);
    this.box(1.36,.009,.054,0,1.196,-.55,m.light);
    this.box(1.8,.032,2.14,0,-.254,-.14,m.shadow);
    for(let i=-6;i<=6;i++) {
      this.box(.093,.022,2.13,i*.096,-.23,-.14,i%3 ? m.wood:m.dark);
      this.box(.004,.023,2.13,i*.096+.047,-.23,-.14,m.light);
    }
  }
  berth() {
    const m=this.m;
    // Скруглённый проход в носовую койку.
    const shape = new THREE.Shape();
    shape.moveTo(-.711,-.24); shape.lineTo(-.711,1.3); shape.lineTo(.711,1.3);
    shape.lineTo(.711,-.24); shape.closePath();
    const opening=new THREE.Path();
    opening.moveTo(-.31,.11); opening.lineTo(-.31,.797);
    opening.bezierCurveTo(-.31,1.1,.31,1.1,.31,.797);
    opening.lineTo(.31,.11); opening.closePath(); shape.holes.push(opening);
    const wall = new THREE.ExtrudeGeometry(shape,{depth:.038,bevelEnabled:false});
    // Верх передней переборки уже корпуса. Не перекрываем окна снаружи.
    this.mesh(wall,m.panel,0,0,-1.155);
    for (const s of [-1,1]) this.box(.35,.967,.036,s*.87,.249,-1.121,m.dark);
    const arch=opening.getPoints(32).map(q=>[q.x,q.y,-1.111]);
    this.rail(arch,.029,m.wood);
    this.rail(arch.map(([x,y])=>[x,y,-1.084]),.005,m.light);
    for(const s of [-1,1]) {
      this.box(.066,1.46,.06,s*.688,.50,-1.10,m.wood);
      for(let i=0;i<6;i++) this.box(.30,.109,.04,s*.51,.17+i*.115,-1.11,m.wood);
      this.box(.301,.03,.095,s*.51,.82,-1.074,m.dark);
      this.dial(s*.494,1.005,-1.077,s);
      this.box(.032,1.1,1.39,s*.377,.52,-1.806,m.hull);
    }
    this.box(.81,.03,1.35,0,1.059,-1.815,m.hull);
    this.box(.82,.99,.055,0,.57,-2.445,m.wood);
    for(let i=0;i<8;i++) this.box(.76,.005,.006,0,.284+i*.095,-2.415,m.dark);
    const rose = canvasTex(256,256,(c,w,h)=>{
      c.drawImage(Deck.tableMap().image,178,335,412,412,0,0,w,h);
    });
    this.mesh(new THREE.CircleGeometry(.144,48),new THREE.MeshStandardMaterial({map:rose}),0,.704,-2.404);
    this.mesh(new THREE.TorusGeometry(.144,.008,10,48),m.metal,0,.704,-2.40);
    for (const x of [-.282,.282]) {
      this.box(.038,.662,.025,x,.70,-2.399,m.dark);
      this.rod([x,.736,-2.4],[x,.736,-2.338],.019,m.metal);
      this.rod([x,.734,-2.338],[x,.664,-2.338],.043,m.metal);
      this.rod([x,.665,-2.338],[x,.657,-2.338],.038,m.lamp);
    }
    this.box(1.28,.32,.064,0,-.057,-1.085,m.dark);
    this.padded(.722,.155,1.32,0,.144,-1.825,.064,m.ivory);
    this.padded(.66,.09,.57,0,.254,-1.492,.036,m.denim);
    this.padded(.52,.17,.27,0,.295,-2.158,.07,m.ivory).rotation.x=.29;
    this.padded(.29,.215,.13,-.091,.348,-2.021,.055,m.stripe).rotation.x=-.26;
    for (const z of [-1.78,-1.424]) this.box(.67,.006,.016,0,.308,z,m.trim);
    for(let j=0;j<2;j++) {
      const y=.70+j*.148;
      this.box(.095,.021,.354,.316,y,-1.56,m.wood);
      for(let i=0;i<4;i++) this.box(.07,.111-i*.006,.035,.317,y+.067-i*.003,-1.68+.037*i,[m.rust,m.denim,m.light,m.wood][(i+j)%4]);
    }
  }
  dial(x,y,z,side) {
    const m=this.m;
    const face=canvasTex(256,256,(c,w,h)=>{
      c.fillStyle='#ffefc4'; c.fillRect(0,0,w,h);
      c.translate(128,128); c.fillStyle=c.strokeStyle='#25333c';
      c.lineWidth=2; c.beginPath(); c.arc(0,0,114,0,Math.PI*2); c.stroke();
      c.textAlign='center'; c.textBaseline='middle';
      for(let i=0;i<60;i++) {
        c.fillRect(-1,-110,i%5?2:4,i%5?7:13);
        if (i%5===0) {
          c.save(); c.translate(0,-82); c.rotate(-Math.PI*i/30); c.font='bold 22px Georgia';
          c.fillText(side>0?String(i/5||12):String(960+i*2),0,0);
          c.restore();
        }
        c.rotate(Math.PI/30);
      }
      c.font='bold 11px Georgia'; c.fillText(side>0?'MARINE':'hPa',0,36);
      c.rotate(side>0?1.12:.45); c.fillRect(-3,-74,6,89);
      c.rotate(-2); c.fillStyle='#ad3826'; c.fillRect(-3,-54,6,67);
    });
    this.b.rod([x,y,z-.05],[x,y,z],.105,m.dark,this.root,48);
    this.b.rod([x,y,z],[x,y,z+.015],.096,m.metal,this.root,48);
    this.mesh(new THREE.CircleGeometry(.084,48),new THREE.MeshStandardMaterial({map:face}),x,y,z+.016);
    this.mesh(new THREE.TorusGeometry(.087,.007,8,48),m.metal,x,y,z+.018);
  }
  benches() {
    const m=this.m;
    for(const s of [-1,1]) {
      const x=u=>s*u;
      this.box(.462,.326,1.30,x(.785),-.069,-.412,m.dark);
      this.box(.019,.258,1.30,x(.55),-.049,-.412,m.wood);
      for(const z of [-.725,-.095]) {
        this.box(.025,.205,.604,x(.54),-.05,z,m.dark);
        this.box(.029,.188,.586,x(.534),-.05,z,m.wood);
        this.rod([x(.517),.001,z],[x(.50),.001,z],.019,m.metal);
        this.target(this.padded(.434,.118,.614,x(.746),.154,z,.045,m.denim),s);
        // Канты на торцах подушек.
        this.rail([[x(.576),.193,z-.29],[x(.53),.193,z-.268],[x(.526),.193,z],
          [x(.53),.193,z+.268],[x(.576),.193,z+.29]],.0033,m.trim);
        const back=this.target(this.padded(.131,.487,.615,x(.937),.426,z,.054,m.blue),s);
        back.rotation.z=-s*.12;
        for (const d of [-.145,.145])
          this.rod([x(.854),.43,z+d],[x(.893),.43,z+d],.013,m.denim);
      }
      for(const z of [-.832,.047]) this.contact(x(.741),.222,z,.405,.408);
      for(const z of [-.75,-.186]) this.contact(x(.449),-.217,z,.59,1.25);
      const cushion=this.target(this.padded(.145,.318,.30,x(.756),.372,-.83,.065,s<0?m.stripe:m.rust),s);
      cushion.rotation.set(s*.17,-s*.55,-s*.26);
      const pillow=this.target(this.padded(.141,.29,.292,x(.752),.364,.042,.063,s>0?m.stripe:m.rust),s);
      pillow.rotation.set(-s*.23,s*.46,-s*.28);
    }
  }
  table(game) {
    const m=this.m;
    this.rod([0,-.222,-.61],[0,.454,-.61],.04,m.steel);
    for(const y of [-.214,.427]) this.rod([0,y,-.61],[0,y+.016,-.61],.102,m.metal);
    this.board(.445,.749,.041,0,.481,-.61,m.dark,.061);
    this.board(.429,.736,.012,0,.493,-.61,m.light,.054);
    this.board(.419,.722,.009,0,.501,-.61,m.wood,.05);
    for(const x of [-.201,.201]) this.box(.012,.017,.61,x,.505,-.61,m.dark);
    const chart = canvasTex(768,896,(c,w,h)=>{
      c.fillStyle='#ffefc9'; c.fillRect(0,0,w,h);
      c.drawImage(game.mapBase,38,86,692,692);
      c.strokeStyle='#815832'; c.lineWidth=3; c.strokeRect(38,86,692,692);
      c.strokeRect(24,22,w-48,h-44);
      c.fillStyle='#214058'; c.font='bold 34px Georgia'; c.textAlign='center';
      c.fillText(corsica?'BOUCHES DE BONIFACIO':'SANTORINI',w/2,67);
      c.font='17px Georgia'; c.fillText(corsica?'CORSE DU SUD   /   01':'ΚΥΚΛΑΔΕΣ   /   02',w/2,840);
      for(let i=1;i<8;i++){
        c.fillStyle='rgba(65,99,111,.26)';
        c.fillRect(38+i*86.5,86,1,692); c.fillRect(38,86+i*86.5,692,1);
      }
      c.save();c.translate(80,825);c.fillStyle='#594929';
      c.beginPath();c.moveTo(0,-29);c.lineTo(-8,8);c.lineTo(0,2);c.lineTo(8,8);c.fill();
      c.restore();
    });
    const map=this.target(this.mesh(new THREE.PlaneGeometry(.31,.362),
      new THREE.MeshStandardMaterial({map:chart,roughness:.92}),-.02,.503,-.557),'map');
    map.rotation.set(-Math.PI/2,0,-.104);
    this.contact(0,-.216,-.61,.934,1.3);
    this.contact(.006,-.213,-.61,.33,.365);
    const x=.081,z=-.845;
    this.contact(x-.009,.502,z+.01,.222,.228);
    this.rod([x,.502,z],[x,.509,z],.066,m.cup);
    this.rod([x,.51,z],[x,.59,z],.04,m.cup);
    this.rod([x,.59,z],[x,.595,z],.041,m.blue);
    this.rod([x,.595,z],[x,.596,z],.035,m.shadow);
    this.mesh(new THREE.TorusGeometry(.025,.006,10,26),m.cup,x+.041,.551,z);
    this.contact(-.045,.502,-.79,.235,.055);
    this.rod([-.122,.512,-.778],[.015,.512,-.816],.006,m.dark);
    this.rod([.015,.512,-.816],[.031,.512,-.821],.005,m.metal);
  }
  galley() {
    const m=this.m;
    for(const s of [-1,1]) {
      this.box(.586,.767,.583,s*.718,.155,.572,m.dark);
      this.board(.588,.586,.04,s*.718,.55,.572,m.light,.04);
      if (s<0) this.board(.558,.559,.018,s*.718,.563,.572,m.panel,.032);
      else {
        const top = new THREE.Shape();
        top.moveTo(.439,.293);top.lineTo(.997,.293);top.lineTo(.997,.851);top.lineTo(.439,.851);top.closePath();
        const hole=new THREE.Path();
        hole.moveTo(.527,.438);hole.lineTo(.527,.702);hole.lineTo(.821,.702);hole.lineTo(.821,.438);hole.closePath();
        top.holes.push(hole);
        this.mesh(new THREE.ExtrudeGeometry(top,{depth:.017,bevelEnabled:false}).rotateX(Math.PI/2),m.panel,0,.563,0);
      }
      for(const y of [-.078,.163,.396]) {
        this.box(.032,.216,.53,s*.42,y,.57,m.wood);
        for(const z of [.512,.628]) this.rod([s*.403,y+.042,z],[s*.383,y+.042,z],.006,m.metal);
        this.rod([s*.38,y+.042,.51],[s*.38,y+.042,.63],.007,m.metal);
      }
      this.rod([s*.438,.562,.33],[s*.438,.562,.815],.011,m.dark);
    }
    // Небольшой камбуз с мойкой и краном справа от трапа.
    this.box(.299,.003,.271,.674,.552,.57,m.steel);
    for(const s of [-1,1]) {
      this.box(.014,.007,.28,.674+s*.147,.565,.57,m.steel);
      this.box(.302,.007,.014,.674,.565,.57+s*.132,m.steel);
    }
    this.rod([.685,.553,.624],[.685,.556,.624],.022,m.rubber);
    this.rod([.685,.556,.624],[.685,.558,.624],.015,m.steel);
    this.rail([[.527,.565,.772],[.527,.708,.772],[.535,.787,.759],[.59,.789,.695],[.603,.731,.671]],.012,m.steel);
    this.rod([.527,.565,.772],[.527,.623,.772],.021,m.steel);
    this.rod([.526,.611,.772],[.474,.631,.772],.008,m.metal);
    // Плита, сковорода и доска стоят на левой тумбе, их ставит galley.js. Здесь остался приёмник.
    const R=-.225, Z=.045;
    this.board(.23,.129,.15,-.635+R,.719,.731+Z,m.rubber,.019);
    for(let i=0;i<8;i++) this.box(.007,.061,.003,-.516+R,.632,.685+Z+.011*i,m.steel);
    this.box(.007,.026,.072,-.516+R,.686,.725+Z,m.metal);
    for (const z of [.690,.745]) this.rod([-.577+R,.716,z+Z],[-.577+R,.744,z+Z],.014,m.rubber);
    this.rod([-.652+R,.655,.754+Z],[-.652+R,.876,.754+Z],.008,m.rubber);
  }
  companion() {
    const m=this.m;
    for(const s of [-1,1]) {
      this.box(.474,1.544,.047,s*.489,.531,.899,m.wood);
      this.box(.39,.983,.049,s*.89,.253,.897,m.wood);
      this.box(.033,.772,.095,s*(HATCH.jamb+.016),.89,.878,m.dark);
      this.rod([s*.314,.514,.764],[s*.314,1.187,.764],.016,m.metal);
      for(const y of [.53,1.18]) this.rod([s*.314,y,.764],[s*.314,y,.89],.015,m.metal);
      this.rod([s*.21,-.217,.617],[s*.21,.515,.866],.023,m.dark);
    }
    this.box(.46,.764,.043,0,.14,.898,m.dark);
    this.box(.468,.314,.03,0,.35,.957,m.panel);
    for (let i=0;i<3;i++) {
      const y=-.034+i*.185, z=.663+i*.076;
      this.target(this.board(.409,.128,.03,0,y,z,m.wood,.012),'deck');
      for (const dz of [-.037,0,.037]) this.box(.383,.005,.009,0,y+.002,z+dz,m.rubber);
    }
    this.target(this.box(.45,.04,.16,0,.515,.867,m.light),'deck');
    // Проём тоже работает как кнопка, но не закрывает вид на палубу.
    this.target(this.mesh(new THREE.PlaneGeometry(.43,.75),
      new THREE.MeshBasicMaterial({side:THREE.DoubleSide,colorWrite:false,depthWrite:false}),0,.908,.903),'deck');
  }
  update(game) {
    const dusk = game.sky.key === 'sunset';
    this.lights[0].intensity = dusk ? 1.05 : .74;
    this.lights[1].intensity = dusk ? .36 : .69;
  }
}
