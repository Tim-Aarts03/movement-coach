// The exercise library: English names (as used in gyms), Dutch instructions (English ones in lang-en.js).
// Never change an id: people's saved training refers to it.

import { STATIONS } from "./hyrox.js";

// Muscles per movement: main counts as a full set, help as half a set.
const MUSCLES = {
  squat: [["benen voor", "billen"], []],
  hinge: [["benen achter", "billen"], ["onderrug"]],
  glute: [["billen"], ["benen achter"]],
  legcurl: [["benen achter"], []],
  legextension: [["benen voor"], []],
  adductor: [["binnenbenen"], []],
  calf: [["kuiten"], []],
  hpush: [["borst"], ["schouders", "triceps"]],
  fly: [["borst"], []],
  vpush: [["schouders"], ["triceps"]],
  hpull: [["rug"], ["biceps"]],
  vpull: [["rug"], ["biceps"]],
  traps: [["rug"], []],
  lateral: [["schouders"], []],
  reardelt: [["schouders"], ["rug"]],
  biceps: [["biceps"], []],
  triceps: [["triceps"], []],
  forearm: [["onderarmen"], []],
  core: [["buik"], []],
  lowback: [["onderrug"], ["billen"]],
};

// step = smallest usual weight increase in kg.
// each = weight per hand; body = weight is extra, on top of your own body;
// range = own repetition range, for exercises that do not suit very heavy sets; timed = seconds.
const E = (id, name, pattern, step, cue, extra = {}) => ({ id, name, pattern, step, cue, main: MUSCLES[pattern][0], help: MUSCLES[pattern][1], ...extra });
const EACH = { each: true };
const MODERATE = { range: [8, 12] };
const BODY = { body: true, range: [8, 30] };
const TIMED = { body: true, timed: true, range: [20, 60] };

export const EXERCISES = [
  // legs
  E("legpress", "Leg press", "squat", 5, "Zak zo diep als je onderrug plat blijft. Duw met je hele voet."),
  E("squat", "Barbell squat", "squat", 2.5, "Zak tot je bovenbenen vlak zijn of dieper, borst omhoog."),
  E("frontsquat", "Front squat", "squat", 2.5, "Stang voor op je schouders, ellebogen hoog, romp rechtop."),
  E("hacksquat", "Hack squat", "squat", 5, "Rug tegen de steun, zak diep en duw met je hele voet."),
  E("smithsquat", "Smith machine squat", "squat", 2.5, "Voeten iets naar voren en recht naar beneden zakken."),
  E("beltsquat", "Belt squat", "squat", 5, "Romp rechtop, zak diep en duw met je hele voet."),
  E("pendulumsquat", "Pendulum squat", "squat", 5, "Rug tegen de steun en rustig zo diep mogelijk zakken."),
  E("goblet", "Goblet squat", "squat", 2, "Houd de dumbbell tegen je borst en zak recht naar beneden.", MODERATE),
  E("splitsquat", "Dumbbell split squat", "squat", 2, "Eén been voor, zak recht omlaag. Tel de herhalingen per been.", { ...EACH, ...MODERATE }),
  E("bulgarian", "Bulgarian split squat", "squat", 2, "Achterste voet op een bank. Tel de herhalingen per been.", { ...EACH, ...MODERATE }),
  E("lunge", "Walking lunge", "squat", 2, "Grote stap, knie bijna op de grond. Tel de herhalingen per been.", { ...EACH, ...MODERATE }),
  E("reverselunge", "Reverse lunge", "squat", 2, "Stap naar achter en duw terug met je voorste been. Tel per been.", { ...EACH, ...MODERATE }),
  E("stepup", "Step-up", "squat", 2, "Duw met je bovenste been, niet met je onderste voet. Tel per been.", { ...EACH, ...MODERATE }),
  E("bodysquat", "Bodyweight squat", "squat", 2.5, "Zak rustig zo diep als prettig is.", BODY),
  E("legextension", "Leg extension", "legextension", 2.5, "Strek helemaal en laat langzaam zakken."),
  E("rdl", "Romanian deadlift", "hinge", 2.5, "Duw je heupen naar achter, rug recht, stang dicht langs je benen."),
  E("dbrdl", "Dumbbell Romanian deadlift", "hinge", 2, "Duw je heupen naar achter, rug recht, dumbbells langs je benen.", EACH),
  E("deadlift", "Deadlift", "hinge", 2.5, "Rug recht, stang tegen je schenen, duw de vloer weg."),
  E("sumodeadlift", "Sumo deadlift", "hinge", 2.5, "Voeten breed, knieën naar buiten, rug recht."),
  E("trapbar", "Trap bar deadlift", "hinge", 2.5, "Sta in het midden, rug recht, duw de vloer weg."),
  E("stiffdeadlift", "Stiff-leg deadlift", "hinge", 2.5, "Benen bijna gestrekt, heupen naar achter, rug recht.", MODERATE),
  E("singlerdl", "Single-leg Romanian deadlift", "hinge", 2, "Sta op één been en buig vanuit je heup. Tel per been.", { ...EACH, ...MODERATE }),
  E("goodmorning", "Good morning", "hinge", 2.5, "Stang op je rug, heupen naar achter, rug recht.", MODERATE),
  E("kbswing", "Kettlebell swing", "hinge", 4, "De kracht komt uit je heupen, niet uit je armen.", { range: [10, 20] }),
  E("pullthrough", "Cable pull-through", "hinge", 2.5, "Heupen naar achter en daarna krachtig naar voren.", MODERATE),
  E("hipthrust", "Hip thrust", "glute", 2.5, "Schouders op de bank, duw je heupen omhoog tot je lichaam recht is."),
  E("hipthrustmachine", "Hip thrust machine", "glute", 5, "Duw je heupen omhoog en houd bovenin even vast."),
  E("glutebridge", "Glute bridge", "glute", 2.5, "Schouders op de grond, duw je heupen omhoog.", MODERATE),
  E("kickback", "Cable glute kickback", "glute", 1, "Duw je been naar achter zonder je rug hol te trekken. Tel per been.", { range: [10, 15] }),
  E("abduction", "Hip abduction machine", "glute", 2.5, "Duw je knieën naar buiten en kom langzaam terug.", { range: [10, 15], help: [] }),
  E("adduction", "Hip adduction machine", "adductor", 2.5, "Knijp je knieën naar elkaar en kom langzaam terug."),
  E("legcurl", "Seated leg curl", "legcurl", 2.5, "Buig rustig en laat langzaam terugkomen."),
  E("lyinglegcurl", "Lying leg curl", "legcurl", 2.5, "Houd je heupen op de bank en buig rustig."),
  E("nordic", "Nordic curl", "legcurl", 2.5, "Laat je zo langzaam mogelijk naar voren zakken.", { body: true, range: [3, 12] }),
  E("calf", "Standing calf raise", "calf", 5, "Zak diep met je hakken en kom helemaal omhoog."),
  E("seatedcalf", "Seated calf raise", "calf", 2.5, "Zak diep met je hakken en kom helemaal omhoog."),
  E("calfpress", "Leg press calf raise", "calf", 5, "Alleen je enkels bewegen, knieën bijna gestrekt."),

  // chest
  E("bench", "Barbell bench press", "hpush", 2.5, "Schouderbladen naar achter, stang naar het midden van je borst."),
  E("inclinebench", "Incline barbell bench press", "hpush", 2.5, "Bank schuin, stang naar het bovenste deel van je borst."),
  E("declinebench", "Decline bench press", "hpush", 2.5, "Stang naar het onderste deel van je borst."),
  E("dbbench", "Dumbbell bench press", "hpush", 2, "Zak tot naast je borst en duw omhoog.", EACH),
  E("inclinedb", "Incline dumbbell press", "hpush", 2, "Bank schuin, zak tot naast je borst en duw omhoog.", EACH),
  E("chestpress", "Chest press machine", "hpush", 2.5, "Handvatten op borsthoogte, schouders laag houden."),
  E("inclinechestpress", "Incline chest press machine", "hpush", 2.5, "Duw schuin omhoog, schouders laag houden."),
  E("smithbench", "Smith machine bench press", "hpush", 2.5, "Stang naar het midden van je borst, schouderbladen naar achter."),
  E("closegrip", "Close-grip bench press", "hpush", 2.5, "Handen op schouderbreedte, ellebogen dicht bij je lichaam.", { main: ["triceps", "borst"], help: ["schouders"] }),
  E("pushup", "Push-up", "hpush", 2.5, "Lichaam recht als een plank, borst tot vlak boven de grond.", BODY),
  E("dip", "Dip", "hpush", 2.5, "Vul alleen extra gewicht in. Zak tot je bovenarmen vlak zijn.", { body: true, main: ["borst", "triceps"], help: ["schouders"] }),
  E("pecdeck", "Pec deck", "fly", 2.5, "Breng je armen naar elkaar en kom langzaam terug."),
  E("cablefly", "Cable fly", "fly", 1, "Licht gebogen armen, breng je handen voor je borst samen.", EACH),
  E("dbfly", "Dumbbell fly", "fly", 1, "Licht gebogen armen, open rustig tot je rek voelt.", EACH),

  // back
  E("row", "Seated cable row", "hpull", 2.5, "Trek naar je buik en knijp je schouderbladen samen."),
  E("barbellrow", "Barbell row", "hpull", 2.5, "Rug recht, romp naar voren, trek de stang naar je buik."),
  E("dbrow", "Dumbbell row", "hpull", 2, "Steun op een bank en trek de dumbbell naar je heup. Tel per arm.", EACH),
  E("machinerow", "Row machine", "hpull", 2.5, "Borst tegen de steun en trek je ellebogen naar achter."),
  E("chestrow", "Chest-supported row", "hpull", 2, "Borst op de schuine bank, trek je ellebogen naar achter.", EACH),
  E("tbar", "T-bar row", "hpull", 2.5, "Rug recht en trek het gewicht naar je borst."),
  E("invertedrow", "Inverted row", "hpull", 2.5, "Hang onder een stang, lichaam recht, trek je borst omhoog.", BODY),
  E("pulldown", "Lat pulldown", "vpull", 2.5, "Trek de stang naar je bovenborst, ellebogen omlaag."),
  E("closepulldown", "Close-grip lat pulldown", "vpull", 2.5, "Smalle greep, trek naar je bovenborst."),
  E("pullup", "Pull-up", "vpull", 2.5, "Vul alleen extra gewicht in. Zonder gewicht is dat 0.", { body: true }),
  E("chinup", "Chin-up", "vpull", 2.5, "Handpalmen naar je toe. Vul alleen extra gewicht in.", { body: true }),
  E("straightarm", "Straight-arm pulldown", "vpull", 2.5, "Armen bijna gestrekt, trek de stang naar je benen.", { range: [10, 15], help: [] }),
  E("shrug", "Dumbbell shrug", "traps", 2, "Trek je schouders recht omhoog en laat rustig zakken.", EACH),
  E("backextension", "Back extension", "lowback", 2.5, "Kom omhoog tot je lichaam recht is, niet verder.", { body: true, range: [8, 20] }),

  // shoulders
  E("ohp", "Barbell overhead press", "vpush", 2.5, "Span je billen aan en duw de stang recht omhoog."),
  E("shoulderpress", "Shoulder press machine", "vpush", 2.5, "Duw omhoog zonder je onderrug hol te trekken."),
  E("dbshoulder", "Dumbbell shoulder press", "vpush", 2, "Start naast je oren en duw recht omhoog.", EACH),
  E("arnold", "Arnold press", "vpush", 2, "Begin met je handpalmen naar je toe en draai tijdens het duwen.", { ...EACH, ...MODERATE }),
  E("lateral", "Dumbbell lateral raise", "lateral", 1, "Licht gebogen armen, tot schouderhoogte.", EACH),
  E("cablelateral", "Cable lateral raise", "lateral", 1, "Licht gebogen arm, tot schouderhoogte. Tel per arm."),
  E("machinelateral", "Lateral raise machine", "lateral", 2.5, "Duw met je ellebogen, tot schouderhoogte."),
  E("frontraise", "Front raise", "lateral", 1, "Til rustig tot schouderhoogte, zonder te zwaaien.", EACH),
  E("uprightrow", "Upright row", "lateral", 2.5, "Trek je ellebogen omhoog tot schouderhoogte."),
  E("facepull", "Face pull", "reardelt", 2.5, "Trek het touw naar je gezicht, ellebogen hoog."),
  E("reversefly", "Reverse fly", "reardelt", 1, "Romp naar voren, armen zijwaarts omhoog.", EACH),
  E("reversepecdeck", "Reverse pec deck", "reardelt", 2.5, "Duw je armen naar achter, schouders laag."),

  // arms
  E("curl", "Dumbbell curl", "biceps", 1, "Ellebogen blijven naast je lichaam.", EACH),
  E("hammercurl", "Hammer curl", "biceps", 1, "Duimen omhoog, ellebogen blijven naast je lichaam.", EACH),
  E("barbellcurl", "Barbell curl", "biceps", 2.5, "Niet zwaaien, ellebogen blijven naast je lichaam."),
  E("ezcurl", "EZ-bar curl", "biceps", 2.5, "Niet zwaaien, ellebogen blijven naast je lichaam."),
  E("cablecurl", "Cable curl", "biceps", 2.5, "Ellebogen stil en langzaam laten zakken."),
  E("inclinecurl", "Incline dumbbell curl", "biceps", 1, "Leun achterover op een schuine bank, armen recht omlaag.", EACH),
  E("preachercurl", "Preacher curl", "biceps", 2.5, "Bovenarmen op de steun, laat langzaam zakken."),
  E("pushdown", "Triceps pushdown", "triceps", 2.5, "Ellebogen naast je lichaam, strek helemaal."),
  E("overheadtriceps", "Overhead triceps extension", "triceps", 2.5, "Ellebogen naast je hoofd, strek helemaal."),
  E("skullcrusher", "Skull crusher", "triceps", 2.5, "Bovenarmen stil, laat de stang naar je voorhoofd zakken."),
  E("tricepsmachine", "Triceps dip machine", "triceps", 2.5, "Duw recht omlaag, ellebogen dicht bij je lichaam."),
  E("wristcurl", "Wrist curl", "forearm", 1, "Onderarmen op een bank, alleen je polsen bewegen.", EACH),

  // core
  E("crunch", "Cable crunch", "core", 2.5, "Rol je bovenlichaam op, trek niet met je armen."),
  E("crunchmachine", "Ab crunch machine", "core", 2.5, "Rol je bovenlichaam rustig op."),
  E("floorcrunch", "Crunch", "core", 2.5, "Rol je schouders van de grond, trek niet aan je nek.", BODY),
  E("situp", "Sit-up", "core", 2.5, "Kom rustig omhoog, trek niet aan je nek.", BODY),
  E("legraise", "Hanging leg raise", "core", 2.5, "Til je benen op zonder te zwaaien.", { body: true, range: [6, 20] }),
  E("russiantwist", "Russian twist", "core", 1, "Draai vanuit je romp. Tel de herhalingen per kant.", { range: [10, 20] }),
  E("woodchop", "Cable woodchop", "core", 2.5, "Draai vanuit je romp. Tel de herhalingen per kant."),
  E("pallof", "Pallof press", "core", 2.5, "Duw je handen naar voren en draai niet mee. Tel per kant."),
  E("abwheel", "Ab wheel rollout", "core", 2.5, "Rol alleen zo ver als je onderrug recht blijft.", { body: true, range: [6, 20] }),
  E("plank", "Plank", "core", 2.5, "Lichaam recht, billen en buik aangespannen.", TIMED),
  E("sideplank", "Side plank", "core", 2.5, "Lichaam recht, heup hoog. Tijd per kant.", TIMED),
];

// Hyrox stations are not in the list to choose from, but can be shown and logged like an exercise.
const BY_ID = new Map([...EXERCISES, ...STATIONS].map((x) => [x.id, x]));
export const exercise = (id) => BY_ID.get(id);
