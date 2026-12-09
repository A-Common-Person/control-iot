export async function openCamera(video) {
  if(!navigator.mediaDevices?.getUserMedia) throw Error('Abre la aplicación en localhost o HTTPS para acceder a la cámara.');
  let stream;
  try {
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'user'}},audio:false});
  } catch(error) {
    const reasons={
      NotAllowedError:'Permiso de cámara bloqueado. Abre los permisos del sitio junto a la dirección y permite Cámara.',
      NotReadableError:'El dispositivo no pudo abrir la cámara. Cierra otras aplicaciones que la estén usando y vuelve a intentar.',
      NotFoundError:'El navegador no encontró una cámara disponible.'
    };
    throw Error(reasons[error.name]??error.message);
  }
  video.srcObject=stream;
  try { await video.play(); } catch(error) { closeCamera(video); throw error; }
  return stream;
}
export function closeCamera(video) {
  video.srcObject?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
}
