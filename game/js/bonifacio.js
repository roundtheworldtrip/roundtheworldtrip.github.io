// Бонифачо. Линии берега и высоты задаёт strait.js. Отдельная поверхность
// у белого обрыва позволяет верхним слоям породы нависать над морем.
'use strict';
class Bonifacio {
  constructor(scene) {
    this.scene = scene;
    this.rand = rng(514);
    this.stone = this.limestone();
    this.sectors = [];
    const ground = this.terrain();
    this.cliff();
    this.stack();
    this.foreshore();
    this.plants(ground);
    const solid = scene.children.slice();
    this.port = new Port(scene);
    this.camera = new CoastCamera(solid.concat(scene.children.filter(m=>m.material===this.port.mat)));
    this.berth = new Berth(scene);
    this.gulls = new Gulls(scene);
    Land.prototype.buoys.call(this, BON.marks);
    this.light = this.port.light;
  }
  evening(v,renderer,sun) { this.port.evening(v,renderer,sun); }
  update(t, sim, boat, dt) {
    this.port.update(t);
    this.gulls.boat = sim;
    this.berth.update(t, sim, boat, dt);
    Land.prototype.floatMarks.call(this, t);
  }
  add(geo, mat) {
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    return mesh;
  }
  // Браузер отбрасывает невидимые участки отдельно для основной камеры
  // и отражения. На общей границе сохраняем исходные вершины и нормали.
  tiles(geo, mat, span) {
    const groups = new Map(), p = geo.attributes.position, ix = geo.index.array;
    for (let i=0; i<ix.length; i+=3) {
      const a = ix[i], b = ix[i+1], c = ix[i+2];
      if (p.getY(a)<-5 && p.getY(b)<-5 && p.getY(c)<-5) continue;
      const key = Math.floor(p.getX(a)/span)*100 + Math.floor(p.getZ(a)/span);
      let tile = groups.get(key);
      if (!tile) {
        tile = {box:new THREE.Box3(), indices:[]};
        groups.set(key,tile);
      }
      tile.indices.push(a,b,c);
    }
    const point = new THREE.Vector3();
    for (const {box,indices} of groups.values()) {
      const part = new THREE.BufferGeometry();
      part.attributes = geo.attributes;
      part.setIndex(indices);
      for (const i of indices) box.expandByPoint(point.fromBufferAttribute(p,i));
      part.boundingBox = box;
      part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      this.sectors.push({mesh:this.add(part,mat),box});
    }
  }
  // На сечении z=140 скала под Верхним городом выше 40 м.
  // Пропускаем только целиком скрытые участки. Проверяем дальние и
  // ближние углы параллелепипеда. Для отражения луч проходит ниже.
  visibility(camera) {
    const eye = camera.position;
    // За внешней стеной мыса нет линии видимости к террасе.
    this.port.details.visible = eye.x>6 && eye.z<154;
    this.port.pedestrians.update(this.port.tide.value,eye);
    this.gulls.update(this.port.tide.value,this.gulls.boat,eye);
    const offshore = eye.z>145 && eye.z>bonSection(eye.x).outer+4;
    for (const {mesh,box,density} of this.sectors) {
      const a = box.min, b = box.max;
      let hidden = offshore && b.z<135;
      if (hidden) {
        const far = (eye.z-140)/(eye.z-a.z), near = (eye.z-140)/(eye.z-b.z);
        for (const t of [far,near]) {
          if (lerp(eye.y,b.y,t)>38 || lerp(eye.x,a.x,t)<-292 || lerp(eye.x,b.x,t)>585) {
            hidden = false;
            break;
          }
        }
      }
      mesh.visible = !hidden;
      if (hidden || !density) continue;
      // Издали мелкий подлесок сливается с пятнами тона на склоне.
      // Уменьшаем число экземпляров по одному, без смены всей кроны.
      const distance = box.distanceToPoint(eye);
      const ratio = 1 - .92*smooth(240,805,distance);
      mesh.count = Math.ceil(density*ratio);
    }
  }
  limestone() {
    const mat = new THREE.MeshStandardMaterial({ roughness: .97, side: THREE.DoubleSide, envMapIntensity: .65 });
    mat.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 vRock;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvRock = position;\n#ifdef USE_INSTANCING\n vRock = (instanceMatrix * vec4(position,1.)).xyz;\n#endif');
      shader.fragmentShader = `
        varying vec3 vRock;
        float strataHash(vec2 p) {
          vec3 q = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
          q += dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float strataNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f *= f*(3.-2.*f);
          return mix(mix(strataHash(i),strataHash(i+vec2(1,0)),f.x),
                     mix(strataHash(i+vec2(0,1)),strataHash(i+vec2(1)),f.x),f.y);
        }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 p = vRock;
        float x = p.x + .41*p.z;
        float fault = strataNoise(vec2(x*.061+p.y*.009,p.y*.015));
        float stains = .55*strataNoise(vec2(x*.22,p.y*.033))+.45*strataNoise(vec2(x*.81,p.y*.17));
        float y = p.y+.016*x+1.6*sin(.022*x)+.85*fault+.23*strataNoise(vec2(.26*x,.32*p.y));
        float block = strataNoise(vec2(x*.061,y*.28));
        float fine = 1.-smoothstep(.19,.62,fwidth(y));
        float grain = strataNoise(vec2(x*2.,p.y*3.))*.65 + strataNoise(vec2(x*7.,y*14.))*.35;
        float vein = strataNoise(vec2(.23*x,y*1.65+.54*grain));
        float chalk = smoothstep(.08,.84,.57*block+.23*grain+.20*vein);
        vec3 rock = mix(vec3(.32,.23,.164),vec3(.83,.766,.675),chalk);
        // Пласты прерываются у вертикальных разломов. Далёкие тонкие
        // трещины гасим до того, как их ширина станет меньше пикселя.
        float seam=abs(fract(.28*y+.34*block+.82*fault)-.5);
        rock*=1.-.33*fine*(1.-smoothstep(.004,.064,seam))*smoothstep(.16,.67,vein);
        rock*=.74+.31*grain+.16*vein;
        float crack=abs(fault+.063*grain+.03*vein-.554);
        rock*=1.-.52*(1.-smoothstep(.001,.024,crack))*smoothstep(.21,.56,block);
        float shelf=strataNoise(vec2(.18*x,.56*y+grain*.57));
        rock *= mix(.70,1.04,smoothstep(.04,.44,shelf));
        rock *= mix(vec3(.56,.48,.42),vec3(1.),smoothstep(.12,.45,stains+grain*.14));
        rock *= mix(vec3(.19,.22,.24),vec3(1.),smoothstep(.84,4.7,p.y+block+stains*.7));
        diffuseColor.rgb *= rock;`);
    };
    return mat;
  }
  terrain() {
    // Крупные холмы позади города продолжаются за пределы игровой карты.
    const cols = 445, rows = 434, pos = [], color = [], ix = [];
    const sand = new THREE.Color(0xe4cca5), stone = new THREE.Color(0xbb9f7f);
    const brush = new THREE.Color(0x687340), pine = new THREE.Color(0x364927), tint = new THREE.Color();
    const idx = new Int32Array(cols * rows).fill(-1), heights = new Float32Array(idx.length).fill(-20);
    for (let i = 0; i < cols; i++) {
      const x = i * 4 - 868, section = bonSection(x);
      for (let j = 0; j < rows; j++) {
        const z = j * 4 - 1116, k = j * cols + i;
        let y = x < -800 || x > 800 || z < -800 ? bonHeight(section, z) : bed(x, z);
        // Сохраняем полную сетку у крутого мыса, в том числе одну полосу
        // подводных вершин. Без неё между крутыми треугольниками виден горизонт.
        if (y < -5.2 && x > -320 && z > section.outer + 40 && Math.abs(x - BON.rock.x) > 40) continue;
        // Под сводами вымытых ниш дальняя сетка не должна проступать
        // сквозь отвесную стену. Верхнюю кромку замыкает cliff().
        const back = section.outer - this.hollow(x,0) * 1.24;
        if (x > -370 && z > back - 18) {
          const wall = smooth(-370,-335,x) * smooth(back-18,back-9,z);
          y = lerp(y, Math.min(-3, y), wall);
        }
        if (Math.hypot((x-BON.rock.x)*.79,z-BON.rock.z) < BON.rock.r + 6) y = Math.min(-3, y);
        const wild = smooth(6, 21, y) * (z < section.north || x > 604 ? 1 : .22);
        const grit = fbm(x * .045, z * .045, 3), foliage = fbm(x * .015 + 5, z * .015, 3);
        y += wild * (2.7 * grit + 6 * foliage);
        // На горизонте виден сглаженный дальний хребет. Мелкий шум
        // при прежней высоте гряды давал пики высотой в сотню метров.
        const far = smooth(645,1062,-z);
        if (far) {
          const ridge = 108 + 48*fbm(x*.0036,z*.0031,3) + 10*foliage;
          y = lerp(y,ridge,far);
        }
        // Пологая гряда за дальним причалом скрывает конец сетки.
        const ridge = smooth(642, 887, x) * smooth(-312, -171, z) * (1 - smooth(-63, 130, z));
        y += (49 + 21 * fbm(x*.005,z*.008,3) + 7 * foliage) * ridge;
        heights[k] = y;
        tint.copy(sand).lerp(stone, smooth(.8, 8, y)).lerp(brush, smooth(4, 17, y) * (.66 + .3 * grit));
        tint.lerp(pine, smooth(.10, .45, foliage + grit * .6) * wild).multiplyScalar(.92 + grit * .48);
        if (z < section.inner + 26 && z >= section.inner && x > 160) tint.copy(sand).multiplyScalar(.63);
        idx[k] = pos.length / 3; pos.push(x, y, z); color.push(tint.r, tint.g, tint.b);
        if (i && j) {
          const a = idx[k - cols - 1], b = idx[k - cols], c = idx[k - 1], d = idx[k];
          if (a >= 0 && b >= 0 && c >= 0) ix.push(a, c, b);
          if (b >= 0 && c >= 0) ix.push(b, c, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(ix); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); geo.computeVertexNormals();
    // Используем то же разбиение на треугольники под деревьями, что и при отрисовке.
    // Билинейная интерполяция здесь оставляет зазор на сломанном склоне.
    const height = (x,z) => {
      const col = (x + 868) / 4, row = (z + 1116) / 4, i = Math.floor(col), j = Math.floor(row);
      const u = col - i, v = row - j, k = i + j * cols;
      const a = heights[k], b = heights[k+1], c = heights[k+cols], d = heights[k+cols+1];
      return u+v <= 1 ? a+(b-a)*u+(c-a)*v : d+(c-d)*(1-u)+(b-d)*(1-v);
    };
    const shade = canvasTex(2048, 1536, (c,w,h) => {
      c.fillStyle = '#fff';
      c.fillRect(0,0,w,h);
    });
    shade.colorSpace = THREE.NoColorSpace;
    shade.anisotropy = 1;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .98, side: THREE.DoubleSide });
    m.onBeforeCompile = shader => {
      shader.uniforms.uScrub = { value: shade };
      shader.vertexShader = 'varying vec3 vSlope; varying float vUp;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlope=position;vUp=normal.y;');
      shader.fragmentShader = `
        uniform sampler2D uScrub;
        varying vec3 vSlope;
        varying float vUp;
        float slopeHash(vec2 p) {
          vec3 q = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
          q += dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float slopeNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f *= f*(3.-2.*f);
          return mix(mix(slopeHash(i),slopeHash(i+vec2(1,0)),f.x),
                     mix(slopeHash(i+vec2(0,1)),slopeHash(i+vec2(1)),f.x),f.y);
        }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 p = vSlope.xz + vec2(.37,-.31) * vSlope.y;
        float patchy = slopeNoise(p*.128);
        float grit = .6*slopeNoise(p*.72) + .4*slopeNoise(p*2.7);
        float layers = slopeNoise(vec2(.15*(p.x+p.y), vSlope.y*1.7 + grit));
        float bare = 1.-smoothstep(.59,.81, vUp+(patchy-.5)*.51 + .19*(grit-.5));
        vec3 broken = mix(vec3(.108,.071,.04),vec3(.61,.52,.396),layers*.42+.58*grit);
        diffuseColor.rgb = mix(diffuseColor.rgb,broken,bare*smoothstep(.4,6.,vSlope.y));
        float base = texture2D(uScrub,vec2(.5+vSlope.x/2048.,1.-(vSlope.z+1116.)/1536.)).r;
        diffuseColor.rgb *= (.45+.64*grit+.29*patchy+.11*layers)*(.24+.76*base);
        diffuseColor.rgb *= mix(.39,1.,smoothstep(.28,.99,vSlope.y+grit*.38));
        float distant = smoothstep(555.,1045.,-vSlope.z);
        vec3 haze = mix(vec3(.085,.113,.09),vec3(.132,.157,.17),distant);
        diffuseColor.rgb = mix(diffuseColor.rgb,haze*(.8+.28*patchy),distant*.89);`);
    };
    this.tiles(geo,m,256);
    return {height, shade};
  }

  hollow(x,y) {
    // Расширяющиеся к воде выемки в мягкой нижней породе.
    const a = Math.hypot((x-190+y*.19)/13,y/11);
    const b = Math.hypot((x+227-y*.08)/18,y/14);
    return 12*(1-smooth(.39,1,a)) + 15*(1-smooth(.53,1,b));
  }
  rim(p, y) {
    const x = p.x, h = y / p.crest, strata = y + .016*x + 1.6*Math.sin(.022*x);
    const ribs = fbm(x*.084, strata*.15, 3), joints = fbm(x*.27, y*.043, 3);
    const seam = fbm(x*.053+y*.002,y*.017,3);
    const flake = fbm(x*.056,strata*.73+.41*ribs,3);
    const erosion = (1-smooth(2,10,y))*(1.9+5.4*smooth(-.23,.38,ribs+joints));
    const hollow = this.hollow(x,y);
    let r = 1.1 + 3.06*h + 3.64*ribs + 1.72*joints - erosion - hollow;
    r += 1.26*flake + .34*Math.sin(strata*.74 + .17*seam);
    r -= 2.45*(1-smooth(.01,.093,Math.abs(seam+.037*ribs)));
    // Канавка за лестницей. Выравниваем линию вдоль берега, чтобы
    // между соседними ступенями не было зазоров.
    const cut = this.notch(x,y);
    r = lerp(r, 2.8+ribs*1.6+joints*.7,smooth(.83,1,h));
    if (cut) r = lerp(r,this.stepEdge(x)-p.outer-1.6,cut);
    return p.outer + r;
  }
  stair(x) { return 1.3+(x+114)*.734; }
  notch(x,y) {
    if (x < -117 || x > -40) return 0;
    const run = (1-smooth(1.19,2.52,Math.abs(y-this.stair(x)-.97))) * smooth(-117,-113,x);
    const landing = smooth(-51,-48,x) * smooth(47.8,49.5,y);
    return Math.max(run,landing) * (1-smooth(-42,-40,x));
  }
  stepEdge(x) {
    return (bonSection(x-3).outer+bonSection(x).outer*2+bonSection(x+3).outer)*.25+1.85;
  }
  cliff() {
    const cols = 960, layers = 86, rows = [];
    for (let i = 0; i <= cols; i++) {
      const p = bonSection(lerp(-368, 800, i / cols)), x = p.x;
      const h = Math.min(p.crest, bonHeight(p, p.outer - 15) + 1.5);
      const points = [];
      for (let j = 0; j <= layers; j++) {
        const y = lerp(-4, h, j / layers);
        points.push([x, y, this.rim(p, y)]);
      }
      const back = p.outer - 1.24*this.hollow(x,0);
      points.push([x, h+.2, p.outer-3], [x,h-.65,back-16], [x,h-5,back-18]);
      rows.push(points);
    }
    // Оборачиваем слои известняка вокруг западной оконечности.
    const tip = rows[0], apron = [];
    for (let i = 0; i <= 42; i++) {
      const t = i / 42;
      apron.push(tip.map(([x,y,z], j) => {
        const h = Math.max(0, y) / 35;
        const dz = j <= layers ? 0 : (j - layers) * 4;
        const off = Math.sin(t * Math.PI) * (15 + .72 * Math.sin(y*2.18) + .67 * Math.sin(y*.57));
        return [lerp(-348 + dz, x, t) - off * (1+h*.22), y > 0 ? y*smooth(.0,.68,t) : y,
          lerp(76 + dz, z, t) - off*.76 + Math.sin(t * Math.PI * 8)*2];
      }));
    }
    const wall = loft(apron.concat(rows)), tint = [], mat = this.limestone();
    mat.vertexColors = true;
    // Рассеянный свет под выступами. Затемняем глубокие выемки и
    // места, где вышележащий пласт заслоняет небо.
    for (const column of apron.concat(rows)) {
      for (let j = 0; j < column.length; j++) {
        const [x,y,z] = column[j];
        let sky = 0;
        for (const k of [1,3,7,14]) {
          if (j+k>layers) break;
          sky=Math.max(sky,(column[j+k][2]-z)/(k*.78+.6));
        }
        const light = (1-.52*smooth(.06,1.92,sky)) * (1-.93*smooth(.2,12,this.hollow(x,y))) *
          (1-.46*this.notch(x,y)) * (.6+.4*smooth(.07,3.8,y));
        tint.push(light,light,light+.035*(1-light));
      }
    }
    wall.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
    this.tiles(wall,mat,192);
    const parts = [];
    for (let i = 0; i < 187; i++) {
      const x = -114 + i*.36, y = this.stair(x), z = this.stepEdge(x);
      parts.push(new THREE.BoxGeometry(.388,.43,3.85).translate(x,y-.21,z-.90));
      if (i%5===0) parts.push(new THREE.BoxGeometry(.147,.72,.155).translate(x,y+.24,z+.72));
    }
    this.add(THREE.mergeGeometries(parts), this.stone);
    const rail = Array.from({length: 38},(_,i) => {
      const x = -114+i*1.8;
      return new THREE.Vector3(x,this.stair(x)+.58,this.stepEdge(x)+.72);
    });
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail),125,.046,5),
      new THREE.MeshStandardMaterial({color:0x736144,roughness:.72}));
  }

  stack() {
    const {x, z} = BON.rock;
    const profile = [[-3, 17], [2, 15], [5, 13], [7, 13], [9, 14], [14, 14], [15, 13], [16, 13], [22, 14], [26, 13], [29, 11], [30, 11], [32, 8], [32.5, 0]];
    const rows = profile.map(([h, r]) => Array.from({ length: 49 }, (_, j) => {
      const a = j * Math.PI / 24, u = Math.sin(a), v = Math.cos(a), e = fbm(u * 3 + v * 2, v*2 + h * .055, 4);
      return [x + 1.3 * u * r * (1 + e * .29) + h*.08, h + r * e * .19, z + r * v * (1 + e * .34)];
    }));
    this.add(loft(rows), this.stone);
  }

  foreshore() {
    // Обломки у подножья мыса и на подветренной стороне пролива.
    const list = [], rand = this.rand;
    for (let i = 0; i < 260; i++) {
      const x = -359 + rand()*1034, p = bonSection(x);
      const north = i % 2, z = north ? p.north : p.inner;
      if (x > 166) continue;
      const r = 1.2 + 3.9 * rand();
      list.push(new THREE.IcosahedronGeometry(r, 1).scale(1.7,.67,1).rotateY(rand()*6)
        .translate(x,-.45,z+(north ? -1 : 1)*rand()*3));
    }
    for (let i = 0; i < 47; i++) {
      const x = -666 + rand()*146, z = bonSection(x).north, r = 1 + rand() * 4;
      list.push(new THREE.IcosahedronGeometry(r, 1).scale(1.7,.74,1).rotateY(rand()*6).translate(x,-.55,z));
    }
    // Небольшие обвалы у основания стены. Внешняя кромка остаётся
    // рядом с отмелью, а вход в море перед лестницей свободен.
    const rubble = rng(4751);
    for (let i=0;i<32;i++) {
      const x=-347+1046*rubble();
      if (this.hollow(x,0)>0 || x>-125 && x<-97) continue;
      const p=bonSection(x);
      for (let j=0;j<12;j++) {
        const r=.51+3.26*rubble()*(1-j/14), dx=(rubble()-.5)*18;
        const z=bonSection(x+dx).outer+(rubble()-.38)*4;
        list.push(new THREE.IcosahedronGeometry(r,1).scale(1.4,.48,.97)
          .rotateX(.61*rubble()).rotateY(rubble()*5.4).translate(x+dx,-.26,z));
      }
    }
    this.add(THREE.mergeGeometries(list), this.stone);
  }

  // Крона состоит из нескольких пересекающихся ветвей с просветами между
  // пучками листьев. Силуэт сохраняется и при взгляде сверху, и с воды.
  foliage() {
    const rand = rng(527);
    const map = canvasTex(256,256,c => {
      const tuft = (x,y,r,l) => {
        for (let i=0; i<85; i++) {
          const a = rand()*6.28, d = Math.sqrt(rand())*r;
          const k = Math.round(clamp(l+rand()*67-25-24*Math.sin(a),40,251));
          c.fillStyle = 'rgb('+k+','+k+','+k+')';
          c.beginPath(); c.ellipse(x+d*Math.cos(a),y+d*Math.sin(a),2+rand()*5,1.3+rand()*2.9,a,0,6.29); c.fill();
        }
      };
      for (let i=0; i<130; i++) {
        const a = i*2.4, r = Math.sqrt(rand()), x = 128+94*r*Math.sin(a), y = 131+89*r*Math.cos(a);
        tuft(x,y,11+rand()*18,207-.37*y+rand()*50);
      }
    });
    map.anisotropy = 1;
    const m = new THREE.MeshLambertMaterial({map, side:THREE.DoubleSide, alphaTest:.42});
    // Общая нормаль веток направлена от центра кроны. Солнце не даёт
    // прямоугольных бликов на целой ветке при взгляде против света.
    m.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 vLeaf;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vLeaf = mat3(instanceMatrix)*vec3(position.x,.58,position.z);
      `);
      shader.fragmentShader = 'varying vec3 vLeaf;\n'+shader.fragmentShader
        .replace('#include <normal_fragment_begin>', `
          #include <normal_fragment_begin>
          normal = normalize(mat3(viewMatrix)*vLeaf);`)
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb*.45;`);
    };
    return m;
  }

  plants({height, shade}) {
    const rand = this.rand, scrub = [], trees = [], cypress = [], rocks = [];
    const ctx = shade.image.getContext('2d');
    const blob = document.createElement('canvas');
    blob.width = blob.height = 64;
    const ink = blob.getContext('2d'), penumbra = ink.createRadialGradient(32,32,0,32,32,32);
    penumbra.addColorStop(0,'#000c'); penumbra.addColorStop(.48,'#0007'); penumbra.addColorStop(1,'#0000');
    ink.fillStyle = penumbra; ink.fillRect(0,0,64,64);
    const place = (list,x,z,h) => {
      const y = height(x,z);
      if (y < 1.5 || !Number.isFinite(y)) return;
      const r = (list===cypress ? .5 : 1.6)*h;
      ctx.drawImage(blob,1024+x-r,1116+z-r,2*r,2*r);
      list.push({x,y,z,h,c:rand()});
    };
    for (let i=0; i<31700; i++) {
      const x = rand()*1608-736, z = rand()*1050-735, p = bonSection(x);
      const wild = z<p.north || x>651 || (x>423 && z>p.inner+98);
      if (!wild && (z>p.inner+78 || z>p.outer-34 || x>216 && z<p.inner+31)) continue;
      if (z<p.north && z>p.north-46 && x>150 || z>p.outer-21 && x>BON.head) continue;
      if (Math.hypot(x+578,z+58)<17 || Math.hypot(x+357,z-59)<10) continue;
      const y = height(x,z);
      if (y<3.6 || y>117) continue;
      const spread = fbm(x*.039,z*.039,3), band = fbm(x*.013,z*.019,3);
      if (spread+band*.43 < -.32) {
        if (wild && rand()<.19) place(rocks,x,z,1.75+rand()*4.38);
        continue;
      }
      const k = rand(), h = 1.38+rand()*3.23;
      if (k<.074 && wild) place(trees,x,z,h);
      else if (k<.095) place(cypress,x,z,h);
      else {
        place(scrub,x,z,h);
        if (spread>-.03) {
          place(scrub,x+h*.85,z+h*.39,h*.58);
          place(scrub,x-h*.77,z+h*.25,h*.79);
        }
      }
    }
    for (let i=0; i<3100; i++) {
      const x = rand()*843-262, z = bonSection(x).inner+rand()*51+26;
      const y = height(x,z);
      if (y<3.3 || y>51 || fbm(x*.07,z*.078,3)<-.18) continue;
      place(rand()<.06 ? cypress : rand()<.075 ? trees : scrub,x,z,1.7+rand()*3.4);
    }
    shade.needsUpdate = true;

    const leaves = this.foliage(), wood = new THREE.MeshLambertMaterial();
    const plant = (geo,mat,list,color) => {
      if (list.length>1600) {
        const tiles = new Map();
        for (const tree of list) {
          const key = Math.floor(tree.x/275)*100 + Math.floor(tree.z/275);
          if (!tiles.has(key)) tiles.set(key,[]);
          tiles.get(key).push(tree);
        }
        for (const tile of tiles.values()) batch(geo,mat,tile,color,true);
      } else batch(geo,mat,list,color);
    };
    const batch = (geo,mat,list,color,thin=false) => {
      if (!list.length) return;
      const m = new THREE.InstancedMesh(geo,mat,list.length);
      const o = new THREE.Object3D(), tint = new THREE.Color();
      list.forEach(({x,y,z,h,c},i) => {
        o.position.set(x,y-h*.09,z);
        o.scale.set(h*(.8+.42*c),h,h*(1.17-.39*c)); o.rotation.y = c*6.28; o.updateMatrix();
        m.setMatrixAt(i,o.matrix);
        tint.setHex(color).multiplyScalar(.75+.46*c);
        if (mat===leaves) { tint.r+=c*.046; tint.g+=c*.024; }
        m.setColorAt(i,tint);
      });
      this.scene.add(m);
      if (thin) {
        m.computeBoundingBox();
        m.computeBoundingSphere();
        this.sectors.push({mesh:m,box:m.boundingBox,density:list.length});
      }
    };
    const crown = (w,h,y) => {
      const parts = [];
      for (let i=0; i<3; i++) parts.push(new THREE.PlaneGeometry(w,h)
        .rotateX(.23-i*.18).rotateY(2.094*i).translate(0,y,0));
      if (w>h) parts.push(new THREE.PlaneGeometry(w,w*.81).rotateX(-1.35).translate(0,y+h*.16,0));
      return THREE.mergeGeometries(parts);
    };
    plant(crown(2.36,1.11,.16),leaves,scrub,0x627641);
    plant(crown(.54,2.52,1.02),leaves,cypress,0x365335);
    plant(new THREE.CylinderGeometry(.027,.059,1.68,6).translate(0,.58,0),wood,trees,0x654633);
    const cores = new THREE.OctahedronGeometry(1,0).scale(.73,.48,.69).translate(0,.14,0);
    const coreMat = new THREE.MeshStandardMaterial({roughness:1});
    plant(cores,coreMat,scrub,0x293819);
    const crowns = [[.38,1.32,.1],[-.42,1.21,.06],[0,1.56,-.1],[.12,1.23,-.33]];
    plant(THREE.mergeGeometries(crowns.map(([x,y,z])=>crown(1.47,.86,y).translate(x,0,z))),leaves,trees,0x475f32);
    const block = new THREE.IcosahedronGeometry(1,1);
    const pos = block.attributes.position;
    for (let i=0; i<pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const chip = .83+.38*fbm(4*x-2*y,z*5,3);
      pos.setXYZ(i,1.61*chip*x,Math.min(.42,y*.87)+.08*x+.13*(chip-.5),chip*z);
    }
    block.computeVertexNormals();
    plant(block,this.stone,rocks,0xd4cab9);
  }
}

// Средиземноморские чайки. Одна геометрия на все стаи, два сустава
// на крыло. На обратном ходе кисть запаздывает и подбирает перья.
class Gulls {
  constructor(scene) {
    const rand = rng(2977);
    this.flock = [];
    // Центр потока, размеры виража, наклон оси вдоль берега, высота.
    for (const [x,z,r,w,slope,h,count] of [
      [336,309,62,29,-.23,9,4], [124,307,74,28,.12,13,3],
      [-69,294,67,31,.18,8,4], [-263,251,42,23,.19,12,3],
      [-477,67,52,32,-.5,9,4], [-163,-137,57,38,-.3,11,3],
      [112,-175,51,31,0,9,3], [481,-115,52,29,.26,11,4]
    ]) {
      for (let i=0;i<count;i++) {
        const phase = i*1.72+rand()*.63;
        this.flock.push({x,z,r:r*(1-i*.061),w:w*(1-i*.11),slope,
          h:h+3.1*i, rate:(8.6+rand()*1.7)*2/(r+w)*(i===2?-1:1), phase,
          beat:16.5+rand()*2.2, scale:.92+rand()*.15});
      }
    }
    const geo = this.bird();
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(this.flock.length*3),3);
    this.pose.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('flap',this.pose);
    const mat = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82});
    mat.onBeforeCompile = shader => {
      shader.vertexShader = `
        attribute vec3 flap;
        attribute float wing;
        mat2 rollWing(float angle) {
          float c=cos(angle), s=sin(angle);
          return mat2(c,s,-s,c);
        }
      `+shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          float span=abs(position.x), side=sign(position.x);
          float angle=side*flap.x, wrist=side*(flap.y-flap.x);
          float joint=smoothstep(.295,.37,span);
          if(wing>.5) objectNormal.xy=rollWing(angle+wrist*joint)*objectNormal.xy;`)
        .replace('#include <begin_vertex>', `
          #include <begin_vertex>
          if(wing>.5) {
            vec2 pivot=vec2(.055*side,.023);
            vec2 elbow=vec2(.33*side,.058);
            transformed.xy=elbow+rollWing(joint*wrist)*(transformed.xy-elbow);
            transformed.xy=pivot+rollWing(angle)*(transformed.xy-pivot);
            float fold=flap.z*joint*(span-.295);
            transformed.z-=fold;
            transformed.x-=side*.37*fold;
          }`);
    };
    this.o=new THREE.Object3D();
    this.group=new THREE.InstancedMesh(geo,mat,this.flock.length);
    this.group.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.frustumCulled=false;
    scene.add(this.group);
  }

  bird() {
    const parts=[], white=0xf5f2e7, slate=0x9ca6ad, dark=0x212633;
    let wing = 0;
    const add=(g,color) => {
      const c=new THREE.Color(color), attr=g.attributes;
      g.setAttribute('wing',new THREE.BufferAttribute(new Float32Array(attr.position.count).fill(wing),1));
      const rgb=new Float32Array(attr.position.count*3);
      for(let i=0;i<rgb.length;i+=3) c.toArray(rgb,i);
      g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
      parts.push(g);
    };
    const oval=(x,y,z,a,b,c,color,turn=0,n=8) =>
      add(new THREE.SphereGeometry(1,n,6).scale(a,b,c).rotateX(turn).translate(x,y,z),color);
    const body = [
      [-.256,.014,.006,.003],[-.208,.013,.022,.021],[-.132,.008,.057,.048],
      [-.04,.006,.072,.068],[.036,.01,.073,.079],[.092,.014,.065,.074],
      [.146,.027,.05,.058],[.175,.054,.043,.045],[.203,.072,.048,.048],
      [.235,.071,.043,.044],[.258,.068,.035,.032],[.275,.062,.015,.022],
      [.28,.062,.002,.002]
    ];
    const shell=loft(body.map(([z,y,r,h]) => Array.from({length:15},(_,i) => {
      const a=i*Math.PI/7;
      return [r*Math.sin(a),y+h*Math.cos(a),z];
    })));
    add(shell,white);
    const rgb=shell.attributes.color, gray=new THREE.Color(slate);
    for(let i=0;i<rgb.count;i++) {
      const top=Math.min(i%15,14-i%15);
      if (top<3 && i<86) rgb.setXYZ(i,gray.r,gray.g,gray.b);
    }
    oval(0,.067,.293,.014,.012,.051,0xebad37,.063);
    oval(0,.059,.329,.012,.012,.016,0xe89a2b,.54);
    oval(0,.054,.321,.012,.006,.008,0xb64423);
    for (const s of [-1,1]) {
      wing=0;
      oval(s*.043,.079,.231,.005,.006,.007,0x211c14);
      oval(s*.024,-.032,-.182,.006,.007,.048,0xc38932,.28);
      wing=1;
      // Сечения крыла. Носок выпуклый, задняя кромка сходит на нет.
      const sections=[
        [.04,.024,.121,-.126], [.151,.051,.096,-.131], [.26,.053,.085,-.143],
        [.33,.058,.103,-.126], [.41,.053,.09,-.101], [.49,.035,.04,-.110],
        [.567,.015,-.012,-.123], [.636,-.01,-.07,-.139], [.703,-.043,-.161,-.166]
      ];
      for (let j=0;j<sections.length-1;j++) {
        const row = ([x,y,front,back]) => [[0,0],[.15,.082],[.4,.061],[1,-.05],[.45,-.03],[.15,-.029],[0,0]].map(
          ([k,h])=>[s*x,y+(front-back)*h,lerp(front,back,k)]);
        const g=loft([row(sections[j]),row(sections[j+1])]);
        add(g,j<6?slate:dark);
        if (j<6) {
          const attr=g.attributes.color, c=new THREE.Color(white);
          for (let i=0;i<attr.count;i++) if (i%7>=3 || i%7===0) attr.setXYZ(i,c.r,c.g,c.b);
        }
      }
      for(let i=0;i<5;i++) {
        const a=i/4, x=.485+a*.15, y=.025-a*.044;
        const tip=[s*(x+.088-.025*a),y-.034,-.154-a*.015];
        const pts=[[s*x,y,-.066],[s*(x+.035),y-.005,-.083]];
        add(loft([pts,[[tip[0]-.018*s,tip[1],tip[2]],[tip[0],tip[1],tip[2]-.003]]]),i?dark:slate);
      }
      wing=0;
      for(let j=0;j<3;j++) {
        const x=s*j*.027;
        add(loft([[[0,.013,-.118],[s*.048,.013,-.117]],
          [[x,.023,-.302],[x+s*.031,.018,-.302+.009*j]]]),white);
      }
    }
    return THREE.mergeGeometries(parts);
  }

  update(t,boat,eye) {
    const o=this.o;
    let n=0;
    for (let i=0;i<this.flock.length;i++) {
      const f=this.flock[i], a=t*f.rate+f.phase, u=Math.cos(a), v=Math.sin(a);
      const x=f.x+f.r*u, z=f.z+f.w*v+f.slope*f.r*u;
      const vx=-f.r*v*f.rate, vz=f.w*u*f.rate+f.slope*vx;
      const distance=eye ? Math.hypot(x-eye.x,z-eye.z,f.h-eye.y) : 0;
      if(distance>310) continue;
      const d=Math.hypot(x-boat.x,z-boat.z);
      const rise=1-smooth(8,44,d);
      const h=f.h+2.03*Math.sin(a*1.61+f.phase)+.83*Math.sin(t*.57+f.phase);
      const y=h+9.4*rise;
      const dz=clamp((d-8)/36,0,1);
      const ascent=-9.4*6*dz*(1-dz)*((x-boat.x)*vx+(z-boat.z)*vz)/(36*Math.max(d,1));
      const wind=windAt(x,z,t);
      const speed=Math.hypot(vx,vz), bank=Math.atan2(f.w*f.r*f.rate**3,speed*G);
      const pitch=-Math.atan2(ascent+3.27*f.rate*Math.cos(a*1.61+f.phase)+.47*Math.cos(t*.57+f.phase),speed);
      const phase=t*f.beat+3*f.phase;
      const effort=smooth(.6,.93,Math.cos(t*.84+f.phase*5)+.095*Math.sin(2.5*a));
      const shoulder=.071+.048*v+.54*effort*Math.sin(phase);
      const wrist=.012+.062*v+.78*effort*Math.sin(phase-.83);
      const fold=effort*.139*(1+Math.cos(phase));
      this.pose.setXYZ(n,shoulder,wrist,fold);
      o.scale.setScalar(f.scale*(1-smooth(242,311,distance)));
      o.position.set(x,y+.019*effort*Math.sin(phase-1.6),z);
      o.rotation.set(pitch,Math.atan2(vx-.17*wind.x,vz-.17*wind.z),clamp(bank,-.79,.79),'YXZ');
      o.updateMatrix(); this.group.setMatrixAt(n++,o.matrix);
    }
    this.group.count=n;
    this.group.instanceMatrix.needsUpdate=this.pose.needsUpdate=true;
  }
}

// Берём те же треугольники, которые видит игрок. В отличие от проверки
// высоты это оставляет камере проход под навесами и сводами гротов.
class CoastCamera {
  constructor(meshes) {
    this.cells = new Map();
    for (const m of meshes) {
      if (!m.isMesh || m.isInstancedMesh || m.position.lengthSq()) continue;
      const p = m.geometry.attributes.position, ix = m.geometry.index;
      const n = ix ? ix.count : p.count;
      // Исходные вершины общие с отрисовкой, в сетке храним номера граней.
      for (let i=0; i<n; i+=3) {
        const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i+1) : i+1, c = ix ? ix.getX(i+2) : i+2;
        const ax=p.getX(a), bx=p.getX(b), cx=p.getX(c);
        const ay=p.getY(a), by=p.getY(b), cy=p.getY(c);
        const az=p.getZ(a), bz=p.getZ(b), cz=p.getZ(c);
        if (Math.max(ay,by,cy)<-1) continue;
        const left=Math.floor(Math.min(ax,bx,cx)/10), right=Math.floor(Math.max(ax,bx,cx)/10);
        const base=Math.floor(Math.min(ay,by,cy)/10), top=Math.floor(Math.max(ay,by,cy)/10);
        const back=Math.floor(Math.min(az,bz,cz)/10), front=Math.floor(Math.max(az,bz,cz)/10);
        for (let x=left; x<=right; x++) for (let z=back; z<=front; z++) for (let y=base; y<=top; y++) {
          const key = (x*512+z)*64+y;
          let block = this.cells.get(key);
          if (!block || block.mesh!==m) {
            block = {mesh:m, p, ix, faces:[], next:block};
            this.cells.set(key,block);
          }
          block.faces.push(i);
        }
      }
    }
    for (const head of this.cells.values()) {
      for (let t=head; t; t=t.next) t.faces = new Uint32Array(t.faces);
    }
    this.ray = new THREE.Ray();
    this.v = Array.from({length:7},()=>new THREE.Vector3());
  }
  // Длина движения свободной камеры за кадр обычно меньше метра.
  // Для орбиты проверяем весь отрезок от яхты до камеры.
  sweep(start,end,slide=false) {
    const [a,b,c,hit,normal,rest,from] = this.v, ray = this.ray;
    const d = ray.direction.subVectors(end,start), len = d.length();
    if (len<1e-6) return;
    d.divideScalar(len); ray.origin.copy(start);
    let first = len+.52;
    const last = ray.at(first,hit);
    const x0=Math.floor(start.x/10), x1=Math.floor(last.x/10);
    const z0=Math.floor(start.z/10), z1=Math.floor(last.z/10);
    const y0=Math.floor(start.y/10), y1=Math.floor(last.y/10);
    for (let x=Math.min(x0,x1);x<=Math.max(x0,x1);x++) {
      for (let z=Math.min(z0,z1);z<=Math.max(z0,z1);z++) {
        for (let y=Math.min(y0,y1);y<=Math.max(y0,y1);y++) {
          for (let chunk=this.cells.get((x*512+z)*64+y);chunk;chunk=chunk.next) {
            const {p,ix,faces} = chunk;
            for (let j=0; j<faces.length; j++) {
              const i = faces[j];
              a.fromBufferAttribute(p,ix?ix.getX(i):i);
              b.fromBufferAttribute(p,ix?ix.getX(i+1):i+1);
              c.fromBufferAttribute(p,ix?ix.getX(i+2):i+2);
              if (!ray.intersectTriangle(a,b,c,false,hit)) continue;
              const t = start.distanceTo(hit);
              if (t>=first) continue;
              first = t;
              normal.crossVectors(b.sub(a),c.sub(a)).normalize();
            }
          }
        }
      }
    }
    if (first>=len+.52) return;
    ray.at(Math.max(0,first-.52),hit);
    // Вдоль фасада можно продолжать лететь или набирать высоту.
    if (slide) {
      rest.subVectors(end,hit).addScaledVector(normal,-normal.dot(rest));
      from.copy(hit);
      end.copy(from).add(rest);
      this.sweep(from,end);
    } else end.copy(hit);
  }
}

// Две швартовные бочки с наветренной стороны. Длина тросов следует
// за движением палубных уток относительно поверхности воды.
class Berth {
  constructor(scene) {
    const enamel = new THREE.MeshStandardMaterial({ color:0xf9eed5, roughness:.47 });
    const trim = new THREE.MeshStandardMaterial({ color:0x2d6391, roughness:.62 });
    const metal = new THREE.MeshStandardMaterial({ color:0x736d5d, roughness:.37, metalness:.6 });
    const hemp = new THREE.MeshStandardMaterial({ color:0xbda179, roughness:.89 });
    const {x,z,psi} = BON.berth, u = Math.sin(psi), v = Math.cos(psi);
    this.lines = [];
    for (const sign of [-1,1]) {
      const g = new THREE.Group();
      const mesh = (geo, mat, y) => {
        const part = new THREE.Mesh(geo,mat);
        part.position.y = y; g.add(part); return part;
      };
      mesh(new THREE.CylinderGeometry(.39,.46,.54,24),enamel,.068);
      mesh(new THREE.CylinderGeometry(.46,.46,.13,24),trim,.13);
      mesh(new THREE.CylinderGeometry(.27,.39,.09,24),enamel,.375);
      mesh(new THREE.TorusGeometry(.09,.023,8,18),metal,.5);
      g.position.set(x+sign*u*7.9-4.1*v,0,z-sign*v*7.9-4.1*u);
      const segments = new THREE.Group(), rod = new THREE.CylinderGeometry(.021,.021,1,6);
      for (let i=0; i<7; i++) segments.add(new THREE.Mesh(rod,hemp));
      scene.add(g,segments);
      this.lines.push({g,sign,cleat:new THREE.Vector3(...(sign>0 ? [-.26,1.08,-3.39] : [-.79,.8,3.37])),segments});
    }
    this.progress = 0;
    this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.last = new THREE.Vector3();
  }
  update(t,sim,boat,dt) {
    this.progress = clamp(this.progress + (sim.mooring ? dt*.36 : -dt*.82),0,1);
    const {a,b,last} = this;
    for (const {g,sign,cleat,segments} of this.lines) {
      const p = g.position;
      p.y = waveH(p.x,p.z,t);
      g.rotation.x = .064*Math.sin(p.x+t*1.54);
      const paid = smooth(0, .74, this.progress - (sign>0 ? 0 : .26));
      segments.visible = paid>0;
      if (!segments.visible) continue;
      a.copy(cleat).applyMatrix4(boat.g.matrixWorld); last.copy(a);
      for (let i=0; i<segments.children.length; i++) {
        const f = (i+1)/segments.children.length * paid;
        b.copy(a).lerp(p,f);
        b.y += .5*f - 1.24*f*(1-f);
        boat.span(segments.children[i],last,b);
        last.copy(b);
      }
    }
  }
}
