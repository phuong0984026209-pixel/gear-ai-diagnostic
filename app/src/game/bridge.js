// React ↔ Phaser 溝通橋
export const bridge = {
  game: null,
  scene: null,
  reducedMotion: false,
  handlers: {
    onStationReach: null, // (key) => void — 角色行到當前站附近
    onOpenStation: null, // (key) => void — 點站點標籤
    onLockedStation: null, // (key) => void — 點未解鎖站點
    onToast: null, // (msg) => void
  },
  command(name, payload) {
    try {
      if (this.scene && typeof this.scene.command === "function") {
        this.scene.command(name, payload);
      }
    } catch (e) {
      /* 世界未準備好時唔影響 React UI */
    }
  },
};
