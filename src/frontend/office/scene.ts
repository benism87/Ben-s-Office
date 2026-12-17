function deskWithMonitor(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.25, 0.05, 0.62, 0xc4a574, 0, 0.72, 0, { roughness: 0.65 }));
  for (const [lx, lz] of [
    [-0.52, -0.24],
    [0.52, -0.24],
    [-0.52, 0.24],
    [0.52, 0.24],
  ] as [number, number][]) {
    g.add(box(0.05, 0.72, 0.05, 0x8b6914, lx, 0.36, lz));
  }
  g.add(box(0.52, 0.36, 0.04, 0x1e293b, 0, 1.05, -0.22));
  g.add(
    box(0.44, 0.28, 0.02, 0x0f172a, 0, 1.05, -0.19, {
      emissive: 0x1a2332,
      emissiveIntensity: 0.45,
    }),
  );
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}
