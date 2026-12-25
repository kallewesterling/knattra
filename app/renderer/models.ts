// A contact sheet of every picture in Ord, moving, for looking at while drawing them (npm run models).
// ?page=1 is the next fifteen, ?only=orm,al shows just those, ?t=3 stops the movement there.
import { Actor } from './world/actor';
import { Stage } from './world/stage';
import { MODELS } from './world/words';

const query = new URLSearchParams(location.search);
const page = Number(query.get('page') ?? 0), only = query.get('only')?.split(','), stop = query.get('t');
const names = Object.keys(MODELS).filter((id) => id.startsWith('ord-')).filter((id) => !only || only.includes(id.slice(4)));
const stage = new Stage(document.querySelector('canvas')!);
const actors = names.slice(page * 15, page * 15 + 15).map((id, i) => {
  const actor = new Actor(MODELS[id]!()).at(((i % 5) - 2) * 3.9, 6.3 - Math.floor(i / 5) * 3.6, -Math.floor(i / 5) * 0.2, 0.15);
  actor.playful = true;
  stage.scene.add(actor.rig.root);
  return actor;
});
const few = only !== undefined && names.length <= 5;
stage.camera.position.set(0, few ? 8 : 5.5, few ? 13 : 22);
stage.camera.lookAt(0, few ? 7.3 : 3.9, 0);
const step = (dt: number): void => actors.forEach((actor) => actor.update(dt));
if (stop !== null) for (let t = 0; t < Number(stop); t += 0.02) step(0.02);
const loop = (): void => {
  if (stop === null) step(0.016);
  stage.render(0.016, true);
  requestAnimationFrame(loop);
};
loop();
document.title = `${names.length}`;
