import * as T from 'three';

// Pivot coordinates in metres, taken from the TL250 assembly in the GLB.
const mainX = .297, mainZ = .212, shoeX = .124, shoeZ = .215;
const tailX = 1.438, tailZ = .151, rodX = 1.268;
const linkLength = Math.hypot(tailX - rodX, tailZ);
const originalLinkAngle = Math.atan2(tailZ, tailX - rodX);

export function createBrakeMotion(root, layers) {
  function pivot(x, z) {
    const group = new T.Group();
    group.position.set(x, 0, z);
    root.add(group);
    return group;
  }

  const rod = pivot(rodX, 0);
  const sides = [-1, 1].map(sign => ({
    sign,
    lever: pivot(mainX, sign * mainZ),
    shoe: pivot(shoeX, sign * shoeZ),
    link: pivot(rodX, 0)
  }));
  const center = new T.Vector3();
  const springs = [];
  for (const mesh of layers.flat()) {
    mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox.getCenter(center);
    mesh.localToWorld(center);
    const side = sides[center.z > 0 ? 1 : 0];
    const name = mesh.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const layer = mesh.userData.layer;
    if (layer === 1 || (layer === 7 && /Chapa|Cabeza_hexagonal/.test(name))) {
      side.lever.attach(mesh);
    } else if (layer === 2) {
      side.shoe.attach(mesh);
    } else if (layer === 5 && !name.startsWith('Pasador')) {
      side.link.attach(mesh);
    } else if (/^(Vastago|Ojo_del|Pasador_central|Piston_hidraulico|Sello_de_piston)/.test(name)) {
      rod.attach(mesh);
    } else if (name.startsWith('Resorte')) {
      springs.push({mesh, origin:mesh.position.x, fraction:(center.x-.504)/(.0156*31)});
    }
  }
  function rotated(x, z, angle) {
    const dx=x-mainX, dz=z-mainZ;
    return [mainX+dx*Math.cos(angle)+dz*Math.sin(angle),
            mainZ-dx*Math.sin(angle)+dz*Math.cos(angle)];
  }
  return fraction => {
    // Amplified travel makes the motion legible in the assembly view.
    const angle = T.MathUtils.degToRad(6.5) * fraction;
    const [rearX, rearZ] = rotated(tailX, tailZ, angle);
    const [jawX, jawZ] = rotated(shoeX, shoeZ, angle);
    const pinX = rearX - Math.sqrt(linkLength**2 - rearZ**2);
    const linkRotation = originalLinkAngle - Math.asin(rearZ/linkLength);
    rod.position.x = pinX;
    for (const side of sides) {
      side.lever.rotation.y = side.sign * angle;
      side.shoe.position.set(jawX, 0, side.sign * jawZ);
      side.link.position.x = pinX;
      side.link.rotation.y = side.sign * linkRotation;
    }
    for (const spring of springs) spring.mesh.position.x = spring.origin + (pinX-rodX)*spring.fraction;
  };
}
