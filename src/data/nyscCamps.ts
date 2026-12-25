export type GeopoliticalZone =
  | 'North-Central'
  | 'North-East'
  | 'North-West'
  | 'South-East'
  | 'South-South'
  | 'South-West';

export interface NyscCamp {
  id: string;
  state: string;
  shortName: string;
  zone: GeopoliticalZone;
  campType: 'Permanent' | 'Temporary';
  address: string;
  lga: string;
  lat: number;
  lng: number;
  aliases: string[];
  note?: string;
}

/**
 * Verified directory of all 37 NYSC Orientation Camps across Nigeria's
 * 36 states and the Federal Capital Territory (FCT, Abuja).
 * Always verify the exact reporting camp printed on your official Call-Up Letter,
 * as temporary relocations can occur for specific mobilisation batches.
 */
export const NYSC_CAMPS: NyscCamp[] = [
  // --- South-West (6) ---
  {
    id: 'lagos',
    state: 'Lagos State',
    shortName: 'Iyana Ipaja Camp',
    zone: 'South-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Iyana Ipaja, Agege, Lagos State',
    lga: 'Agege',
    lat: 6.6122,
    lng: 3.3039,
    aliases: ['lagos', 'iyana ipaja', 'agege', 'ikeja', 'lasgidi', 'eko'],
  },
  {
    id: 'ogun',
    state: 'Ogun State',
    shortName: 'Sagamu Camp',
    zone: 'South-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Ikenne Road, Sagamu, Ogun State',
    lga: 'Sagamu',
    lat: 6.8548,
    lng: 3.6584,
    aliases: ['ogun', 'sagamu', 'shagamu', 'ikenne', 'abeokuta'],
  },
  {
    id: 'oyo',
    state: 'Oyo State',
    shortName: 'Iseyin Camp',
    zone: 'South-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Okeho Road, Gbakuta, Iseyin, Oyo State',
    lga: 'Iseyin',
    lat: 7.9775,
    lng: 3.5955,
    aliases: ['oyo', 'iseyin', 'gbakuta', 'okeho', 'ibadan'],
  },
  {
    id: 'osun',
    state: 'Osun State',
    shortName: 'Ede Camp',
    zone: 'South-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Aisu Junction, Cottage Hospital Road, Ede, Osun State',
    lga: 'Ede North',
    lat: 7.7346,
    lng: 4.4326,
    aliases: ['osun', 'ede', 'aisu', 'osogbo', 'oshogbo'],
  },
  {
    id: 'ondo',
    state: 'Ondo State',
    shortName: 'Ikare-Akoko Camp',
    zone: 'South-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Ikare-Akoko, Akoko North-East LGA, Ondo State',
    lga: 'Akoko North-East',
    lat: 7.5236,
    lng: 5.7586,
    aliases: ['ondo', 'ikare', 'ikare-akoko', 'akoko', 'akure'],
  },
  {
    id: 'ekiti',
    state: 'Ekiti State',
    shortName: 'Ise-Orun/Emure Camp',
    zone: 'South-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Ise-Orun/Emure LGA, Ekiti State',
    lga: 'Ise-Orun/Emure',
    lat: 7.4566,
    lng: 5.4256,
    aliases: ['ekiti', 'ise-orun', 'emure', 'ado ekiti'],
  },

  // --- South-East (5) ---
  {
    id: 'abia',
    state: 'Abia State',
    shortName: 'Umunna Camp',
    zone: 'South-East',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Umunna, Bende LGA, Abia State',
    lga: 'Bende',
    lat: 5.5612,
    lng: 7.6378,
    aliases: ['abia', 'umunna', 'bende', 'umuahia', 'aba'],
  },
  {
    id: 'anambra',
    state: 'Anambra State',
    shortName: 'Umuawulu/Mbaukwu Camp',
    zone: 'South-East',
    campType: 'Permanent',
    address: 'Nnamdi Azikiwe NYSC Unity Permanent Orientation Camp, Umuawulu/Mbaukwu, Awka South LGA, Anambra State',
    lga: 'Awka South',
    lat: 6.1369,
    lng: 7.0684,
    aliases: ['anambra', 'umuawulu', 'mbaukwu', 'awka', 'onitsha'],
  },
  {
    id: 'ebonyi',
    state: 'Ebonyi State',
    shortName: 'Afikpo Camp',
    zone: 'South-East',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Macgregor College, Afikpo LGA, Ebonyi State',
    lga: 'Afikpo North',
    lat: 5.8935,
    lng: 7.9341,
    aliases: ['ebonyi', 'afikpo', 'macgregor', 'abakaliki'],
  },
  {
    id: 'enugu',
    state: 'Enugu State',
    shortName: 'Awgu Camp',
    zone: 'South-East',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Awgu, Awgu LGA, Enugu State',
    lga: 'Awgu',
    lat: 6.0772,
    lng: 7.4763,
    aliases: ['enugu', 'awgu'],
  },
  {
    id: 'imo',
    state: 'Imo State',
    shortName: 'Eziama Obaire Camp',
    zone: 'South-East',
    campType: 'Permanent',
    address: "NYSC Permanent Orientation Camp (Former Girls' Model Secondary School), Eziama Obaire, Nkwerre LGA, Imo State",
    lga: 'Nkwerre',
    lat: 5.7582,
    lng: 7.1104,
    aliases: ['imo', 'eziama obaire', 'eziama', 'nkwerre', 'owerri'],
  },

  // --- South-South (6) ---
  {
    id: 'akwa-ibom',
    state: 'Akwa Ibom State',
    shortName: 'Ikot Itie Udung Camp',
    zone: 'South-South',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Ikot Itie Udung, Nsit Atai LGA, Akwa Ibom State',
    lga: 'Nsit Atai',
    lat: 4.8648,
    lng: 8.0156,
    aliases: ['akwa ibom', 'akwa-ibom', 'ikot itie udung', 'nsit atai', 'uyo'],
  },
  {
    id: 'bayelsa',
    state: 'Bayelsa State',
    shortName: 'Boro Town Camp',
    zone: 'South-South',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Boro Town, via Kaiama, Kolokuma/Opokuma LGA, Bayelsa State',
    lga: 'Kolokuma/Opokuma',
    lat: 5.1072,
    lng: 6.2983,
    aliases: ['bayelsa', 'boro town', 'kaiama', 'kolokuma', 'yenagoa'],
  },
  {
    id: 'cross-river',
    state: 'Cross River State',
    shortName: 'Obubra Camp',
    zone: 'South-South',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Obubra, Obubra LGA, Cross River State',
    lga: 'Obubra',
    lat: 6.0772,
    lng: 8.3324,
    aliases: ['cross river', 'cross-river', 'obubra', 'calabar'],
  },
  {
    id: 'delta',
    state: 'Delta State',
    shortName: 'Issele-Uku Camp',
    zone: 'South-South',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp (Former Martins TTC), Issele-Uku, Aniocha North LGA, Delta State',
    lga: 'Aniocha North',
    lat: 6.3168,
    lng: 6.4737,
    aliases: ['delta', 'issele-uku', 'issele uku', 'aniocha', 'asaba', 'warri'],
  },
  {
    id: 'edo',
    state: 'Edo State',
    shortName: 'Okada Camp',
    zone: 'South-South',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Opposite Igbinedion University, Okada, Ovia North-East LGA, Edo State',
    lga: 'Ovia North-East',
    lat: 6.7376,
    lng: 5.3941,
    aliases: ['edo', 'okada', 'igbinedion', 'benin', 'benin city'],
  },
  {
    id: 'rivers',
    state: 'Rivers State',
    shortName: 'Nonwa-Gbam Camp',
    zone: 'South-South',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Nonwa-Gbam, Tai LGA, Rivers State',
    lga: 'Tai',
    lat: 4.7186,
    lng: 7.2564,
    aliases: ['rivers', 'nonwa-gbam', 'nonwa', 'tai', 'port harcourt', 'ph'],
  },

  // --- North-Central (7) ---
  {
    id: 'fct',
    state: 'FCT (Abuja)',
    shortName: 'Kubwa Camp',
    zone: 'North-Central',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Kubwa, Bwari Area Council, FCT, Abuja',
    lga: 'Bwari',
    lat: 9.1538,
    lng: 7.322,
    aliases: ['fct', 'abuja', 'kubwa', 'bwari', 'federal capital'],
  },
  {
    id: 'benue',
    state: 'Benue State',
    shortName: 'Wannune Camp',
    zone: 'North-Central',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Wannune, Tarka LGA, KM 35 Makurdi-Gboko Road, Benue State',
    lga: 'Tarka',
    lat: 7.5616,
    lng: 8.8878,
    aliases: ['benue', 'wannune', 'tarka', 'makurdi', 'gboko'],
  },
  {
    id: 'kogi',
    state: 'Kogi State',
    shortName: 'Asaya (Kabba) Camp',
    zone: 'North-Central',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Asaya, Kabba LGA, Kogi State',
    lga: 'Kabba/Bunu',
    lat: 7.8271,
    lng: 6.0731,
    aliases: ['kogi', 'asaya', 'kabba', 'lokoja'],
  },
  {
    id: 'kwara',
    state: 'Kwara State',
    shortName: 'Yikpata / Ilorin Camp',
    zone: 'North-Central',
    campType: 'Temporary',
    address: 'NYSC Orientation Camp, Kwara State Polytechnic, Old Jebba Road, Ilorin, Kwara State (Permanent site: Yikpata, Edu LGA)',
    lga: 'Ilorin South / Edu',
    lat: 8.5349,
    lng: 4.5973,
    aliases: ['kwara', 'ilorin', 'yikpata', 'edu', 'old jebba road'],
    note: 'Batch orientation sometimes uses the Kwara State Polytechnic temporary site in Ilorin instead of Yikpata. Confirm on your Call-Up Letter.',
  },
  {
    id: 'nasarawa',
    state: 'Nasarawa State',
    shortName: 'Keffi Camp',
    zone: 'North-Central',
    campType: 'Permanent',
    address: 'Magaji Dan-Yamusa Permanent Orientation Camp, Keffi, Nasarawa State',
    lga: 'Keffi',
    lat: 8.8465,
    lng: 7.8736,
    aliases: ['nasarawa', 'nassarawa', 'keffi', 'lafia', 'magaji'],
  },
  {
    id: 'niger',
    state: 'Niger State',
    shortName: 'Paiko Camp',
    zone: 'North-Central',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp (Former Abubakar Dada Secondary School), Paiko, Paikoro LGA, Niger State',
    lga: 'Paikoro',
    lat: 9.4375,
    lng: 6.6341,
    aliases: ['niger', 'paiko', 'paikoro', 'minna'],
  },
  {
    id: 'plateau',
    state: 'Plateau State',
    shortName: 'Doi-Du / Mangu Camp',
    zone: 'North-Central',
    campType: 'Temporary',
    address: 'NYSC Temporary Orientation Camp, Waye Foundation by Buken Academy, Doi-Du, Jos South LGA, Plateau State',
    lga: 'Jos South',
    lat: 9.8118,
    lng: 8.8757,
    aliases: ['plateau', 'jos', 'doi-du', 'waye foundation', 'mangu', 'buken'],
    note: 'Temporary site in Doi-Du (Jos South) is commonly used; verify the exact camp location on your Call-Up Letter.',
  },

  // --- North-East (6) ---
  {
    id: 'adamawa',
    state: 'Adamawa State',
    shortName: 'Damare Camp',
    zone: 'North-East',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Lapondo Road, Damare, Girei LGA, Adamawa State',
    lga: 'Girei',
    lat: 9.2999,
    lng: 12.4821,
    aliases: ['adamawa', 'damare', 'girei', 'lapondo', 'yola'],
  },
  {
    id: 'bauchi',
    state: 'Bauchi State',
    shortName: 'Wailo Camp',
    zone: 'North-East',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, KM 60 Wailo, Ganjuwa Local Government Council, Bauchi State',
    lga: 'Ganjuwa',
    lat: 10.6788,
    lng: 9.8398,
    aliases: ['bauchi', 'wailo', 'ganjuwa'],
  },
  {
    id: 'borno',
    state: 'Borno State',
    shortName: 'Maiduguri Camp',
    zone: 'North-East',
    campType: 'Temporary',
    address: 'Mustapha Umar El-Kanemi Arabic Teachers College, Maiduguri, Borno State',
    lga: 'Maiduguri',
    lat: 11.8333,
    lng: 13.15,
    aliases: ['borno', 'maiduguri', 'el-kanemi'],
    note: 'Borno orientation occasionally uses host-state camp arrangements depending on batch directives. Check your Call-Up Letter carefully.',
  },
  {
    id: 'gombe',
    state: 'Gombe State',
    shortName: 'Amada Camp',
    zone: 'North-East',
    campType: 'Temporary',
    address: 'NYSC Temporary Orientation Camp, Science Technical College, Amada, KM 21 Gombe-Bauchi Highway, Gombe State',
    lga: 'Akko',
    lat: 10.2952,
    lng: 10.9762,
    aliases: ['gombe', 'amada', 'akko'],
  },
  {
    id: 'taraba',
    state: 'Taraba State',
    shortName: 'Sibre (Jalingo) Camp',
    zone: 'North-East',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Sibre Airport Road, Jalingo, Taraba State',
    lga: 'Jalingo',
    lat: 8.8937,
    lng: 11.3596,
    aliases: ['taraba', 'sibre', 'jalingo'],
  },
  {
    id: 'yobe',
    state: 'Yobe State',
    shortName: 'Dazigau Camp',
    zone: 'North-East',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Dazigau, KM 5 Potiskum-Kano Road, Nangere LGA, Yobe State',
    lga: 'Nangere',
    lat: 11.7376,
    lng: 11.0226,
    aliases: ['yobe', 'dazigau', 'potiskum', 'nangere', 'damaturu'],
  },

  // --- North-West (7) ---
  {
    id: 'jigawa',
    state: 'Jigawa State',
    shortName: 'Fanisua (Dutse) Camp',
    zone: 'North-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Camp, Opposite Army Barracks, Fanisua, Dutse LGA, Jigawa State',
    lga: 'Dutse',
    lat: 11.7024,
    lng: 9.3339,
    aliases: ['jigawa', 'fanisua', 'dutse'],
  },
  {
    id: 'kaduna',
    state: 'Kaduna State',
    shortName: 'Kurmin Mashi Camp',
    zone: 'North-West',
    campType: 'Temporary',
    address: 'Government College, Gwamna Road, Kurmin Mashi, Kaduna, Kaduna State',
    lga: 'Kaduna South',
    lat: 10.5264,
    lng: 7.4193,
    aliases: ['kaduna', 'kurmin mashi', 'gwamna road', 'zaria'],
    note: 'Confirm whether your batch reports to the Kurmin Mashi site or Black Gold permanent camp on your Call-Up Letter.',
  },
  {
    id: 'kano',
    state: 'Kano State',
    shortName: 'Karaye Camp',
    zone: 'North-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Kusala Dam, Karaye, Karaye LGA, Kano State',
    lga: 'Karaye',
    lat: 11.7764,
    lng: 8.0079,
    aliases: ['kano', 'karaye', 'kusala dam', 'kusala'],
  },
  {
    id: 'katsina',
    state: 'Katsina State',
    shortName: 'Mani Road Camp',
    zone: 'North-West',
    campType: 'Permanent',
    address: 'Youth Multi-purpose Centre / NYSC Permanent Orientation Camp, Mani Road, Katsina, Katsina State',
    lga: 'Katsina',
    lat: 12.9908,
    lng: 7.6247,
    aliases: ['katsina', 'mani road'],
  },
  {
    id: 'kebbi',
    state: 'Kebbi State',
    shortName: 'Basaura / Birnin Kebbi Camp',
    zone: 'North-West',
    campType: 'Temporary',
    address: 'NYSC Temporary Orientation Camp, Government Science College, Basaura, KM 15 Birnin Kebbi-Jega Road, Kebbi State',
    lga: 'Birnin Kebbi',
    lat: 12.3522,
    lng: 4.2121,
    aliases: ['kebbi', 'basaura', 'birnin kebbi', 'jega', 'dakingari'],
  },
  {
    id: 'sokoto',
    state: 'Sokoto State',
    shortName: 'Wamakko Camp',
    zone: 'North-West',
    campType: 'Permanent',
    address: 'NYSC Permanent Orientation Camp, Wamakko, Wamakko LGA, Sokoto State',
    lga: 'Wamakko',
    lat: 13.0387,
    lng: 5.1573,
    aliases: ['sokoto', 'wamakko'],
  },
  {
    id: 'zamfara',
    state: 'Zamfara State',
    shortName: 'Gusau / Tsafe Camp',
    zone: 'North-West',
    campType: 'Temporary',
    address: 'NYSC Temporary Orientation Camp, UBEC Training Centre, Sokoto Bye-pass Road, Lalan, Gusau, Zamfara State',
    lga: 'Gusau',
    lat: 12.1704,
    lng: 6.6642,
    aliases: ['zamfara', 'gusau', 'tsafe', 'lalan'],
    note: 'Confirm your exact batch camp site directly on your official Call-Up Letter.',
  },
];

export const GEOPOLITICAL_ZONES: GeopoliticalZone[] = [
  'South-West',
  'South-East',
  'South-South',
  'North-Central',
  'North-East',
  'North-West',
];

export function findCampById(id?: string | null): NyscCamp | undefined {
  if (!id) return undefined;
  return NYSC_CAMPS.find((c) => c.id === id);
}

export function findCampByMention(text: string): NyscCamp | null {
  const lower = text.toLowerCase();
  // Match longer specific aliases first (e.g. "akwa ibom", "cross river", "iyana ipaja")
  let bestCamp: NyscCamp | null = null;
  let bestLen = 0;

  for (const camp of NYSC_CAMPS) {
    for (const alias of camp.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      if (re.test(lower) && alias.length > bestLen) {
        bestCamp = camp;
        bestLen = alias.length;
      }
    }
  }
  return bestCamp;
}
