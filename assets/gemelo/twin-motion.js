const labels = new Map([
  [1,'Avanzar'], [2,'Retroceder'], [3,'Girar a la derecha'], [4,'Girar a la izquierda'],
  [5,'Subir brazo'], [6,'Bajar brazo'], [9,'DETENER'], [10,'Diagonal izquierda'],
  [11,'Diagonal derecha'], [12,'Velocidad'], [13,'Sonido'], [15,'Luz'],
]);
export const comandos = Object.freeze(Object.fromEntries(labels));
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));

export class TwinMotion {
  constructor(model, {now = () => performance.now(), onSound = () => {}, giro = 'cabina'} = {}) {
    if (!['cabina','chasis'].includes(giro)) throw Error('Giro desconocido');
    this.model = model;
    this.now = now;
    this.onSound = onSound;
    this.giro = giro;
    this.speedMultiplier = 1;
    this.soundEnabled = true;
    this.digPhase = 0.55;
    this.turretYaw = 0;
    this.maxTurretRad = 165 * Math.PI / 180;
    this.lastCommand = 9;
    this.stop();
  }

  stop() {
    this.activeCommand = 9;
    this.lastCommand = 9;
    this.vLeft = this.vRight = 0;
    this.deadline = 0;
  }

  // Una transición válida, no una llamada por fotograma. El plazo es local a la vista.
  setCommand(code, durationMs = 800) {
    if (!labels.has(code)) { this.stop(); return false; }
    if (code === 9) { this.stop(); return true; }
    if ([12,13,15].includes(code)) {
      this.lastCommand = code;
      if (code === 12) this.speedMultiplier = this.speedMultiplier === 1 ? 1.6 : 1;
      if (code === 13) {
        this.soundEnabled = !this.soundEnabled;
        this.onSound(this.soundEnabled);
      }
      if (code === 15) this.model.setLight(!this.model.lightEnabled);
      return true;
    }
    if (!Number.isFinite(durationMs) || durationMs <= 0) { this.stop(); return false; }
    this.lastCommand = this.activeCommand = code;
    this.startedAt = this.now();
    this.deadline = this.startedAt + Math.min(durationMs,1000);
    return true;
  }

  update(rawDt) {
    const now = this.now();
    if (this.activeCommand === 9) return;
    if (now >= this.deadline || !Number.isFinite(rawDt)) { this.stop(); return; }
    const dt = clamp(Math.min(rawDt,(now-this.startedAt)/1000),0,.05);
    const speed = .095 * this.speedMultiplier;
    this.vLeft = this.vRight = 0;
    switch (this.activeCommand) {
      case 1: this.vLeft = this.vRight = speed; break;
      case 2: this.vLeft = this.vRight = -speed; break;
      case 10: this.vLeft = speed * .42; this.vRight = speed; break;
      case 11: this.vLeft = speed; this.vRight = speed * .42; break;
      case 3: case 4: {
        const sign = this.activeCommand === 3 ? -1 : 1;
        if (this.giro === 'chasis') {
          this.vLeft = -sign * speed;
          this.vRight = sign * speed;
        } else {
          this.turretYaw = clamp(this.turretYaw + sign * 1.85 * this.speedMultiplier * dt,
            -this.maxTurretRad,this.maxTurretRad);
          this.model.nodes.turret_pivot.rotation.y = this.turretYaw;
          if (Math.abs(this.turretYaw) === this.maxTurretRad) this.stop();
        }
        break;
      }
      case 5: case 6: {
        const sign = this.activeCommand === 5 ? -1 : 1;
        this.digPhase = (this.digPhase + sign * 2.15 * this.speedMultiplier * dt) % (2*Math.PI);
        this.model.updateArmKinematics(this.digPhase);
        break;
      }
    }
    if(this.vLeft)this.model.bandas.track_left(this.vLeft*dt);
    if(this.vRight)this.model.bandas.track_right(this.vRight*dt);
    const root = this.model.root;
    const omega = (this.vRight-this.vLeft)/this.model.dimensions.trackGauge;
    const distance = (this.vRight+this.vLeft)*.5*dt;
    const heading = root.rotation.y + omega*dt*.5;
    root.position.x += Math.cos(heading)*distance;
    root.position.z -= Math.sin(heading)*distance;
    root.rotation.y += omega*dt;
  }

  getEstimatedPose() {
    return {tipo:'estimada', codigo:this.activeCommand, ultimo:this.lastCommand,
      torretaGrados:this.turretYaw*180/Math.PI, faseBrazo:this.digPhase,
      x:this.model.root.position.x, z:this.model.root.position.z};
  }
}
