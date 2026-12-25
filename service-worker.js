const CACHE = "kt-rule-finder-2.20.0-approved-ops-2026-local";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./sync.js",
  "./vendor/peerjs.min.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./404.html",
  "./VERSION.txt",
  "./KEYWORD_AUDIT.md",
  "./data/core_rules.js",
  "./data/weapon_rules.js",
  "./data/universal_equipment.js",
  "./data/choice_options.js",
  "./data/tac_ops.js",
  "./data/mission_ops.js",
  "./data/approved_ops.js",
  "./data/ops_maps.js",
  "./data/plague_marines.js",
  "./data/angels_of_death.js",
  "./data/wrecka_krew.js",
  "./data/murderwing.js",
  "./data/legionary.js",
  "./data/deathwatch.js",
  "./data/celestian_insidiants.js",
  "./data/canoptek_circle.js",
  "./data/kasrkin.js",
  "./data/raveners.js",
  "./data/xv26.js",
  "./data/goremongers.js",
  "./data/hearthkyn_salvagers.js",
  "./data/legion_of_the_damned.js",
  "./data/nobz_mob.js",
  "./data/spectre_squad.js",
  "./data/tempestus_aquilons.js",
  "./data/scout_squad.js",
  "./data/wolf_scouts.js",
  "./assets/wolf_scouts/fenrisian-wolf.webp",
  "./assets/wolf_scouts/pack-leader.webp",
  "./assets/wolf_scouts/fangbearer.webp",
  "./assets/wolf_scouts/frosteye.webp",
  "./assets/wolf_scouts/gunner.webp",
  "./assets/wolf_scouts/trapmaster.webp",
  "./assets/wolf_scouts/rune-priest-skjald.webp",
  "./assets/wolf_scouts/hunter.webp",
  "./assets/scout_squad/sergeant.webp",
  "./assets/scout_squad/heavy-gunner.webp",
  "./assets/scout_squad/hunter.webp",
  "./assets/scout_squad/sniper.webp",
  "./assets/scout_squad/tracker.webp",
  "./assets/scout_squad/warrior.webp",
  "./assets/tempestus_aquilons/tempestor.webp",
  "./assets/tempestus_aquilons/servo-sentry.webp",
  "./assets/tempestus_aquilons/grenadier.webp",
  "./assets/tempestus_aquilons/gunfighter.webp",
  "./assets/tempestus_aquilons/gunner.webp",
  "./assets/tempestus_aquilons/marksman.webp",
  "./assets/tempestus_aquilons/precursor.webp",
  "./assets/tempestus_aquilons/trooper.webp",
  "./assets/spectre_squad/veteran-sergeant.webp",
  "./assets/spectre_squad/field-medicae.webp",
  "./assets/spectre_squad/grenadier.webp",
  "./assets/spectre_squad/guide.webp",
  "./assets/spectre_squad/gunner.webp",
  "./assets/spectre_squad/heavy-gunner.webp",
  "./assets/spectre_squad/loader.webp",
  "./assets/spectre_squad/sharpshooter.webp",
  "./assets/spectre_squad/stub-gunner.webp",
  "./assets/spectre_squad/trooper.webp",
  "./assets/spectre_squad/vox-operator.webp",
  "./assets/spectre_squad/vox-relay-beacon.webp",
  "./assets/nobz_mob/killa-boss.webp",
  "./assets/nobz_mob/boss-nob.webp",
  "./assets/nobz_mob/dakka-boss.webp",
  "./assets/nobz_mob/hacka-boss.webp",
  "./assets/nobz_mob/klaw-boss.webp",
  "./assets/nobz_mob/klobber-boss.webp",
  "./assets/nobz_mob/skorcha-boss.webp",
  "./assets/nobz_mob/bomb-grot.webp",
  "./assets/nobz_mob/gun-grot.webp",
  "./assets/nobz_mob/knife-grot.webp",
  "./assets/legion_of_the_damned/sergeant.webp",
  "./assets/legion_of_the_damned/gunner.webp",
  "./assets/legion_of_the_damned/ancient.webp",
  "./assets/legion_of_the_damned/incinerator.webp",
  "./assets/legion_of_the_damned/spectral.webp",
  "./assets/goremongers/blood-herald.webp",
  "./assets/goremongers/bloodtaker.webp",
  "./assets/goremongers/impaler.webp",
  "./assets/goremongers/inciter.webp",
  "./assets/goremongers/skullclaimer.webp",
  "./assets/goremongers/stalker.webp",
  "./assets/goremongers/aspirant.webp",

  "./assets/xv26/shasvre.webp",
  "./assets/xv26/designator.webp",
  "./assets/xv26/infiltrator.webp",
  "./assets/xv26/liberator.webp",
  "./assets/xv26/lodestar.webp",
  "./assets/xv26/neutraliser.webp",
  "./assets/xv26/gun-drone.webp",
  "./assets/xv26/marker-drone.webp",

  "./assets/raveners/prime.webp",
  "./assets/raveners/felltalon.webp",
  "./assets/raveners/tremorscythe.webp",
  "./assets/raveners/venomspitter.webp",
  "./assets/raveners/warrior.webp",
  "./assets/raveners/wrecker.webp",
  "./assets/plague_marines/bombardier.webp",
  "./assets/plague_marines/caster.webp",
  "./assets/plague_marines/champion.webp",
  "./assets/plague_marines/fighter.webp",
  "./assets/plague_marines/heavy.webp",
  "./assets/plague_marines/icon.webp",
  "./assets/plague_marines/warrior.webp",
  "./assets/angels_of_death/assault-sergeant.webp",
  "./assets/angels_of_death/assault-warrior.webp",
  "./assets/angels_of_death/captain.webp",
  "./assets/angels_of_death/eliminator.webp",
  "./assets/angels_of_death/grenadier.webp",
  "./assets/angels_of_death/heavy-gunner.webp",
  "./assets/angels_of_death/intercessor-gunner.webp",
  "./assets/angels_of_death/intercessor-sergeant.webp",
  "./assets/angels_of_death/intercessor-warrior.webp",
  "./assets/wrecka_krew/bomb-squig.webp",
  "./assets/wrecka_krew/boss-nob.webp",
  "./assets/wrecka_krew/demolisha.webp",
  "./assets/wrecka_krew/fighter.webp",
  "./assets/wrecka_krew/gunner.webp",
  "./assets/wrecka_krew/krusha.webp",
  "./assets/wrecka_krew/rokkiteer.webp",
  "./assets/murderwing/chaos-lord.webp",
  "./assets/murderwing/warp-talon.webp",
  "./assets/murderwing/skysear.webp",
  "./assets/murderwing/depredator.webp",
  "./assets/murderwing/huntmaster.webp",
  "./assets/murderwing/champion.webp",
  "./assets/murderwing/shrieker.webp",
  "./assets/murderwing/raptor.webp",
  "./assets/murderwing/curseclaw.webp",
  "./assets/deathwatch/watch-sergeant.webp",
  "./assets/deathwatch/aegis.webp",
  "./assets/deathwatch/blademaster.webp",
  "./assets/deathwatch/bombard.webp",
  "./assets/deathwatch/breacher.webp",
  "./assets/deathwatch/demolisher.webp",
  "./assets/deathwatch/disruptor.webp",
  "./assets/deathwatch/gunner.webp",
  "./assets/deathwatch/headtaker.webp",
  "./assets/deathwatch/horde-slayer.webp",
  "./assets/deathwatch/marksman.webp",
  "./assets/celestian_insidiants/superior.webp",
  "./assets/celestian_insidiants/abjuror.webp",
  "./assets/celestian_insidiants/censor.webp",
  "./assets/celestian_insidiants/cremator.webp",
  "./assets/celestian_insidiants/denuncia.webp",
  "./assets/celestian_insidiants/mortisanctus.webp",
  "./assets/celestian_insidiants/reliquarius.webp",
  "./assets/celestian_insidiants/warrior.webp",
  "./assets/canoptek_circle/geomancer.webp",
  "./assets/canoptek_circle/accelerator.webp",
  "./assets/canoptek_circle/reanimator.webp",
  "./assets/canoptek_circle/warrior.webp",
  "./assets/canoptek_circle/tomb-crawler.webp",
  "./assets/kasrkin/sergeant.webp",
  "./assets/kasrkin/combat-medic.webp",
  "./assets/kasrkin/demo-trooper.webp",
  "./assets/kasrkin/gunner.webp",
  "./assets/kasrkin/recon-trooper.webp",
  "./assets/kasrkin/sharpshooter.webp",
  "./assets/kasrkin/trooper.webp",
  "./assets/kasrkin/vox-trooper.webp",
  "./assets/hearthkyn/dozr.webp",
  "./assets/hearthkyn/field-medic.webp",
  "./assets/hearthkyn/grenadier.webp",
  "./assets/hearthkyn/gunner.webp",
  "./assets/hearthkyn/jump-pack-warrior.webp",
  "./assets/hearthkyn/kinlynk.webp",
  "./assets/hearthkyn/kognitaar.webp",
  "./assets/hearthkyn/lokatr.webp",
  "./assets/hearthkyn/lugger.webp",
  "./assets/hearthkyn/theyn.webp",
  "./assets/hearthkyn/warrior.webp",
  "./assets/legionary/anointed.webp",
  "./assets/legionary/aspiring-champion.webp",
  "./assets/legionary/balefire-acolyte.webp",
  "./assets/legionary/butcher.webp",
  "./assets/legionary/chosen.webp",
  "./assets/legionary/gunner.webp",
  "./assets/legionary/heavy-gunner.webp",
  "./assets/legionary/icon-bearer.webp",
  "./assets/legionary/shrivetalon.webp",
  "./assets/legionary/warrior.webp",
];

// Versions up to 2.18 have no "update now" button, so a page still running one of them can only be
// replaced automatically. From 2.19 on, a new version waits until the player confirms the update.
const isLegacyCache = key => /^kt-rule-finder-2\.(\d|1[0-8])\./.test(key);

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const legacy = (await caches.keys()).some(isLegacyCache);
    const cache = await caches.open(CACHE);
    // Bypass the HTTP cache: GitHub Pages allows 10 minutes of reuse, which would store old files as the new version.
    await cache.addAll(APP_SHELL.map(url => new Request(url, { cache: "reload" })));
    if (legacy) await self.skipWaiting();
  })());
});

self.addEventListener("message", event => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  // Never store answers from other sites, such as the match sync broker.
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    // Only this version's cache: a newer version may already be downloaded and waiting.
    caches.open(CACHE).then(cache => cache.match(event.request)).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, copy));
        return response;
      }).catch(() => {
        if (event.request.mode === "navigate") return caches.match("./index.html");
        return Promise.reject();
      });
    })
  );
});
