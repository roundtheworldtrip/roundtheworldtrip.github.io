// Минимальная сцена для проверки движения на тех же скелетах, что в браузере.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const standalone = process.argv.includes('--standalone');
const coat = process.argv.includes('--cold') ? 'cold' : process.argv.includes('--rain') ? 'rain' : 'model';
const ctx = vm.createContext({ atob, console, AbortController, Image: class {} });
ctx.self = ctx;
for (const name of ['three', 'world', 'physics', 'talk', 'acts', 'moves', 'face', 'man',
  'sailor-' + coat, 'player-' + coat, 'deck', 'crew', 'skipper', 'boat', 'lines', 'tug',
  'food', 'fare', 'galley', 'meal', 'sky', 'onboard', 'swap', 'watch', 'game']) {
  const dir = standalone ? name === 'three' ? 'game/lib' : 'game/js' : 'js/game';
  const source = fs.readFileSync(path.join(__dirname, '..', dir, name + '.js'), 'utf8');
  // В /game/ за объявлением Game идёт запуск браузерного интерфейса.
  const code = name === 'game' ? source.split('\nlet game;')[0] : source;
  vm.runInContext(code, ctx, { filename: name });
}
if (!standalone) {
  for (const name of ['day', 'trip']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8'), ctx);
}
if (coat !== 'model') {
  ctx.SAILOR = ctx['SAILOR_' + coat.toUpperCase()];
  ctx.PLAYER = ctx['PLAYER_' + coat.toUpperCase()];
}
const scene = vm.runInContext(`
  canvasTex = () => new THREE.Texture();
  Math.random = rng(918);
  const scene = new THREE.Scene(), b = Object.create(BoatModel.prototype);
  for (const part of ['g', 'boards', 'slider', 'shell']) b[part] = new THREE.Group();
  scene.add(b.g);
  b.M = new Proxy({}, {get: (o, k) => o[k] || (o[k] = new THREE.MeshStandardMaterial())});
  const c = b.crew = new Crew(b), m = b.me = new Skipper(b), s = new BoatSim();
  s.reset(0, -90, 207 * RAD); s.awa = -1; s.aws = 5;
  b.cast = {crew:c, me:m};
  const g = {sim:s, view:'orb', side:-1, look:{p:0, y:0}, boat:b, me:m};
  g.main = new Line(g, 1, [0x112288]); g.jibR = new Line(g, -1, [0xdd3311]);
  while (!Fare.warm()) {}
  const d = g.dining = new Dining(b);
  d.auto = false;
  ({ b,c,m,d,g,T:THREE,BITE,TBL,TOP,WHEEL,HATCH,Acts,Game,Swap,Watch,Onboard,
     camera: typeof Trip === 'undefined' ? Game.prototype.camera : Trip.prototype.camera });
`, ctx);

module.exports = { ...scene, coat, Day: standalone ? null : vm.runInContext('Day', ctx) };
