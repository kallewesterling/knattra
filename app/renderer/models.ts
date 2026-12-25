// A contact sheet of every model, for looking at while drawing them (npm run models).
import * as animals from './world/animals';
import * as things from './world/things';
import { Stage } from './world/stage';
import { put } from './world/kit';

const page = Number(new URLSearchParams(location.search).get('page') ?? 0);
const { MODELS, ...vehicles } = things;
const all = [...Object.values(animals), ...Object.values(vehicles), ...Object.values(MODELS)]
  .filter((make, i, list) => list.indexOf(make) === i) as (() => import('./world/rig').Rig)[];
const stage = new Stage(document.querySelector('canvas')!);
all.slice(page * 15, page * 15 + 15).forEach((make, i) => {
  stage.scene.add(put(make().root, [((i % 5) - 2) * 3.9, 6.3 - Math.floor(i / 5) * 3.6, -Math.floor(i / 5) * 0.2], [0.0, 0.25, 0]));
});
stage.camera.position.set(0, 5.5, 22);
stage.camera.lookAt(0, 3.9, 0);
const loop = (): void => { stage.render(0.016); requestAnimationFrame(loop); };
loop();
document.title = `${all.length}`;
