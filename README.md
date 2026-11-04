# 街角速递 / PARCEL SHIFT

A small delivery game with a van, a rooftop drone, and six parcels to finish before the shift ends.

[Play online](https://dkeh2sapuis1g.space.mcode.cn/)

![Parcel Shift street view](docs/images/street.jpg)

Load up to three parcels at the depot, drive through the neighborhood, and use the drone for light rooftop deliveries. Heavy parcels stay with the van. Return to the depot to restock, recharge, and finish the six-order shift.

![Drone delivery](docs/images/drone.jpg)

## Controls

| Action | Key |
| --- | --- |
| Drive / fly | WASD or arrow keys |
| Load / deliver | E |
| Launch drone | Q |
| Recall drone | R |
| Handbrake / drone boost | Space |
| Change camera | C |
| Pause | Esc |

Choose an order to update the beacon, route card and minimap. On-screen controls are also available. Drone operation has range and battery limits; return to the van to recharge.

## Run locally

Use Node.js 20.19+ or 22.12+ (Node.js 24 is also supported).

```sh
npm ci
npm run dev
```

```sh
npm run build
npm run preview
```

Built with Three.js, Vite and JavaScript. The game is a single-player browser experience; it does not require an account or game server.

## Sources and licenses

The bundled models and palettes come from Kenney asset packs under CC0. Original license files remain in `public/assets/`; [assets-manifest.json](assets-manifest.json) records sources and checksums. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the asset packs and dependencies. No separate source-code license is currently specified for the game code.

---

一班六票的小型配送游戏。开车完成地面订单，用无人机处理楼顶轻件，回站补货和充电。包含订单选择、导航、暂停、结算和重开。
