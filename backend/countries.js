// Pays : code ISO 3 lettres, nom français, autres écritures reconnues (pour lire le pays saisi à la main dans un profil).
// Sert à DanbeMap (carte des artistes) et à l'assistant.
const T = `
AFG Afghanistan
ZAF Afrique du Sud
ALB Albanie
DZA Algérie|Algerie
DEU Allemagne
AGO Angola
SAU Arabie saoudite|Arabie Saoudite
ARG Argentine
ARM Arménie
AUS Australie
AUT Autriche
AZE Azerbaïdjan
BHS Bahamas
BHR Bahreïn|Bahrein
BGD Bangladesh
BEL Belgique
BLZ Belize
BEN Bénin|Benin
BTN Bhoutan
BLR Biélorussie
MMR Birmanie|Myanmar
BOL Bolivie
BIH Bosnie-Herzégovine|Bosnie
BWA Botswana
BRA Brésil|Bresil
BRN Brunei
BGR Bulgarie
BFA Burkina Faso|Burkina
BDI Burundi
KHM Cambodge
CMR Cameroun
CAN Canada
CPV Cap-Vert|Cabo Verde|Cap Vert
CHL Chili
CHN Chine
CYP Chypre
COL Colombie
COM Comores
COG Congo|Congo-Brazzaville|République du Congo|Republique du Congo
COD RDC|RD Congo|Congo-Kinshasa|République démocratique du Congo|Republique democratique du Congo
KOR Corée du Sud|Coree du Sud
PRK Corée du Nord|Coree du Nord
CRI Costa Rica
CIV Côte d'Ivoire|Cote d'Ivoire|Côte d’Ivoire|Cote d’Ivoire
HRV Croatie
CUB Cuba
DNK Danemark
DJI Djibouti
DOM République dominicaine|Republique dominicaine
EGY Égypte|Egypte
ARE Émirats arabes unis|Emirats arabes unis|Dubaï|Dubai
ECU Équateur|Equateur
ERI Érythrée|Erythree
ESP Espagne
EST Estonie
USA États-Unis|Etats-Unis|USA|États-Unis d'Amérique|Etats Unis|Etats-Unis d'Amerique|Amérique|America
ETH Éthiopie|Ethiopie
FJI Fidji
FIN Finlande
FRA France|Guadeloupe|Martinique|La Réunion|Réunion|Mayotte|Guyane
GAB Gabon
GMB Gambie
GEO Géorgie|Georgie
GHA Ghana
GRC Grèce|Grece
GRL Groenland
GTM Guatemala
GIN Guinée|Guinee|Guinée Conakry|Guinee Conakry
GNB Guinée-Bissau|Guinee-Bissau|Guinée Bissau
GNQ Guinée équatoriale|Guinee equatoriale
GUY Guyana
GUF Guyane française
HTI Haïti|Haiti
HND Honduras
HUN Hongrie
IND Inde
IDN Indonésie|Indonesie
IRQ Irak
IRN Iran
IRL Irlande
ISL Islande
ISR Israël|Israel
ITA Italie
JAM Jamaïque|Jamaique
JPN Japon
JOR Jordanie
KAZ Kazakhstan
KEN Kenya
KGZ Kirghizistan
KWT Koweït|Koweit
LAO Laos
LSO Lesotho
LVA Lettonie
LBN Liban
LBR Libéria|Liberia
LBY Libye
LTU Lituanie
LUX Luxembourg
MKD Macédoine du Nord|Macedoine du Nord|Macédoine
MDG Madagascar
MYS Malaisie
MWI Malawi
MLI Mali
MLT Malte
MAR Maroc
MUS Maurice|Île Maurice|Ile Maurice
MRT Mauritanie
MEX Mexique
MDA Moldavie
MNG Mongolie
MNE Monténégro|Montenegro
MOZ Mozambique
NAM Namibie
NPL Népal|Nepal
NIC Nicaragua
NER Niger
NGA Nigéria|Nigeria
NOR Norvège|Norvege
NCL Nouvelle-Calédonie|Nouvelle Caledonie
NZL Nouvelle-Zélande|Nouvelle Zelande
OMN Oman
UGA Ouganda
UZB Ouzbékistan|Ouzbekistan
PAK Pakistan
PAN Panama
PNG Papouasie-Nouvelle-Guinée|Papouasie
PRY Paraguay
NLD Pays-Bas|Hollande
PER Pérou|Perou
PHL Philippines
POL Pologne
PRI Porto Rico
PRT Portugal
QAT Qatar
CAF Centrafrique|République centrafricaine|Republique centrafricaine
CZE Tchéquie|Tchequie|République tchèque|Republique tcheque
ROU Roumanie
GBR Royaume-Uni|Angleterre|UK|Royaume Uni|Grande-Bretagne|Écosse|Ecosse
RUS Russie
RWA Rwanda
SLV Salvador|El Salvador
STP Sao Tomé-et-Principe|Sao Tome-et-Principe|Sao Tomé|Sao Tome
SEN Sénégal|Senegal
SRB Serbie
SYC Seychelles
SLE Sierra Leone
SGP Singapour
SVK Slovaquie
SVN Slovénie|Slovenie
SOM Somalie
SDN Soudan
SSD Soudan du Sud
LKA Sri Lanka
SWE Suède|Suede
CHE Suisse
SUR Suriname
SWZ Eswatini|Swaziland
SYR Syrie
TJK Tadjikistan
TWN Taïwan|Taiwan
TZA Tanzanie
TCD Tchad
THA Thaïlande|Thailande
TLS Timor oriental
TGO Togo
TTO Trinité-et-Tobago|Trinite-et-Tobago
TUN Tunisie
TKM Turkménistan|Turkmenistan
TUR Turquie
UKR Ukraine
URY Uruguay
VUT Vanuatu
VEN Venezuela
VNM Viêt Nam|Vietnam|Viet Nam
YEM Yémen|Yemen
ZMB Zambie
ZWE Zimbabwe
ESH Sahara occidental
PSE Palestine
SLB Îles Salomon
FLK Îles Malouines
BMU Bermudes
ATF Terres australes françaises
`.trim().split('\n').map((l) => { const i = l.indexOf(' '); const names = l.slice(i + 1).split('|'); return { code: l.slice(0, i), fr: names[0], names }; });

export const COUNTRIES = T;
export const BY_CODE = Object.fromEntries(T.map((c) => [c.code, c]));
export const frName = (code) => BY_CODE[code]?.fr || code;

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9']+/g, ' ').trim();
const INDEX = new Map();
for (const c of T) for (const n of c.names) if (!INDEX.has(norm(n))) INDEX.set(norm(n), c.code);

// « Mauritanie », « mauritanie  », « Nouakchott, Mauritanie » : renvoie le code du pays, ou null si inconnu.
export function codeFromText(text) {
  const raw = String(text ?? '');
  if (!raw.trim()) return null;
  const whole = INDEX.get(norm(raw));
  if (whole) return whole;
  for (const part of raw.split(/[,;/()-]|\s-\s/).map((p) => norm(p)).reverse()) { // « Ville, Pays » : on regarde le dernier morceau d'abord
    if (part && INDEX.has(part)) return INDEX.get(part);
  }
  return null;
}
