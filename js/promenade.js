// Набережная Бонифачо. Небольшие фигуры дальнего плана собраны в общие
// буферы. Положение шага считается по пройденному пути, независимо от FPS.
'use strict';
class Promenade {
  constructor(scene, tables) {
    const rand = rng(4381), choose = a => a[Math.floor(rand()*a.length)];
    this.people = [];
    const person = opts => {
      this.people.push({
        skin:choose([0xe5b184,0x93654e,0xc08c68,0xe6b899,0xd39872]),
        hair:choose([0x3c2b21,0x2d2822,0x754a31,0xc89259,0xaca9a3]),
        top:choose([0xebe4d4,0xf5ebd6,0x315977,0x355552,0xc56742,0x954e43,0x80a5b0,0x293d54]),
        pants:choose([0x2b313c,0x434b54,0xdec7a2,0x35485c,0xd4dedb]),
        scale:.9+rand()*.16, hat:rand()<.21, shorts:rand()<.48,
        phase:rand()*6.28, ...opts
      });
    };
    for (const {x,z,angle,i} of tables) {
      if (i%3===0 || rand()<.26) continue;
      const ct = Math.cos(angle), st = Math.sin(angle), at = rand()>.5 ? 1.21 : -1.21;
      for (const u of [-1,1]) {
        const d = .19+u*.71;
        person({seat:true,x:x+at*ct+d*st,z:z+d*ct-at*st,yaw:angle+(u>0?Math.PI:0)});
      }
    }
    for (const [bank,count,from,to] of [['inner',16,268,588],['north',9,324,585],['east',7,-184,-47]]) {
      for (let i=0; i<count; i++) person({bank,from,to,speed:1.04+rand()*.26,
        offset:(i+rand()*.6)*2*(to-from)/count});
    }
    this.o = new THREE.Object3D(); this.L = new THREE.Matrix4(); this.root = new THREE.Matrix4();
    this.dir = new THREE.Vector3(); this.up = new THREE.Vector3(0,1,0); this.tint = new THREE.Color();
    const material = new THREE.MeshStandardMaterial({roughness:.89});
    this.body = new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),material,this.people.length*24);
    this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Вся группа остаётся в пределах причала при движении.
    this.body.boundingSphere = new THREE.Sphere(new THREE.Vector3(432,3,-141),233);
    scene.add(this.body);
    const shadow = canvasTex(48,48,c => {
      const pen = c.createRadialGradient(24,24,0,24,24,24);
      pen.addColorStop(0,'#1c130ec0'); pen.addColorStop(1,'#130f0700');
      c.fillStyle = pen; c.fillRect(0,0,48,48);
    });
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}),this.people.length);
    this.shade.boundingSphere = this.body.boundingSphere;
    scene.add(this.shade);
  }

  // Две параллельные полосы, соединённые полуокружностями.
  along(p,d) {
    const run = p.to-p.from, r = .49, arc = Math.PI*r, half = run+arc, u = d%(2*half);
    const side = u<half ? 1 : -1, k = u%half;
    const turn = Math.max(0,(k-run)/r), end = side>0 ? p.to : p.from;
    const s = end+side*(Math.min(0,k-run)+r*Math.sin(turn)), n = 1.24+side*r*Math.cos(turn);
    const a = turn+(side>0?0:Math.PI);
    if (p.bank==='east') {
      p.x = 602+n; p.z = s; p.yaw = -a;
    } else {
      const sign = p.bank==='inner'?1:-1;
      const bank = BON[p.bank];
      p.x = s; p.z = coastLine(bank,s)+n*sign;
      const slope = (coastLine(bank,s+.5)-coastLine(bank,s-.5));
      p.yaw = Math.PI*.5+sign*a-Math.atan(slope);
    }
  }

  part(x,y,z,w,h,d,color,angle=0) {
    const o = this.o;
    o.position.set(x,y,z); o.scale.set(w,h,d); o.rotation.set(angle,0,0);
    this.emit(color);
  }
  limb(x,y,z,x2,y2,z2,width,color) {
    const o = this.o, v = this.dir.set(x2-x,y2-y,z2-z);
    o.position.set((x+x2)/2,(y+y2)/2,(z+z2)/2);
    o.scale.set(width,v.length()*.5+width*.61,width*.95);
    o.quaternion.setFromUnitVectors(this.up,v.normalize());
    this.emit(color);
  }
  emit(color) {
    this.o.updateMatrix();
    this.body.setMatrixAt(this.index,this.L.multiplyMatrices(this.root,this.o.matrix));
    // Одежда не меняется между кадрами.
    if (!this.painted) this.body.setColorAt(this.index,this.tint.setHex(color));
    this.index++;
  }

  pose(p,t,index) {
    const {seat,skin,top,pants,scale} = p;
    const path = seat ? 0 : p.offset+t*p.speed;
    if (!seat) this.along(p,path);
    const o = this.o;
    o.position.set(p.x,1.623,p.z); o.rotation.set(0,p.yaw,0);
    o.scale.set(.74,1,1.17); o.updateMatrix();
    this.shade.setMatrixAt(index,o.matrix);
    o.scale.setScalar(scale); o.updateMatrix(); this.root.copy(o.matrix);
    const stride = 1.16, beat = path/(stride*scale)+p.phase;
    const a = beat*Math.PI*2, breath = .009*Math.sin(2.42*t+p.phase);
    const hip = seat ? .51/scale : .92-.018*Math.cos(2*a);
    const lean = seat ? .091+.038*Math.cos(t*1.78+p.phase) : .038;
    const sway = seat ? 0 : .021*Math.sin(a);
    this.part(0,hip,.004,.18,.139,.121,pants);
    this.part(sway,hip+.246+breath,lean*.6,.179,.31,.123,top,lean);
    this.part(sway,hip+.451+breath,lean,.208,.129,.117,top);
    this.part(sway,hip+.578+breath,lean,.067,.097,.063,skin);
    this.part(sway,hip+.697+breath,lean+.017,.096,.137,.103,skin);
    this.part(sway,hip+.757+breath,lean-.016,.104,.104,.103,p.hair,-.36);
    if (p.hat) {
      this.part(sway,hip+.79+breath,lean,.159,.024,.154,0xdcc6a0);
      this.part(sway,hip+.812+breath,lean,.114,.065,.114,0xe1c69a);
    }
    for (const s of [-1,1]) {
      const f = (beat+(s>0 ? .5 : 0))%1, swing = clamp((f-.56)/.44,0,1);
      const lift = Math.sin(swing*Math.PI);
      const z = seat ? .348 : stride*(.28-f+smooth(0,1,swing));
      const y = .095+(seat ? 0 : .115*lift);
      const gap = hip-y, reach = Math.hypot(gap,z);
      const bend = Math.sqrt(Math.max(0,.448**2-reach**2*.25))/reach;
      const ky = seat ? hip-.008 : (hip+y)*.5+z*bend;
      const kz = seat ? .408 : z*.5+gap*bend, x = s*.094;
      this.limb(x,hip,0,x,ky,kz,.081,pants);
      this.limb(x,ky,kz,x,y,z,.056,p.shorts?skin:pants);
      this.part(x,y-.04,z+.046,.058,.048,.125,0x3b342e,lift*.26);
      const arc = seat ? 0 : .175*s*Math.cos(a);
      const ex = x*2.15+sway, ey = hip+.202+breath, ez = lean+arc-.064;
      this.limb(s*.17+sway,hip+.455+breath,lean,ex,ey+.028,ez,.066,top);
      const reachY = seat ? .81/scale+.018*Math.sin(p.phase+t) : hip-.036+Math.abs(arc)*.5;
      const reachZ = seat ? .364 : .078+arc*1.47;
      this.limb(ex,ey+.03,ez,ex,reachY,reachZ,.048,skin);
      this.part(ex,reachY,reachZ,.046,.069,.042,skin);
    }
  }
  update(t,eye) {
    const near = eye.x>-88 && eye.z<246;
    this.body.visible = this.shade.visible = near;
    if (!near) return;
    this.index = 0;
    for (let i=0; i<this.people.length; i++) this.pose(this.people[i],t,i);
    this.body.count = this.index;
    this.body.instanceMatrix.needsUpdate = this.shade.instanceMatrix.needsUpdate = true;
    if (!this.painted) this.body.instanceColor.needsUpdate = true;
    this.painted = true;
  }
}
