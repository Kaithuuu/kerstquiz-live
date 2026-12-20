// Curated zero-dependency PixelFX module registry for QuizLive (18 ready-made + 3 custom pub/quiz originals).
import * as fireTorch from "./fx/fire/torch.js";
import * as fireTavernHearth from "./fx/fire/tavern-hearth.js";
import * as fireCandle from "./fx/fire/candle.js";
import * as fireRing from "./fx/fire/fire-ring.js";
import * as scifiEnergyCore from "./fx/scifi/energy-core.js";
import * as scifiTeleporterPad from "./fx/scifi/teleporter-pad.js";
import * as weatherChalkMotes from "./fx/weather/chalk-motes.js";
import * as uiArcadeJackpot from "./fx/ui/arcade-jackpot.js";
import * as uiConfetti from "./fx/ui/confetti.js";
import * as pickupsCollectBurst from "./fx/pickups/collect-burst.js";
import * as spawnCoinDrop from "./fx/spawn/coin-drop.js";
import * as spawnPoof from "./fx/spawn/poof.js";
import * as lightningChargeUp from "./fx/lightning/charge-up.js";
import * as lightningZapHit from "./fx/lightning/zap-hit.js";
import * as meleeDoubleSlash from "./fx/melee/double-slash.js";
import * as movesDashStrike from "./fx/moves/dash-strike.js";
import * as movesLightningCall from "./fx/moves/lightning-call.js";
import * as impactsShieldBlock from "./fx/impacts/shield-block.js";
import * as holyDivineShield from "./fx/holy/divine-shield.js";
import * as arcaneManaBurst from "./fx/arcane/mana-burst.js";
import * as explosionsFireworkBurst from "./fx/explosions/firework-burst.js";

export const EFFECT_MODULES = {
  "fire/torch": fireTorch,
  "fire/tavern-hearth": fireTavernHearth,
  "fire/candle": fireCandle,
  "fire/fire-ring": fireRing,
  "scifi/energy-core": scifiEnergyCore,
  "scifi/teleporter-pad": scifiTeleporterPad,
  "weather/chalk-motes": weatherChalkMotes,
  "ui/arcade-jackpot": uiArcadeJackpot,
  "ui/confetti": uiConfetti,
  "pickups/collect-burst": pickupsCollectBurst,
  "spawn/coin-drop": spawnCoinDrop,
  "spawn/poof": spawnPoof,
  "lightning/charge-up": lightningChargeUp,
  "lightning/zap-hit": lightningZapHit,
  "melee/double-slash": meleeDoubleSlash,
  "moves/dash-strike": movesDashStrike,
  "moves/lightning-call": movesLightningCall,
  "impacts/shield-block": impactsShieldBlock,
  "holy/divine-shield": holyDivineShield,
  "arcane/mana-burst": arcaneManaBurst,
  "explosions/firework-burst": explosionsFireworkBurst,
};
