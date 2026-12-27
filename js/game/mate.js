// Рулевой, который сел за столик, сам работает со шкотом своего борта: встаёт к ближней лебёдке, крутит её, открывает стопор
// и возвращается на место. Второй в это время сидит у своего борта. Движения те же, что у матроса, поэтому здесь тот же Crew,
// только без своего тела и посуды: тело, руки, сигарету и лицо он берёт у рулевого и потом отдаёт обратно.
'use strict';
const LEND = ['g', 'man', 'life', 'face', 'acts', 'hips', 'torso', 'neck', 'head', 'eyes', 'lids', 'lip', 'cap', 'rib', 'arm', 'leg', 'hp', 'sees', 'cig', 'coal', 'smoke', 'sm'];
class Mate extends Crew {
  constructor(boat, me) {
    const b = Object.create(boat, { cleared: { value: true, writable: true }, galley: { value: null, writable: true } });
    b.host = me; super(b); this.host = me; b.crew = this;
    // За столом для него никто ничего не ждёт: ни налить, ни пропустить на другую скамью.
    b.me = { act: null, sp: 1, dn: 1, sit: true, has: false, level: 0, hp: boat.crew.hp };
  }
  body() { this.borrow(this.b.host); }
  borrow(me) { for (const k of LEND) this[k] = me[k]; }
  table() { }
  holder() { }
  cigarette() { this.sk = 0; this.puffT = 0; }
  drink() {                               // своей посуды нет: стакан остаётся на столике
    const V = THREE.Vector3; for (const k of ['mug', 'bot', 'jet']) { this[k] = new THREE.Group(); this[k].visible = false; this.seat.add(this[k]); }
    this.my = { g: this.mug, update() { } }; this.vertical = new V(); this.seatQ = new THREE.Quaternion();
  }
  // Встаёт с места: поза за столиком плавно переходит в позу того, кто идёт к лебёдке.
  start(l, side) {
    const me = this.host, was = me.freeze(LENT); this.borrow(me); this.b.me.hp = me.b.crew.hp; this.lines = me.b.crew.lines;
    this.k = this.side = side; this.wl = l.side; this.line = l; this.job = this.lastGrip = null; this.none = 1;
    for (const k of ['wk', 'fr', 'hq', 'hz', 'crank', 'heave', 'release', 'press', 'far', 'over', 'clock', 'dir', 'wait', 'linger']) this[k] = 0;
    this.hw.forEach(v => v.set(0, 0, 0)); this.hc = [0, 0]; this.bare = false; this.quiet = me.quiet;
    this.smokes = me.smokes; this.lit = me.lit; this.mix = was; was.hand = true; me.man.shown = null;
  }
  get home() { return !this.mix && !this.want && this.wk <= 0 && !this.tug.on; }
}
const LENT = .85;                         // за сколько секунд одна поза переходит в другую
