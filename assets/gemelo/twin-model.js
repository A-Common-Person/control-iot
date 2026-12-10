// twin-model.js — Geometría PBR y jerarquía articular (Práctica 5.4)
import * as THREE from '../vendor/three/three.module.min.js';

export class TwinModel {
      constructor() {
        this.root = new THREE.Group();
        this.root.name = 'excavator_root';

        // Dimensiones de referencia en metros. Ancho y separación de orugas estimados.
        this.dimensions = {
          length: 0.170,      // 17.0 cm largo total
          width: 0.045,       // 4.5 cm ancho exterior de orugas
          height: 0.080,      // 8.0 cm altura máxima
          trackWidth: 0.0105, // 1.05 cm ancho de cada oruga
          trackGauge: 0.0345  // 3.45 cm separación entre centros de orugas
        };

        this.nodes = {};
        this.bandas = {};
        this.localCylinders = [];
        this.bucketLinkage = null;
        this.beaconLight = null;
        this.beaconMesh = null;
        this.groundSamplePoints = [];
        this.lightEnabled = true;
        this.groundContact = false;

        this._buildMaterials();
        this._buildHierarchy();
        // Ajuste de la envolvente en la pose de referencia, manteniendo el origen de cada pasador.
        const size = new THREE.Box3().setFromObject(this.root, true).getSize(new THREE.Vector3());
        this.nodes.chassis.scale.set(this.dimensions.length / size.x,
          this.dimensions.height / size.y, this.dimensions.width / size.z);
        this.dimensions.trackGauge *= this.nodes.chassis.scale.z;
        this.dimensions.trackWidth *= this.nodes.chassis.scale.z;
        this.root.updateMatrixWorld(true);
      }

      _buildMaterials() {
        this.mats = {
          catYellow: new THREE.MeshStandardMaterial({
            color: 0xeab308,
            roughness: 0.36,
            metalness: 0.18
          }),
          cabWhite: new THREE.MeshStandardMaterial({
            color: 0xf4f5f7,
            roughness: 0.30,
            metalness: 0.08
          }),
          chassisCharcoal: new THREE.MeshStandardMaterial({
            color: 0x23272d,
            roughness: 0.62,
            metalness: 0.45
          }),
          trackRubber: new THREE.MeshStandardMaterial({
            color: 0x181a1d,
            roughness: 0.85,
            metalness: 0.12
          }),
          darkSteel: new THREE.MeshStandardMaterial({
            color: 0x374151,
            roughness: 0.44,
            metalness: 0.72
          }),
          lightTrim: new THREE.MeshStandardMaterial({
            color: 0x9ca3af,
            roughness: 0.42,
            metalness: 0.35
          }),
          gunmetalBucket: new THREE.MeshStandardMaterial({
            color: 0x4b5563,
            roughness: 0.44,
            metalness: 0.62
          }),
          chromeRod: new THREE.MeshStandardMaterial({
            color: 0xe5e7eb,
            roughness: 0.16,
            metalness: 0.92
          }),
          windowGlass: new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            roughness: 0.15,
            metalness: 0.8
          }),
          beaconOn: new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xf59e0b,
            emissiveIntensity: 2.2,
            roughness: 0.2
          }),
          beaconOff: new THREE.MeshStandardMaterial({
            color: 0x78350f,
            emissive: 0x000000,
            roughness: 0.4
          })
        };
      }

      _makeDecalTexture(bgHex, mainText, subText = '') {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#111827';
        ctx.font = '900 54px Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mainText, 128, subText ? 52 : 64);

        if (subText) {
          ctx.fillStyle = '#1f2937';
          ctx.font = '800 24px Inter, Arial, sans-serif';
          ctx.fillText(subText, 128, 96);
        }

        const tex = new THREE.CanvasTexture(canvas);
        tex.needsUpdate = true;
        return tex;
      }

      _buildHierarchy() {
        // 1. CHASIS INFERIOR (Bastidor en H + corona giratoria)
        const chassis = new THREE.Group();
        chassis.name = 'chassis';
        this.root.add(chassis);
        this.nodes.chassis = chassis;

        const centerBlock = new THREE.Mesh(
          new THREE.BoxGeometry(0.036, 0.011, 0.025),
          this.mats.chassisCharcoal
        );
        centerBlock.position.set(0, 0.010, 0);
        centerBlock.castShadow = true;
        centerBlock.receiveShadow = true;
        chassis.add(centerBlock);

        // Traviesas transversales del bastidor en H
        [-0.014, 0.014].forEach((xAxle) => {
          const axleBeam = new THREE.Mesh(
            new THREE.BoxGeometry(0.008, 0.008, 0.035),
            this.mats.chassisCharcoal
          );
          axleBeam.position.set(xAxle, 0.0095, 0);
          axleBeam.castShadow = true;
          chassis.add(axleBeam);
        });

        const slewRing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0135, 0.0145, 0.004, 24),
          this.mats.darkSteel
        );
        slewRing.position.set(-0.002, 0.0165, 0);
        chassis.add(slewRing);

        // 2. ORUGAS IZQUIERDA Y DERECHA (100% estáticas: ruedas y rodillos fijos)
        const buildTrackUnit = (name, zOffset) => {
          const trackGroup = new THREE.Group();
          trackGroup.name = name;
          trackGroup.position.set(0, 0.0088, zOffset);
          chassis.add(trackGroup);
          this.nodes[name] = trackGroup;

          const halfLen = 0.032;
          const rOuter = 0.0088;
          const wTrack = this.dimensions.trackWidth;

          // Perfil continuo tipo estadio de la banda de goma
          const beltShape = new THREE.Shape();
          beltShape.moveTo(-halfLen, rOuter);
          beltShape.lineTo(halfLen, rOuter);
          beltShape.absarc(halfLen, 0, rOuter, Math.PI / 2, -Math.PI / 2, true);
          beltShape.lineTo(-halfLen, -rOuter);
          beltShape.absarc(-halfLen, 0, rOuter, -Math.PI / 2, Math.PI / 2, true);

          const beltGeo = new THREE.ExtrudeGeometry(beltShape, {
            depth: wTrack,
            bevelEnabled: true,
            bevelThickness: 0.0004,
            bevelSize: 0.0004,
            bevelSegments: 2,
            curveSegments: 16
          });
          beltGeo.translate(0, 0, -wTrack / 2);
          const beltMesh = new THREE.Mesh(beltGeo, this.mats.trackRubber);
          beltMesh.castShadow = true;
          beltMesh.receiveShadow = true;
          trackGroup.add(beltMesh);

          const radio = rOuter + .0004;
          const recta = 2 * halfLen, arco = Math.PI * radio, largo = 2 * (recta + arco);
          const cantidad = 32;
          const pads = new THREE.InstancedMesh(new THREE.BoxGeometry(.0032,.001,wTrack+.0006),
            this.mats.trackRubber,cantidad);
          const pieza = new THREE.Object3D();
          let fase = 0;
          this.bandas[name] = distancia => {
            fase = ((fase + distancia) % largo + largo) % largo;
            for(let i=0;i<cantidad;i++){
              const t=(fase+i*largo/cantidad)%largo;
              let x,y,angulo;
              if(t<recta){ x=t-halfLen;y=radio;angulo=0; }
              else if(t<recta+arco){
                angulo=-(t-recta)/radio;x=halfLen-radio*Math.sin(angulo);y=radio*Math.cos(angulo);
              } else if(t<2*recta+arco){ x=halfLen-(t-recta-arco);y=-radio;angulo=Math.PI; }
              else { angulo=Math.PI-(t-2*recta-arco)/radio;x=-halfLen-radio*Math.sin(angulo);y=radio*Math.cos(angulo); }
              pieza.position.set(x,y,0);pieza.rotation.z=angulo;pieza.updateMatrix();pads.setMatrixAt(i,pieza.matrix);
            }
            pads.instanceMatrix.needsUpdate=true;
          };
          this.bandas[name](0);
          trackGroup.add(pads);

          // Bastidor lateral metálico y ruedas fijas (sin animación de giro)
          const sideSign = zOffset >= 0 ? 1 : -1;
          const sidePlate = new THREE.Mesh(
            new THREE.BoxGeometry(0.056, 0.011, 0.0018),
            this.mats.chassisCharcoal
          );
          sidePlate.position.set(0, 0, sideSign * (wTrack * 0.46));
          trackGroup.add(sidePlate);

          // Rueda motriz trasera y tensora delantera fijas
          [-0.029, 0.029].forEach((xWheel) => {
            const wheel = new THREE.Mesh(
              new THREE.CylinderGeometry(0.0068, 0.0068, wTrack + 0.0012, 18),
              this.mats.darkSteel
            );
            wheel.rotation.x = Math.PI / 2;
            wheel.position.set(xWheel, 0, 0);
            trackGroup.add(wheel);

            const hub = new THREE.Mesh(
              new THREE.CylinderGeometry(0.003, 0.003, wTrack + 0.0022, 12),
              this.mats.chassisCharcoal
            );
            hub.rotation.x = Math.PI / 2;
            hub.position.set(xWheel, 0, 0);
            trackGroup.add(hub);
          });

          // 4 rodillos inferiores fijos
          [-0.016, -0.0055, 0.0055, 0.016].forEach((xRoller) => {
            const roller = new THREE.Mesh(
              new THREE.CylinderGeometry(0.0028, 0.0028, wTrack + 0.0014, 12),
              this.mats.darkSteel
            );
            roller.rotation.x = Math.PI / 2;
            roller.position.set(xRoller, -0.0046, 0);
            trackGroup.add(roller);
          });
        };

        buildTrackUnit('track_left', -this.dimensions.trackGauge / 2);
        buildTrackUnit('track_right', this.dimensions.trackGauge / 2);

        // 3. PLATAFORMA GIRATORIA (Superestructura compacta fiel a la foto)
        const turretPivot = new THREE.Group();
        turretPivot.name = 'turret_pivot';
        turretPivot.position.set(-0.002, 0.0185, 0);
        chassis.add(turretPivot);
        this.nodes.turret_pivot = turretPivot;

        // Faldón inferior oscuro + franja gris claro perimetral
        const lowerSkirt = new THREE.Mesh(
          new THREE.BoxGeometry(0.072, 0.0045, 0.041),
          this.mats.chassisCharcoal
        );
        lowerSkirt.position.set(-0.004, 0.0022, 0);
        lowerSkirt.castShadow = true;
        turretPivot.add(lowerSkirt);

        const silverTrim = new THREE.Mesh(
          new THREE.BoxGeometry(0.074, 0.0022, 0.0425),
          this.mats.lightTrim
        );
        silverTrim.position.set(-0.004, 0.0052, 0);
        turretPivot.add(silverTrim);

        // Cuerpo principal trasero amarillo (más corto y alineado con el borde de orugas)
        const decal970 = this._makeDecalTexture('#eab308', '970', 'TOP');
        const decalMat = new THREE.MeshStandardMaterial({
          map: decal970,
          roughness: 0.36,
          metalness: 0.18
        });

        const rearBody = new THREE.Mesh(
          new THREE.BoxGeometry(0.044, 0.022, 0.040),
          [
            this.mats.catYellow,
            this.mats.catYellow,
            this.mats.catYellow,
            this.mats.catYellow,
            decalMat,
            decalMat
          ]
        );
        rearBody.position.set(-0.014, 0.017, 0);
        rearBody.castShadow = true;
        rearBody.receiveShadow = true;
        turretPivot.add(rearBody);

        // Contrapeso trasero curvo 360° cerrado en ambos lados
        const rearCounterweight = new THREE.Mesh(
          new THREE.CylinderGeometry(0.020, 0.020, 0.022, 24, 1, false, Math.PI * 0.5, Math.PI),
          this.mats.catYellow
        );
        rearCounterweight.position.set(-0.035, 0.017, 0);
        rearCounterweight.castShadow = true;
        turretPivot.add(rearCounterweight);

        // Capó superior gris oscuro moldeado sobre motor
        const upperHood = new THREE.Mesh(
          new THREE.BoxGeometry(0.036, 0.007, 0.028),
          this.mats.darkSteel
        );
        upperHood.position.set(-0.018, 0.0305, 0);
        upperHood.castShadow = true;
        turretPivot.add(upperHood);

        // 4 pasamanos superiores negros (2 por lado)
        [-0.0185, 0.0185].forEach((zRail) => {
          [-0.024, -0.006].forEach((xRail) => {
            const rail = new THREE.Mesh(
              new THREE.BoxGeometry(0.013, 0.0032, 0.0016),
              this.mats.chassisCharcoal
            );
            rail.position.set(xRail, 0.0295, zRail);
            turretPivot.add(rail);
          });
        });

        // Compartimento hidráulico delantero derecho (junto al brazo)
        const rightCompartment = new THREE.Mesh(
          new THREE.BoxGeometry(0.026, 0.019, 0.014),
          this.mats.catYellow
        );
        rightCompartment.position.set(0.018, 0.0155, -0.0125);
        rightCompartment.castShadow = true;
        turretPivot.add(rightCompartment);

        // Cabina blanca cuadrada en delantero izquierdo (z > 0)
        const cabGroup = new THREE.Group();
        cabGroup.position.set(0.017, 0.006, 0.0105);
        turretPivot.add(cabGroup);

        const cabShell = new THREE.Mesh(
          new THREE.BoxGeometry(0.027, 0.029, 0.0195),
          this.mats.cabWhite
        );
        cabShell.position.set(0, 0.0145, 0);
        cabShell.castShadow = true;
        cabShell.receiveShadow = true;
        cabGroup.add(cabShell);

        // Ventanas oscuras frontal y laterales
        const frontGlass = new THREE.Mesh(
          new THREE.BoxGeometry(0.001, 0.016, 0.0155),
          this.mats.windowGlass
        );
        frontGlass.position.set(0.0136, 0.0175, 0);
        cabGroup.add(frontGlass);

        const sideGlass = new THREE.Mesh(
          new THREE.BoxGeometry(0.019, 0.015, 0.0202),
          this.mats.windowGlass
        );
        sideGlass.position.set(-0.001, 0.0175, 0);
        cabGroup.add(sideGlass);

        // Rejilla protectora frontal de 5 barras verticales
        const grilleFrame = new THREE.Mesh(
          new THREE.BoxGeometry(0.0022, 0.019, 0.0175),
          this.mats.lightTrim
        );
        grilleFrame.position.set(0.015, 0.017, 0);
        cabGroup.add(grilleFrame);

        for (let b = -2; b <= 2; b++) {
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(0.0028, 0.017, 0.0012),
            this.mats.darkSteel
          );
          bar.position.set(0.0154, 0.017, b * 0.0033);
          cabGroup.add(bar);
        }

        // Parrilla de techo y baliza LED luminosa
        const roofRack = new THREE.Mesh(
          new THREE.BoxGeometry(0.024, 0.0018, 0.018),
          this.mats.darkSteel
        );
        roofRack.position.set(0, 0.0298, 0);
        cabGroup.add(roofRack);

        this.beaconMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0022, 0.0026, 0.0032, 12),
          this.mats.beaconOn
        );
        this.beaconMesh.position.set(-0.003, 0.032, 0);
        cabGroup.add(this.beaconMesh);

        this.beaconLight = new THREE.PointLight(0xfbbf24, 1.5, 0.25);
        this.beaconLight.position.set(-0.003, 0.036, 0);
        cabGroup.add(this.beaconLight);

        // 4. BRAZO PRINCIPAL (Boom tipo cuello de ganso)
        const boomPivot = new THREE.Group();
        boomPivot.name = 'boom_pivot';
        boomPivot.position.set(0.012, 0.018, -0.002);
        turretPivot.add(boomPivot);
        this.nodes.boom_pivot = boomPivot;

        const boomShape = new THREE.Shape();
        boomShape.moveTo(-0.004, -0.004);
        boomShape.lineTo(0.032, 0.026);
        boomShape.lineTo(0.068, 0.029);
        boomShape.lineTo(0.070, 0.020);
        boomShape.lineTo(0.035, 0.013);
        boomShape.lineTo(0.004, -0.007);
        boomShape.closePath();

        const boomGeo = new THREE.ExtrudeGeometry(boomShape, {
          depth: 0.012,
          bevelEnabled: true,
          bevelThickness: 0.0005,
          bevelSize: 0.0005,
          bevelSegments: 2
        });
        boomGeo.translate(0, 0, -0.006);

        const boomMesh = new THREE.Mesh(boomGeo, this.mats.catYellow);
        boomMesh.castShadow = true;
        boomMesh.receiveShadow = true;
        boomPivot.add(boomMesh);

        // Placas con calcomanía TRUCK SUPER POWER en ambos lados del brazo
        const truckDecal = this._makeDecalTexture('#eab308', 'TRUCK', 'SUPER POWER');
        const truckDecalMat = new THREE.MeshStandardMaterial({
          map: truckDecal,
          roughness: 0.36,
          metalness: 0.18
        });
        [-0.0066, 0.0066].forEach((zSide) => {
          const badge = new THREE.Mesh(
            new THREE.PlaneGeometry(0.026, 0.0085),
            truckDecalMat
          );
          badge.position.set(0.049, 0.0225, zSide);
          badge.rotation.y = zSide > 0 ? 0 : Math.PI;
          badge.rotation.z = zSide > 0 ? 0.12 : -0.12;
          boomPivot.add(badge);
        });

        // 5. ANTEBRAZO / BRAZO SECUNDARIO (Stick)
        const stickPivot = new THREE.Group();
        stickPivot.name = 'stick_pivot';
        stickPivot.position.set(0.066, 0.024, 0);
        boomPivot.add(stickPivot);
        this.nodes.stick_pivot = stickPivot;

        const stickPin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0026, 0.0026, 0.015, 14),
          this.mats.darkSteel
        );
        stickPin.rotation.x = Math.PI / 2;
        stickPivot.add(stickPin);

        const stickShape = new THREE.Shape();
        stickShape.moveTo(-0.006, 0.010);
        stickShape.lineTo(0.006, 0.009);
        stickShape.lineTo(0.056, -0.012);
        stickShape.lineTo(0.052, -0.018);
        stickShape.lineTo(-0.004, -0.004);
        stickShape.closePath();

        const stickGeo = new THREE.ExtrudeGeometry(stickShape, {
          depth: 0.010,
          bevelEnabled: true,
          bevelThickness: 0.0004,
          bevelSize: 0.0004,
          bevelSegments: 2
        });
        stickGeo.translate(0, 0, -0.005);

        const stickMesh = new THREE.Mesh(stickGeo, this.mats.catYellow);
        stickMesh.castShadow = true;
        stickMesh.receiveShadow = true;
        stickPivot.add(stickMesh);

        // 6. CUCHARÓN / GARRA SELLADA (Bucket)
        const bucketPivot = new THREE.Group();
        bucketPivot.name = 'bucket_pivot';
        bucketPivot.position.set(0.053, -0.0145, 0);
        stickPivot.add(bucketPivot);
        this.nodes.bucket_pivot = bucketPivot;

        this._buildSealedBucket(bucketPivot);
        this._buildHydraulics(turretPivot, boomPivot, stickPivot, bucketPivot);
        this.updateArmKinematics(0.55);
      }

      /**
       * Cucharón metálico SÓLIDO Y SELLADO con perfil curvo fiel a la 970 TOP,
       * placas laterales externas sin z-fighting, puente superior y 5 dientes alineados
       */
      _buildSealedBucket(bucketPivot) {
        const innerW = 0.0156;
        const cheekThick = 0.0016;

        // 1. Cuerpo curvo interior del cucharón (abierto hacia -X/cabina, espalda curva en +X)
        const shellShape = new THREE.Shape();
        shellShape.moveTo(0.0022, 0.0025);
        shellShape.lineTo(0.0082, -0.0050);
        shellShape.quadraticCurveTo(0.0098, -0.0155, 0.0005, -0.0162);
        shellShape.lineTo(-0.0105, -0.0162);
        shellShape.lineTo(-0.0105, -0.0134);
        shellShape.lineTo(0.0002, -0.0130);
        shellShape.quadraticCurveTo(0.0052, -0.0115, 0.0036, -0.0042);
        shellShape.lineTo(-0.0018, 0.0025);
        shellShape.closePath();

        const shellGeo = new THREE.ExtrudeGeometry(shellShape, {
          depth: innerW,
          bevelEnabled: false,
          curveSegments: 18
        });
        shellGeo.translate(0, 0, -innerW / 2);
        shellGeo.computeVertexNormals();

        const shellMesh = new THREE.Mesh(shellGeo, this.mats.gunmetalBucket);
        shellMesh.castShadow = true;
        shellMesh.receiveShadow = true;
        bucketPivot.add(shellMesh);

        // 2. Placas laterales externas montadas fuera del cuerpo interior (cero z-fighting)
        const cheekShape = new THREE.Shape();
        cheekShape.moveTo(-0.0036, 0.0046);
        cheekShape.lineTo(0.0058, 0.0046);
        cheekShape.lineTo(0.0084, -0.0050);
        cheekShape.quadraticCurveTo(0.0100, -0.0157, 0.0005, -0.0164);
        cheekShape.lineTo(-0.0107, -0.0164);
        cheekShape.lineTo(-0.0064, -0.0040);
        cheekShape.closePath();

        const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
          depth: cheekThick,
          bevelEnabled: true,
          bevelThickness: 0.0002,
          bevelSize: 0.0002,
          bevelSegments: 2,
          curveSegments: 18
        });
        cheekGeo.computeVertexNormals();

        const leftCheek = new THREE.Mesh(cheekGeo, this.mats.gunmetalBucket);
        leftCheek.position.z = -innerW / 2 - cheekThick;
        leftCheek.castShadow = true;
        leftCheek.receiveShadow = true;
        bucketPivot.add(leftCheek);

        const rightCheek = new THREE.Mesh(cheekGeo, this.mats.gunmetalBucket);
        rightCheek.position.z = innerW / 2;
        rightCheek.castShadow = true;
        rightCheek.receiveShadow = true;
        bucketPivot.add(rightCheek);

        // 3. Pasador principal y soporte superior del balancín
        const crossTube = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0022, 0.0022, innerW + cheekThick * 2.3, 16),
          this.mats.darkSteel
        );
        crossTube.rotation.x = Math.PI / 2;
        crossTube.position.set(0, 0, 0);
        bucketPivot.add(crossTube);

        [-0.0032, 0.0032].forEach((zLug) => {
          const lug = new THREE.Mesh(
            new THREE.BoxGeometry(0.0058, 0.0048, 0.0016),
            this.mats.darkSteel
          );
          lug.position.set(0.0042, 0.0036, zLug);
          bucketPivot.add(lug);
        });

        // 4. Labio de corte reforzado y 5 dientes alineados con la base plana
        const cuttingLip = new THREE.Mesh(
          new THREE.BoxGeometry(0.0032, 0.0030, innerW + cheekThick * 1.8),
          this.mats.darkSteel
        );
        cuttingLip.position.set(-0.0102, -0.0148, 0);
        bucketPivot.add(cuttingLip);

        for (let t = -2; t <= 2; t++) {
          const zTooth = t * 0.0035;
          const toothBase = new THREE.Mesh(
            new THREE.BoxGeometry(0.0038, 0.0022, 0.0018),
            this.mats.gunmetalBucket
          );
          toothBase.position.set(-0.0124, -0.0148, zTooth);
          bucketPivot.add(toothBase);

          const toothTip = new THREE.Mesh(
            new THREE.ConeGeometry(0.0011, 0.0038, 4),
            this.mats.chromeRod
          );
          toothTip.rotation.z = Math.PI / 2;
          toothTip.rotation.x = Math.PI / 4;
          toothTip.position.set(-0.0154, -0.0148, zTooth);
          bucketPivot.add(toothTip);
        }

        // 5. Puntos de muestreo inferiores para límite físico con el suelo
        const sampleCoords = [
          [-0.016, -0.0155, -0.0075],
          [-0.016, -0.0155, 0],
          [-0.016, -0.0155, 0.0075],
          [0.001, -0.0162, -0.0075],
          [0.001, -0.0162, 0.0075]
        ];
        this.groundSamplePoints = sampleCoords.map(([x, y, z]) => {
          const obj = new THREE.Object3D();
          obj.position.set(x, y, z);
          bucketPivot.add(obj);
          return obj;
        });
      }

      _buildHydraulics(turretPivot, boomPivot, stickPivot, bucketPivot) {
        const makeAnchor = (parent, x, y, z) => {
          const a = new THREE.Object3D();
          a.position.set(x, y, z);
          parent.add(a);
          return a;
        };

        // Cilindros orientados por cuaternión local (+Y traducido a [0, 1]) para unión exacta pin a pin
        const createPiston = (anchorA, anchorB, barrelR, rodR) => {
          const barrelGroup = new THREE.Group();
          const barrelGeo = new THREE.CylinderGeometry(barrelR, barrelR, 1, 12);
          barrelGeo.translate(0, 0.5, 0);
          const barrelMesh = new THREE.Mesh(barrelGeo, this.mats.chassisCharcoal);
          barrelGroup.add(barrelMesh);
          turretPivot.add(barrelGroup);

          const rodGroup = new THREE.Group();
          const rodGeo = new THREE.CylinderGeometry(rodR, rodR, 1, 12);
          rodGeo.translate(0, 0.5, 0);
          const rodMesh = new THREE.Mesh(rodGeo, this.mats.chromeRod);
          rodGroup.add(rodMesh);
          turretPivot.add(rodGroup);

          this.localCylinders.push({ anchorA, anchorB, barrelGroup, rodGroup });
        };

        // 1. Doble cilindro principal (base delantera de torreta -> codo inferior del brazo)
        createPiston(
          makeAnchor(turretPivot, 0.023, 0.012, -0.003),
          makeAnchor(boomPivot, 0.032, 0.015, -0.003),
          0.0021,
          0.0011
        );
        createPiston(
          makeAnchor(turretPivot, 0.023, 0.012, 0.009),
          makeAnchor(boomPivot, 0.032, 0.015, 0.009),
          0.0021,
          0.0011
        );

        // 2. Cilindro superior (lomo del brazo principal -> orejeta superior del antebrazo)
        createPiston(
          makeAnchor(boomPivot, 0.034, 0.028, 0),
          makeAnchor(stickPivot, -0.005, 0.008, 0),
          0.0019,
          0.0010
        );

        // 3. Mecanismo de balancín de 4 barras sobre el antebrazo (fiel a la foto real)
        const rockerJoint = new THREE.Object3D();
        rockerJoint.position.set(0.046, 0.001, 0);
        stickPivot.add(rockerJoint);

        const rockerPin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0016, 0.0016, 0.009, 12),
          this.mats.darkSteel
        );
        rockerPin.rotation.x = Math.PI / 2;
        rockerJoint.add(rockerPin);

        // Cilindro del cucharón sobre el lomo del antebrazo hasta el balancín
        createPiston(
          makeAnchor(stickPivot, 0.005, 0.0085, 0),
          rockerJoint,
          0.0016,
          0.00095
        );

        // Biela 1 (antebrazo -> balancín) y Biela 2 (balancín -> orejeta superior del cucharón)
        const makeLinkBar = (zPos) => {
          const geo = new THREE.BoxGeometry(0.0024, 1, 0.0016);
          geo.translate(0, 0.5, 0);
          const mesh = new THREE.Mesh(geo, this.mats.darkSteel);
          mesh.position.z = zPos;
          stickPivot.add(mesh);
          return mesh;
        };

        this.bucketLinkage = {
          rockerJoint,
          stickPivotPt: new THREE.Vector2(0.044, -0.008),
          bucketLugLocal: new THREE.Vector2(0.0045, 0.0038),
          bucketHinge: new THREE.Vector2(0.053, -0.0145),
          L1: 0.0112,
          L2: 0.0112,
          link1L: makeLinkBar(-0.0032),
          link1R: makeLinkBar(0.0032),
          link2L: makeLinkBar(-0.0032),
          link2R: makeLinkBar(0.0032)
        };
      }

      _updateBucketLinkage(bucketAngle) {
        const lk = this.bucketLinkage;
        if (!lk) return;

        // Posición del anclaje del cucharón en el plano XY local del antebrazo
        const c = Math.cos(bucketAngle);
        const s = Math.sin(bucketAngle);
        const bx = lk.bucketHinge.x + lk.bucketLugLocal.x * c - lk.bucketLugLocal.y * s;
        const by = lk.bucketHinge.y + lk.bucketLugLocal.x * s + lk.bucketLugLocal.y * c;

        const ax = lk.stickPivotPt.x;
        const ay = lk.stickPivotPt.y;

        // Intersección superior de las dos bielas rígidas L1 y L2
        const dx = bx - ax;
        const dy = by - ay;
        const d = Math.min(lk.L1 + lk.L2 - 0.0004, Math.max(0.002, Math.hypot(dx, dy)));
        const a = (lk.L1 * lk.L1 - lk.L2 * lk.L2 + d * d) / (2 * d);
        const h = Math.sqrt(Math.max(0, lk.L1 * lk.L1 - a * a));

        const mx = ax + (a * dx) / d;
        const my = ay + (a * dy) / d;

        // Elegir solución superior (+Y en antebrazo)
        const rx = mx - (h * dy) / d;
        const ry = my + (h * dx) / d;

        lk.rockerJoint.position.set(rx, ry, 0);

        const orientBar = (bar, x1, y1, x2, y2) => {
          const vx = x2 - x1;
          const vy = y2 - y1;
          const len = Math.max(0.001, Math.hypot(vx, vy));
          bar.position.x = x1;
          bar.position.y = y1;
          bar.rotation.z = Math.atan2(vy, vx) - Math.PI / 2;
          bar.scale.set(1, len, 1);
        };

        orientBar(lk.link1L, ax, ay, rx, ry);
        orientBar(lk.link1R, ax, ay, rx, ry);
        orientBar(lk.link2L, rx, ry, bx, by);
        orientBar(lk.link2R, rx, ry, bx, by);
      }

      /**
       * Actualiza el ciclo continuo de biela-manivela del brazo/pala:
       * - Cierre profundo hacia la cabina sin atravesar el antebrazo ni el suelo
       * - Balancín de 4 barras y cilindros hidráulicos alineados en espacio local
       */
      updateArmKinematics(digPhase) {
        const boom = this.nodes.boom_pivot;
        const stick = this.nodes.stick_pivot;
        const bucket = this.nodes.bucket_pivot;
        if (!boom || !stick || !bucket) return;

        const s1 = Math.sin(digPhase);
        const c1 = Math.cos(digPhase);

        // Ciclo continuo: Estirar y abrir pala -> Bajar al suelo -> Recoger hacia cabina -> Elevar
        const boomAngle = -0.02 + 0.34 * c1 + 0.14 * s1;
        // Antebrazo se extiende (+0.38 rad) y se pliega hacia la cabina (-1.02 rad)
        const stickAngle = -0.32 - 0.64 * s1 + 0.22 * c1;
        // Cucharón se abre (+0.58 rad) y se cierra paralelo al antebrazo (-0.98 rad) sin tocarlo
        const bucketAngle = -0.22 + 0.72 * c1 - 0.34 * s1;

        boom.rotation.z = boomAngle;
        stick.rotation.z = stickAngle;
        bucket.rotation.z = bucketAngle;

        // Actualizar balancín de 4 barras antes de calcular mundo
        this._updateBucketLinkage(bucketAngle);

        // Límite analítico de contacto con el suelo (Y >= 0.0005m)
        this.root.updateMatrixWorld(true);
        const tempVec = new THREE.Vector3();
        let minWorldY = Infinity;

        for (let i = 0; i < this.groundSamplePoints.length; i++) {
          this.groundSamplePoints[i].getWorldPosition(tempVec);
          if (tempVec.y < minWorldY) minWorldY = tempVec.y;
        }

        const floorLimit = 0.0005;
        if (minWorldY < floorLimit) {
          this.groundContact = true;
          const deficit = floorLimit - minWorldY;
          boom.rotation.z += Math.atan2(deficit, 0.075);
          this.root.updateMatrixWorld(true);
        } else {
          this.groundContact = minWorldY <= 0.0028;
        }

        // Alinear cilindros hidráulicos en el espacio local de turret_pivot (nunca sobresalen)
        const turret = this.nodes.turret_pivot;
        const posA = new THREE.Vector3();
        const posB = new THREE.Vector3();
        const dir = new THREE.Vector3();
        const negDir = new THREE.Vector3();
        const upAxis = new THREE.Vector3(0, 1, 0);

        for (let i = 0; i < this.localCylinders.length; i++) {
          const cyl = this.localCylinders[i];
          cyl.anchorA.getWorldPosition(posA);
          cyl.anchorB.getWorldPosition(posB);
          turret.worldToLocal(posA);
          turret.worldToLocal(posB);

          dir.subVectors(posB, posA);
          const dist = Math.max(0.002, dir.length());
          dir.normalize();
          negDir.copy(dir).negate();

          const partLen = dist * 0.56;

          cyl.barrelGroup.position.copy(posA);
          cyl.barrelGroup.quaternion.setFromUnitVectors(upAxis, dir);
          cyl.barrelGroup.scale.set(1, partLen, 1);

          cyl.rodGroup.position.copy(posB);
          cyl.rodGroup.quaternion.setFromUnitVectors(upAxis, negDir);
          cyl.rodGroup.scale.set(1, partLen, 1);
        }
      }

      setLight(enabled) {
        this.lightEnabled = Boolean(enabled);
        if (this.beaconMesh) {
          this.beaconMesh.material = this.lightEnabled ? this.mats.beaconOn : this.mats.beaconOff;
        }
        if (this.beaconLight) {
          this.beaconLight.intensity = this.lightEnabled ? 1.5 : 0;
        }
        return this.lightEnabled;
      }
    }