export async function createTracker() {
  const {FilesetResolver,HandLandmarker}=await import('../../../vendor/vision_bundle.mjs');
  const assets=new URL('../../../vendor/',import.meta.url);
  const wasm=await FilesetResolver.forVisionTasks(new URL('wasm',assets).href);
  return HandLandmarker.createFromOptions(wasm,{
    baseOptions:{modelAssetPath:new URL('hand_landmarker.task',assets).href},
    runningMode:'VIDEO',numHands:2
  });
}
export function track(video,model,onFrame,onError) {
  let frame,last=-1,lastAt=-Infinity;
  function tick(now) {
    try {
      if(video.readyState>=2 && video.currentTime!==last && now-lastAt>=42) {
        last=video.currentTime; lastAt=now;
        onFrame(model.detectForVideo(video,performance.now()),now);
      }
      frame=requestAnimationFrame(tick);
    } catch(error){onError(error);}
  }
  frame=requestAnimationFrame(tick);
  return ()=>cancelAnimationFrame(frame);
}
