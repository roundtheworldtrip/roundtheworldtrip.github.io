// Обе камеры движутся в осях корпуса. При качке фильтруем поворот,
// но точка наблюдения остаётся на яхте даже во время быстрого поворота.
'use strict';
class Onboard {
  constructor(game) {
    this.g = game;
    this.eye = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.flat = new THREE.Quaternion();
    this.ray = new THREE.Raycaster(); this.ray.layers.enable(1);
    this.pointer = new THREE.Vector2();
    this.walk = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.depth = this.progress = this.seated = this.yaw = this.pitch = this.autoYaw = this.autoPitch = 0;
    this.reset();
  }
  reset() {
    this.turn = this.tilt = 0;
    this.zoom = 76;
  }
  drag(x, y) {
    if (this.g.view === 'cabin' && (this.progress < 1 || this.leaving)) return;
    this.turn -= x * .0046;
    this.tilt = clamp(this.tilt - y * .0043, -1.32, 1.53);
  }
  // Камера в глазах того, кто на шкотах. Сергей видит себя без головы, игрок только свои руки.
  face(first, c = this.g.boat.crew) {
    const g = this.g, own = g.boat.cast?.me === (c.host || c);
    c.bare = first && own;
    if (c.man) { c.mask(first ? own ? 1 : 2 : 0); if (own) { const t = c.tug.k; c.man.cut.value.set(lerp(FADE[1][0], .50, t), lerp(FADE[1][1], .78, t)); } }
    else c.head.visible = !first;
  }
  mode(view, from) {
    const g = this.g, b = g.boat;
    this.transition = null; if (this.sunk) this.under(false);
    b.me.g.visible = true;
    if (view === 'crew' || view === 'fp' || view === 'cabin') {
      this.reset();
      this.yaw = this.pitch = 0;
    }
    if (view === 'cabin') {
      if (!this.room) this.room = new Saloon(g);
      this.previous = from;
      this.who = { fp: 'me', crew: 'crew' }[from];      // чьими глазами смотрели до спуска
      if (from === 'fp' || from === 'crew') this.startTransition(1.02, .56);
      this.leaving = false; this.progress = this.aside = this.depth = 0;
      this.walk.set(0, .92, .545);
      this.velocity.set(0, 0, 0);
      this.seat = this.seated = 0;
      this.room.root.visible = true;
      b.shell.visible = false;
      this.lockedHere = g.lockPsi == null && !g.passage && !g.sim.mooring;
      if (this.lockedHere) g.setLock(true);
      this.course = g.lockPsi;
      $('chart').hidden = true;
      $('sofa').textContent = 'Сесть за стол';
      g.label('vCabin', 'На палубу');
      this.hint = true;
    } else if (from === 'cabin') {
      if (this.leaving && (view === 'fp' || view === 'crew')) this.startTransition(.97, .56);
      this.room.root.visible = false;
      b.crew.g.visible = b.crew.smoke.visible = g.spray.pts.visible = true;
      b.shell.visible = b.boards.visible = true;
      b.boards.position.y = b.slider.position.z = this.depth = this.progress = 0;
      if (this.lockedHere && g.lockPsi === this.course && !g.passage && !g.sim.mooring) g.setLock(false);
      g.label('vCabin', 'В кают-компанию');
      $('say').classList.remove('on');
    }
    if (g.eyes === undefined) this.face(view === 'crew');
  }
  // Обе позы сохраняем относительно яхты. При переходе через кокпит
  // камера делает небольшую дугу над столом, даже на ходу и при крене.
  startTransition(duration, arc = .35) {
    const { cam, boat } = this.g;
    this.transition = {
      p: boat.g.worldToLocal(cam.position.clone()),
      q: boat.g.quaternion.clone().invert().multiply(cam.quaternion),
      fov:cam.fov, elapsed:0, duration, arc
    };
  }
  blend(dt) {
    const a = this.transition;
    if (!a) return;
    const { cam, boat } = this.g;
    a.elapsed += dt;
    const k = smooth(0, a.duration, a.elapsed);
    const pos = this.dir.copy(a.p);
    pos.y += a.arc * k;
    cam.position.lerp(pos.applyMatrix4(boat.g.matrixWorld), 1-k);
    cam.quaternion.slerp(this.flat.copy(boat.g.quaternion).multiply(a.q), 1-k);
    cam.fov = lerp(a.fov, cam.fov, k);
    if (k === 1) this.transition = null;
  }
  hatch() {
    if (this.g.view !== 'cabin') this.g.setView('cabin');
    else {
      this.leaving = !this.leaving;
      if (this.leaving) {
        this.seat = 0;
        this.yaw = wrapPi(this.yaw);
        this.reset();
        $('sofa').textContent = 'Сесть за стол';
        $('chart').hidden = true;
        this.g.releaseInput();
      }
    }
  }
  sit(side) {
    if (this.progress < 1 || this.leaving) return;
    this.seat = this.seat ? 0 : side || (this.walk.x > 0 ? 1 : -1);
    this.reset();
    this.velocity.set(0, 0, 0);
    $('sofa').textContent = this.seat ? 'Встать' : 'Сесть за стол';
  }
  hit(x, y) {
    const g = this.g;
    if (g.paused || g.framed || g.view === 'menu') return;
    this.pointer.set(2 * x / innerWidth - 1, 1 - 2 * y / innerHeight);
    const ray = this.ray;
    ray.setFromCamera(this.pointer, g.cam);
    if (g.view === 'cabin') {
      if (this.progress < 1 || this.leaving) return;
      const hit = ray.intersectObjects(this.room.targets, false)[0];
      if (!hit) return;
      const { action } = hit.object.userData;
      if (action === 'map') $('bMap').click();
      else if (action === 'deck') this.hatch();
      else this.sit(action);
    } else {
      // Не открываем люк через корпус, если кликнули снаружи.
      const p = g.boat.g.worldToLocal(this.dir.copy(g.cam.position));
      if (p.z > 1 && p.z < 4.2 && Math.abs(p.x) < 1.35 && ray.intersectObject(g.boat.boards)[0]) this.hatch();
    }
  }
  // Тот, чьими глазами смотрим, сам спустился вниз: показываем настоящую кают-компанию вместо проёма.
  under(v) {
    const b = this.g.boat; if (v !== !!this.sunk) { this.sunk = v; if (v && !this.room) this.room = new Saloon(this.g); if (this.room) this.room.root.visible = v; b.shell.visible = !v; }
    if (v) { this.room.update(this.g); Galley.hatch(b, 0); }
  }
  crew(dt) {
    const g = this.g, c = g.boat.me.out && g.eyes === 'helm' ? g.boat.me.mate : g.boat.crew, m = c.man, C = g.cam, own = g.boat.cast?.me === (c.host || c), galley = c.galley;
    this.face(true, c);
    const v = this.dir, eye = this.eye;
    if (m) {
      eye.copy(m.eyeCenter).sub(m.p0.Head).applyQuaternion(m.D.Head).add(m.P.Head).applyMatrix4(c.g.matrix);
      v.set(m.gaze.x * .65, m.gaze.y * .65, 1).applyQuaternion(m.D.Head);
    } else {
      eye.copy(c.hp);
      v.set(0, 0, 1);
    }
    v.applyQuaternion(c.g.quaternion).normalize();
    this.under(!!galley?.on && galley.down > .45 && eye.y < (this.sunk ? 1.47 : 1.39));
    // Не повторяем каждый кивок и движение зрачков. На манёвре переводим
    // взгляд к рабочей руке, на подаче — к чаше бокала.
    let yaw = Math.atan2(-v.x, -v.z), pitch = clamp(Math.asin(v.y) - (own ? .07 : .23), own ? -.36 : -.75, .12);
    const line = c.line;
    if (c.sipClose) pitch = lerp(pitch, Math.max(pitch, -.055), c.sipClose);
    if (line && c.wk > 0) {
      const t = smooth(.25, .92, c.wk);
      v.set(line.wx, line.y0 + .14, line.wz + .06);
      if (c.heave && line.pull) v.lerp(line.pull(this.rope || (this.rope = new THREE.Vector3()), .75), (own ? .5 : .6) * c.heave);
      if (c.release) v.lerp(line.leverTip(this.rope || (this.rope = new THREE.Vector3())), .7 * smooth(0, 1, c.release));
      v.sub(eye);
      yaw += wrapPi(Math.atan2(-v.x, -v.z) - yaw) * t;
      pitch = lerp(pitch, Math.atan2(v.y, Math.hypot(v.x, v.z)) + .07, t);
    } else if (galley?.on) {      // спускается за вином или готовит: смотрим, куда идём и что берём
      const G = galley, t = .9 * G.see; v.copy(G.focus).sub(eye); yaw += wrapPi(Math.atan2(-v.x, -v.z) - yaw) * t; pitch = lerp(pitch, Math.atan2(v.y, Math.hypot(v.x, v.z)) + .10, t);
    } else if (c.tug?.k) {                // подбирает шкот с места: смотрим на свои руки и верёвку
      const T = c.tug, t = (own ? .85 : .6) * T.k; v.copy(T.far).lerp(T.edge, .5).sub(eye);
      yaw += wrapPi(Math.atan2(-v.x, -v.z) - yaw) * t; pitch = lerp(pitch, Math.atan2(v.y, Math.hypot(v.x, v.z)) + .06, t);
    } else if (c.clock % 50 >= 40) {
      const f = c.clock % 10, t = smooth(1.05, 2.67, f) * (1 - smooth(5.55, 7.1, f)) * c.fr;
      if (c.forMe) v.copy(MINE);
      else v.copy(c.mug.position).applyMatrix4(c.seat.matrix);
      v.y += MUG.h + .04;
      v.sub(eye);
      yaw += wrapPi(Math.atan2(-v.x, -v.z) - yaw) * t;
      pitch = lerp(pitch, Math.atan2(v.y, Math.hypot(v.x, v.z)), t);
    }
    const eat = c.eat, dine = eat?.meal && !(c.wk > 0) ? smooth(0, 1, eat.k) * (own ? .92 : .5) * (1 - .35 * eat.near) : 0;
    if (dine) {                           // за едой смотрим в тарелку, а когда прибор у рта, чуть выше
      v.set(eat.side * PLACE.x, TBL.y + .05, TBL.z + PLACE.z).sub(eye);
      yaw += wrapPi(Math.atan2(-v.x, -v.z) - yaw) * dine; pitch = lerp(pitch, Math.atan2(v.y, Math.hypot(v.x, v.z)) + (own ? .30 : .12), dine);
    }
    const ease = g.snap ? 1 : 1 - Math.exp(-dt * 5.4);
    this.autoYaw = g.snap ? yaw : this.autoYaw + clamp(wrapPi(yaw - this.autoYaw) * ease, -dt * 3.2, dt * 3.2);
    this.autoPitch = g.snap ? pitch : lerp(this.autoPitch, pitch, ease);
    this.look(dt);
    this.flat.setFromEuler(this.euler.set(0, -g.sim.psi, 0, 'YXZ'));
    // Свои руки уходят за край кадра: вниз смотрим не отвесно, а глаза чуть впереди плеч.
    const back = (c.near || 0) * (1 - .8 * dine);       // над тарелкой камеру назад не уводим: в кадр попала бы своя рубашка
    const tip = clamp(this.pitch + this.autoPitch, own ? lerp(-.66, -.84, Math.max(c.wk, dine)) : -1.43, 1.34), lean = own ? .09 * smooth(.2, .66, -tip) * (1 - c.wk) * (1 - back) : 0;
    C.quaternion.copy(g.boat.g.quaternion).slerp(this.flat, .63);
    C.quaternion.multiply(this.flat.setFromEuler(this.euler.set(tip, this.yaw + this.autoYaw, 0)));
    // Пальцы и край кружки подходят вплотную к губам. Отступаем по оси
    // головы, а не по направлению взгляда на шкот или на собеседника.
    if (back) {
      if (m) v.set(0, 0, -1).applyQuaternion(m.D.Head).applyQuaternion(c.g.quaternion);
      else v.set(Math.sin(yaw), 0, Math.cos(yaw));
      eye.addScaledVector(v, (.105 - .030 * (c.sipClose || 0)) * back);
      eye.y += .012 * back;
    }
    if (lean) { const f = c.g.rotation.y; eye.x += Math.sin(f) * lean; eye.z += Math.cos(f) * lean; }
    if (own && c.tug.k) { v.set(-Math.sin(yaw), -.25, -Math.cos(yaw)); eye.addScaledVector(v, .13 * c.tug.k); }      // тянет сидя: в кадре только кисть и предплечье
    C.position.copy(eye).applyMatrix4(g.boat.g.matrixWorld); this.at = eye.y;
    C.near = lerp(.036, .018, c.near || 0);
    // В портретной ориентации оставляем в кадре обе руки. Явное
    // приближение пальцами по-прежнему управляет углом обзора.
    const fov = this.zoom + 13 * smooth(1, .52, C.aspect) * smooth(42, 76, this.zoom);
    C.fov = g.snap ? fov : lerp(C.fov, fov, 1 - Math.exp(-dt * 12));
    g.snap = false;
  }
  look(dt) {
    const k = 1 - Math.exp(-dt * 14);
    const speed = this.g.view === 'cabin' && this.leaving ? 3.8 : 6.8;
    this.yaw += clamp(wrapPi(this.turn - this.yaw) * k, -speed * dt, speed * dt);
    this.pitch += clamp((this.tilt - this.pitch) * k, -speed * dt, speed * dt);
  }
  move(dt) {
    const p = this.walk, keys = this.g.keys, v = this.velocity;
    const held = (a, b) => keys[a] || keys[b] ? 1 : 0;
    const x = held('KeyD','ArrowRight') - held('KeyA','ArrowLeft');
    const z = held('KeyS','ArrowDown') - held('KeyW','ArrowUp');
    if ((x || z) && this.seat) this.sit();
    if (this.seat || this.seated > 0) return;
    const target = this.dir.set(x, 0, z).clampLength(0, 1).multiplyScalar(.73);
    target.applyEuler(this.euler.set(0, this.yaw, 0));
    v.lerp(target, 1 - Math.exp(-dt * 11));
    // Проходы с двух сторон от стола. Скользим вдоль препятствия.
    const nx = clamp(p.x + dt * v.x, -.446, .446);
    // У камбуза оставляем запас до края тумбы и поручней.
    if (p.z >= -.14 || Math.abs(nx) > .305) p.x = p.z > .19 ? clamp(nx, -.324, .324) : nx;
    const nz = clamp(p.z + dt * v.z, -.925, .58);
    if ((nz >= -.14 || Math.abs(p.x) > .305) && (nz < .19 || Math.abs(p.x) <= .324)) p.z = nz;
  }
  // Игрок на трапе или под люком: Сергей подождёт, а потом попросит посторониться.
  inWay(dt) {
    const way = this.g.view === 'cabin' && (this.progress < 1 || this.leaving || this.walk.z > .06 && !this.seat);
    if (way && this.progress === 1 && !this.leaving && (this.held = (this.held || 0) + dt) > 2) this.walk.z -= dt * .45;
    if (!way) this.held = 0; return way;
  }
  cabin(dt) {
    const g = this.g, C = g.cam, b = g.boat, p = this.walk;
    this.look(dt);
    // Если трап занят, сперва пропускаем человека с посудой.
    // Держим камеру у края проёма, пока он завершает шаг.
    const galley = b.galley;
    const crossing = galley?.on && galley.down > .01 && galley.down < .998;
    this.seated = clamp(this.seated + (this.seat ? dt : -dt) / .95, 0, 1);
    if (this.seat) this.bench = this.seat;
    if (this.leaving) {
      // Сначала проходим по проходу к трапу, затем поднимаемся.
      if (this.seated === 0) {
        p.z += clamp(.545 - p.z, -dt * 1.35, dt * 1.35);
        if (p.z >= -.13) p.x -= clamp(p.x, -dt * 1.25, dt * 1.25);
        if (p.z >= .545 && Math.abs(p.x) < .001 && (!crossing || this.progress < .98))
          this.progress -= dt / 2.16;
      }
      if (this.progress <= 0) {
        g.setView(this.previous);
        g.camera(dt, true);
        return;
      }
    } else {
      const limit = crossing && this.progress <= .25 ? Math.max(this.progress, .2) : 1;
      this.progress = Math.min(limit, this.progress + dt / 2.28);
      if (this.progress === 1) {
        if (this.hint) {
          this.hint = false;
          g.say(matchMedia('(pointer:coarse)').matches ? 'Проведите для осмотра. Коснитесь дивана или карты' : 'WASD — пройти · X — сесть · J — на палубу');
        }
        this.move(dt);
      }
    }
    const t = this.progress, down = this.depth = smooth(.28, 1, t);
    // Если начали от глаз матроса, показываем его снова после спуска.
    // От штурвала обходим его плечо со свободной стороны люка.
    const gone = this.who && (b.cast ? b.cast[this.who] : b[this.who]);
    b.crew.g.visible = b.crew.smoke.visible = gone !== b.crew || t > .87;
    b.me.g.visible = gone !== b.me || t > .72;
    g.spray.pts.visible = false;
    if (b.galley) Galley.hatch(b, t);
    else {
      b.slider.position.z = -HATCH.slide * smooth(.09, .43, t); b.boards.position.y = -.78 * smooth(.095, .39, t); b.boards.visible = t < .39;
    }
    // Сергей готовит у плиты: проходим у него за спиной и не идём сквозь него.
    const cooking = !!b.galley?.on && b.galley.down > .5;
    this.aside = clamp((this.aside || 0) + (cooking ? dt : -dt) / .5, 0, 1);
    const sit = smooth(0, 1, this.seated), side = this.bench || 1;
    this.eye.copy(p).lerp(this.dir.set(side * .526, 1.014, -.46), sit);
    this.eye.y += .026 * Math.sin(sit * Math.PI);
    if (this.aside) { const near = smooth(.02, .22, p.z) * smooth(0, 1, this.aside) * (1 - sit); this.eye.x = lerp(this.eye.x, Math.max(this.eye.x, .215), near); }
    // Сначала наклоняемся над открытым люком, затем спускаемся.
    // На каждой ступени нога принимает вес и ненадолго гасит движение.
    const through = smooth(.19, .91, t);
    const pace = down - .013 * Math.sin(8 * Math.PI * down);
    this.eye.z = lerp(1.304, this.eye.z, through);
    this.eye.x *= through;
    this.eye.y = lerp(1.582, this.eye.y, pace);
    const sway = Math.sin(Math.PI * down);
    this.eye.x += .018 * sway * Math.sin(4 * Math.PI * down);
    const around = smooth(.18, .86, b.crew.wk) * (1 - smooth(.03, .52, down));
    this.eye.x -= .251 * around * b.crew.wl;
    this.eye.z -= .055 * sway;
    C.position.copy(this.eye).applyMatrix4(b.g.matrixWorld);
    const pitch = lerp(-.55, this.pitch - .262 - sit * .205, down) - .105 * sway;
    const bearing = (this.yaw + sit * side * 1.49) * down - .30 * around * b.crew.wl;
    C.quaternion.copy(b.g.quaternion).multiply(this.flat.setFromEuler(
      this.euler.set(clamp(pitch, -1.44, 1.32), bearing, 0)));
    C.fov = lerp(78, this.zoom + (C.aspect < 1 ? 12 : 0), down);
    C.near = .016;
    this.room.update(g, dt);
    g.snap = false;
  }
}
