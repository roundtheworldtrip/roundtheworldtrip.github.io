// Материалы и архитектура Верхнего города и порта. Один атлас на квартал,
// один буфер на все его дома. Размеры в метрах.
'use strict';
function portAtlas() {
  const size = 320, rand = rng(241);
  return canvasTex(size * 4, size * 4, c => {
    const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
    const stroke = (x, y, w, h, width, color) => { c.strokeStyle = color; c.lineWidth = width; c.strokeRect(x, y, w, h); };
    for (let tile = 0; tile < 16; tile++) {
      c.save(); c.translate(tile % 4 * size, Math.floor(tile / 4) * size);
      c.beginPath(); c.rect(0, 0, size, size); c.clip();
      rect(0, 0, size, size, '#fff');
      if (tile === 1) {
        for (let i = 0; i < 16; i++) for (let j = 0; j < 11; j++) {
          const x = i * 20, y = j * 30, k = rand();
          rect(x, y, 20, 30, ['#ab5837', '#b56845', '#d4855a', '#c17147'][Math.floor(k * 4)]);
          rect(x, y, 4, 30, '#6d3926a0'); rect(x + 5, y, 5, 29, '#ffcb937a');
          rect(x, y, 20, 3, '#4b1a1477');
        }
      }
      if (tile === 2 || tile === 3) {
        const h = tile === 2 ? 31 : 54;
        rect(0, 0, size, size, '#907e68');
        for (let j = 0; j <= size / h; j++) {
          let x = -rand() * 84;
          while (x < size) {
            const w = 36 + Math.floor(rand() * 66), t = 138 + Math.floor(rand() * 58);
            rect(x, j * h, w - 2, h - 2, 'rgb(' + (t + 24) + ',' + (t + 9) + ',' + (t - 17) + ')');
            rect(x, j * h, w - 3, 3, '#fff2d842'); x += w;
          }
        }
        if (tile === 3) {
          const wet = c.createLinearGradient(0, 80, 0, 320);
          wet.addColorStop(0, '#18322300'); wet.addColorStop(.67, '#123326cb'); wet.addColorStop(1, '#161911ef');
          rect(0, 0, 320, 320, wet);
        }
      }
      if (tile >= 4 && tile <= 9) {
        const shutter = ['#486459', '#45584c', '#5a777b', '#847057', '#45535e', '#68704c'][tile - 4];
        rect(0, 0, 320, 320, '#dfcba9'); rect(8, 8, 304, 304, '#514433');
        rect(77, 12, 166, 292, '#f2e3ca'); rect(89, 26, 142, 267, '#252d30');
        for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
          const x = 97 + i * 67, y = 31 + j * 85;
          rect(x, y, 59, 78, tile === 9 ? '#75604c' : j === 0 ? '#3d4d55' : '#293337');
          rect(x, y, 57, 8, '#090e1480'); stroke(x, y, 59, 78, 4, '#a59f8d');
          rect(x + 6, y + 9, 6, 62, '#a9cad72b');
        }
        for (const x of [9, 246]) {
          rect(x, 15, 65, 284, shutter); stroke(x + 6, 23, 53, 268, 4, '#15272e77');
          for (let j = 0; j < 25; j++) {
            rect(x + 9, 26 + j * 10, 47, 3, '#00000066');
            rect(x + 9, 29 + j * 10, 47, 2, '#fff4d133');
          }
        }
        rect(0, 0, 320, 13, '#3f2a186f'); rect(0, 303, 320, 17, '#ede2c9');
      }
      if (tile === 10 || tile === 11) {
        rect(0, 0, 320, 320, '#c6ae8e'); rect(12, 9, 296, 311, '#39312c');
        for (const x of [24, 164]) {
          rect(x, 28, 132, 282, tile === 10 ? '#564936' : '#36565a');
          rect(x + 9, 38, 114, 191, '#17292f'); rect(x + 14, 46, 103, 87, '#40575a');
          rect(x + 60, 33, 6, 200, '#826849'); stroke(x + 16, 246, 100, 50, 5, '#14141066');
        }
        rect(0, 0, 320, 53, '#17120bb0');
      }
      if (tile >= 12) {
        const label = ['LA MARINE', 'CAFÉ DU PORT', 'GLACIER', 'LE BASTION'][tile - 12];
        rect(0, 0, 320, 320, ['#38555b', '#722f25', '#275156', '#604133'][tile - 12]);
        stroke(6, 13, 308, 294, 3, '#dbb878'); c.save(); c.scale(1, 4);
        c.textAlign = 'center'; c.fillStyle = '#fff0d6'; c.font = 'bold 34px Georgia';
        c.fillText(label, 160, 51, 284); c.restore();
      }
      for (let n = 0; n < 4700; n++) {
        const alpha = tile === 0 ? .055 : .13;
        rect(rand() * size, rand() * size, .7 + rand() * 2.4, 1 + rand() * 3, 'rgba(63,43,23,' + alpha + ')');
      }
      c.restore();
    }
  });
}

// Координаты деталей задаются относительно центра фасада. +Z на улицу.
class Quarter {
  constructor() {
    this.pos = []; this.uv = []; this.rgb = []; this.indices = []; this.lit = [];
    this.color = new THREE.Color();
    this.at(0, 0, 0);
  }
  at(x, y, z, angle = 0, scale = 1) {
    this.scale = scale;
    this.x = x; this.y = y; this.z = z;
    this.sin = Math.sin(angle); this.cos = Math.cos(angle);
  }
  face(a, b, d, e, color, tile = 0, glow = 0) {
    const i = this.pos.length / 3, tint = this.color.setHex(color);
    this.indices.push(i, i + 1, i + 2);
    if (e) this.indices.push(i, i + 2, i + 3);
    const points = [a, b, d, e];
    for (let j = 0; j < (e ? 4 : 3); j++) {
      const [x,y,z] = points[j];
      this.pos.push(this.x + (x*this.cos + z*this.sin)*this.scale,
        this.y + y*this.scale, this.z + (z*this.cos - x*this.sin)*this.scale);
      this.uv.push((tile % 4 + (j === 1 || j === 2 ? .987 : .013)) / 4,
        1 - (Math.floor(tile / 4) + (j < 2 ? .987 : .013)) / 4);
      this.rgb.push(tint.r, tint.g, tint.b); this.lit.push(glow);
    }
  }
  panel(x, y, z, w, h, color, tile, glow = 0) {
    const l = x - w / 2, r = x + w / 2;
    this.face([l,y,z], [r,y,z], [r,y+h,z], [l,y+h,z], color, tile, glow);
  }
  // Переход на штукатурке под карнизом или балконом.
  shade(x,y,z,w,h,color,top,bottom) {
    const begin = this.rgb.length;
    this.panel(x,y,z,w,h,color);
    for (let i=0; i<12; i++) this.rgb[begin+i] *= i<6 ? bottom : top;
  }
  arch(x,y,z,w,h,trim,interior,thickness=.19) {
    const r = w*.5, cy = y+h-r, b = thickness;
    const point = (i,r,d) => [x+r*Math.cos(i*Math.PI/12),cy+r*Math.sin(i*Math.PI/12),z+d];
    this.panel(x,y,z,w,h-r,interior);
    for (let i=0; i<12; i++) {
      this.face([x,cy,z],point(i,r,0),point(i+1,r,0),null,interior);
      this.face(point(i,r,b),point(i,r+b,b),point(i+1,r+b,b),point(i+1,r,b),trim);
      this.face(point(i,r,0),point(i,r,b),point(i+1,r,b),point(i+1,r,0),0x897460);
    }
    for (const s of [-1,1]) {
      this.box(x+s*(r+b/2),y,z,b,h-r,2*b,trim);
      this.box(x+s*(r+b/2),cy-b,z,1.56*b,b,2.38*b,trim);
    }
    this.box(x,y-.16,z,w+2.86*b,.18,b*2.35,trim);
  }
  box(x, y, z, w, h, d, color, tile = 0) {
    const l = x - w / 2, r = x + w / 2, f = z + d / 2, b = z - d / 2, t = y + h;
    this.panel(x, y, f, w, h, color, tile);
    this.face([r,y,b], [l,y,b], [l,t,b], [r,t,b], color, tile);
    this.face([l,y,b], [l,y,f], [l,t,f], [l,t,b], color, tile);
    this.face([r,y,f], [r,y,b], [r,t,b], [r,t,f], color, tile);
    this.face([l,t,f], [r,t,f], [r,t,b], [l,t,b], color, tile);
    this.face([l,y,b], [r,y,b], [r,y,f], [l,y,f], color, tile);
  }
  // Тонкие объёмные детали (ванты, ограждения, антенны) должны
  // оставаться видны и при взгляде вдоль фасада.
  rod(a, b, r, color, sides = 4) {
    const n = new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a)).normalize();
    const u = new THREE.Vector3(0,1,0);
    if (Math.abs(n.y)>.96) u.set(1,0,0);
    u.cross(n).normalize();
    const v = new THREE.Vector3().crossVectors(n,u);
    const rim = (p,i) => {
      const t = Math.PI*2*i/sides, x = r*Math.cos(t), y = r*Math.sin(t);
      return [p[0]+x*u.x+y*v.x,p[1]+x*u.y+y*v.y,p[2]+x*u.z+y*v.z];
    };
    for (let i=0; i<sides; i++) this.face(rim(a,i),rim(a,i+1),rim(b,i+1),rim(b,i),color);
  }
  roof(w, d, y, rise, color) {
    const r = w * .5 + .32, f = .42, b = -d - .42, z = -d / 2, t = y + rise;
    this.face([-r,y,f], [r,y,f], [r-1,t,z], [1-r,t,z], color, 1);
    this.face([r,y,b], [-r,y,b], [1-r,t,z], [r-1,t,z], color, 1);
    this.face([-r,y,b], [-r,y,f], [1-r,t,z], null, color, 1);
    this.face([r,y,f], [r,y,b], [r-1,t,z], null, color, 1);
    this.box(0, t - .03, z, 2*r - 1.8, .14, .2, 0xb36343);
  }
  finish(parent, material) {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(this.indices);
    for (const [name, values, n] of [['position',this.pos,3], ['uv',this.uv,2], ['color',this.rgb,3], ['lamp',this.lit,1]]) {
      geo.setAttribute(name, new THREE.Float32BufferAttribute(values, n));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    parent.add(mesh);
    return mesh;
  }
}

class Port {
  constructor(scene) {
    this.scene = scene;
    this.rand = rng(5213);
    this.dusk = { value: 0 };
    this.projection = { value: new THREE.Matrix4() };
    this.depth = { value: null };
    this.paving = { value: this.promenade() };
    this.mat = new THREE.MeshStandardMaterial({ map: portAtlas(), vertexColors: true, roughness: .88,
      side: THREE.DoubleSide, envMapIntensity: .78 });
    this.mat.onBeforeCompile = shader => {
      shader.uniforms.uDusk = this.dusk;
      shader.uniforms.uTownDepth = this.depth;
      shader.uniforms.uTownProj = this.projection;
      shader.uniforms.uPaving = this.paving;
      shader.vertexShader = 'attribute float lamp; varying float vLamp; varying vec3 vTown;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp=lamp; vTown=position;');
      shader.fragmentShader = `
        uniform float uDusk;
        uniform sampler2D uTownDepth, uPaving;
        uniform mat4 uTownProj;
        varying float vLamp;
        varying vec3 vTown;
        float townSun(vec3 pos) {
          vec3 coord = (uTownProj*vec4(pos,1.)).xyz*.5+.5;
          float edge = max(abs(coord.x-.5),abs(coord.y-.5));
          if (edge>.5 || coord.z<=0. || coord.z>=1.) return 1.;
          float v = 0.;
          for (int i=-1; i<=1; i++) for (int j=-1; j<=1; j++) {
            float z = texture2D(uTownDepth,coord.xy+vec2(float(i),float(j))*.00042).r;
            v += smoothstep(-.0014,-.00042,z-coord.z);
          }
          return mix(v/9.,1.,smoothstep(.45,.5,edge));
        }
      `+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 pave = vec2((vTown.x-224.)/400.,(4.-vTown.z)/304.);
          if (vTown.y>=1.49 && vTown.y<2.1 && min(pave.x,pave.y)>0. && max(pave.x,pave.y)<1.) {
            vec3 tint = texture2D(uPaving,pave).rgb;
            diffuseColor.rgb *= mix(tint,vec3(1.),smoothstep(1.63,2.1,vTown.y));
          }
          if (vTown.x>227. && vTown.z<12.) {
            diffuseColor.rgb *= .79+.21*smoothstep(1.65,4.95,vTown.y);
          }`)
        .replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          float sunlight = townSun(vTown);
          reflectedLight.directDiffuse *= mix(.18,1.,sunlight);
          reflectedLight.directSpecular *= sunlight;
          reflectedLight.indirectDiffuse *= mix(.84,1.,sunlight);`)
        .replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          vec2 uv=fract(vMapUv*4.);
          float pane=step(.31,uv.x)*step(uv.x,.69)*step(.11,uv.y)*step(uv.y,.91);
          totalEmissiveRadiance+=vec3(1.,.51,.19)*uDusk*vLamp*(vLamp>1.?1.:pane);`);
    };
    this.houses();
    this.citadel();
    this.ascent();
    this.marina();
    this.beacons();
  }
  // Кварталы неподвижны. Обновляем карту теней только при смене солнца.
  // Штатная тень яхты остаётся резкой на палубе даже у причала.
  evening(v,renderer,sun) {
    this.dusk.value = v;
    if (!renderer) return;
    if (!this.plan) {
      this.plan = new THREE.Scene();
      const depth = new THREE.MeshDepthMaterial({side:THREE.DoubleSide});
      for (const mesh of this.scene.children) {
        if (mesh.material===this.mat || mesh.userData.avenue) {
          this.plan.add(new THREE.Mesh(mesh.geometry,depth));
        }
      }
      this.rt = new THREE.WebGLRenderTarget(2048,2048,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
      this.rt.depthTexture = new THREE.DepthTexture(2048,2048,THREE.UnsignedIntType);
      this.depth.value = this.rt.depthTexture;
    }
    const C = new THREE.OrthographicCamera(-287,287,227,-227,12,1012);
    const center = new THREE.Vector3(414,29,-91);
    C.position.copy(center).addScaledVector(sun,512);
    C.lookAt(center); C.updateMatrixWorld();
    this.projection.value.multiplyMatrices(C.projectionMatrix,C.matrixWorldInverse);
    const old = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.rt);
      renderer.clear();
      renderer.render(this.plan,C);
    } finally { renderer.setRenderTarget(old); }
  }

  promenade() {
    // Маска рассеянного света у оснований фонарей, столиков и платанов.
    const texture = canvasTex(1600,1216,(c,w,h) => {
      const rand = rng(414);
      c.fillStyle = '#fff'; c.fillRect(0,0,w,h);
      c.fillStyle = '#684a282d';
      for (let i=0; i<h; i+=3) {
        c.fillRect(0,i,w,.65);
        for (let j=i%2*4; j<w; j+=8) {
          c.fillRect(j,i,.42,3);
          c.fillStyle = 'rgba(77,61,44,'+(.03+rand()*.1)+')';
          c.fillRect(j,i,8,3);
        }
      }
      c.scale(4,4); c.translate(-224,300);
      const shadow = (x,z,r,alpha) => {
        const d = c.createRadialGradient(x,z,0,x,z,r);
        d.addColorStop(0,'rgba(22,16,12,'+alpha+')'); d.addColorStop(1,'#291e1100');
        c.fillStyle = d; c.fillRect(x-r,z-r,2*r,2*r);
      };
      for (let i=0; i<29; i++) {
        const x = 295 + 10*i;
        const table = z => {
          shadow(x,z,3.98,.65);
          for (const s of [-1,1]) shadow(x+1.23*s,z,1.04,.47);
        };
        table(bonSection(x).inner+7);
        if (i%2) table(bonSection(x).north-7);
      }
      for (let i=0; i<15; i++) shadow(611,-179+i*9,3.97,.61);
      for (let i=0; i<23; i++) {
        const x = 279+14*i, z = bonSection(x).inner+2.6;
        shadow(x,z,.88,.68);
        if (i%2===0) {
          shadow(x+4,z+1,3.62,.65);
          shadow(x+4,z+1,.96,.78);
        }
      }
      for (let x=280; x<604; x+=3) {
        const p = bonSection(x);
        shadow(x,p.inner+14,6.8,.51); shadow(x,p.north-14,6.8,.51);
      }
      for (let z=-198; z<-26; z+=3) shadow(618,z,7,.54);
    });
    texture.colorSpace = THREE.NoColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  house(q, w, d, floors, shops = false) {
    const rand = this.rand, cols = Math.max(2, Math.floor(w / 2.8));
    const walls = [0xe3ccaa, 0xe7d8bf, 0xd0bc9d, 0xd8bc90, 0xc98d68, 0xdbc2ac, 0xd6ac8b,
      0xf3e7d4, 0xc5b6a4, 0xe6bf91, 0xefdbc4];
    const color = walls[Math.floor(rand() * walls.length)], shutter = 4 + Math.floor(rand() * 6);
    const floor = 2.93 + .22 * rand(), h = floor * floors, roof = [0xffeddb, 0xcda384, 0xe7c5a6, 0xd6c6b5][Math.floor(rand()*4)];
    q.box(0,-2.8,-d/2,w,h+2.8,d,color);
    q.box(0,h-.19,-d/2,w+.34,.24,d+.54,0xf5dfc2);
    q.shade(0,h-.72,.007,w,.54,color,.44,1);
    q.panel(0,h-.36,.015,w,.17,0x92725c);
    // В тени узких переулков край фасада холоднее.
    for (const side of [-1,1]) {
      q.shade(side*(w*.5-.064),0,.017,.12,h-.37,color,.68,.41);
      if (shops) q.box(side*(w*.5-.19),.08,.085,.083,h-.44,.105,0x786654);
    }
    q.roof(w,d,h,1.05+rand()*.84,roof);
    if (rand() > .26) {
      const x = (rand() - .5) * w * .75;
      q.box(x,h+.56,-d*.40,.65,2.1,.64,color);
      q.box(x,h+2.58,-d*.40,.8,.2,.77,0x945339);
    }
    for (let j = 0; j < floors; j++) {
      const balcony = (j === 1 && rand() < .6 || j > 1 && rand() < .1) && (shops || rand() < .5);
      const y = j * floor;
      for (let i = 0; i < cols; i++) {
        const x = ((i+.5)/cols-.5)*w;
        if (!j && shops) q.panel(x,0,.03,w/cols-.32,2.78,0xffffff,10+i%2);
        else {
          const sill = balcony ? .15 : .65;
          q.panel(x,y+sill,.047,Math.min(w/cols-.35,2.06),2.52-sill,0xffffff,shutter,rand() > .68 ? .3 + rand()*.45 : 0);
          q.box(x,y+sill-.115,.08,1.61,.12,.27,0xebd4b8);
          if (j>0) q.shade(x,y+sill-.34,.017,1.68,.23,color,.49,.93);
          if (shops) {
            q.box(x,y+2.51,.08,2.07,.104,.21,0xeee0ca);
            q.shade(x,y+2.41,.054,1.98,.11,0x786959,.46,.74);
            const herb = hash2(Math.round(q.x)+13*j,Math.round(q.z)+7*i);
            if (!balcony && herb>.76) {
              q.box(x,y+sill,.21,1.09,.19,.25,0xa85233);
              for (let n=-2; n<=2; n++) {
                const f = herb>.9 ? 0xb13934 : 0xe9a084;
                q.box(x+n*.197,y+sill+.15,.23,.26,.24+Math.sin(n*5)*.069,.34,0x567537);
                q.box(x+n*.19,y+sill+.28+Math.sin(n*5)*.069,.37,.09,.121,.09,f);
              }
            }
          }
        }
        if (j>0) {
          const rear = -d-.04;
          q.face([x+.86,y+.64,rear],[x-.86,y+.64,rear],[x-.86,y+2.46,rear],[x+.86,y+2.46,rear],0xebded0,shutter);
        }
      }
      if (balcony) {
        q.shade(0,y-.87,.031,w-.39,.69,color,.35,.92);
        q.box(0,y-.20,.59,w-.42,.28,1.24,0xd1b699);
        if (shops) for (let i=0; i<4; i++) {
          const x = (w-.92)*(i/3-.5);
          q.rod([x,y-.68,.067],[x,y-.17,.89],.054,0x645648);
        }
        q.box(0,y+.94,1.13,w-.48,.069,.076,0x302f2a);
        for (let i = .34; i < w-.26; i += .34) q.panel(i-w/2,y,1.12,.054,.96,0x333139);
        if (rand() < .7) {
          q.box(w*.18,y+.65,1.2,1.3,.28,.33,0x995433);
          q.box(w*.18,y+.92,1.2,1.37,.19,.32,0x4c652e);
        }
      }
    }
    // Небольшие окна в торцах домов, видимые над соседней крышей.
    for (const s of [-1,1]) for (let j = 1; j < floors; j++) {
      const x = s*(w/2+.033), y = j*floor+.64, z = -d*.49;
      q.face([x,y,z+s],[x,y,z-s],[x,y+1.83,z-s],[x,y+1.83,z+s],0xf1dfd2,shutter);
    }
    if (shops) {
      const cloth = [0x863b2b,0xebe0c6,0x275359,0xe7d7b6,0xae6a39][Math.floor(rand()*5)];
      const label = 12+Math.floor(rand()*4);
      const n = Math.round(w/.59), stripes = hash2(Math.round(q.x),Math.round(q.z))>.6;
      for (let i=0; i<n; i++) {
        const a = w*(i/n-.5), b = w*((i+1)/n-.5), tone = !stripes || i%2 ? cloth : 0xf2e5ce;
        q.face([a,2.24,3],[b,2.24,3],[b,3.01,.17],[a,3.01,.17],tone);
        q.panel((a+b)*.5,1.96,3,b-a,.28,tone);
      }
      q.panel(0,1.92,3.04,Math.min(w-.3,4.4),.49,0xffffff,label);
      for (let i=1; i<=4; i++) q.panel(w*(i/5-.5),2.52,1.62,.13,.14,0xffdca5,0,1.65);
      for (const s of [-1,1]) q.box(s*(w/2-.17),0,2.83,.083,2.3,.083,0x443832);
    }
  }
  houses() {
    const q = new Quarter(), rand = this.rand;
    // Surplomb. Фасады образуют неровную непрерывную линию на самом краю.
    for (let row = 0; row < 3; row++) {
      for (let left = -64 + row*22; left < 387-row*15;) {
        const w = 6.4 + rand()*6.8, x = left + w/2, p = bonSection(x);
        const z = p.outer + 1 - 14*row - (row === 0 && x < -39 ? 13 : 0);
        const yaw = -Math.atan((bonSection(x+w/2).outer-bonSection(x-w/2).outer)/w);
        q.at(x,p.crest-.4+row*.68,z,yaw);
        q.box(0,-5,-5,w+.52,5.02,10.4,0xe3ceac,2);
        this.house(q,w,8+rand()*2.5,2+Math.floor(rand()*3));
        left += w + (rand() < .14 ? 2.4 : .12);
      }
    }
    // Выход лестницы короля Арагона на верхнюю террасу.
    const landing = bonSection(-47.04);
    q.at(landing.x+1.41,1.3+.734*66.96,landing.outer+.58);
    // Порог начинается точно на последней ступени. Левое крыло
    // стены утоплено за перилами, площадка выступает только справа.
    q.box(0,-3.3,-3.29,7.36,3.3,6.52,0xcdbb96,2);
    q.box(.78,-1.47,.85,4.61,1.47,2.1,0xcdbb96,2);
    q.box(.78,-.19,.96,4.67,.19,2.41,0xf5dfbd);
    q.box(.98,0,1.99,4.21,.61,.23,0xe7d2ab,2);
    q.box(2.98,0,.98,.25,.61,2.15,0xe7d2ab,2);
    q.box(0,0,-3.18,7.36,4.27,6.45,0xf6e6c6,2);
    q.arch(0,.01,.095,1.78,3.04,0xeee1c8,0x302a23,.29);
    for(const s of [-1,1]) {
      q.panel(s*2.35,1.87,.079,.26,.68,0x33291f);
      q.box(s*3.59,-1.7,-.15,.42,6.13,.77,0xe2c8a9,2);
    }
    q.box(0,4.26,-3.12,7.83,.34,6.95,0xe4cfac);
    q.box(0,4.57,.14,7.71,.78,.42,0xffeee0,2);
    // Улицы внутри крепости, второй фронт смотрит на марину.
    for (let row = 0; row < 3; row++) for (let x = -44; x < 402;) {
      const p = bonSection(x), z = p.inner + 104 + row*17, w = 7 + rand()*7;
      q.at(x,p.crest-.6,z,Math.PI + rand()*.10);
      this.house(q,w,10,2+Math.floor(rand()*3)); x += w + 1.15;
    }
    // Дома идут по рельефу и оставляют площадь у церкви.
    for (let x = -84; x < 385; x += 15) {
      const p = bonSection(x);
      for (let z = p.inner + 162; z < p.outer - 48; z += 16) {
        if (Math.hypot(x-219,z-119) < 27 || Math.abs(z-93) < 6 || rand() < .095) continue;
        q.at(x,bonHeight(p,z)-.23,z,rand()*.19-.095);
        this.house(q,10.6+rand()*3,9+rand()*3,2+Math.floor(rand()*3));
      }
    }
    q.finish(this.scene,this.mat);
    for (const side of [-1,1]) {
      const g = new Quarter(), south = side < 0;
      for (let left = south ? 262 : 307; left < 594;) {
        const w = 8.7 + rand()*5, x = left + w/2, key = south ? 'inner' : 'north';
        const z = bonSection(x)[key] - side*15;
        const yaw = (south ? Math.PI : 0) - Math.atan((bonSection(x+w/2)[key]-bonSection(x-w/2)[key])/w);
        g.at(x,1.56,z,yaw);
        this.house(g,w,10,south ? 3+Math.floor(rand()*3) : 2+Math.floor(rand()*2),true); left += w+.38;
      }
      g.finish(this.scene,this.mat);
    }
    const east = new Quarter();
    for (let z = -187; z < -37; z += 11) {
      east.at(618,1.55,z,-Math.PI/2);
      this.house(east,10.68,13,3+Math.floor(rand()*2),true);
    }
    east.finish(this.scene,this.mat);
  }
  citadel() {
    const q = new Quarter(), wall = 0xfff1de;
    // Бастионы обращены к внутренней бухте. Нижняя часть стены шире парапета.
    for (let x = -292; x < 340; x += 16) {
      const p = bonSection(x), z = p.inner + 84;
      const y = bonHeight(p,z) - 1.8;
      q.at(x,y,z,Math.PI - Math.atan((bonSection(x+8).inner-bonSection(x-8).inner)/16));
      q.box(0,-10,-4,17,14,9,wall,2);
      q.box(0,4,.34,17,.42,.8,0xe9d2b1);
      q.box(0,4.4,.15,17,1.3,.6,wall,2);
      for (let i = -6; i <= 6; i += 4) q.panel(i,4.82,.47,.3,.49,0x443626);
    }
    const p = bonSection(326);
    q.at(326,bonHeight(p,p.inner+82),p.inner+78,Math.PI-.21);
    for (const s of [-1,1]) {
      q.box(s*15,-11,-8,22,22,24,wall,2);
      q.box(s*15,10.72,-8,22.94,.88,24.85,0xf0dbbd);
      for (let i = -8; i <= 8; i += 4) q.panel(s*15+i,6.1,4.05,.68,1.53,0x292621);
    }
    q.box(0,-7,-3,14,12,10,wall,2);
    q.panel(0,-6,2.1,4.2,8.35,0x251916);
    // Колокольня Сент-Мари-Мажёр со спаренными проёмами и пирамидальной крышей.
    const bell = (x,y,z,s) => {
      q.at(x,y,z);
      q.box(0,-3,0,6*s,21*s,6*s,0xf1dfc1,2);
      for (const h of [10,14,18]) q.box(0,h*s-3,0,6.58*s,.38*s,6.58*s,0xeee0ca);
      for (let a = 0; a < 4; a++) {
        q.at(x,y,z,a*Math.PI/2);
        for (const t of [-1,1]) for (const h of [11,15]) {
          q.panel(t*1.14*s,h*s-3,3.04*s,1.43*s,2.49*s,0x46382f);
          q.box(t*1.14*s,(h-.18)*s-3,3.13*s,1.74*s,.2*s,.42*s,0xbda381);
        }
        q.face([-3.3*s,18.3*s-3,3.3*s],[3.3*s,18.3*s-3,3.3*s],[0,24*s-3,0],null,0xdebea2,1);
      }
      q.box(0,24*s-3,0,.13,1.78,.13,0x483a30);
      q.box(0,24*s-1.82,0,1.16,.13,.13,0x483a30);
    };
    q.at(219,bonSection(219).crest,124,-.21);
    q.box(0,-8,-14,18,19,29,0xf5dbc1,2);
    q.roof(18,28,11,4,0xe6b68f);
    bell(230,bonSection(230).crest+5,120,1.3);
    bell(-151,bonSection(-151).crest,138,1.14);
    // Длинные корпуса казарм на западном мысу.
    for (let i = 0; i < 4; i++) {
      const x = -303+i*38, sec = bonSection(x);
      q.at(x,bonHeight(sec,150)-1,150,.04);
      this.house(q,35,15,3);
    }
    q.finish(this.scene,this.mat);
  }

  ascent() {
    // Террасы над мариной и зигзаг каменной дороги от порта к воротам.
    const q = new Quarter(), rand = this.rand;
    for (let row = 0; row < 3; row++) {
      const setback = 38 + 18*row;
      for (let x=233; x<604; x+=12) {
        const p = bonSection(x), z = p.inner+setback, y = bonHeight(p,z);
        const angle = Math.PI-Math.atan((bonSection(x+6).inner-bonSection(x-6).inner)/12);
        q.at(x,y+.76,z,angle);
        q.box(0,-9,0,13,9,6,0xcbbca3,2);
        q.box(0,0,2.4,12.78,.52,.78,0xe3ceae);
        if (x > 363 && rand()<.66 || row === 0 && x > 260 && x < 300) {
          q.at(x,y+.71,z+2,angle); this.house(q,9+rand()*2.9,8,2+Math.floor(rand()*2));
        }
      }
    }
    for (let i=0; i<128; i++) {
      const t = i/127, x = 270+75*t+41*Math.sin(2*Math.PI*t);
      const p = bonSection(x), z = p.inner + 27+53*t, y = bonHeight(p,z);
      q.at(x,y+1,z,Math.PI);
      q.box(0,-5,0,4.81,5.25,4.3,0xe1caaa,2);
      q.box(0,.15,2,4.81,.75,.55,0xd4c0a3);
    }
    // Кварталы на северном берегу: виллы на разных высотах.
    for (let i=0; i<59; i++) {
      const x = 195+(i%21)*19, z = bonSection(x).north-61-Math.floor(i/21)*27-rand()*6;
      const y = bed(x,z);
      q.at(x,y,z,rand()*.52-.22);
      q.box(0,-7,-4,12.46,7,10,0xcfbfa1,2);
      this.house(q,10+rand()*2,8,1+Math.floor(rand()*2));
    }
    // Часть домов обходит бухту и поднимается за восточным причалом.
    for (let row=0; row<3; row++) {
      for (let i=0; i<11; i++) {
        const x = 647+row*24+rand()*5, z = -178+14*i+rand()*4, y = bed(x,z)+row*2.8+1.3;
        if (rand()<.22) continue;
        q.at(x,y,z,-Math.PI/2+.24*(rand()-.5));
        q.box(0,-6,-5,12,6,12,0xb7af97,2);
        this.house(q,9+rand()*2.61,8,2+Math.floor(rand()*2));
      }
    }
    // Кампанила и фасад у подножия цитадели.
    q.at(248,1.56,bonSection(248).inner+16,Math.PI-.17);
    q.box(0,-1,-11,15,12,22,0xe1ccad);
    q.roof(15,22,11,3.54,0xd2ab8b);
    const honey = 0xe1caaa, ivory = 0xf5ebd6;
    q.shade(0,.01,.024,14.81,10.89,0xe0c7a6,.93,.59);
    q.arch(0,.62,.2,3.42,5.75,ivory,0x35251f,.35);
    q.panel(0,.62,.22,3.14,4.03,0xe0c2ae,10);
    for (let i=0; i<4; i++) q.box(0,.15*i,1.38-.26*i,5.68-i*.47,.156,2.31-.38*i,0xcab497);
    for (const s of [-1,1]) {
      for (const x of [5.82,6.69]) {
        q.box(x*s,0,.25,.64,10.61,.55,ivory);
        q.box(x*s,0,.24,.94,1.22,.81,honey);
        q.box(x*s,9.91,.24,.93,.45,.86,honey);
      }
      q.arch(3.84*s,3.21,.213,1.28,3.13,honey,0x423e37);
      q.box(3.84*s,3.27,.254,.058,2.92,.1,0x998365);
      q.box(3.84*s,5.16,.27,1.31,.081,.09,0x998365);
      q.shade(3.87*s,1.84,.041,1.98,1.03,0xc4a987,.56,1);
    }
    q.shade(0,9.69,.06,14.73,.91,0xdbc1a0,.39,.87);
    q.box(0,10.6,.41,15.78,.64,.74,0xeee1c6);
    q.face([-7.6,11.22,.69],[7.6,11.22,.69],[0,14.4,.69],null,0xd5c4a6);
    for (const s of [-1,1]) q.rod([7.64*s,11.19,.73],[0,14.44,.73],.16,ivory);
    const rose = (n,r) => [r*Math.cos(n*Math.PI/12),8.56+r*Math.sin(n*Math.PI/12),.37];
    for (let n=0; n<24; n++) {
      q.face(rose(n,.95),rose(n,1.35),rose(n+1,1.35),rose(n+1,.95),ivory);
      q.face([0,8.56,.37],rose(n,.95),rose(n+1,.95),null,0x394244);
      if (n%2===0) q.rod([0,8.56,.4],rose(n,.963),.055,honey);
    }
    q.box(0,14.36,.62,.18,2,.19,0x3e3933);
    q.box(0,15.5,.62,1.35,.17,.19,0x3e3933);
    q.box(8.13,0,-12,4.36,19,4.36,0xf6dfc3,2);
    for (const h of [6.8,11.26,14.25,18.3]) q.box(8.13,h,-12,4.98,.39,4.98,0xead8b9);
    q.arch(8.13,14.82,-9.78,1.65,2.99,ivory,0x352f24);
    q.box(8.13,18.97,-12,4.51,.24,4.51,0xb79a6f);
    const bell = i => [8.13+3.26*Math.sin(i*Math.PI/2+.785),19.15,-12+3.26*Math.cos(i*Math.PI/2+.785)];
    for (let i=0; i<4; i++) q.face(bell(i),bell(i+1),[8.13,22.58,-12],null,0xe8c5a2,1);
    q.box(8.13,22.36,-12,.14,1.52,.14,0x352d2c);
    q.box(8.13,23.28,-12,.99,.14,.14,0x352d2c);
    q.finish(this.scene,this.mat);
  }

  // Крона состоит из развилок и небольших групп листвы. У внешних
  // веток прорисовываем зубчатые края, в глубине оставляем объём.
  avenue(trees,q) {
    const rand = rng(3351), crowns = [], leaves = [];
    const map = canvasTex(256,256,ctx => {
      ctx.translate(128,128);
      for (let i=0;i<230;i++) {
        const a = i*2.4, r = Math.pow(rand(),.62)*113;
        ctx.save();
        ctx.translate(r*Math.cos(a),r*Math.sin(a));
        ctx.rotate(a+rand()-.5);
        const t = 125+rand()*120;
        ctx.fillStyle = 'rgb('+t+','+t+','+(t*.90)+')';
        ctx.beginPath();
        ctx.moveTo(-12,0); ctx.lineTo(-8,-9); ctx.lineTo(-2,-6);
        ctx.lineTo(5,-11); ctx.lineTo(6,-5); ctx.lineTo(16,0);
        ctx.lineTo(5,5); ctx.lineTo(8,10); ctx.lineTo(-1,7);
        ctx.lineTo(-6,11); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    });
    const add = (list,geo,color,strength) => {
      const p=geo.attributes.position, t=new THREE.Color(color), rgb=[];
      for (let j=0;j<p.count;j++) {
        const l = (.38+.86*smooth(4.2,7.77,p.getY(j)))*strength;
        rgb.push(t.r*l,t.g*l,t.b*l);
      }
      geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
      list.push(geo);
    };
    for (const [x,z] of trees) {
      q.at(x,1.61,z);
      const h=2.24+.54*rand(), bark=0x745a42;
      q.rod([0,-.08,0],[.063,h,.04],.174,bark,8);
      q.rod([0,-.06,0],[.016,.26,.01],.22,0x5c4737,9);
      for (let n=0;n<6;n++) {
        const a=n*2.40+rand()*.31, dx=Math.sin(a), dz=Math.cos(a);
        const y=h-.37+rand()*.45, tip=y+1.66+.89*rand(), length=1.36+.40*rand();
        const joint=[dx*.7,y+.72,dz*.7];
        q.rod([.04,y,0],joint,.093,bark,6);
        q.rod(joint,[dx*length,tip,dz*length],.057,bark,6);
        q.rod(joint,[dx*.88-dz*.51,tip+.22,dz*.88+dx*.51],.043,0x83684f,5);
        for (let j=0;j<4;j++) {
          const ax = x+dx*(j===0?.34:length)+rand()*.88-.44;
          const az = z+dz*(j===0?.34:length)+rand()*.88-.44;
          const ay = tip+1.53+rand()*.73;
          const radius = .80+rand()*.38;
          const color = [0x788d39,0x65772c,0x8c973c,0x617b34][j];
          const blob = new THREE.IcosahedronGeometry(radius,0);
          blob.rotateY(rand()*6).scale(1,.74,1).translate(ax,ay,az);
          add(crowns,blob,color,.62);
          for (let k=0;k<11;k++) {
            const a=k*2.4+n, y=(k-5)/6, r=Math.sqrt(1-y*y)*radius;
            const size = radius*(.96+.31*rand());
            const bunch=new THREE.PlaneGeometry(size,size);
            bunch.rotateZ(rand()*6).rotateX(-y+.21*(rand()-.5)).rotateY(a)
              .translate(ax+Math.sin(a)*r,ay+.79*y*radius,az+Math.cos(a)*r);
            add(leaves,bunch,color,.96+rand()*.65);
          }
        }
      }
    }
    for (const list of [crowns,leaves]) {
      const foliage = list===leaves;
      const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91,
        ...(foliage ? {map,alphaTest:.32,side:THREE.DoubleSide} : {})});
      const mesh=new THREE.Mesh(THREE.mergeGeometries(list),material);
      mesh.userData.avenue = !foliage;
      this.scene.add(mesh);
    }
  }

  marina() {
    const q = new Quarter();
    const quay = (length, deep) => {
      q.box(0,-1.47,-deep/2,length,2.96,deep,0xeedbc0,3);
      q.box(0,1.38,-deep/2+.07,length,.23,deep+.16,0xdac6a9);
      for (let x = -length/2 + 3; x < length/2; x += 9) {
        q.box(x,1.6,-.49,.25,.31,.25,0x302d28);
        q.box(x,1.89,-.49,.5,.1,.32,0x302d28);
        q.box(x,.45,.12,.43,.82,.22,0x252731);
      }
    };
    for (const s of [-1,1]) {
      const bank = s < 0 ? 'inner' : 'north';
      for (let x = 241; x < 603; x += 12) {
        const a = bonSection(x)[bank], b = bonSection(x+12)[bank];
        q.at(x+6,0,(a+b)/2+s*.94,(s<0?Math.PI:0)-Math.atan((b-a)/12));
        quay(Math.hypot(12,b-a)+.24,17);
      }
    }
    q.at(602,0,-114,-Math.PI/2); quay(176,17);
    for (const [x,z,len,s] of BON.piers) {
      q.at(x,0,z,s<0?Math.PI:0);
      q.box(0,.66,len/2,2.74,.4,len,0x7d6953);
      for (let i = 0; i < len; i+=4) {
        const count = Math.min(20,Math.floor((len-i)*5));
        for (let j=0; j<count; j++) {
          const wood = [0xbb946d,0xc8a17b,0xb99171,0xbc9972][Math.floor(hash2(x,i*20+j)*4)];
          q.box(0,1.04,i+j*.2+.1,2.74,.05,.192,wood);
        }
        for (const d of [-1,1]) q.box(1.34*d,-.37,i,.22,1.73,.22,0x363638);
      }
    }
    const tables = [], details = new Quarter();
    const cafe = (x,z,angle,i) => {
      tables.push({x,z,angle,i});
      q.at(x,1.62,z,angle); details.at(x,1.62,z,angle);
      const canvas = [0xefe1c5,0xc57850,0xe8c290,0x427a77][i%4];
      const peak = 3.05+.24*hash2(i,8), edge = 2.37+.18*hash2(i,54);
      for (let k=0;k<16;k++) {
        const point = j => [Math.cos(j*Math.PI/8)*2.34,edge-.065*(j%2),Math.sin(j*Math.PI/8)*2.34];
        const a = point(k), b = point(k+1), color = k%4<2 ? canvas : 0xf6e9d2;
        q.face(a,b,[0,peak,0],null,color);
        q.face(a,b,[b[0],b[1]-.14,b[2]],[a[0],a[1]-.14,a[2]],color);
        if(k%2===0) details.rod([0,peak-.035,0],[a[0],edge-.032,a[2]],.015,0x73513a);
      }
      q.box(0,0,0,.074,peak+.06,.074,0x684d34);
      q.box(0,0,0,.42,.071,.42,0x46443d);
      for (const s of [-1,1]) {
        const a=1.21*s;
        details.box(a,.759,.19,.91,.057,.91,0xf7e9d3);
        details.box(a,0,.19,.085,.76,.085,0x393834);
        details.box(a,0,.19,.5,.05,.5,0x393834);
        const wood=[0x855136,0x57362b,0x905739][i%3];
        for (const u of [-1,1]) {
          details.box(a,.43,.19+u*.71,.434,.06,.41,wood);
          for (const t of [-1,1]) {
            const px=a+t*.177;
            details.box(px,0,.19+u*.564,.037,.45,.037,wood);
            details.box(px,0,.19+u*.869,.037,.92,.037,wood);
          }
          for (const h of [.73,.856]) details.box(a,h,.19+u*.87,.424,.085,.037,wood);
          // Кофейные чашки с блюдцами и изредка бутылка воды.
          if (hash2(i*4+s,u)>.45) {
            const tx=a+.083*u, tz=.19+u*.237;
            details.rod([tx,.814,tz],[tx,.829,tz],.09,0xe4d2ac,9);
            details.rod([tx,.814,tz],[tx,.9,tz],.052,0xf6edd5,8);
            details.box(tx,.893,tz,.072,.005,.071,0x4c3121);
          }
        }
        if (hash2(i,s)>.55) {
          details.rod([a-.18,.814,.22],[a-.18,1.043,.22],.041,0x315549,8);
          details.rod([a-.18,1.043,.22],[a-.18,1.13,.22],.017,0x254338,7);
        }
      }
    };
    for (let i=0; i<29; i++) {
      const x = 295 + 10*i, z = bonSection(x).inner;
      cafe(x,z+7,Math.PI,i);
      if (i%2) cafe(x,bonSection(x).north-7,0,i+1);
    }
    for (let i=0; i<15; i++) cafe(611,-179+i*9,-Math.PI/2,i);
    // Светильники и платаны на променаде.
    const trees = [];
    for (let i=0; i<23; i++) {
      const x = 279 + 14*i, z = bonSection(x).inner+2.6;
      q.at(x,1.58,z,0);
      q.box(0,0,0,.12,3.6,.12,0x343936);
      q.box(0,0,0,.24,.8,.24,0x343936);
      q.box(0,3.5,0,.53,.18,.53,0x343936);
      q.box(0,4.23,0,.6,.12,.6,0x383731);
      for (let j = 0; j<4; j++) {
        q.at(x,1.58,z,j*Math.PI/2);
        q.panel(0,3.68,.22,.44,.55,0xffe6b6,0,1.65);
      }
      if (i%2 === 0) trees.push([x+4,z+1]);
    }
    this.avenue(trees,q);
    this.details = details.finish(this.scene,this.mat);
    q.finish(this.scene,this.mat);
    this.pedestrians = new Promenade(this.scene,tables);
    this.fleet();
  }

  // Одинаковая длина корпуса в местных координатах позволяет использовать
  // общие шпангоуты и для парусных яхт, и для прогулочных катеров.
  hull(q, sail, paint, stripe) {
    const wood = 0xb08961, deck = 0xe6d9bb, steel = 0xbdbfbc;
    const sections = [[-5.8,0,1.39],[-5.46,.28,1.32],[-4.83,.66,1.25],[-3.97,1.03,1.17],
      [-2.7,1.41,1.10],[-1.28,1.63,1.07],[.28,1.73,1.05],[1.84,1.68,1.03],[3.3,1.57,1.04],[4.5,1.42,1.11]];
    // Привальный брус над ватерлинией, полоса и скругление подводной части.
    const strip = (f,s) => {
      const [z,w,h] = f;
      return [[s*w*.49,-.55,z+.18],[s*w*.83,.018,z+.09],[s*w*.892,.146,z+.052],
        [s*w*.94,.295,z+.023],[s*w*.991,h-.15,z],[s*w,h-.075,z],[s*w,h,z],[s*w*.98,h+.037,z]];
    };
    for (const s of [-1,1]) {
      const colors = [0x232e37,0x263e50,paint,paint,stripe,paint,sail?wood:steel];
      for (let i=1; i<sections.length; i++) {
        const a = strip(sections[i-1],s), b = strip(sections[i],s);
        for (let j=0; j<colors.length; j++) q.face(a[j],b[j],b[j+1],a[j+1],colors[j]);
        const [z,w,h] = sections[i], [Z,W,H] = sections[i-1];
        q.face([0,H,Z],a[7],b[7],[0,h,z],deck);
        if (i===1 || i===3 || i===5 || i===7 || i===9) {
          const t = sail ? .61 : .49;
          q.rod([s*w*.96,h,z],[s*w*.96,h+t,z],.021,steel);
          if (i>1) {
            const [k,v,y] = sections[i-2];
            q.rod([s*v*.96,y+t,k],[s*w*.96,h+t,z],.0145,steel);
          }
        }
      }
      const a = strip(sections.at(-1),s);
      for (let j=0; j<7; j++) q.face([0,a[j][1],a[j][2]],a[j],a[j+1],[0,a[j+1][1],a[j+1][2]],colors[j]);
      // Резиновые кранцы и огон на утке.
      for (const [z,w] of [[-1.6,1.55],[.31,1.71],[2.43,1.61]]) {
        const x = w*s;
        q.rod([x,1.44,z],[x+s*.11,.93,z],.015,0x4d565b);
        q.rod([x+s*.102,.91,z],[x+s*.133,.49,z+.047],.105,0xf2eee3,6);
        q.rod([x+s*.104,.90,z],[x+s*.101,.95,z],.083,0x314558);
      }
      q.rod([1.13*s,1.17,4.32],[1.51*s,1.06,4.5+.93/q.scale],.024,0x6a5241);
      q.box(1.11*s,1.14,4.29,.21,.076,.085,steel);
      q.box(1.14*s,1.09,2.52,.48,.30,2.47,0xf5ebd6);
      q.box(1.14*s,1.38,2.52,.42,.052,2.39,wood);
    }
    q.box(0,1.08,2.63,1.76,.062,3.54,wood);
    q.box(0,.27,4.82,2.31,.102,.66,0xe9e0ca);
    q.box(0,.37,4.82,2.21,.04,.57,wood);
    for (const side of [-1,1]) q.rod([side*1.04,.42,4.77],[side*1.03,1.07,4.35],.047,steel);
  }

  coachroof(q, sail, cloth) {
    const white = 0xeee9db, steel = 0xcccac4, glass = 0x1e3741;
    // Наклонный лоб рубки и непрерывная лента тонированных стёкол.
    const profile = sail ? [[1.03,1.16,-3.22,1.32],[1.36,1.09,-2.83,1.31],
      [1.62,1.01,-2.51,1.26],[1.71,.98,-2.44,1.25]] :
      [[1.03,1.27,-3.17,1.97],[1.57,1.16,-2.53,1.9],
       [2.28,1.03,-1.34,1.64],[2.42,1.02,-1.25,1.58]];
    const corners = ([h,w,f,b]) => [[-w,h,b],[w,h,b],[w*.73,h,f],[-w*.73,h,f]];
    for (let i=1; i<profile.length; i++) {
      const low = corners(profile[i-1]), high = corners(profile[i]);
      for (let j=0; j<4; j++) {
        const k = (j+1)%4;
        q.face(low[j],low[k],high[k],high[j],i===2?glass:white);
        if (i===2) q.rod(low[j],high[j],.047,white);
      }
    }
    q.face(...corners(profile[3]),white);
    for (const s of [-1,1]) {
      q.rod([s*.92,profile[3][0]+.061,.96],[s*.73,profile[3][0]+.061,-1.29],.026,steel);
      q.box(.78*s,1.16,3.52,.14,.56,.14,steel);
    }
    if (!sail) {
      q.box(0,2.4,.1,2.22,.11,3.47,white);
      q.rod([0,2.48,.33],[0,3.64,.42],.031,steel);
      q.box(0,3.23,.42,.57,.17,.22,white);
      q.box(0,1.43,3.1,1.68,.37,.45,cloth);
      return;
    }
    const height = 13+this.rand()*2.2;
    q.rod([0,1.68,-.68],[0,height,-.68],.07,steel,6);
    q.rod([0,2.41,-.68],[0,2.43,3.34],.069,steel);
    q.rod([0,2.6,-.52],[0,2.63,3.19],.16,cloth,6);
    q.rod([0,height-.41,-.68],[0,2.43,3.34],.012,0x848682);
    q.rod([0,height-.31,-.68],[0,1.39,-5.64],.025,0x878988);
    q.rod([0,height,-.68],[0,1.21,4.34],.016,0x747c7a);
    for (const s of [-1,1]) {
      let last = [1.6*s,1.12,-.09];
      for (const h of [.48,.73,1]) {
        const tip = [(h===1 ? 0 : h<.6 ? 1.43 : .99)*s,height*h,-.68];
        if (h!==1) q.rod([0,h*height-.13,-.68],tip,.031,steel);
        q.rod(last,tip,.014,0x818b8c); last = tip;
      }
    }
    if (this.rand()>.24) {
      q.face([0,height-.46,-.68],[0,height-.14,-.68],[.14,height-.31,.26],null,cloth);
      const bimini = (u,v) => [u*1.26,2.23-.13*u*u,2.38+v*.78];
      for (const u of [-1,1]) {
        q.face(bimini(0,-1),bimini(0,1),bimini(u,1),bimini(u,-1),cloth);
        for (const v of [-1,1]) q.rod([u*1.22,1.24,2.38+v*.98],bimini(u,v),.023,steel);
      }
    }
  }

  fleet() {
    // Понтон со всеми лодками занимает один вызов отрисовки. Передаём
    // местную ось в шейдер, чтобы соседние лодки качались независимо.
    const mat = this.mat.clone();
    this.tide = {value:0};
    mat.onBeforeCompile = shader => {
      shader.uniforms.uTide = this.tide;
      shader.vertexShader = 'uniform float uTide; attribute vec3 berth;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec3 a = position-vec3(berth.x,0.,berth.y);
          float t = uTide*1.23 + berth.z;
          float roll = .015*sin(t*1.22) + .008*sin(t*1.93);
          float pitch = .009*sin(t-.81);
          transformed.y += .042*sin(t) + a.x*pitch - a.z*roll;
          transformed.x -= a.y*pitch;
          transformed.z += a.y*roll;`);
    };
    for (const {x,z,boats} of MARINA) {
      const q = new Quarter(), centers = [];
      for (const b of boats) {
        q.at(b.x,0,b.z,b.yaw,b.scale);
        const choice = a => a[Math.floor(this.rand()*a.length)];
        const cloth = choice([0x263f62,0x324654,0xb7b5a4,0x714437,0x165553,0xd4c4a7]);
        const paint = this.rand()<.74 ? choice([0xf6f4ec,0xf0e9db,0xd9dedb]) :
          choice([0x234466,0x466763,0x913e35,0x263747]);
        this.hull(q,b.sail,paint,paint>0xaaaaaa ? cloth : 0xe0caa0);
        this.coachroof(q,b.sail,cloth);
        const phase = this.rand()*12;
        while (centers.length<q.pos.length) centers.push(b.x,b.z,phase);
      }
      const mesh = q.finish(this.scene,mat);
      mesh.geometry.setAttribute('berth',new THREE.Float32BufferAttribute(centers,3));
      mesh.position.set(x,0,z);
    }
  }

  beacons() {
    const q = new Quarter(), iron = 0x343b39, white = 0xf6ebd9;
    this.lamps = [];
    const glow = canvasTex(128,128,c => {
      const a = c.createRadialGradient(64,64,0,64,64,64);
      a.addColorStop(0,'#ffffffe6'); a.addColorStop(.14,'#ffffff70');
      a.addColorStop(.38,'#ffffff29'); a.addColorStop(1,'#ffffff00');
      c.fillStyle = a; c.fillRect(0,0,128,128);
    });
    for (const [x,side,color,h] of [[-578,1,0xa33727,11],[-357,-1,0x236052,6]]) {
      const p = bonSection(x), z = (side>0?p.north:p.inner)-side*10;
      const y = Math.max(1.6,bed(x,z)), top = h+1.5;
      q.at(x,y,z);
      q.box(0,-6,0,8.4,7.53,7.8,0xe3cda9,2);
      q.box(0,1.44,0,8.65,.24,7.97,0xebd2b2);
      // Красная башня Мадонетта и зелёный створный знак на противоположном мысу.
      for (let i=0; i<4; i++) {
        q.at(x,y,z,i*Math.PI/2);
        const band = 1.5+h*.58;
        q.face([-2.3,1.5,2.3],[2.3,1.5,2.3],[2,band,2],[-2,band,2],white);
        q.face([-2,band,2],[2,band,2],[1.84,top,1.84],[-1.84,top,1.84],color);
        q.box(0,band-.17,2.07,4.2,.2,.26,0xf7edd7);
        q.box(0,top-.46,1.88,4.14,.28,.42,color);
        q.box(0,top-.18,2,4.46,.21,.56,white);
        q.box(0,band+.6,1.98,.61,1.13,.14,0x372c25);
        q.box(0,band+.52,2.06,.87,.13,.26,white);
        if (i===0 || i===1) {
          q.box(0,1.66,2.22,1.39,2.62,.21,0xcbbb9b);
          q.panel(0,1.66,2.34,1.06,2.44,0x704536,10);
        }
        // Перила обходной галереи.
        for (let k=0; k<5; k++) q.box(-2.31+k*.924,top+.33,2.31,.063,1.08,.063,iron);
        for (let u of [.86,1.41]) q.box(0,top+u,2.31,4.73,.064,.071,iron);
      }
      q.box(0,top,0,4.96,.32,4.96,white);
      const turn = (i,r,dy) => [r*Math.cos(i*Math.PI/6),top+dy,r*Math.sin(i*Math.PI/6)];
      for (let i=0; i<12; i++) {
        const ring = (a,b,ra,rb,tint) => q.face(turn(i,ra,a),turn(i,rb,b),turn(i+1,rb,b),turn(i+1,ra,a),tint);
        ring(.32,1,1.27,1.21,iron);
        ring(.92,1.09,1.29,1.29,white);
        ring(2.61,2.79,1.48,1.48,iron);
        ring(2.79,3.54,1.48,.29,color);
        ring(3.54,3.68,.29,.19,iron);
        if (i%2===0) q.rod(turn(i,1.13,1.07),turn(i,1.13,2.62),.068,iron);
      }
      q.rod([0,top+3.45,0],[0,top+4.95,0],.064,iron);
      const cy = y+top+1.87;
      if (side > 0) {
        this.light = {x,y:cy,z};
        q.at(x-5.8,y+1.52,z+2);
        q.box(0,-4,-4,7.48,4.13,9.3,0xe4cba3,2);
        q.box(0,0,-4,6.86,4.78,8,white); q.roof(6.86,8,4.78,1.26,0xe0b195);
        for (const s of [-1,1]) q.panel(s*2.08,1.49,.05,1.76,1.92,0xfffcf8,5,.9);
        q.panel(0,.1,.05,1.3,2.69,0xbbaa8f,10);
        q.box(-1.6,5,-4,.64,1.63,.67,white);
        for (let k=0; k<15; k++) q.box(2.52-k*.37,-.31*k,2.56,1.14,1.71,1.47,0xd4bea0,2);
      }
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(.63,.63,1.39,16),new THREE.MeshBasicMaterial());
      lamp.position.set(x,cy,z);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(1.12,1.12,1.56,24,1,true),
        new THREE.MeshPhysicalMaterial({color:0xbadce9,transparent:true,opacity:.27,roughness:.18,depthWrite:false}));
      lamp.add(lens);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({map:glow,transparent:true,
        blending:THREE.AdditiveBlending,depthWrite:false,color:side>0?0xff7c54:0x60ffbb}));
      halo.scale.setScalar(11); lamp.add(halo);
      this.scene.add(lamp); this.lamps.push({lamp,halo,side});
    }
    q.finish(this.scene,this.mat);
  }
  update(t) {
    for (const {lamp,halo,side} of this.lamps) {
      const f = Math.max(0,Math.sin(t*1.55+side))**24;
      const k = .74+17*f;
      lamp.material.color.setRGB(k*(side>0?1:.14),k*(side>0?.19:1),k*(side>0?.08:.36));
      halo.material.opacity = (.19+.39*this.dusk.value)*(.11+f);
    }
    this.tide.value = t;
  }
}
