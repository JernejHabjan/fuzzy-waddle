import Phaser from "phaser";
import type { WeatherKind } from "../../services/weather/weather-profile";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
/* END-USER-IMPORTS */

export default class EditorWeatherArea {
  constructor(gameObject: Phaser.GameObjects.Polygon) {
    this.gameObject = gameObject;
    (gameObject as any)["__EditorWeatherArea"] = this;

    /* START-USER-CTR-CODE */
    gameObject.setVisible(false);
    /* END-USER-CTR-CODE */
  }

  static getComponent(gameObject: Phaser.GameObjects.GameObject): EditorWeatherArea | undefined {
    return (gameObject as any)["__EditorWeatherArea"];
  }

  private gameObject: Phaser.GameObjects.Polygon;
  public areaId = "weather";
  public weather: WeatherKind = "rain";
  public intensity = 1;
  public windowSeconds = 300;
  public minimumDurationSeconds = 50;
  public maximumDurationSeconds = 90;
  public baselineWeather: WeatherKind | "none" = "none";
  public baselineIntensity = 0;
  public priority = 0;
  public blendPixels = 64;

  /* START-USER-CODE */
  /** Match the rendered outline, including the Polygon tool's local points and object transform. */
  worldPolygon(): [number, number][] {
    const polygon = this.gameObject;
    const matrix = polygon.getWorldTransformMatrix();
    return (polygon.geom as Phaser.Geom.Polygon).points.map(({ x, y }) => {
      const point = matrix.transformPoint(x - polygon.displayOriginX, y - polygon.displayOriginY);
      return [point.x, point.y];
    });
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
