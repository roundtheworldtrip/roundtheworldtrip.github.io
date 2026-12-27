// Материалы и мелкие детали кокпита. Текстуры рисуются один раз при сборке яхты.
'use strict';
const HATCH = { slide: .755, x: .269, z: .14, jamb: .252 };       // люк открыт: насколько уехала крышка, полуширина и передний край проёма в крыше
class Deck {
  // Сводим неподвижные детали с одинаковым материалом в одну сетку в осях родителя.
  static batch(group) {
    const sets = new Map();
    for (const o of group.children) {
      if (!o.isMesh || o.userData.noCast || !o.geometry.index) continue;
      if (!sets.has(o.material)) sets.set(o.material, []);
      sets.get(o.material).push(o);
    }
    for (const [material, meshes] of sets) {
      if (meshes.length < 2) continue;
      const parts = meshes.map(o => { o.updateMatrix(); return o.geometry.clone().applyMatrix4(o.matrix); });
      const merged = THREE.mergeGeometries(parts);
      group.remove(...meshes);
      group.add(new THREE.Mesh(merged, material));
    }
  }

  static brass() {
    return new THREE.MeshStandardMaterial({ color: 0xc19a58, roughness: .27, metalness: .83 });
  }

  static tableMap() {
    return canvasTex(768, 1152, (ctx, w, h) => {
      const rand = rng(731);
      ctx.fillStyle = '#653618'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) {
        const x = 42 + i * 114;
        ctx.fillStyle = ['#ad693e', '#99562f', '#ae693a', '#a76437', '#a25b32', '#b27144'][i];
        ctx.fillRect(x, 42, 114, h - 84);
      }
      for (let i = 0; i < 1900; i++) {
        const x = rand() * w, drift = 5 * Math.sin(x / 28), bend = 5 * Math.sin(x / 9);
        ctx.strokeStyle = rand() > .52 ? 'rgba(255,215,145,.052)' : 'rgba(43,11,4,.08)';
        ctx.lineWidth = rand() * 2.2 + .35;
        ctx.beginPath(); ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + bend, 360, x + drift, 680, x + rand() * 5, h); ctx.stroke();
      }
      for (let i = 1; i < 6; i++) {
        ctx.fillStyle = '#432818'; ctx.fillRect(40 + i * 114, 42, 4, h - 84);
        ctx.fillStyle = '#d89152'; ctx.fillRect(44 + i * 114, 42, 1, h - 84);
      }
      for (const [inset, size, color] of [[38, 11, '#3c2012'], [38, 4, '#dfbc7d'], [24, 2, '#c0945b']]) {
        ctx.strokeStyle = color; ctx.lineWidth = size;
        ctx.beginPath(); ctx.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, 18); ctx.stroke();
      }
      // Роза ветров из двух пород дерева, утопленная заподлицо со столешницей.
      ctx.save(); ctx.translate(w / 2, h / 2 - 35);
      ctx.strokeStyle = '#e6c286'; ctx.lineWidth = 3;
      for (const r of [112, 122]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); }
      for (let i = 0; i < 8; i++) {
        for (const s of [-1, 1]) {
          ctx.fillStyle = s > 0 ? '#53311b' : '#e5c181';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(22 * s, -44);
          ctx.lineTo(0, i % 2 ? -96 : -147); ctx.fill();
        }
        ctx.rotate(Math.PI / 4);
      }
      ctx.restore();
      for (const [z, r] of [[1.515, 119], [1.795, 98]]) {
        const x = w / 2, y = (z - TBL.z + .3) * h / .6, g = ctx.createRadialGradient(x, y, .43 * r, x, y, r);
        g.addColorStop(0, '#170c06ad'); g.addColorStop(1, '#170c0600'); ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
  }

  static board(w, d, h, r) {
    const a = w / 2, b = d / 2, shape = new THREE.Shape();
    shape.moveTo(-a + r, -b);
    shape.lineTo(a - r, -b); shape.quadraticCurveTo(a, -b, a, r - b);
    shape.lineTo(a, b - r); shape.quadraticCurveTo(a, b, a - r, b);
    shape.lineTo(r - a, b); shape.quadraticCurveTo(-a, b, -a, b - r);
    shape.lineTo(-a, r - b); shape.quadraticCurveTo(-a, -b, r - a, -b);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h - .006, bevelSegments: 3, bevelSize: .003, bevelThickness: .003, curveSegments: 6 });
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (w + .006) + .5, pos.getY(i) / (d + .006) + .5);
    return geo.translate(0, 0, .003 - h).rotateX(-Math.PI / 2);
  }

  // Тени у мест опоры сдвигаются вместе с посудой. Координаты —
  // в метрах относительно столешницы, даже на крене и при смене борта.
  static contacts(mesh, person) {
    const feet = Array.from({ length: 5 }, () => new THREE.Vector3());      // бутылка, два бокала, две тарелки
    mesh.onBeforeRender = () => {
      const me = person.b.me;
      feet[0].copy(person.bot.position).applyMatrix4(person.seat.matrix);
      feet[1].copy(person.mug.position).applyMatrix4(person.seat.matrix);
      if (!person.bot.visible) feet[0].set(0, TBL.y + 1, 0); if (!person.mug.visible) feet[1].set(0, TBL.y + 1, 0);      // унесли вниз
      if (me && me.mug.visible) feet[2].copy(me.mug.position);
      else feet[2].set(0,TBL.y+1,0);
      for (let i = 0; i < 2; i++) { const d = person.b.dishes?.[i]; if (d) feet[3 + i].copy(d.position); else feet[3 + i].set(0, TBL.y + 1, 0); }
      for (const p of feet) { p.y -= TBL.y; p.z -= TBL.z; }
    };
    mesh.material.onBeforeCompile = shader => {
      shader.uniforms.propFeet = {value:feet};
      const attr = 'varying vec3 tablePoint;\n';
      shader.vertexShader = attr + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ntablePoint=position;');
      shader.fragmentShader = attr + `
        uniform vec3 propFeet[5];
        float contact(vec3 p, float radius, float dark) {
          float h = abs(p.y), r = length(p.xz);
          float base = 1.-smoothstep(.0,.06,h);
          float shadow = 1.-smoothstep(.65*radius,radius+.011+h,r);
          float penumbra = 1.-smoothstep(.0,radius*1.95+h,r);
          return 1.-dark*base*(.64*shadow+.36*penumbra);
        }
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
        float occ = contact(propFeet[0]-tablePoint,.036,.78)
                  * contact(propFeet[1]-tablePoint,.034,.43)
                  * contact(propFeet[2]-tablePoint,.034,.43)
                  * contact(propFeet[3]-tablePoint,.064,.52)
                  * contact(propFeet[4]-tablePoint,.064,.52);
        outgoingLight *= occ;
        #include <opaque_fragment>`);
    };
  }

  static cockpit(b) {
    const g = new THREE.Group(), m = b.M;
    b.g.add(g);
    for (const s of [-1,1]) {
      // Рундуки, стыки, утопленные ручки и рейка на кромке скамьи.
      b.rod([s*.326,.554,.936],[s*.326,.554,3.172],.012,m.varnish,g,12);
      for (const z of [1.01,2.025,3.04]) b.box(.26,.003,.004,s*.47,.566,z,m.black,g);
      for (const z of [1.833,2.86]) {
        const x=s*.367;
        b.rod([x,.564,z],[x,.568,z],.024,m.steel,g,18);
        b.rod([x,.566,z],[x,.569,z],.017,m.black,g,18);
        b.rod([x,.57,z-.016],[x,.57,z+.016],.0035,m.alu,g,10);
      }
    }
    Deck.batch(g);
  }

  static table(person) {
    const b = person.b, m = b.M, y = TBL.y, g = new THREE.Group();
    b.g.add(g); g.position.set(0, y, TBL.z);
    const gold = Deck.brass();
    const top = new THREE.MeshPhysicalMaterial({ map: Deck.tableMap(), clearcoat: .56, clearcoatRoughness: .26, roughness: .43 });
    Deck.contacts(b.add(Deck.board(.394, .594, .031, .033), top, g), person);
    person.m(Deck.board(.376, .576, .012, .031), m.varnish, g, 0, -.031, 0);
    for (const s of [-1, 1]) {
      b.rod([s * .193, .009, -.238], [s * .193, .009, .238], .0058, m.varnish, g, 12);
      b.rod([-.144, .009, s * .293], [.144, .009, s * .293], .0058, m.varnish, g, 12);
      for (const u of [-1, 1]) {
        for (const [x, z] of [[s * .193, u * .238], [s * .144, u * .293]]) {
          b.rod([x, -.002, z], [x, .016, z], .0072, gold, g, 12);
        }
        person.m(new THREE.CylinderGeometry(.004, .005, .002, 12), gold, g, .176 * s, 0, .276 * u);
      }
    }
    person.lathe([[.116, .22 - y], [.112, .23 - y], [.103, .236 - y], [.041, .24 - y],
      [.031, .25 - y], [.026, -.085], [.038, -.060], [.081, -.051], [.081, -.042]], m.steel, g);
    for (const h of [.255 - y, -.083]) b.rod([0, h, 0], [0, h + .009, 0], .033, gold, g, 24);
    const bowl = person.lathe([[0, 0], [.031, 0], [.034, .004], [.048, .012], [.057, .025],
      [.06, .035], [.059, .037], [.056, .036], [.052, .025], [.036, .01], [0, .009]], m.white, g);
    bowl.position.z = -.185;
    person.m(new THREE.TorusGeometry(.059, .0016, 8, 40).rotateX(Math.PI / 2), person.M.navy, g, 0, .036, -.185);
    const rand = rng(8), nut = [0xce9251, 0x9e5e2e, 0xe7b571].map(color => new THREE.MeshStandardMaterial({ color, roughness: .86 }));
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4, r = Math.sqrt(i / 32) * .044;
      const n = person.m(new THREE.SphereGeometry(.008, 10, 7), nut[i % 3], g, Math.cos(a) * r, .044 - r * .42, Math.sin(a) * r - .185, .91, .78, 1.54);
      n.rotation.set(rand() - .5, rand() * 6, rand() - .5);
    }
    const tray = person.lathe([[0, 0], [.038, 0], [.042, .004], [.044, .017], [.042, .021],
      [.037, .021], [.033, .010], [.028, .006], [0, .006]], m.steel, g);
    tray.position.z = .095;
    const ash = new THREE.MeshStandardMaterial({ color: 0x484441, roughness: .97 });
    for (const [x, z, a] of [[.013, .008, .5], [-.009, -.004, 2.1], [.008, -.014, 3.4]]) {
      for (const [z0, z1, material] of [[-.014, 0, person.filter], [0, .008, m.white], [.008, .012, ash]]) {
        const p = t => [x + t * Math.sin(a), .011, .095 + z + t * Math.cos(a)];
        b.rod(p(z0), p(z1), .0042, material, g, 10);
      }
    }
    Deck.batch(g);
  }

  static glassMaterial() {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xb7d3de, roughness: .07, transparent: true,
      opacity: .09, depthWrite: false, envMapIntensity: 1.1 });
    // Отражение усиливается под скользящим углом. Без второго прохода преломления.
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float edge = pow(1.0 - abs(dot(normal,normalize(vViewPosition))), 2.5);
        float glint = pow(abs(dot(normal,normalize(vec3(.82,.13,.55)))), 82.0);
        diffuseColor.a = clamp(.047 + .64 * edge + .38 * glint, 0., .86);
        outgoingLight += vec3(.19,.27,.32) * edge + glint * 1.7;
        #include <opaque_fragment>`);
    };
    return m;
  }

  static label() {
    return canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#f5ead0'; c.fillRect(0, 0, w, h);
      const red = '#6f1c29', gold = '#ab8144';
      for (const i of [12, 24]) { c.lineWidth = i === 12 ? 7 : 2; c.strokeStyle = i === 12 ? red : gold; c.strokeRect(i, i, w - 2 * i, h - 2 * i); }
      c.translate(256, 0); c.textAlign = 'center';
      c.fillStyle = red; c.beginPath(); c.arc(0, 147, 74, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f5ead0';
      c.beginPath(); c.moveTo(-47, 166); c.lineTo(6, 88); c.lineTo(6, 166); c.fill();
      c.beginPath(); c.moveTo(12, 109); c.lineTo(41, 166); c.lineTo(12, 166); c.fill();
      c.beginPath(); c.moveTo(-52, 173); c.lineTo(53, 173); c.lineTo(35, 185); c.lineTo(-33, 185); c.fill();
      c.font = 'bold 53px Georgia'; c.fillStyle = '#262636'; c.fillText('САНТОРИНИ', 0, 298, 418);
      c.fillStyle = gold; c.fillRect(-142, 324, 284, 4);
      c.fillStyle = red; c.font = 'italic 38px Georgia'; c.fillText('красное сухое', 0, 379);
      c.font = 'bold 27px Georgia'; c.fillText('•   2 0 2 2   •', 0, 441);
    });
  }

  static filter() {
    const map = canvasTex(128, 128, (c, w, h) => {
      const rand = rng(26);
      c.fillStyle = '#bb7836'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        c.fillStyle = i % 2 ? '#f5d8949e' : '#753b184f';
        c.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand());
      }
      c.fillStyle = '#f3d9a1'; c.fillRect(0, 7, w, 5);
    });
    return new THREE.MeshStandardMaterial({ map, roughness: .92 });
  }

  static wheel(person) {
    const b = person.b, m = b.M, w = person.wh, r = WHEEL.r, brass = Deck.brass();
    const cyl = (rad, h, z, mat, count = 32) => person.m(new THREE.CylinderGeometry(rad, rad, h, count).rotateX(Math.PI / 2), mat, w, 0, 0, z);
    cyl(.052, .023, .017, m.steel);
    cyl(.044, .014, .03, m.varnish);
    cyl(.022, .013, .04, brass, 6);
    cyl(.012, .008, .048, m.steel);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, x = Math.sin(a), y = Math.cos(a);
      b.rod([x * .042, y * .042, 0], [x * .083, y * .083, 0], .012, m.steel, w, 12);
      b.rod([x * (r - .042), y * (r - .042), 0], [x * (r - .01), y * (r - .01), 0], .010, m.steel, w, 12);
      b.rod([x * .035, y * .035, .036], [x * .035, y * .035, .040], .0035, brass, w, 8);
    }
    for (const side of [-1, 1]) {
      const a = Math.PI / 2 + side * .107;
      person.m(new THREE.TorusGeometry(r, .017, 12, 4, .016).rotateZ(a - .008), brass, w);
    }
    Deck.batch(w);
  }

  // Кормовая переборка рубки. Все размеры в метрах от оси яхты.
  static companionway(b) {
    const m = b.M, frame = new THREE.Group(), brass = Deck.brass();
    b.boards = new THREE.Group(); b.slider = new THREE.Group();
    b.g.add(frame, b.boards, b.slider);
    let g = b.boards;
    const metal = m.steel, seal = m.black;
    const timber = m.varnish.clone();
    timber.color.set(0xa06230);
    timber.map = canvasTex(768, 384, (ctx,w,h) => {
      const r = rng(412);
      ctx.fillStyle = '#f6e5cb'; ctx.fillRect(0,0,w,h);
      for (let i=0; i<680; i++) {
        const y = r()*h, ripple = 3*Math.sin(y*.086);
        ctx.strokeStyle = r()>.52 ? '#63250227' : '#fefee82b'; ctx.lineWidth = .4+r()*2;
        ctx.beginPath(); ctx.moveTo(0,y);
        ctx.bezierCurveTo(240,y+ripple,330,y+4*Math.sin(y*.12),w,y+.7*ripple); ctx.stroke();
      }
    });
    // Торцы и фаски выдавленного профиля тоже входят в общий меш.
    const facing = (w,h,d,x,y,z,material,r=.008) => {
      const geo = Deck.board(w-.006,h-.006,d,r).rotateX(Math.PI/2);
      const ix = Array.from({length:geo.attributes.position.count}, (_,i)=>i);
      geo.setIndex(ix);
      const board = b.add(geo,material,g); board.position.set(x,y,z);
      return board;
    };
    const screw = (x,y,z,mat=metal) => {
      b.rod([x,y,z-.003],[x,y,z+.001],.0042,mat,g,10);
      b.box(.005,.0009,.001,x,y,z+.0012,seal,g);
    };
    // Съёмные щиты с капельниками, врезанная вентиляция, ручка и замок.
    facing(.548,.747,.018,0,.898,.946,seal,.024);
    for (let i=0;i<3;i++) {
      const y=.604+i*.129;
      facing(.516,.126,.024,0,y,.963,timber);
      b.rod([-.214,y+.057,.963],[.214,y+.057,.963],.0035,m.varnish,g,10);
    }
    facing(.345,.101,.009,0,.733,.965,seal);
    for (let j=0;j<5;j++) {
      const h=.697+j*.018;
      b.box(.338,.012,.014,0,h,.972,timber,g).rotation.x=-.58;
      b.rod([-.166,h+.008,.97],[.166,h+.008,.97],.0025,m.varnish,g);
    }
    facing(.515,.334,.021,0,1.088,.955,m.glass,.02);
    facing(.524,.038,.03,0,1.251,.969,timber);
    g = frame;
    for (const side of [-1, 1]) {
      const x = side * (HATCH.jamb + .020);
      facing(.041,.755,.048,x,.901,.973,m.varnish,.012);
      for (const y of [.57,.903,1.245]) screw(x,y,.973,brass);
      b.rod([side * HATCH.jamb,.556,.969],[side * HATCH.jamb,1.23,.969],.004,metal,g,10);
    }
    g = b.boards;
    b.tube([[-.124,1.185,.952],[-.124,1.185,.996],[-.105,1.185,1.012],[.105,1.185,1.012],[.124,1.185,.996],[.124,1.185,.952]],.009,metal,g);
    for (const x of [-.124,.124]) b.rod([x,1.185,.951],[x,1.185,.965],.021,metal,g,16);
    facing(.064,.094,.018,0,.919,.978,metal);
    b.rod([0,.904,.973],[0,.904,.983],.016,brass,g,18);
    b.box(.003,.018,.002,0,.904,.983,seal,g).rotation.z=.45;
    for (const x of [-.021,.021]) screw(x,.953,.978);
    // Порог с накладками против скольжения и направляющие сдвижного люка.
    g = frame;
    b.box(.529,.047,.099,0,.521,.957,timber,g);
    for (let i=0;i<3;i++) b.box(.487,.005,.006,0,.545,.954+.019*i,seal,g);
    g = b.slider;
    b.box(.551,.047,.846,0,1.33,.463,m.white,g);
    b.box(.499,.016,.723,0,1.356,.466,seal,g);
    b.box(.465,.012,.693,0,1.364,.466,m.glass,g);
    for (const s of [-1,1]) {
      g = frame;
      b.box(.036,.054,.913,s*.286,1.333,.423,m.varnish,g);
      b.rod([s*.286,1.359,-.03],[s*.286,1.359,.879],.006,metal,g,10);
      g = b.slider;
      for (const z of [.147,.784]) {
        const x=s*.133;
        b.rod([x,1.366,z],[x,1.38,z],.018,metal,g,12);
        b.rod([x,1.377,z],[x,1.39,z],.011,seal,g,10);
        b.box(.063,.014,.017,x-s*.018,1.391,z,seal,g);
      }
      g = frame;
      // Кант и небольшая утопленная панель клавиш у каждого дисплея.
      const x=s*.46;
      facing(.352,.294,.022,x,1.056,.947,metal,.019);
      facing(.344,.284,.027,x,1.056,.96,seal,.017);
      for (const dx of [-.158,.158]) for (const y of [.929,1.183]) screw(x+dx,y,.96);
      for (let i=0;i<4;i++) facing(.037,.017,.009,x-.104+i*.052,.942,.967,m.alu,.004);
      b.rod([x+.109,.942,.957],[x+.109,.942,.974],.015,metal,g,18);
      b.rod([x+.109,.942,.971],[x+.109,.942,.976],.010,seal,g,16);
    }
    for (const part of [frame, b.boards, b.slider]) Deck.batch(part);
  }

  // Носовая оковка, ролик, цепь, барабан закрутки и талрепы.
  static foredeck(b) {
    const m = b.M, g = new THREE.Group();
    b.g.add(g);
    const metal = m.steel, brass = Deck.brass();
    const forged = m.alu.clone(); forged.side = THREE.DoubleSide;
    const deck = z => hS(zT(z)) + .05;
    const axle = (z,y,r,mat) => b.rod([-.057,y,z],[.057,y,z],r,mat,g,18);
    for (const side of [-1,1]) {
      const x = side*.06;
      b.rod([x,1.112,-3.54],[x,1.123,-4.04],.017,metal,g,12);
      b.box(.009,.077,.28,x,1.135,-3.914,metal,g);
      b.rod([x,1.128,-3.998],[x*1.25,1.128,-3.998],.015,brass,g,10);
      // Лапы якоря сложены по сторонам форштевня.
      const blade = loft([[0,.12,.55,.92,1],[0,.12,.55,.92,1]].map((row, i) => row.map(k => [
        side*(.008 + .147 * Math.sin(k*Math.PI/2)),.88+.12*k-.057*i*(1-k),
        -4.139 + .067*k + .174*i*(1-k*.63)
      ])));
      b.add(blade, forged, g);
      b.rod([0,.88,-4.13],[side*.155,1.002,-4.065],.015,metal,g);
      for (const [px,pz,qx,qy,qz] of [[1.24,-.43,.66,5,-.45],[1.2,-.20,0,4.9,-.55]]) {
        const pt = f => [side*lerp(px,qx,f),lerp(.82,qy,f),lerp(pz,qz,f)];
        b.box(.059,.018,.137,side*px,.827,pz,metal,g);
        b.rod(pt(0),pt(.084),.006,metal,g,12);
        b.rod(pt(.017),pt(.060),.012,metal,g,12);
        for (const f of [.014,.061]) b.rod(pt(f),pt(f+.0035),.014,brass,g,6);
      }
    }
    axle(-4.00,1.13,.043,m.black); axle(-3.77,1.132,.031,metal);
    b.tube([[0,.883,-4.117],[0,1.068,-4.114],[0,1.166,-4.016],[0,1.175,-3.76],[0,1.116,-3.5]],.02,metal,g);
    const chain = [];
    for (let i=0;i<18;i++) {
      const k=i/17, z=lerp(-3.51,-2.67,k), x=.11*Math.sin(k*2.7), y=deck(z)+.021+.019*(1-k);
      const ring = new THREE.TorusGeometry(.016,.0044,6,12).scale(1,1.79,1);
      ring.rotateX(Math.PI*.5); ring.rotateZ(i%2 ? 1.53 : .09); ring.rotateY(.32*Math.cos(k*2.7));
      chain.push(ring.translate(x,y,z));
    }
    b.add(THREE.mergeGeometries(chain), metal, g);
    b.box(.30,.037,.25,0,deck(-2.64),-2.64,m.white,g);
    const post = (y,z,r,len,mat) => b.rod([0,y,z],[0,y+len,z],r,mat,g,24);
    for (const [dy,r,h,mat] of [[0,.087,.036,m.black],[.036,.068,.084,metal],[.06,.08,.012,brass],[.11,.083,.02,metal],[.13,.031,.013,m.black]]) {
      post(deck(-2.64)+dy,-2.64,r,h,mat);
    }
    const stay = y => [0,y,-3.82+(y-1.08)*3.27/6.97];
    b.rod(stay(1.13),stay(1.36),.022,metal,g,16);
    b.rod(stay(1.18),stay(1.29),.076,m.black,g,24);
    for (const h of [1.18,1.28]) b.rod(stay(h),stay(h+.013),.087,metal,g,24);
    for (let j=0;j<6;j++) {
      const h=1.2+.013*j;
      b.rod(stay(h),stay(h+.008),.078,m.rope,g,18);
    }
    // Короткое соединение на гике, скоба и оттяжка.
    b.rod([0,2.02,-.58],[0,2.02,-.41],.055,metal,g,20);
    b.rod([0,1.91,-.474],[0,2.13,-.474],.028,m.black,g,16);
    b.rod([0,-.64,0],[0,-.065,.81],.024,m.alu,b.boom,12);
    b.rod([0,-.63,0],[0,-.27,.52],.035,m.black,b.boom,14);
    for (const z of [.81,1.4,2.9]) b.rod([0,0,z],[0,0,z+.045],.053,metal,b.boom,16);
    Deck.batch(g);
  }

  static stern(b) {
    const m = b.M, g = new THREE.Group(), rud = b.rud;
    b.g.add(g);
    // Профиль пера с округлённой передней кромкой и узкой задней.
    const rows = [[-.65, .15, .16], [-.63, .10, .267], [-.58, .08, .305],
      [-.23, .046, .34], [.23, .019, .307], [.42, .015, .266], [.65, .018, .215],
      [.685, .025, .202], [.701, .053, .178], [.706, .095, .118]];
    const skin = loft(rows.map(([h, z0, z1]) => Array.from({ length: 25 }, (_, i) => {
      const a = i * Math.PI / 12, k = (1 - Math.cos(a)) / 2;
      return [.037 * Math.sin(a) * (1 - .57 * k) * Math.min(1, (z1 - z0) / .16), h, lerp(z0, z1, k)];
    })));
    b.add(skin, m.white, rud);
    b.rod([0, .155, 0], [0, .744, 0], .021, m.steel, rud, 20);
    for (const y of [.23, .605]) {
      b.box(.14, .061, .016, 0, y, 3.707, m.steel, g);
      b.rod([0, y - .045, 3.733], [0, y + .045, 3.733], .032, m.steel, g, 20);
      for (const s of [-1, 1]) {
        b.rod([s * .012, y, 0], [s * .035, y, .143], .018, m.steel, rud);
        b.rod([s * .053, y, 3.712], [s * .053, y, 3.723], .008, m.alu, g, 6);
      }
    }
    Deck.batch(rud);
    // Узкая складная лестница, утопленные ступени из тика.
    for (const x of [.32, .62]) {
      b.tube([[x, .779, 3.54], [x, .862, 3.58], [x, .862, 3.733], [x, .80, 3.77], [x, .19, 3.81]], .015, m.steel, g);
      b.rod([x, .25, 3.7], [x, .25, 3.80], .012, m.steel, g);
      b.rod([x, .75, 3.55], [x, .79, 3.55], .038, m.steel, g, 16);
    }
    for (let i = 0; i < 3; i++) {
      const y = .2 + i * .218, z = 3.81 - i * .014;
      b.rod([.30, y, z], [.64, y, z], .016, m.steel, g, 12);
      b.box(.27, .019, .068, .47, y + .019, z, m.varnish, g);
    }
    b.rod([-.968, .714, 3.694], [.968, .714, 3.694], .021, m.varnish, g);
    b.rod([-.93, .681, 3.704], [.93, .681, 3.704], .006, m.steel, g);
    // Утки, опоры лееров и страховочный линь спасательного круга.
    for (const side of [-1, 1]) {
      for (const z of [-2.6, -1.4, -.2, 1.0, 2.1]) {
        const x = side * (hB(zT(z)) - .06), y = hS(zT(z));
        b.rod([x, y, z], [x, y + .016, z], .037, m.steel, g, 14);
        b.rod([x, y, z], [x, y + .06, z], .017, m.steel, g, 12);
        for (const h of [.265, .55]) b.rod([x, y + h - .014, z], [x, y + h + .014, z], .015, m.steel, g);
      }
      for (const z of [-2.98, 3.38]) {
        const x = side * (hB(zT(z)) - .216), y = hS(zT(z)) + .019;
        b.box(.075, .014, .182, x, y, z, m.steel, g);
        for (const u of [-1, 1]) b.rod([x, y, z + u * .043], [x, y + .045, z + u * .053], .013, m.steel, g);
        b.rod([x, y + .05, z - .127], [x, y + .05, z + .127], .014, m.steel, g, 12);
      }
    }
    const ring = Array.from({ length: 40 }, (_, i) => {
      const a = (i + 2.5) * Math.PI / 20, r = .249 + .044 * Math.sin(i * Math.PI / 10) ** 2;
      return [-.55 + r * Math.cos(a), 1.12 + r * Math.sin(a), 3.656];
    });
    b.tube(ring, .007, m.rope, g, true);
    for (const x of [-.67, -.43]) b.tube([[x, 1.30, 3.62], [x, 1.33, 3.65], [x, 1.31, 3.69], [x, 1.23, 3.68]], .009, m.steel, g);
    Deck.batch(g);
  }
}
