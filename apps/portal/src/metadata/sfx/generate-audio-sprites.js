const audiosprite = require("audiosprite-ffmpeg");
const fs = require("fs");
const path = require("path");

const PORTAL_SRC = "apps/portal/src";
const PROBABLE_WAFFLE_SRC = "libs/games/probable-waffle/phaser/src";

const audioConfigs = {
  character: {
    baseDir: PORTAL_SRC,
    pattern: "metadata/sfx/character/**/*.mp3",
    outputPath: "assets/sfx/character"
  },
  probableWaffleUiFeedback: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/ui-feedback/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/ui-feedback/ui-feedback"
  },
  probableWaffleSharedActorActions: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/shared actor actions/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/shared actor actions"
  },
  probableWaffleEnvironment: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/environment/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/environment"
  },
  probableWaffleActorsFoliage: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/foliage/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/foliage"
  },
  probableWaffleActorsAnimals: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/animals/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/animals"
  },
  probableWaffleActorsBuildings: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/buildings/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/buildings"
  },
  probableWaffleActorsBoats: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/boats/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/boats"
  },
  probableWaffleActorsMobs: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/mobs/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/mobs"
  },
  probableWaffleActorsResources: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/resources/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/resources"
  },
  probableWaffleActorsTivaraMaceman: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Tivara/Maceman/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Tivara/Maceman"
  },
  probableWaffleActorsTivaraOlival: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Tivara/Olival/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Tivara/Olival"
  },
  probableWaffleActorsTivaraSlingshot: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Tivara/Slingshot/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Tivara/Slingshot"
  },
  probableWaffleActorsTivaraWorkerFemale: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Tivara/Worker Female/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Tivara/Worker Female"
  },
  probableWaffleActorsTivaraWorkerMale: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Tivara/Worker Male/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Tivara/Worker Male"
  },
  probableWaffleActorsSkaduweeMagician: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Skaduwee/Magician/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Skaduwee/Magician"
  },
  probableWaffleActorsSkaduweeOwl: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Skaduwee/Owl/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Skaduwee/Owl"
  },
  probableWaffleActorsSkaduweeRanged: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Skaduwee/Ranged/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Skaduwee/Ranged"
  },
  probableWaffleActorsSkaduweeWarrior: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Skaduwee/Warrior/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Skaduwee/Warrior"
  },
  probableWaffleActorsSkaduweeWorkerFemale: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Skaduwee/Worker Female/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Skaduwee/Worker Female"
  },
  probableWaffleActorsSkaduweeWorkerMale: {
    baseDir: PROBABLE_WAFFLE_SRC,
    pattern: "metadata/probable-waffle/sfx/actors/Skaduwee/Worker Male/**/*.mp3",
    outputPath: "assets/probable-waffle/sfx/actors/Skaduwee/Worker Male"
  }
};

const commonOpts = {
  export: "mp3",
  samplerate: 48000
};

function updateResources(obj, baseDir) {
  const prefix = `${baseDir}/`;
  obj.resources = obj.resources.map((resource) => resource.replace(/\\/g, "/").replace(prefix, ""));
  return obj;
}

function generateAudioSprites(baseDir, pattern, outputPath) {
  const fullPattern = `${baseDir}/${pattern}`;
  const fullOutputPath = `${baseDir}/${outputPath}`;
  fs.mkdirSync(path.dirname(fullOutputPath), { recursive: true });
  const opts = { ...commonOpts, output: fullOutputPath };
  return new Promise((resolve, reject) => {
    audiosprite([fullPattern], opts, function (err, obj) {
      if (err) {
        console.error(`Error generating audio sprites for ${outputPath}:`, err);
        reject(err);
      } else {
        obj = updateResources(obj, baseDir);
        fs.writeFileSync(`${opts.output}.json`, JSON.stringify(obj, null, 2));
        console.log(`Audio sprites generated successfully for ${outputPath}:`, obj);
        resolve(obj);
      }
    });
  });
}

const requestedKeys = process.argv.slice(2);
const entries =
  requestedKeys.length > 0
    ? requestedKeys.map((key) => {
        if (!audioConfigs[key]) {
          throw new Error(`Unknown audio sprite config key: ${key}`);
        }
        return [key, audioConfigs[key]];
      })
    : Object.entries(audioConfigs);

Promise.all(entries.map(([, config]) => generateAudioSprites(config.baseDir, config.pattern, config.outputPath))).catch(
  () => {
    process.exitCode = 1;
  }
);
