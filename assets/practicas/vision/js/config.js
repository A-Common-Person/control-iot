export const settings = {
  stableMs: 250, lossMs: 200,
  tilt: 0.24, release: 0.15, pinch: 0.40, pinchRelease: 0.46
};
export const gestures = [
  [1,'Avanzar','Inclina los dedos hacia la cámara'],
  [2,'Retroceder','Inclina los dedos hacia ti'],
  [3,'Girar a la derecha','Inclina la palma hacia tu derecha'],
  [4,'Girar a la izquierda','Inclina la palma hacia tu izquierda'],
  [10,'Diagonal izquierda','Combina avance e izquierda'],
  [11,'Diagonal derecha','Combina avance y derecha'],
  [5,'Subir brazo','Apunta hacia arriba solo con el índice'],
  [6,'Bajar brazo','Gira la mano y apunta hacia abajo solo con el índice'],
  [12,'Velocidad','Forma una V con índice y medio'],
  [13,'Sonido','Une índice y pulgar con los otros tres extendidos'],
  [15,'Luz','Muestra la palma abierta, con el índice separado del pulgar'],
  [9,'DETENER','Cierra ambos puños o pulsa el botón']
];
export const names = new Map(gestures.map(([code,name])=>[code,name]));
export const fingerGuide = {
  1:['☝️ / ✌️','Apunta al techo con el índice o forma una V.'],
  2:['👇 / 👌','Apunta al piso con el índice o une pulgar e índice.'],
  3:['👉','Apunta con el índice hacia tu derecha.'],
  4:['👈','Apunta con el índice hacia tu izquierda.'],
  10:['☝️↖️','Apunta con el índice hacia la esquina superior izquierda.'],
  11:['☝️↗️','Apunta con el índice hacia la esquina superior derecha.'],
  9:['✊','Cierra el puño para volver a neutral y parar el movimiento.']
};
export const signs = {1:'🖐️ ⏩',2:'🖐️ ⏪',3:'🖐️ ➡️',4:'🖐️ ⬅️',5:'☝️',6:'👇',9:'✊ ✊',10:'🖐️ ↖️',11:'🖐️ ↗️',12:'✌️',13:'👌',15:'🖐️'};
