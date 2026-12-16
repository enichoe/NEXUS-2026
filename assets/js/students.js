export const students = Object.freeze([
  {
    "order": 1,
    "slug": "alfaro-mesahuanza-abigail",
    "name": "ALFARO MESAHUANZA, ABIGAIL"
  },
  {
    "order": 2,
    "slug": "ames-salas-viccenzo-yadiel",
    "name": "AMES SALAS VICCENZO YADIEL"
  },
  {
    "order": 3,
    "slug": "arevalo-lopez-nahomy",
    "name": "AREVALO LOPEZ NAHOMY"
  },
  {
    "order": 4,
    "slug": "arevalo-yauri-adriano",
    "name": "AREVALO YAURI ADRIANO"
  },
  {
    "order": 5,
    "slug": "barrientos-barzorda-aaron",
    "name": "BARRIENTOS BARZORDA AARON"
  },
  {
    "order": 6,
    "slug": "chavez-seminario-daniel",
    "name": "CHAVEZ SEMINARIO DANIEL"
  },
  {
    "order": 7,
    "slug": "diaz-herrera-greisy-zaid",
    "name": "DIAZ HERRERA GREISY ZAID"
  },
  {
    "order": 8,
    "slug": "donayre-torres-byron-andre",
    "name": "DONAYRE TORRES BYRON ANDRE"
  },
  {
    "order": 9,
    "slug": "fernandez-villalobos-yeisi",
    "name": "FERNANDEZ VILLALOBOS YEISI"
  },
  {
    "order": 10,
    "slug": "galindo-mejia-thaira",
    "name": "GALINDO MEJIA THAIRA"
  },
  {
    "order": 11,
    "slug": "garcia-mateo-daniel",
    "name": "GARCIA MATEO DANIEL"
  },
  {
    "order": 12,
    "slug": "llerena-izquierdo-dajhana",
    "name": "LLERENA IZQUIERDO DAJHANA"
  },
  {
    "order": 13,
    "slug": "lopez-gutierrez-hector-jose",
    "name": "LOPEZ GUTIERREZ HECTOR JOSE"
  },
  {
    "order": 14,
    "slug": "marti-ramirez-dalesca",
    "name": "MARTI RAMIREZ DALESCA"
  },
  {
    "order": 15,
    "slug": "micho-rodriguez-mathias",
    "name": "NICHO RODRIGUEZ MATHIAS"
  },
  {
    "order": 16,
    "slug": "patricio-saldana-randy",
    "name": "PATRICIO SALDAÑA RANDY"
  },
  {
    "order": 17,
    "slug": "sanes-matta-jairo",
    "name": "SANES MATTA JAIRO"
  },
  {
    "order": 18,
    "slug": "santiago-aguirre-andric",
    "name": "SANTIAGO AGUIRRE ANDRIC"
  },
  {
    "order": 19,
    "slug": "sebastian-pilco-amir-daniel",
    "name": "SEBASTIAN PILCO AMIR DANIEL"
  },
  {
    "order": 20,
    "slug": "tunke-capcha-maikell-alessandro",
    "name": "TUNKE CAPCHA MAIKELL ALESSANDRO"
  },
  {
    "order": 21,
    "slug": "ulffe-palma-ronald-fernando",
    "name": "ULFFE PALMA RONALD FERNANDO"
  },
  {
    "order": 22,
    "slug": "villalba-benavides-diego-daniel",
    "name": "VILLALBA BENAVIDES DIEGO DANIEL"
  }
]);
export const studentBySlug = slug => students.find(s => s.slug === slug);
export const studentByName = name => name.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const initials = student => student.name.replace(",", "").split(" ").slice(0, 2).map(n => n[0]).join("");
