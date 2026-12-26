import { useEffect, useRef } from "react";
import Phaser from "phaser";
import JourneyScene from "./JourneyScene.js";
import { bridge } from "./bridge.js";

// Phaser 2D 世界（React overlay 之下）。所有圖像／粒子由 code 程序生成，零外部資源。
export default function GameWorld({ hidden, reducedMotion, onReady, onStationReach, onOpenStation, onLockedStation }) {
  const hostRef = useRef(null);
  const cbRef = useRef({});
  cbRef.current = { onReady, onStationReach, onOpenStation, onLockedStation };

  useEffect(() => {
    bridge.handlers.onStationReach = (key) => {
      if (cbRef.current.onStationReach) cbRef.current.onStationReach(key);
    };
    bridge.handlers.onOpenStation = (key) => {
      if (cbRef.current.onOpenStation) cbRef.current.onOpenStation(key);
    };
    bridge.handlers.onLockedStation = (key) => {
      if (cbRef.current.onLockedStation) cbRef.current.onLockedStation(key);
    };
    bridge.handlers.onReady = () => {
      if (cbRef.current.onReady) cbRef.current.onReady();
    };
    bridge.reducedMotion = !!reducedMotion;

    let game = null;
    try {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: hostRef.current,
        width: Math.round(w * dpr),
        height: Math.round(h * dpr),
        backgroundColor: "#07141a",
        banner: false,
        audio: { noAudio: true },
        disableContextMenu: true,
        scale: {
          mode: Phaser.Scale.NONE,
          autoCenter: Phaser.Scale.NO_CENTER,
          width: Math.round(w * dpr),
          height: Math.round(h * dpr),
        },
        render: {
          antialias: true,
          powerPreference: "high-performance",
          pixelArt: false,
        },
        fps: { target: 60, min: 30 },
        scene: [JourneyScene],
      });
      bridge.game = game;
    } catch (e) {
      // 萬一 Phaser 起唔到（極舊環境），React UI 仍可玩
      game = null;
    }

    return () => {
      try {
        if (game) game.destroy(true);
      } catch (e) {
        /* ignore */
      }
      bridge.game = null;
      bridge.scene = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      if (!bridge.game) return;
      if (hidden) bridge.game.loop.sleep();
      else bridge.game.loop.wake();
    } catch (e) {
      /* ignore */
    }
  }, [hidden]);

  return <div ref={hostRef} className={"game-canvas" + (hidden ? " is-hidden" : "")} aria-hidden="true" />;
}
